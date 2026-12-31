import { sameGrid } from "../lib/nifti.js";
import { countMarked, countPerSlice, paint, planeInfo, section } from "../lib/render.js";
import { run, segment, state } from "../state.js";
import { benchmarks, BLUE, number, onSlide, SALMON, scoreList, slider } from "../ui.js";

export function results(root) {
  const { scan } = state;
  root.innerHTML = `
    <div class="results wrap">
      <h1>${scan.kind === "volume" ? "Compare with a reference" : "Classifier scores"}</h1>
      <div class="current"></div>
      <section class="split past">
        <header><h2>How it did on test scans</h2>
          <p class="lead">Mean Dice, where 1 is a perfect overlap. These scans all had a bleed.</p></header>
        ${benchmarks()}
      </section>
      <p class="note">Research use only. Not for diagnostic purposes.</p>
    </div>`;
  const current = root.querySelector(".current");
  if (scan.kind === "volume") compare(current, scan);
  else if (scan.scores) current.innerHTML = `<div class="score-card">${scoreList(scan.scores)}<p class="note">Uncalibrated scores for this slice.</p></div>`;
  else current.innerHTML = '<p>Open the <a href="/viewer">viewer</a> to score this slice.</p>';
}

function compare(root, scan) {
  const { count, ratio } = planeInfo("Axial", scan);
  const { view } = scan;
  view.resultIndex ??= view.index?.Axial ?? Math.floor(count / 2);
  view.resultOpacity ??= 65;
  root.innerHTML = `
    <div class="compare-top">
      <label class="mask-file"><span class="label">Add a reference mask on the same grid (.nii or .nii.gz)</span><input type="file" id="reference" accept=".nii,.gz,.nii.gz"></label>
      <div class="outcome" role="status"></div>
    </div>
    <p class="problem" role="status"></p>
    <div class="comparison">
      ${["Original", "Reference", "Model"].map((name) => `<section class="${name.toLowerCase()}"><h2>${name}</h2><div class="slot"></div></section>`).join("")}
    </div>
    <div class="comparison-controls">
      ${slider("result-slice", "Axial slice", { min: 1, max: count, value: view.resultIndex + 1 })}
      ${slider("result-opacity", "Opacity", { min: 0, max: 100, value: view.resultOpacity, unit: "%" })}
    </div>`;
  const problem = root.querySelector(".problem");
  const panels = [
    ["original", () => null, null, ""],
    ["reference", () => scan.reference, BLUE, "Add a reference mask to see it here."],
    ["model", () => scan.prediction, SALMON, scan.segmenting ? "The model is still running." : 'Open the <a href="/viewer">viewer</a> to run the model.'],
  ];

  const draw = () => {
    const cut = section(scan.values, scan.shape, "Axial", view.resultIndex);
    for (const [name, data, color, empty] of panels) {
      const slot = root.querySelector(`.${name} .slot`);
      const mask = data() && section(data(), scan.shape, "Axial", view.resultIndex).values;
      if (color && !mask) {
        slot.innerHTML = `<p class="empty" style="aspect-ratio:${ratio}">${empty}</p>`;
        continue;
      }
      if (!slot.querySelector("canvas")) slot.innerHTML = '<canvas role="img"></canvas><p class="note"></p>';
      const canvas = slot.querySelector("canvas");
      paint(canvas, cut, { center: 40, width: 80, ratio, opacity: view.resultOpacity / 100, layers: mask ? [{ mask, color }] : [] });
      canvas.setAttribute("aria-label", `${name} axial slice ${view.resultIndex + 1} of ${count}`);
      slot.querySelector("p").textContent = mask ? `${number(countMarked(mask))} marked pixels` : `Slice ${view.resultIndex + 1} of ${count}`;
    }
  };
  const summarize = () => {
    if (!scan.prediction || !scan.reference) {
      root.querySelector(".outcome").innerHTML = "";
      return;
    }
    let shared = 0;
    for (let i = 0; i < scan.prediction.length; i += 1) shared += scan.prediction[i] & scan.reference[i];
    const total = countMarked(scan.reference) + scan.predictionCount;
    root.querySelector(".outcome").innerHTML = `<p class="label">Dice for this scan</p><p class="figure">${total ? ((2 * shared) / total).toFixed(3) : "Undefined"}</p>`;
  };

  const setSlice = onSlide(root, "result-slice", (value) => { view.resultIndex = value - 1; draw(); });
  onSlide(root, "result-opacity", (value) => { view.resultOpacity = value; draw(); });
  root.querySelector("#reference").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    scan.reference = null;
    problem.textContent = "";
    try {
      const buffer = await file.arrayBuffer();
      const reference = await run("openReference", { buffer }, { transfer: [buffer] });
      sameGrid(scan, reference);
      scan.reference = reference.mask;
      const totals = countPerSlice(reference.mask, scan.shape).Axial;
      const largest = Math.max(...totals);
      if (largest) view.resultIndex = totals.indexOf(largest);
      setSlice(view.resultIndex + 1);
    } catch (error) {
      problem.textContent = `Unable to open the reference mask. ${error.message}`;
    }
    draw();
    summarize();
  });
  draw();
  summarize();
  if (scan.segmenting) segment(scan).then(() => { if (root.isConnected) { draw(); summarize(); } }, () => {});
}
