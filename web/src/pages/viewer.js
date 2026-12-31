import { decodeMask } from "../lib/npy.js";
import { countMarked, paint, planeInfo, section } from "../lib/render.js";
import { run, segment, state } from "../state.js";
import { BLUE, escape, number, onSlide, SALMON, scoreList, segments, slider, toggle } from "../ui.js";

const PRESETS = { Brain: [40, 80], Subdural: [50, 150], Bone: [500, 2000], Custom: [40, 80] };
const MAX_BARS = 90;
const DISCLAIMER = '<p class="warn">Research use only. Not for diagnostic purposes. The model misses some bleeds and can mark areas that aren’t bleeding.</p>';

const windowControls = (view) => `
  <div>
    ${segments("window", "Window", Object.keys(PRESETS), view.preset)}
    <p class="note window-note"></p>
    <div class="window-custom">
      ${slider("level", "Level (HU)", { min: -200, max: 1000, value: view.custom[0] })}
      ${slider("width", "Width (HU)", { min: 1, max: 3000, value: view.custom[1] })}
    </div>
  </div>`;

function bindWindow(root, view, draw) {
  const update = () => {
    const [center, width] = view.preset === "Custom" ? view.custom : PRESETS[view.preset];
    Object.assign(view, { center, width });
    root.querySelector(".window-custom").hidden = view.preset !== "Custom";
    root.querySelector(".window-note").textContent = `Width ${width} HU, level ${center} HU`;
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

// Redraws at most once per frame while a slider moves.
function perFrame(draw) {
  let waiting = false;
  return () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => {
      waiting = false;
      draw();
    });
  };
}

export function viewer(root) {
  const { scan } = state;
  scan.view = {
    preset: "Brain", custom: [40, 80], opacity: 65, showModel: true, showReference: true, plane: "Axial", index: {}, ...scan.view,
  };
  if (scan.kind === "volume") volumeViewer(root, scan);
  else sliceViewer(root, scan);
}

