import { decodeMask } from "../lib/npy.js";
import { countMarked, paint, planeInfo, section } from "../lib/render.js";
import { run, state } from "../state.js";
import { escape, metric, number, onSlide, rail, scoreList, segments, slider } from "../ui.js";

const PRESETS = { Brain: [40, 80], Subdural: [50, 150], Bone: [500, 2000], Custom: [40, 80] };

const layout = (stage, controls) => `
  ${rail()}
  <h1>Scan viewer</h1>
  <p class="note">Research use only. Not for diagnostic purposes.</p>
  <div class="viewer">
    <section class="card stage" aria-label="Scan">${stage}</section>
    <section class="card controls"><h2>Viewer controls</h2>${controls}</section>
  </div>`;

const windowControls = (view) => `
  ${segments("window", "Window preset", Object.keys(PRESETS), view.preset)}
  <p class="note window-note"></p>
  <div class="window-custom">
    ${slider("level", "Window level (HU)", { min: -200, max: 1000, value: view.custom[0] })}
    ${slider("width", "Window width (HU)", { min: 1, max: 3000, value: view.custom[1] })}
  </div>`;

const overlayControls = (label, view) => `
  <label class="toggle"><input type="checkbox" id="overlay"${view.overlay ? " checked" : ""}> ${label}</label>
  ${slider("opacity", "Overlay opacity", { min: 0, max: 100, value: view.opacity, unit: "%" })}`;

function bindWindow(root, view, draw) {
  const update = () => {
    const [center, width] = view.preset === "Custom" ? view.custom : PRESETS[view.preset];
    Object.assign(view, { center, width });
    root.querySelector(".window-custom").hidden = view.preset !== "Custom";
    root.querySelector(".window-note").textContent = `Width ${width} HU · Level ${center} HU`;
  };
  root.querySelectorAll("[name=window]").forEach((input) => input.addEventListener("change", () => {
    view.preset = input.value;
    update();
    draw();
  }));
  onSlide(root, "level", (value) => { view.custom[0] = value; update(); draw(); });
  onSlide(root, "width", (value) => { view.custom[1] = value; update(); draw(); });
  update();
}

function bindOverlay(root, view, draw) {
  const opacity = root.querySelector("#opacity");
  root.querySelector("#overlay").addEventListener("change", (event) => {
    view.overlay = event.target.checked;
    opacity.disabled = !view.overlay;
    draw();
  });
  opacity.disabled = !view.overlay;
  onSlide(root, "opacity", (value) => { view.opacity = value; draw(); });
}

const defaults = { preset: "Brain", custom: [40, 80], overlay: true, opacity: 65 };

export function viewer(root) {
  const { scan } = state;
  scan.view = { ...structuredClone(defaults), plane: "Axial", index: {}, ...scan.view };
  if (scan.kind === "volume") volumeViewer(root, scan);
  else sliceViewer(root, scan);
}

