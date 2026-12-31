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
  state.scan = null;
  if (file.size > 256 * 1024 ** 2) throw new Error("Each file must be at most 256 MiB.");
  const buffer = await file.arrayBuffer();
  const options = { transfer: [buffer] };
  const name = file.name.toLowerCase();
  if (name.endsWith(".nii") || name.endsWith(".nii.gz")) {
    const volume = await run("openVolume", { buffer }, options);
    state.scan = { kind: "volume", name: file.name, ...volume, prediction: null, reference: null, view: {} };
  } else if (name.endsWith(".dcm")) {
    const slice = await run("openSlice", { buffer }, options);
    state.scan = { kind: "slice", name: file.name, ...slice, scores: null, mask: null, view: {} };
  } else {
    throw new Error("Choose a .nii, .nii.gz, or .dcm file.");
  }
}
