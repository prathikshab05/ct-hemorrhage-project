// Reads scans and runs both models off the main thread. Nothing leaves the browser.
import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";

import { decodeDicom } from "./lib/dicom.js";
import { predictMask, prepareSlices, scoreSlice } from "./lib/inference.js";
import { decodeNifti } from "./lib/nifti.js";

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, self.location.origin).href };

const loading = {};
let prepared = null;

const once = (key, load) => {
  loading[key] ??= load().catch((error) => {
    delete loading[key];
    throw error;
  });
  return loading[key];
};

const fetched = async (name) => {
  const response = await fetch(`/models/${name}`);
  if (!response.ok) throw new Error("The model could not be downloaded. Check your connection and try again.");
  return response;
};
const settings = () => once("settings", async () => (await fetched("models.json")).json());
const session = (name) => once(name, async () => (
  ort.InferenceSession.create(new Uint8Array(await (await fetched(`${name}.onnx`)).arrayBuffer()))
));

const tasks = {
  async openVolume({ buffer }) {
    const volume = await decodeNifti(buffer);
    prepared = prepareSlices(volume);
    return [volume, [volume.values.buffer]];
  },
  async openReference({ buffer }) {
    const volume = await decodeNifti(buffer);
    const mask = Uint8Array.from(volume.values, (value) => (value > 0 ? 1 : 0));
    return [{ mask, shape: volume.shape, affine: volume.affine }, [mask.buffer]];
  },
  // Downloads the model ahead of time, so the first scan does not wait for it.
  async warm() {
    await Promise.all([settings(), session("segmenter")]);
    return [null, []];
  },
  async segment(_, onProgress) {
    const slices = prepared;
    const { threshold } = await settings();
    const mask = await predictMask(ort, await session("segmenter"), slices, threshold, onProgress);
    return [mask, [mask.buffer]];
  },
  async openSlice({ buffer }) {
    return [decodeDicom(buffer), []];
  },
  async classify({ slice }) {
    const { labels } = await settings();
    return [await scoreSlice(ort, await session("classifier"), slice, labels), []];
  },
};

self.addEventListener("message", async ({ data: { id, task, payload } }) => {
  try {
    const [result, transfer] = await tasks[task](payload, (progress) => self.postMessage({ id, progress }));
    self.postMessage({ id, result }, transfer);
  } catch (error) {
    const message = error instanceof RangeError ? "This scan is too large for the browser's memory." : error.message;
    self.postMessage({ id, error: message });
  }
});
