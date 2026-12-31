// Slice extraction and drawing. Slices are oriented like volume_section in src/viewer_app.py.

const AXES = { Axial: 2, Coronal: 1, Sagittal: 0 };

export function planeInfo(plane, { shape, spacing }) {
  const axis = AXES[plane];
  const [h, v] = [[1, 2], [0, 2], [0, 1]][axis];
  const ratio = (shape[h] * spacing[h]) / (shape[v] * spacing[v]);
  return { count: shape[axis], ratio: Number.isFinite(ratio) && ratio > 0 ? ratio : shape[h] / shape[v] };
}

export function section(data, shape, plane, index) {
  const axis = AXES[plane];
  const [nx, ny] = shape;
  const [h, v] = [[1, 2], [0, 2], [0, 1]][axis];
  const strides = [1, nx, nx * ny];
  const [cols, rows] = [shape[h], shape[v]];
  const values = new data.constructor(rows * cols);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const across = axis === 0 ? col : cols - 1 - col;
      values[row * cols + col] = data[index * strides[axis] + (rows - 1 - row) * strides[v] + across * strides[h]];
    }
  }
  return { values, rows, cols };
}

// Draws one slice with any number of overlays: { mask, color: [r, g, b], filled }.
export function paint(canvas, { values, rows, cols }, { center, width, inverted, ratio, opacity = 0.65, layers = [] }) {
  if (canvas.width !== cols) canvas.width = cols;
  if (canvas.height !== rows) canvas.height = rows;
  canvas.style.setProperty("--ratio", String(ratio ?? cols / rows));
  const context = canvas.getContext("2d");
  const image = context.createImageData(cols, rows);
  const pixels = image.data;
  const lower = center - width / 2;
  for (let i = 0; i < values.length; i += 1) {
    let gray = Math.min(1, Math.max(0, (values[i] - lower) / width));
    if (inverted) gray = 1 - gray;
    const shade = Math.trunc(gray * 255);
    pixels[i * 4] = shade;
    pixels[i * 4 + 1] = shade;
    pixels[i * 4 + 2] = shade;
    pixels[i * 4 + 3] = 255;
  }
  for (const { mask, color, filled = true } of layers) {
    if (!opacity) continue;
    for (let i = 0; i < mask.length; i += 1) {
      if (!mask[i]) continue;
      const x = i % cols;
      const edge = x === 0 || x === cols - 1 || !mask[i - 1] || !mask[i + 1] || !mask[i - cols] || !mask[i + cols];
      if (!filled && !edge) continue;
      const strength = edge ? Math.min(1, opacity * 1.4) : opacity;
      for (let c = 0; c < 3; c += 1) {
        pixels[i * 4 + c] = Math.round(pixels[i * 4 + c] * (1 - strength) + color[c] * strength);
      }
    }
  }
  context.putImageData(image, 0, 0);
}

// Marked voxels on every slice of each plane, for the bars above the slice slider.
export function countPerSlice(mask, [nx, ny, nz]) {
  const counts = { Axial: new Uint32Array(nz), Coronal: new Uint32Array(ny), Sagittal: new Uint32Array(nx) };
  for (let z = 0, i = 0; z < nz; z += 1) {
    for (let y = 0; y < ny; y += 1) {
      for (let x = 0; x < nx; x += 1, i += 1) {
        if (!mask[i]) continue;
        counts.Axial[z] += 1;
        counts.Coronal[y] += 1;
        counts.Sagittal[x] += 1;
      }
    }
  }
  return counts;
}

export const countMarked = (mask) => mask.reduce((sum, value) => sum + value, 0);