function volumeViewer(root, scan) {
  const { view } = scan;
  root.innerHTML = `
    <div class="viewer">
      <section class="stage" aria-label="Scan">
        <p class="where"><b></b> <span></span></p>
        <div class="pic"><canvas role="img"></canvas></div>
        <div class="scrub">
          <div class="strip" aria-hidden="true"></div>
          <input type="range" id="slice" min="1">
        </div>
        <p class="caption"><span class="strip-note"></span><span class="keys">Scroll or use the arrow keys</span></p>
      </section>
      <aside class="side" aria-label="Viewer controls">
        ${segments("plane", "View", ["Axial", "Coronal", "Sagittal"], view.plane)}
        ${windowControls(view)}
        <div><p class="label">Overlays</p><div class="overlays"></div>
          ${slider("opacity", "Opacity", { min: 0, max: 100, value: view.opacity, unit: "%" })}</div>
        <div class="model" role="status"></div>
        <a class="button light" href="/results">Compare with a reference</a>
        ${DISCLAIMER}
      </aside>
    </div>`;
  const canvas = root.querySelector("canvas");
  const strip = root.querySelector(".strip");
  const range = root.querySelector("#slice");
  const model = root.querySelector(".model");
  const info = () => planeInfo(view.plane, scan);

  const draw = perFrame(() => {
    const { count, ratio } = info();
    const index = view.index[view.plane];
    const cut = (data) => section(data, scan.shape, view.plane, index);
    const layers = [];
    if (scan.prediction && view.showModel) layers.push({ mask: cut(scan.prediction).values, color: SALMON });
    if (scan.reference && view.showReference) layers.push({ mask: cut(scan.reference).values, color: BLUE, filled: false });
    paint(canvas, cut(scan.values), { ...view, opacity: view.opacity / 100, layers, ratio });
    canvas.setAttribute("aria-label", `${view.plane} slice ${index + 1} of ${count}`);
    root.querySelector(".where b").textContent = view.plane;
    root.querySelector(".where span").textContent = `slice ${index + 1} of ${count}`;
    const here = root.querySelector(".here");
    if (here) here.textContent = `${number(scan.perSlice[view.plane][index])} pixels on this slice`;
    strip.querySelector(".now")?.classList.remove("now");
    strip.children[Math.floor((index * strip.children.length) / count)]?.classList.add("now");
  });

  const setSlider = onSlide(root, "slice", (value) => {
    view.index[view.plane] = value - 1;
    view.touched = true;
    draw();
  });
  const moveTo = (index) => {
    view.index[view.plane] = Math.min(info().count - 1, Math.max(0, index));
    view.touched = true;
    setSlider(view.index[view.plane] + 1);
    draw();
  };

  // One bar per slice. Tall stacks are grouped so the bars stay readable.
  const drawStrip = () => {
    const { count } = info();
    const totals = scan.perSlice?.[view.plane];
    const bars = Math.min(count, MAX_BARS);
    const heights = new Array(bars).fill(0);
    totals?.forEach((total, i) => {
      const bar = Math.floor((i * bars) / count);
      heights[bar] = Math.max(heights[bar], total);
    });
    const peak = Math.max(1, ...heights);
    strip.innerHTML = heights.map((total) => `<i${total ? ` class="marked" style="--height:${total / peak}"` : ""}></i>`).join("");
    root.querySelector(".strip-note").textContent = scan.predictionCount ? "Taller bars mean more marked by the model" : "";
  };
  const choosePlane = () => {
    const { count } = info();
    view.index[view.plane] ??= busiest() ?? Math.floor(count / 2);
    range.max = count;
    range.setAttribute("aria-label", `${view.plane} slice`);
    setSlider(view.index[view.plane] + 1);
    drawStrip();
    draw();
  };
  const busiest = () => {
    if (!scan.predictionCount) return null;
    const totals = scan.perSlice[view.plane];
    return totals.indexOf(Math.max(...totals));
  };
  const drawOverlays = () => {
    root.querySelector(".overlays").innerHTML = toggle("show-model", "Model outline", "", { checked: view.showModel, disabled: !scan.prediction })
      + toggle("show-reference", "Reference mask", "outline", { checked: scan.reference && view.showReference, disabled: !scan.reference });
    root.querySelector("#show-model").addEventListener("change", (event) => { view.showModel = event.target.checked; draw(); });
    root.querySelector("#show-reference").addEventListener("change", (event) => { view.showReference = event.target.checked; draw(); });
  };
  const showModel = () => {
    model.innerHTML = `<p class="label">Marked by the model</p><p class="figure">${number(scan.predictionCount)} voxels</p>
      <p class="note here"></p>${scan.predictionCount ? "" : '<p class="note">The model marked nothing. That does not rule out a bleed.</p>'}`;
  };

  // The model starts by itself, then the view moves to the slice it marked most.
  const runModel = async () => {
    model.innerHTML = '<p class="label">Looking for bleeding…</p><div class="track"><div style="width:0"></div></div>';
    const fill = model.querySelector(".track div");
    scan.onProgress = (done) => { fill.style.width = `${done * 100}%`; };
    if (scan.progress) scan.onProgress(scan.progress);
    try {
      await segment(scan);
    } catch (error) {
      if (!root.isConnected) return;
      model.innerHTML = `<p class="problem">The model could not run. ${escape(error.message)}</p><button type="button" class="button light">Try again</button>`;
      model.querySelector("button").addEventListener("click", runModel);
      return;
    }
    if (!root.isConnected) return;
    if (!view.touched && busiest() !== null) {
      view.index = { [view.plane]: busiest() };
    }
    showModel();
    drawOverlays();
    choosePlane();
  };

  root.querySelectorAll("[name=plane]").forEach((input) => input.addEventListener("change", () => {
    view.plane = input.value;
    choosePlane();
  }));
  onSlide(root, "opacity", (value) => { view.opacity = value; draw(); });

  const scrub = (event) => {
    const { left, width } = strip.getBoundingClientRect();
    moveTo(Math.floor(((event.clientX - left) / width) * info().count));
  };
  strip.addEventListener("pointerdown", (event) => {
    strip.setPointerCapture(event.pointerId);
    scrub(event);
  });
  strip.addEventListener("pointermove", (event) => { if (event.buttons) scrub(event); });

  let rolled = 0;
  root.querySelector(".pic").addEventListener("wheel", (event) => {
    if (event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    // Mouse wheels move a slice per notch; trackpads add up small steps first.
    rolled += event.deltaMode ? event.deltaY * 40 : event.deltaY;
    const steps = Math.trunc(rolled / 40);
    if (!steps) return;
    rolled = 0;
    moveTo(view.index[view.plane] + Math.sign(steps));
  }, { passive: false });
  const onKey = (event) => {
    if (!root.isConnected) {
      document.removeEventListener("keydown", onKey);
      return;
    }
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
    if (!step || event.target.matches("input") || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    moveTo(view.index[view.plane] + step);
  };
  document.addEventListener("keydown", onKey);

  bindWindow(root, view, draw);
  drawOverlays();
  choosePlane();
  if (scan.prediction) showModel();
  else runModel();
}

function sliceViewer(root, scan) {
  const { view } = scan;
  root.innerHTML = `
    <div class="viewer">
      <section class="stage" aria-label="Scan">
        <p class="where"><b>Single slice</b></p>
        <div class="pic"><canvas role="img" aria-label="CT slice"></canvas></div>
        <p class="caption"><button type="button" class="button plain" id="export">Save as PNG</button><span class="mask-note"></span></p>
      </section>
      <aside class="side" aria-label="Viewer controls">
        <div class="classifier" role="status"></div>
        ${windowControls(view)}
        <div>
          <label class="mask-file"><span class="label">Reference mask (.npy)</span><input type="file" id="mask" accept=".npy"></label>
          <p class="problem mask-problem" role="status"></p>
          <div class="overlays"></div>
          ${slider("opacity", "Opacity", { min: 0, max: 100, value: view.opacity, unit: "%" })}
        </div>
        <p class="warn">Research use only. Not for diagnostic purposes. The scores are uncalibrated, so they are not probabilities.</p>
      </aside>
    </div>`;
  const canvas = root.querySelector("canvas");
  const classifier = root.querySelector(".classifier");
  const drawNow = () => {
    const shown = scan.mask && view.showReference;
    paint(canvas, scan, {
      ...view, inverted: scan.inverted, opacity: view.opacity / 100, layers: shown ? [{ mask: scan.mask, color: BLUE }] : [],
    });
    root.querySelector(".mask-note").textContent = shown ? `${number(countMarked(scan.mask))} pixels in the reference mask` : "";
  };
  const draw = perFrame(drawNow);
  const showMask = () => {
    const box = root.querySelector(".overlays");
    box.innerHTML = scan.mask ? toggle("show-reference", "Reference mask", "outline", { checked: view.showReference }) : "";
    box.querySelector("input")?.addEventListener("change", (event) => { view.showReference = event.target.checked; draw(); });
    root.querySelector("#opacity").disabled = !scan.mask;
    draw();
  };
  root.querySelector("#mask").addEventListener("change", async (event) => {
    const problem = root.querySelector(".mask-problem");
    scan.mask = null;
    problem.textContent = "";
    try {
      if (event.target.files[0]) scan.mask = decodeMask(await event.target.files[0].arrayBuffer(), scan.rows, scan.cols);
    } catch (error) {
      problem.textContent = `Unable to use this mask. ${error.message}`;
    }
    showMask();
  });
  root.querySelector("#export").addEventListener("click", () => {
    drawNow();
    canvas.toBlob((blob) => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "ct-slice.png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
  });
  onSlide(root, "opacity", (value) => { view.opacity = value; draw(); });

  const classify = async () => {
    classifier.innerHTML = '<p class="label">Scoring this slice…</p>';
    try {
      const { values, rows, cols } = scan;
      scan.scores = await run("classify", { slice: { values, rows, cols } });
      classifier.innerHTML = scoreList(scan.scores);
    } catch (error) {
      classifier.innerHTML = `<p class="problem">The classifier could not run. ${escape(error.message)}</p>
        <button type="button" class="button light">Try again</button>`;
      classifier.querySelector("button").addEventListener("click", classify);
    }
  };
  bindWindow(root, view, draw);
  showMask();
  if (scan.scores) classifier.innerHTML = scoreList(scan.scores);
  else classify();
}
