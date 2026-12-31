import daikon from "daikon";

export function decodeDicom(buffer) {
  const bytes = new Uint8Array(buffer);
  if (String.fromCharCode(...bytes.subarray(128, 132)) !== "DICM") {
    throw new Error("The file is not a valid DICOM image.");
  }
  let image;
  try {
    image = daikon.Series.parseImage(new DataView(buffer));
  } catch {
    image = null;
  }
  if (!image) throw new Error("The file is not a valid DICOM image.");
  const first = (group, element) => image.getTag(group, element)?.value?.[0];
  if (String(first(0x0008, 0x0060) ?? "").trim() !== "CT") throw new Error("Choose a CT DICOM file.");
  if (!image.hasPixelData()) throw new Error("This DICOM file has no image in it.");
  if (image.getTag(0x0028, 0x3000)) throw new Error("This DICOM uses a lookup table that is not supported.");

  const [rows, cols, bits] = [image.getRows(), image.getCols(), image.getBitsAllocated()];
  if (Number(first(0x0028, 0x0002) ?? 1) !== 1 || image.getNumberOfFrames() > 1) {
    throw new Error("Choose a single grayscale CT slice.");
  }
  if (bits !== 8 && bits !== 16) throw new Error("This DICOM pixel type is not supported.");

  let raw;
  try {
    raw = image.getRawData();
  } catch {
    throw new Error("This DICOM compression format could not be read.");
  }
  const count = rows * cols;
  if (!raw || raw.byteLength < (count * bits) / 8) throw new Error("The DICOM image data is incomplete.");

  // daikon inverts MONOCHROME1 in getInterpretedData, so convert stored values here instead.
  const view = new DataView(raw);
  const signed = Number(first(0x0028, 0x0103) ?? 0) === 1;
  const read = `get${signed ? "Int" : "Uint"}${bits}`;
  const slope = first(0x0028, 0x1053);
  const intercept = first(0x0028, 0x1052);
  const scaled = slope !== undefined && intercept !== undefined;
  const values = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const stored = view[read]((i * bits) / 8, image.littleEndian);
    values[i] = scaled ? stored * Number(slope) + Number(intercept) : stored;
    if (!Number.isFinite(values[i])) throw new Error("The slice contains invalid pixel values.");
  }
  const inverted = String(first(0x0028, 0x0004) ?? "").trim() === "MONOCHROME1";
  return { values, rows, cols, inverted };
}
