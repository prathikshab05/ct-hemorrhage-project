// Checks that the browser code gives the same results as the Python code on the same scans.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import * as ort from "onnxruntime-web/wasm";

import { decodeDicom } from "../src/lib/dicom.js";
import { predictMask, prepareSlices, scoreSlice } from "../src/lib/inference.js";
import { decodeNifti, sameGrid } from "../src/lib/nifti.js";
import { decodeMask } from "../src/lib/npy.js";
import { countMarked, section } from "../src/lib/render.js";

ort.env.wasm.numThreads = 1;
const read = async (path) => {
  const file = await readFile(new URL(path, import.meta.url));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
};
const json = async (path) => JSON.parse(Buffer.from(await read(path)).toString());
const session = async (name) => ort.InferenceSession.create(new Uint8Array(await read(`../public/models/${name}.onnx`)));
const near = (actual, expected, tolerance, label) => (
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} is not ${expected}`)
);

const expected = await json("fixtures/expected.json");
const settings = await json("../public/models/models.json");

for (const [name, want] of Object.entries(expected.volumes)) {
  test(`NIfTI volume "${name}" matches nibabel and PyTorch`, async () => {
    const volume = await decodeNifti(await read(`fixtures/${name}.nii.gz`));
    assert.deepEqual(volume.shape, want.shape);
    volume.affine.flat().forEach((value, i) => near(value, want.affine.flat()[i], 1e-3, "affine"));
    volume.spacing.forEach((value, i) => near(value, want.spacing[i], 1e-4, "spacing"));
    const [nx, ny] = volume.shape;
    for (const [x, y, z, value] of want.probes) near(volume.values[x + nx * (y + ny * z)], value, 1e-3, "voxel");
    for (const [plane, view] of Object.entries(want.sections)) {
      const axis = { Axial: 2, Coronal: 1, Sagittal: 0 }[plane];
      const cut = section(volume.values, volume.shape, plane, Math.floor(volume.shape[axis] / 3));
      assert.deepEqual([cut.rows, cut.cols], view.shape);
      view.corner.forEach((row, r) => row.forEach((value, c) => near(cut.values[r * cut.cols + c], value, 1e-3, plane)));
      near(cut.values.reduce((sum, value) => sum + value, 0), view.sum, 1, plane);
    }

    const mask = await predictMask(ort, await session("segmenter"), prepareSlices(volume), settings.threshold);
    const packed = gunzipSync(Buffer.from(await read(`fixtures/${name}.mask.gz`)));
    let different = 0;
    mask.forEach((value, i) => { if (value !== ((packed[i >> 3] >> (7 - (i & 7))) & 1)) different += 1; });
    assert.ok(want.marked > 0, "the fixture should contain a predicted region");
    // Only voxels sitting exactly on the cutoff may differ through float rounding.
    assert.ok(different <= 2, `${different} of ${mask.length} voxels differ from Python`);
    near(countMarked(mask), want.marked, 2, "marked voxels");
  });
}

for (const [name, want] of Object.entries(expected.slices)) {
  test(`DICOM slice "${name}" matches pydicom and PyTorch`, async () => {
    const slice = decodeDicom(await read(`fixtures/${name}.dcm`));
    assert.equal(slice.inverted, name === "rle");
    const scores = await scoreSlice(ort, await session("classifier"), slice, settings.labels);
    for (const [label, value] of Object.entries(want)) near(scores[label], value, 1e-4, label);
  });
}

test("unreadable files give a clear error", async () => {
  await assert.rejects(decodeNifti(new ArrayBuffer(10)), /valid NIfTI/);
  await assert.rejects(decodeNifti(Uint8Array.from([31, 139, 1, 2, 3]).buffer), /damaged/);
  assert.throws(() => decodeDicom(new ArrayBuffer(400)), /valid DICOM/);
  assert.throws(() => decodeMask(new ArrayBuffer(40), 2, 2), /valid .npy/);
});

test("a reference on another grid is rejected", async () => {
  const [a, b] = await Promise.all(["tilted", "permuted"].map(async (n) => decodeNifti(await read(`fixtures/${n}.nii.gz`))));
  assert.doesNotThrow(() => sameGrid(a, a));
  assert.throws(() => sameGrid(a, b), /share the same/);
});

test(".npy masks are read in either memory order", () => {
  const build = (order, data) => {
    const header = `{'descr': '|b1', 'fortran_order': ${order}, 'shape': (2, 3), }\n`;
    const length = Buffer.from([header.length, 0]);
    return Uint8Array.from(Buffer.concat([Buffer.from([0x93]), Buffer.from("NUMPY\x01\x00"), length, Buffer.from(header), Buffer.from(data)])).buffer;
  };
  assert.deepEqual([...decodeMask(build("False", [1, 0, 0, 0, 1, 1]), 2, 3)], [1, 0, 0, 0, 1, 1]);
  assert.deepEqual([...decodeMask(build("True", [1, 0, 0, 1, 0, 1]), 2, 3)], [1, 0, 0, 0, 1, 1]);
  assert.throws(() => decodeMask(build("False", [1, 0, 0, 0, 1, 1]), 3, 2), /dimensions/);
  assert.throws(() => decodeMask(build("False", [2, 0, 0, 0, 1, 1]), 2, 3), /0 or 1/);
});
