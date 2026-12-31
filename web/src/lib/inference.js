// Preprocessing and postprocessing shared by the worker and the tests.
// Each step mirrors src/research_model.py, src/train_segmentation.py and src/predict_segmentation.py.

const SIZE = 128;
const WINDOWS = [[40, 80], [80, 200], [40, 380]];
const sigmoid = (value) => 1 / (1 + Math.exp(-value));
const clamp = (value) => Math.min(1, Math.max(0, value));

// Bilinear sampling positions, equal to torch interpolate(align_corners=False).
function samples(input, output) {
  return Array.from({ length: output }, (_, i) => {
    const position = Math.max(0, ((i + 0.5) * input) / output - 0.5);
    const low = Math.min(Math.floor(position), input - 1);
    return [low, Math.min(low + 1, input - 1), position - low];
  });
}

export function resize(source, offset, rows, cols, outRows, outCols, write) {
  const xs = samples(cols, outCols);
  samples(rows, outRows).forEach(([top, bottom, fy], y) => {
    const a = offset + top * cols;
    const b = offset + bottom * cols;
    for (let x = 0; x < outCols; x += 1) {
      const [left, right, fx] = xs[x];
      const upper = source[a + left] * (1 - fx) + source[a + right] * fx;
      const lower = source[b + left] * (1 - fx) + source[b + right] * fx;
      write(y * outCols + x, upper * (1 - fy) + lower * fy);
    }
  });
}

export function prepareSlices({ values, shape: [nx, ny, nz] }) {
  const area = nx * ny;
  const slices = new Float32Array(nz * SIZE * SIZE);
  const windowed = new Float32Array(area);
  for (let z = 0; z < nz; z += 1) {
    for (let i = 0; i < area; i += 1) windowed[i] = clamp((values[z * area + i] + 20) / 120);
    resize(windowed, 0, ny, nx, SIZE, SIZE, (i, value) => { slices[z * SIZE * SIZE + i] = value; });
  }
  return { slices, shape: [nx, ny, nz] };
}

export async function predictMask(ort, session, { slices, shape: [nx, ny, nz] }, threshold, onProgress) {
  const area = SIZE * SIZE;
  const mask = new Uint8Array(nx * ny * nz);
  const scores = new Float32Array(area);
  const batchSize = 8;
  for (let start = 0; start < nz; start += batchSize) {
    const batch = Math.min(batchSize, nz - start);
    const input = new Float32Array(batch * 3 * area);
    for (let i = 0; i < batch; i += 1) {
      [-1, 0, 1].forEach((shift, channel) => {
        const z = Math.min(nz - 1, Math.max(0, start + i + shift));
        input.set(slices.subarray(z * area, (z + 1) * area), (i * 3 + channel) * area);
      });
    }
    const { logits } = await session.run({ input: new ort.Tensor("float32", input, [batch, 3, SIZE, SIZE]) });
    for (let i = 0; i < batch; i += 1) {
      for (let p = 0; p < area; p += 1) scores[p] = sigmoid(logits.data[i * area + p]);
      const base = (start + i) * nx * ny;
      resize(scores, 0, SIZE, SIZE, ny, nx, (p, value) => { mask[base + p] = value >= threshold ? 1 : 0; });
    }
    onProgress?.((start + batch) / nz);
  }
  return mask;
}

export async function scoreSlice(ort, session, { values, rows, cols }, labels) {
  const size = 96;
  const input = new Float32Array(3 * size * size);
  const windowed = new Float32Array(values.length);
  WINDOWS.forEach(([center, width], channel) => {
    for (let i = 0; i < values.length; i += 1) windowed[i] = clamp((values[i] - (center - width / 2)) / width);
    resize(windowed, 0, rows, cols, size, size, (i, value) => { input[channel * size * size + i] = value; });
  });
  const { logits } = await session.run({ input: new ort.Tensor("float32", input, [1, 3, size, size]) });
  return Object.fromEntries(labels.map((label, i) => [label, sigmoid(logits.data[i])]));
}
