// NIfTI-1 reader that reproduces nibabel's Nifti1Image + as_closest_canonical,
// so the browser sees the same RAS+ voxel grid the models were trained on.

const LIMIT = 256 * 1024 ** 2;

const TYPES = {
  2: ["getUint8", 1], 4: ["getInt16", 2], 8: ["getInt32", 4], 16: ["getFloat32", 4],
  64: ["getFloat64", 8], 256: ["getInt8", 1], 512: ["getUint16", 2], 768: ["getUint32", 4],
};

export async function decodeNifti(buffer) {
  const bytes = await gunzip(new Uint8Array(buffer));
  if (bytes.byteLength < 348) throw new Error("The file does not contain a valid NIfTI header.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const little = view.getInt32(0, true) === 348;
  if (!little && view.getInt32(0, false) !== 348) {
    throw new Error("The file does not contain a valid NIfTI header.");
  }
  const magic = String.fromCharCode(bytes[344], bytes[345], bytes[346]);
  if (magic === "ni1") throw new Error("Use a single-file NIfTI volume, not a separate .hdr header.");
  if (magic !== "n+1") throw new Error("The file does not contain a valid NIfTI header.");
  const f32 = (offset) => view.getFloat32(offset, little);
  const i16 = (offset) => view.getInt16(offset, little);

  const rank = i16(40);
  const shape = [1, 2, 3].map((axis) => i16(40 + 2 * axis));
  if (rank !== 3 || Math.min(...shape) < 1) throw new Error("Choose a non-empty 3D CT volume.");
  const type = TYPES[i16(70)];
  if (!type) throw new Error("This NIfTI pixel type is not supported.");

  let slope = f32(112);
  let intercept = f32(116);
  if (slope === 0 || !Number.isFinite(slope)) [slope, intercept] = [1, 0];
  if (!Number.isFinite(intercept)) throw new Error("The NIfTI header has an invalid intensity scale.");

  const count = shape[0] * shape[1] * shape[2];
  const start = Math.max(352, Math.trunc(f32(108)));
  if (start + count * type[1] > bytes.byteLength) throw new Error("The NIfTI file is incomplete.");
  return canonical(view, { shape, start, count, type, little, slope, intercept, affine: affineOf(f32, i16, shape) });
}

async function gunzip(bytes) {
  let output = bytes;
  if (bytes[0] === 31 && bytes[1] === 139) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    const reader = stream.getReader();
    const chunks = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > LIMIT) break;
        chunks.push(value);
      }
    } catch {
      throw new Error("The compressed file is damaged or incomplete.");
    }
    if (size > LIMIT) {
      reader.cancel().catch(() => {});
      throw new Error("Each uncompressed volume must be at most 256 MiB.");
    }
    output = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      output.set(chunk, offset);
      offset += chunk.length;
    }
  }
  if (output.byteLength > LIMIT) throw new Error("Each uncompressed volume must be at most 256 MiB.");
  return output;
}

function affineOf(f32, i16, shape) {
  const zooms = [1, 2, 3].map((axis) => f32(76 + 4 * axis));
  if (i16(254) > 0) {
    return [0, 1, 2].map((row) => [0, 1, 2, 3].map((col) => f32(280 + 16 * row + 4 * col)));
  }
  if (i16(252) > 0) {
    const [b, c, d] = [f32(256), f32(260), f32(264)];
    const a = Math.sqrt(Math.max(0, 1 - b * b - c * c - d * d));
    const flip = f32(76) === -1 ? -1 : 1;
    const rotation = [
      [a * a + b * b - c * c - d * d, 2 * (b * c - a * d), 2 * (b * d + a * c)],
      [2 * (b * c + a * d), a * a + c * c - b * b - d * d, 2 * (c * d - a * b)],
      [2 * (b * d - a * c), 2 * (c * d + a * b), a * a + d * d - b * b - c * c],
    ];
    return rotation.map((row, i) => [
      row[0] * zooms[0], row[1] * zooms[1], row[2] * zooms[2] * flip, f32(268 + 4 * i),
    ]);
  }
  const steps = [-zooms[0], zooms[1], zooms[2]];
  return steps.map((step, i) => [0, 1, 2].map((j) => (i === j ? step : 0)).concat((-(shape[i] - 1) / 2) * step));
}

