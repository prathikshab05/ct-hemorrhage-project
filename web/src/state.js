import { countMarked, countPerSlice } from "./lib/render.js";

// The open scan lives only in this tab's memory. Reloading the page clears it.
export const state = { scan: null };

let worker = null;
const pending = new Map();
let nextId = 0;

// Started on first use, so the landing page does not download the scan reader.
function start() {
  worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  worker.addEventListener("message", ({ data: { id, progress, result, error } }) => {
    const task = pending.get(id);
    if (!task) return;
    if (progress !== undefined) {
      task.onProgress?.(progress);
      return;
    }
    pending.delete(id);
    if (error) task.reject(new Error(error));
    else task.resolve(result);
  });
  worker.addEventListener("error", () => {
    for (const { reject } of pending.values()) reject(new Error("The scan reader stopped. Reload the page and try again."));
    pending.clear();
    worker = null;
  });
}

export function run(task, payload = {}, { transfer = [], onProgress } = {}) {
  if (!worker) start();
  return new Promise((resolve, reject) => {
    nextId += 1;
    pending.set(nextId, { resolve, reject, onProgress });
    worker.postMessage({ id: nextId, task, payload }, transfer);
  });
}

export async function openScan(file) {
  const name = file.name.toLowerCase();
  const isVolume = name.endsWith(".nii") || name.endsWith(".nii.gz");
  if (!isVolume && !name.endsWith(".dcm")) throw new Error("Choose a .nii, .nii.gz, or .dcm file.");
  if (file.size > 256 * 1024 ** 2) throw new Error("Each file must be at most 256 MiB.");
  const buffer = await file.arrayBuffer();
  const result = await run(isVolume ? "openVolume" : "openSlice", { buffer }, { transfer: [buffer] });
  // The open scan is only replaced once the new one has been read.
  state.scan = { kind: isVolume ? "volume" : "slice", name: file.name, view: {}, ...result };
}

// Runs the segmentation once per scan, even if the viewer is left and reopened meanwhile.
export function segment(scan) {
  scan.segmenting ??= run("segment", {}, {
    onProgress: (done) => {
      scan.progress = done;
      scan.onProgress?.(done);
    },
  }).then((mask) => {
    scan.prediction = mask;
    scan.predictionCount = countMarked(mask);
    scan.perSlice = countPerSlice(mask, scan.shape);
  }).finally(() => { scan.segmenting = null; });
  return scan.segmenting;
}

let warmed = false;
export function warmUp() {
  if (warmed) return;
  warmed = true;
  run("warm").catch(() => { warmed = false; });
}
