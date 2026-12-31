// Minimal .npy reader for binary reference masks.
const READ = {
  b1: ["getUint8", 1], u1: ["getUint8", 1], i1: ["getInt8", 1], u2: ["getUint16", 2], i2: ["getInt16", 2],
  u4: ["getUint32", 4], i4: ["getInt32", 4], i8: ["getBigInt64", 8], u8: ["getBigUint64", 8],
  f4: ["getFloat32", 4], f8: ["getFloat64", 8],
};

export function decodeMask(buffer, rows, cols) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 12 || bytes[0] !== 0x93 || String.fromCharCode(...bytes.subarray(1, 6)) !== "NUMPY") {
    throw new Error("The file is not a valid .npy array.");
  }
  const wide = bytes[6] > 1;
  const start = wide ? 12 : 10;
  const data = start + (wide ? view.getUint32(8, true) : view.getUint16(8, true));
  const header = new TextDecoder("latin1").decode(bytes.subarray(start, data));
  const type = /'descr':\s*'([<>|=])(\w\d)'/.exec(header);
  const shape = /'shape':\s*\(([^)]*)\)/.exec(header)?.[1].split(",").filter((part) => part.trim()).map(Number);
  if (!type || !READ[type[2]]) throw new Error("This mask data type is not supported.");
  if (shape?.length !== 2 || shape[0] !== rows || shape[1] !== cols) {
    throw new Error("Mask dimensions must match the CT pixel grid.");
  }
  const [getter, width] = READ[type[2]];
  if (data + rows * cols * width > buffer.byteLength) throw new Error("The mask file is incomplete.");
  const columnFirst = /'fortran_order':\s*True/.test(header);
  const mask = new Uint8Array(rows * cols);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const index = columnFirst ? x * rows + y : y * cols + x;
      const value = Number(view[getter](data + index * width, type[1] !== ">"));
      if (value !== 0 && value !== 1) throw new Error("Mask pixels must be 0 or 1.");
      mask[y * cols + x] = value;
    }
  }
  return mask;
}