function volumeViewer(root, scan) {
  const { view } = scan;
  root.innerHTML = layout(`
    <p class="note stage-title"></p>
    <canvas role="img"></canvas>
    <div class="stepper">
      <button type="button" class="button" data-step="-1">Previous</button>
      <div class="step-slider"></div>
      <button type="button" class="button" data-step="1">Next</button>
    </div>
    <p class="note stage-note" role="status"></p>`, `
    <p class="file-name">${escape(scan.name)}</p>
    ${segments("plane", "View plane", ["Axial", "Coronal", "Sagittal"], view.plane)}
    ${windowControls(view)}
    <button type="button" class="button primary" id="segment">Generate experimental overlay</button>
    <p class="status" role="status"></p>
    <div class="prediction"></div>`);
  const canvas = root.querySelector("canvas");
  const button = root.querySelector("#segment");
  const status = root.querySelector(".status");
  let setSlider;

  const draw = () => {
    const { count, ratio } = planeInfo(view.plane, scan);
    const index = view.index[view.plane];
    const cut = section(scan.values, scan.shape, view.plane, index);
    const marks = scan.prediction && section(scan.prediction, scan.shape, view.plane, index).values;
    const shown = marks && view.overlay;
    paint(canvas, cut, { ...view, opacity: view.opacity / 100, mask: shown ? marks : null, ratio });
    canvas.setAttribute("aria-label", `${view.plane} slice ${index + 1} of ${count}`);
    root.querySelector("[data-step='-1']").disabled = index === 0;
    root.querySelector("[data-step='1']").disabled = index === count - 1;
    root.querySelector(".stage-note").textContent = shown ? "Cyan shows the model output." : "";
    if (marks) {
      root.querySelector(".prediction-metrics").innerHTML = metric("Model-marked pixels · selected slice", number(countMarked(marks)))
        + metric("Model-marked voxels · full volume", number(scan.predictionCount));
    }
  };
  const move = (index) => {
    const { count } = planeInfo(view.plane, scan);
    view.index[view.plane] = Math.min(count - 1, Math.max(0, index));
    setSlider(view.index[view.plane] + 1);
    draw();
  };
  const choosePlane = () => {
    const { count } = planeInfo(view.plane, scan);
    view.index[view.plane] ??= Math.floor(count / 2);
    root.querySelector(".stage-title").textContent = `${view.plane} view · ${count} slices`;
    root.querySelector(".step-slider").innerHTML = slider("slice", `${view.plane} slice`, { min: 1, max: count, value: view.index[view.plane] + 1 });
    setSlider = onSlide(root, "slice", (value) => { view.index[view.plane] = value - 1; draw(); });
    draw();
  };
  const showPrediction = () => {
    if (!scan.prediction) return;
    root.querySelector(".prediction").innerHTML = `<div class="prediction-metrics"></div>${overlayControls("Model overlay", view)}
      ${scan.predictionCount ? "" : '<p class="note">The model produced an empty mask.</p>'}`;
    bindOverlay(root, view, draw);
  };

  root.querySelectorAll("[name=plane]").forEach((input) => input.addEventListener("change", () => {
    view.plane = input.value;
    choosePlane();
  }));
  root.querySelectorAll("[data-step]").forEach((step) => step.addEventListener("click", () => {
    move(view.index[view.plane] + Number(step.dataset.step));
  }));
  canvas.addEventListener("wheel", (event) => {
    if (event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    move(view.index[view.plane] + Math.sign(event.deltaY));
  }, { passive: false });
  button.addEventListener("click", async () => {
    button.disabled = true;
    status.className = "status";
    status.textContent = "Loading the model…";
    try {
      const mask = await run("segment", {}, {
        onProgress: (done) => { status.textContent = `Running segmentation on axial slices · ${Math.round(done * 100)}%`; },
      });
      scan.prediction = mask;
      scan.predictionCount = countMarked(mask);
      status.textContent = "";
      showPrediction();
      draw();
    } catch (error) {
      status.className = "status error";
      status.textContent = `Unable to generate an overlay. ${error.message}`;
    }
    button.disabled = false;
  });
  bindWindow(root, view, draw);
  showPrediction();
  choosePlane();
}

function sliceViewer(root, scan) {
  const { view } = scan;
  root.innerHTML = layout(`
    <p class="note">Single DICOM slice · ${escape(scan.name)}</p>
    <canvas role="img" aria-label="CT slice"></canvas>
    <button type="button" class="button" id="export">Export slice PNG</button>
    <p class="note stage-note" role="status"></p>`, `
    ${windowControls(view)}
    <details><summary>Add a reference mask</summary>
      <label class="field-file">Aligned binary mask (.npy)<input type="file" id="mask" accept=".npy"></label>
      <p class="status mask-status" role="status"></p>
    </details>
    <div class="mask-controls"></div>
    <hr>
    <h2>Research classifier</h2>
    <p class="note">Uncalibrated scores for this slice.</p>
    <div class="scores" role="status"></div>`);
  const canvas = root.querySelector("canvas");
  const scores = root.querySelector(".scores");
  const draw = () => {
    const shown = scan.mask && view.overlay;
    paint(canvas, scan, { ...view, inverted: scan.inverted, opacity: view.opacity / 100, mask: shown ? scan.mask : null });
    root.querySelector(".stage-note").textContent = shown
      ? `Cyan shows the supplied mask · ${number(countMarked(scan.mask))} marked pixels.` : "";
  };
  const showMask = () => {
    root.querySelector(".mask-controls").innerHTML = scan.mask ? overlayControls("Reference mask", view) : "";
    if (scan.mask) bindOverlay(root, view, draw);
    draw();
  };
  root.querySelector("#mask").addEventListener("change", async (event) => {
    const status = root.querySelector(".mask-status");
    scan.mask = null;
    status.textContent = "";
    try {
      if (event.target.files[0]) scan.mask = decodeMask(await event.target.files[0].arrayBuffer(), scan.rows, scan.cols);
    } catch (error) {
      status.className = "status mask-status error";
      status.textContent = `Overlay unavailable. ${error.message}`;
    }
    showMask();
  });
  root.querySelector("#export").addEventListener("click", () => canvas.toBlob((blob) => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "ct-slice.png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }));

  const classify = async () => {
    scores.innerHTML = '<p class="note">Running the research classifier…</p>';
    try {
      const { values, rows, cols } = scan;
      scan.scores = await run("classify", { slice: { values, rows, cols } });
      scores.innerHTML = scoreList(scan.scores);
    } catch (error) {
      scores.innerHTML = `<p class="status error">Classifier unavailable. ${escape(error.message)}</p>
        <button type="button" class="button">Retry research classifier</button>`;
      scores.querySelector("button").addEventListener("click", classify);
    }
  };
  bindWindow(root, view, draw);
  showMask();
  if (scan.scores) scores.innerHTML = scoreList(scan.scores);
  else classify();
}