function inverseTranspose(m) {
  const cofactor = (r, c) => {
    const [a, b] = [0, 1, 2].filter((i) => i !== r);
    const [d, e] = [0, 1, 2].filter((i) => i !== c);
    return (m[a][d] * m[b][e] - m[a][e] * m[b][d]) * ((r + c) % 2 ? -1 : 1);
  };
  const cof = [0, 1, 2].map((r) => [0, 1, 2].map((c) => cofactor(r, c)));
  const det = m[0][0] * cof[0][0] + m[0][1] * cof[0][1] + m[0][2] * cof[0][2];
  if (!Number.isFinite(det) || Math.abs(det) < 1e-9) {
    throw new Error("The volume could not be oriented for viewing.");
  }
  return cof.map((row) => row.map((value) => value / det));
}

// For each voxel axis: which world axis it follows, and in which direction.
export function orientation(affine) {
  const norms = [0, 1, 2].map((c) => Math.hypot(affine[0][c], affine[1][c], affine[2][c]) || 1);
  let r = affine.map((row) => [0, 1, 2].map((c) => row[c] / norms[c]));
  // Closest rotation (polar decomposition) by Newton iteration.
  for (let step = 0; step < 60; step += 1) {
    const other = inverseTranspose(r);
    r = r.map((row, i) => row.map((value, j) => (value + other[i][j]) / 2));
  }
  const strength = (c) => Math.max(...r.map((row) => row[c] ** 2));
  const order = [0, 1, 2].sort((a, b) => strength(b) - strength(a));
  const result = [];
  const free = new Set([0, 1, 2]);
  for (const column of order) {
    const world = [...free].reduce((best, row) => (Math.abs(r[row][column]) > Math.abs(r[best][column]) ? row : best));
    free.delete(world);
    result[column] = { world, sign: r[world][column] < 0 ? -1 : 1 };
  }
  return result;
}

function canonical(view, { shape, start, count, type, little, slope, intercept, affine }) {
  const axes = orientation(affine);
  const stride = [1, shape[0], shape[0] * shape[1]];
  const size = [];
  const step = [];
  let first = 0;
  const ras = [0, 1, 2].map((row) => [0, 0, 0, affine[row][3]]);
  axes.forEach(({ world, sign }, axis) => {
    size[world] = shape[axis];
    step[world] = sign * stride[axis];
    if (sign < 0) first += (shape[axis] - 1) * stride[axis];
    for (let row = 0; row < 3; row += 1) {
      ras[row][world] = sign * affine[row][axis];
      if (sign < 0) ras[row][3] += (shape[axis] - 1) * affine[row][axis];
    }
  });

  const [getter, width] = type;
  const values = new Float32Array(count);
  let out = 0;
  for (let z = 0; z < size[2]; z += 1) {
    for (let y = 0; y < size[1]; y += 1) {
      let source = first + z * step[2] + y * step[1];
      for (let x = 0; x < size[0]; x += 1, source += step[0]) {
        const value = view[getter](start + source * width, little) * slope + intercept;
        if (!Number.isFinite(value)) throw new Error("The scan contains invalid pixel values.");
        values[out] = value;
        out += 1;
      }
    }
  }
  const spacing = [0, 1, 2].map((c) => Math.hypot(ras[0][c], ras[1][c], ras[2][c]));
  return { values, shape: size, spacing, affine: ras };
}

export function sameGrid(a, b) {
  if (a.shape.some((length, axis) => length !== b.shape[axis])) {
    throw new Error("The scan and annotation must have matching 3D dimensions.");
  }
  const close = a.affine.every((row, i) => row.every(
    (value, j) => Math.abs(value - b.affine[i][j]) <= 0.01 + 1e-5 * Math.abs(b.affine[i][j]),
  ));
  if (!close) throw new Error("The scan and annotation must share the same spatial coordinates.");
}
