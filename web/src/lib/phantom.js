// A drawn head with made-up CT values, so the info pages can show real slicing and windowing without a patient scan.

const SHAPE = [150, 180, 120];
const SPACING = [1, 1, 1.2];
let made;

// Repeatable noise, so the picture looks the same on every visit.
const grain = (seed) => {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
};
const inside = (x, y, z, [cx, cy, cz], [rx, ry, rz]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 < 1;

export const BLEED = { center: [0.36, -0.08, 0.14], radii: [0.15, 0.22, 0.2] };

function tissue(x, y, z) {
  const r = Math.hypot(x / 0.94, y, z / 0.97);
  if (r > 1) return -1000;
  if (r > 0.95) return 20;
  if (r > 0.87) return 900;
  const turn = Math.atan2(y, x);
  const tilt = Math.asin(Math.max(-1, Math.min(1, z / r)));
  const fold = Math.sin(turn * 11 + 2.2 * Math.sin(tilt * 5)) * Math.cos(tilt * 7 + 1.5 * Math.sin(turn * 4));
  if (r > 0.845) return 8;
  if (Math.abs(x) < 0.012 && (z > 0.2 || Math.abs(y) > 0.5) && r > 0.4) return 12;
  if (fold > 0.72 && r > 0.72) return 8;
  const side = Math.abs(x);
  const bow = 0.07 + 0.16 * Math.max(0, -y) ** 1.4 + 0.1 * Math.max(0, y - 0.1);
  if (inside(side, y, z, [bow + 0.045, 0, 0.1], [0.065, 0.42, 0.12])) return 6;
  if (inside(x, y, z, BLEED.center, BLEED.radii)) return 66;
  if (inside(side, y, z, [0.27, 0.08, 0.02], [0.1, 0.24, 0.16])) return 38;
  return r > 0.73 - 0.05 * fold ? 38 : 28;
}

export function phantom() {
  if (made) return made;
  const [nx, ny, nz] = SHAPE;
  const values = new Int16Array(nx * ny * nz);
  for (let k = 0, i = 0; k < nz; k += 1) {
    for (let j = 0; j < ny; j += 1) {
      for (let h = 0; h < nx; h += 1, i += 1) {
        const value = tissue((h * 2 + 1) / nx - 1, (j * 2 + 1) / ny - 1, (k * 2 + 1) / nz - 1);
        values[i] = value > -1000 ? value + 5 * grain(i) : value;
      }
    }
  }
  made = { values, shape: SHAPE, spacing: SPACING };
  return made;
}

// Rough CT values. Real tissue varies and overlaps.
export const describe = (value) => {
  if (value < -500) return "air";
  if (value > 300) return "bone";
  if (value > 52) return "fresh blood";
  if (value > 18) return "brain or other soft tissue";
  return "fluid";
};
