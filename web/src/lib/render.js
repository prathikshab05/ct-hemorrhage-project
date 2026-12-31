// Slice extraction and drawing. Matches volume_section and render_slice in src/viewer_app.py.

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

function blur(mask, rows, cols, sigma = 5) {
  const radius = 3 * sigma;
  const kernel = Array.from({ length: 2 * radius + 1 }, (_, i) => Math.exp(-((i - radius) ** 2) / (2 * sigma ** 2)));
  const total = kernel.reduce((sum, value) => sum + value, 0);
  const pass = (source, across) => {
    const output = new Float32Array(source.length);
    const [limit, step] = across ? [cols, 1] : [rows, cols];
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const at = across ? x : y;
        const base = y * cols + x - at * step;
        let sum = 0;
        for (let k = -radius; k <= radius; k += 1) {
          sum += source[base + Math.min(limit - 1, Math.max(0, at + k)) * step] * kernel[k + radius];
        }
        output[y * cols + x] = sum / total;
      }
    }
    return output;
  };
  return pass(pass(mask, true), false);
}

export function paint(canvas, { values, rows, cols }, { center, width, inverted, mask, opacity = 0.65, warm = false, ratio }) {
  canvas.width = cols;
  canvas.height = rows;
  canvas.style.aspectRatio = String(ratio ?? cols / rows);
  const context = canvas.getContext("2d");
  const image = context.createImageData(cols, rows);
  const lower = center - width / 2;
  const marked = Boolean(mask && opacity > 0 && mask.includes(1));
  const halo = marked ? blur(mask, rows, cols) : null;
  const tint = warm ? [1, 0.31, 0.12] : [0, 0.85, 1];
  const outline = warm ? [1, 0.83, 0.58] : [0.65, 0.98, 1];
  const isEdge = (y, x) => {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const [r, c] = [y + dy, x + dx];
        if (r >= 0 && c >= 0 && r < rows && c < cols && !mask[r * cols + c]) return true;
      }
    }
    return false;
  };
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const i = y * cols + x;
      let gray = Math.min(1, Math.max(0, (values[i] - lower) / width));
      if (inverted) gray = 1 - gray;
      const edge = marked && mask[i] && isEdge(y, x);
      for (let c = 0; c < 3; c += 1) {
        let value = gray;
        if (marked) {
          value += halo[i] * opacity * 0.45 * tint[c];
          if (mask[i]) value = value * (1 - opacity) + tint[c] * opacity;
          if (edge) value = value * (1 - opacity) + outline[c] * opacity;
        }
        image.data[i * 4 + c] = Math.trunc(Math.min(1, value) * 255);
      }
      image.data[i * 4 + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  if (marked && warm) drawGuide(context, mask, rows, cols, opacity);
}

// Crosshair on the marked pixel nearest the middle of the mask.
function drawGuide(context, mask, rows, cols, opacity) {
  const points = [];
  mask.forEach((value, i) => { if (value) points.push([Math.floor(i / cols), i % cols]); });
  const mean = [0, 1].map((k) => points.reduce((sum, point) => sum + point[k], 0) / points.length);
  const distance = (point) => (point[0] - mean[0]) ** 2 + (point[1] - mean[1]) ** 2;
  const [y, x] = points.reduce((best, point) => (distance(point) < distance(best) ? point : best));
  const radius = Math.max(7, Math.round(Math.min(rows, cols) * 0.047));
  context.strokeStyle = `rgba(255,158,116,${0.9 * opacity})`;
  context.lineWidth = 2;
  context.beginPath();
  context.arc(x + 0.5, y + 0.5, radius, 0, 2 * Math.PI);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    context.moveTo(x + 0.5 + dx * (radius - 3), y + 0.5 + dy * (radius - 3));
    context.lineTo(x + 0.5 + dx * (radius + 8), y + 0.5 + dy * (radius + 8));
  }
  context.stroke();
}

export const countMarked = (mask) => mask.reduce((sum, value) => sum + value, 0);
