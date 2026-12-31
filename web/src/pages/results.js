import { sameGrid } from "../lib/nifti.js";
import { countMarked, paint, planeInfo, section } from "../lib/render.js";
import { run, state } from "../state.js";
import { benchmarks, escape, metric, number, onSlide, rail, scoreList, slider } from "../ui.js";

export function results(root) {
  const { scan } = state;
  root.innerHTML = `
    ${rail()}
    <p class="links"><a href="/viewer">← Back to scan viewer</a><a href="/anatomy">Explore anatomy →</a></p>
    <h1>Model results</h1>
    <p class="note">Results for the current upload · Research use only. Not for diagnostic purposes.</p>
    <h2>Current upload</h2>
    <p class="file-name">${escape(scan.name)}</p>
    <div class="current"></div>
    ${benchmarks()}`;
  const current = root.querySelector(".current");
  if (scan.kind === "volume") compare(current, scan);
  else {
    current.innerHTML = scan.scores ? `<section class="card score-card">${scoreList(scan.scores)}</section>`
      : '<p class="info">Open the <a href="/viewer">Scan Viewer</a> to run the classifier for this slice.</p>';
  }
}

function compare(root, scan) {
  const { count, ratio } = planeInfo("Axial", scan);
  const { view } = scan;
  view.resultIndex ??= Math.floor(count / 2);
  view.resultOpacity ??= 65;
  root.innerHTML = `
    <label class="field-file">Optional aligned NIfTI reference mask<input type="file" id="reference" accept=".nii,.gz,.nii.gz"></label>
    <p class="status" role="status"></p>
    <div class="comparison">
      <section class="card original"><h3>Original CT</h3><div></div></section>
      <section class="card reference"><h3>Reference annotation · cyan</h3><div></div></section>
      <section class="card predicted"><h3>Model prediction · orange</h3><div></div></section>
    </div>
    <div class="comparison-controls">
      ${slider("result-slice", "Axial slice", { min: 1, max: count, value: view.resultIndex + 1 })}
      ${slider("result-opacity", "Overlay opacity", { min: 0, max: 100, value: view.resultOpacity, unit: "%" })}
    </div>
    <div class="metrics"></div>`;
  const status = root.querySelector(".status");
  const layers = [
    ["original", () => null, ""],
    ["reference", () => scan.reference, "Supply an aligned reference mask."],
    ["predicted", () => scan.prediction, 'Generate an overlay in the <a href="/viewer">Scan Viewer</a>.'],
  ];

  const draw = () => {
    const cut = section(scan.values, scan.shape, "Axial", view.resultIndex);
    for (const [name, data, placeholder] of layers) {
      const box = root.querySelector(`.${name} > div`);
      const mask = data() && section(data(), scan.shape, "Axial", view.resultIndex).values;
      if (name !== "original" && !mask) {
        box.innerHTML = `<p class="info">${placeholder}</p>`;
        continue;
      }
      if (!box.querySelector("canvas")) box.innerHTML = '<canvas role="img"></canvas><p class="note"></p>';
      const canvas = box.querySelector("canvas");
      paint(canvas, cut, { center: 40, width: 120, mask, opacity: view.resultOpacity / 100, warm: name === "predicted", ratio });
      canvas.setAttribute("aria-label", `${name} axial slice ${view.resultIndex + 1} of ${count}`);
      box.querySelector("p").textContent = mask ? `${number(countMarked(mask))} marked pixels on this slice`
        : `Unmasked input · Slice ${view.resultIndex + 1} / ${count}`;
    }
  };
  const summarize = () => {
    if (!scan.prediction) return;
    let match = '<p class="note">Add an aligned reference mask to calculate Dice for this upload.</p>';
    if (scan.reference) {
      let shared = 0;
      for (let i = 0; i < scan.prediction.length; i += 1) shared += scan.prediction[i] & scan.reference[i];
      const total = countMarked(scan.reference) + scan.predictionCount;
      match = metric("Dice · current volume", total ? ((2 * shared) / total).toFixed(3) : "Undefined");
    }
    root.querySelector(".metrics").innerHTML = metric("Model-marked voxels · full volume", number(scan.predictionCount)) + match;
  };

  const setSlice = onSlide(root, "result-slice", (value) => { view.resultIndex = value - 1; draw(); });
  onSlide(root, "result-opacity", (value) => { view.resultOpacity = value; draw(); });
  root.querySelector("#reference").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    scan.reference = null;
    status.className = "status";
    status.textContent = "Opening the reference mask…";
    try {
      const buffer = await file.arrayBuffer();
      const reference = await run("openReference", { buffer }, { transfer: [buffer] });
      sameGrid(scan, reference);
      scan.reference = reference.mask;
      status.textContent = "";
      const [nx, ny] = scan.shape;
      const totals = Array.from({ length: count }, (_, z) => countMarked(reference.mask.subarray(z * nx * ny, (z + 1) * nx * ny)));
      const largest = Math.max(...totals);
      if (largest) view.resultIndex = totals.indexOf(largest);
      setSlice(view.resultIndex + 1);
    } catch (error) {
      status.className = "status error";
      status.textContent = `Unable to open the reference mask. ${error.message}`;
    }
    draw();
    summarize();
  });
  draw();
  summarize();
}
