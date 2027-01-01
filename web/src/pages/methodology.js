import { FALSE_ALARMS, MODEL, SPLIT } from "../evaluation.js";
import { resize } from "../lib/inference.js";
import { BLEED, phantom } from "../lib/phantom.js";
import { countMarked, paint, planeInfo, section } from "../lib/render.js";
import { benchmarks, onSlide, SALMON, slider } from "../ui.js";

const REPOSITORY = "https://github.com/prathikshab05/ct-hemorrhage-project";
const LEVEL = 69;

const STEPS = [
  ["Open the scan", "A CT stores a number for every point in the head, from about −1000 for air to over 1000 for dense bone. Shown all at once, the brain is one flat gray."],
  ["Zoom in on brain values", "The model only looks at values from −20 to 100. Anything lower turns black and anything higher turns white, so blood stands out from brain."],
  ["Shrink it and add neighbors", `Each slice is resized to ${MODEL.size} by ${MODEL.size} pixels. The model also gets the slices just above and below, because a real bleed usually spans more than one.`],
  ["Score every pixel", "A U-Net gives each pixel a score from 0 to 100%. Brighter means it looks more like blood to the model. Notice the faint patch where there is no bleed."],
  ["Apply the cutoff", "Only pixels above the cutoff get marked. Move the slider: a low cutoff marks healthy brain too, and a high one trims the real bleed."],
];

const press = (buttons, chosen) => buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === chosen)));

export function methodology(root) {
  root.innerHTML = `
    <header class="wrap page-head">
      <h1>How the model works</h1>
      <nav class="jump" aria-label="On this page"><a href="#steps">Step by step</a><a href="#overlap">Try the Dice score</a><a href="#results">Results</a><a href="#details">Details</a></nav>
    </header>
    <section class="lab" id="steps"><div class="wrap">
      <figure>
        <div class="lab-stage"><canvas role="img" aria-label="The drawn slice at this step"></canvas></div>
        <figcaption class="note">Drawn head with made-up scores, to show the idea. Not a patient scan.</figcaption>
      </figure>
      <div class="lab-side">
        <h2>Follow one slice through the model</h2>
        <ol class="steps">${STEPS.map(([title]) => `<li><button type="button">${title}</button></li>`).join("")}</ol>
        <div class="step-text" aria-live="polite"></div>
        <div class="cutoff" hidden>${slider("cutoff", "Cutoff", { min: 5, max: 95, value: Math.round(MODEL.cutoff * 100), unit: "%" })}<p class="lab-note"></p></div>
        <div class="region-actions"><button type="button" class="button ghost" data-step="-1">Back</button><button type="button" class="button light" data-step="1">Next step</button></div>
      </div>
    </div></section>
    <section class="peach" id="overlap"><div class="wrap overlap">
      <div class="overlap-side">
        <h2>Try the Dice score</h2>
        <p class="lead">Drag the model’s outline onto the bleed and watch the scores change.</p>
        <div class="choices" role="group" aria-label="Examples"></div>
        <div class="field"><label for="blob-size">Size of the model’s outline</label><output></output><input type="range" id="blob-size" min="20" max="140" value="70"></div>
      </div>
      <svg class="overlap-stage" viewBox="0 0 600 420" role="group" aria-label="Overlap between the model and the reference">
        <circle class="truth" cx="330" cy="205" r="95"/>
        <circle class="guess" tabindex="0" role="button" aria-label="Model outline. Drag it, or move it with the arrow keys."/>
        <text x="330" y="88" text-anchor="middle">Reference</text><text class="guess-label" text-anchor="middle">Model</text>
      </svg>
      <div class="overlap-scores" aria-live="polite"></div>
    </div></section>
    <section class="wrap results-block" id="results">
      <header><h2>Results so far</h2>
        <div class="choices" role="group" aria-label="Result"><button type="button">Outlining bleeds</button><button type="button">False alarms</button></div></header>
      <div data-result="0"><p class="lead">Mean Dice, from 0 for no overlap to 1 for a perfect match.</p>${benchmarks()}</div>
      <div data-result="1" hidden>
        <p class="lead">${FALSE_ALARMS.total} scans with no bleed, one square each. Salmon ones had a false mark.</p>
        <div class="choices small" role="group" aria-label="Amount marked">${FALSE_ALARMS.marked.map(({ label }) => `<button type="button">${label}</button>`).join("")}</div>
        <div class="dots" aria-hidden="true">${"<i></i>".repeat(FALSE_ALARMS.total)}</div>
        <p class="dots-text" aria-live="polite"></p>
      </div>
    </section>
    <section class="wrap details" id="details">
      <h2>The details</h2>
      <details open><summary>How the scans were split</summary>
        <div class="split-bar">${SPLIT.map(({ label, count }) => `<button type="button" style="flex-grow:${count}"><b>${count}</b>${label}</button>`).join("")}</div>
        <p class="split-text" aria-live="polite"></p>
        <p>Scans were grouped by archive identifier because distinct patient identities could not be verified.</p></details>
      <details><summary>Where the data comes from</summary><ul>
        <li><a href="https://huggingface.co/datasets/Wendy-Fly/BHSD">Brain Hemorrhage Segmentation Dataset</a> for training and testing the volume model</li>
        <li><a href="https://physionet.org/content/ct-ich/1.3.1/">CT-ICH on PhysioNet</a> (Hssayeni et al.) for false alarms and scans from another hospital</li>
        <li><a href="https://www.kaggle.com/competitions/rsna-intracranial-hemorrhage-detection">RSNA Intracranial Hemorrhage Detection</a> for the separate DICOM slice classifier</li>
        <li><a href="https://doi.org/10.3389/fnimg.2023.1157565">Seg-CQ500 figure</a> used on the start page</li></ul></details>
      <details><summary>Training settings</summary>
        <p>The 2D U-Net trained for eight epochs with AdamW, horizontal flips, and a combined weighted binary cross-entropy and Dice loss. All bleed subtypes share one label.</p></details>
      <details><summary>What these results can’t tell you</summary>
        <p>Overlap varied a lot between scans, and the test sets are small. The results don’t show how the model performs across many hospitals or for each bleed subtype. The classifier’s scores are uncalibrated.</p></details>
      <details><summary>Code and reproduction</summary><ul>
        <li><a href="${REPOSITORY}/blob/main/src/train_segmentation.py">Segmentation trainer</a></li>
        <li><a href="${REPOSITORY}/blob/main/src/evaluate_segmentation.py">Evaluation on the original voxel grid</a></li>
        <li><a href="${REPOSITORY}#segmentation-evaluation">Reproduction steps and experiment notes</a></li></ul></details>
      <p class="note">Research prototype. Not for diagnostic purposes.</p>
    </section>`;

  steps(root.querySelector("#steps"));
  overlap(root.querySelector("#overlap"));
  results(root.querySelector("#results"));
  const parts = [...root.querySelectorAll(".split-bar button")];
  const choose = (i) => { press(parts, i); root.querySelector(".split-text").textContent = `${SPLIT[i].count} scans. ${SPLIT[i].text}`; };
  parts.forEach((button, i) => button.addEventListener("click", () => choose(i)));
  choose(0);
}

// Made-up scores: high over the drawn bleed, and a weaker patch in healthy brain.
function pretendScores({ rows, cols }) {
  const scores = new Float32Array(rows * cols);
  const [[cx, cy, cz], [rx, ry, rz]] = [BLEED.center, BLEED.radii];
  const z = ((LEVEL - 1) * 2 + 1) / 120 - 1;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = 1 - (col * 2 + 1) / cols;
      const y = 1 - (row * 2 + 1) / rows;
      const bleed = 0.98 * Math.exp(-0.35 * Math.hypot((x - cx) / rx, (y - cy) / ry, (z - cz) / rz) ** 3);
      const patch = 0.56 * Math.exp(-(((x + 0.5) / 0.14) ** 2 + ((y - 0.42) / 0.11) ** 2));
      scores[row * cols + col] = Math.max(bleed, patch);
    }
  }
  return scores;
}

function steps(root) {
  const canvas = root.querySelector("canvas");
  const buttons = [...root.querySelectorAll(".steps button")];
  const [back, next] = root.querySelectorAll("[data-step]");
  let current = 0;
  let cutoff = MODEL.cutoff;
  let data;
  const prepare = () => {
    const head = phantom();
    const slice = section(head.values, head.shape, "Axial", LEVEL - 1);
    const small = new Float32Array(MODEL.size ** 2);
    resize(slice.values, 0, slice.rows, slice.cols, MODEL.size, MODEL.size, (i, value) => { small[i] = value; });
    return { slice, small: { values: small, rows: MODEL.size, cols: MODEL.size }, scores: pretendScores(slice), ratio: planeInfo("Axial", head).ratio };
  };
  const draw = () => {
    if (!root.isConnected) return;
    data ??= prepare();
    const { slice, small, scores, ratio } = data;
    const focused = { center: 40, width: 120, ratio };
    canvas.classList.toggle("pixels", current === 2);
    if (current === 0) paint(canvas, slice, { center: 400, width: 2800, ratio });
    else if (current === 1) paint(canvas, slice, focused);
    else if (current === 2) paint(canvas, small, focused);
    else if (current === 3) {
      paint(canvas, slice, focused);
      const context = canvas.getContext("2d");
      const image = context.getImageData(0, 0, slice.cols, slice.rows);
      scores.forEach((score, i) => {
        for (let c = 0; c < 3; c += 1) image.data[i * 4 + c] = image.data[i * 4 + c] * 0.45 * (1 - score) + SALMON[c] * score;
      });
      context.putImageData(image, 0, 0);
    } else {
      const mask = Uint8Array.from(scores, (score) => (score >= cutoff ? 1 : 0));
      paint(canvas, slice, { ...focused, layers: [{ mask, color: SALMON }] });
      const extra = scores.some((score, i) => score >= cutoff && i % slice.cols > slice.cols * 0.6);
      root.querySelector(".cutoff .lab-note").textContent = `${countMarked(mask)} pixels marked. ${extra
        ? "The healthy patch is marked too, which is a false alarm." : cutoff > 0.85
          ? "No false alarm, but the edges of the bleed are missed." : "The bleed is marked and the healthy patch isn’t."}`;
    }
  };
  const show = (index) => {
    current = index;
    press(buttons, index);
    buttons.forEach((button, i) => button.classList.toggle("done", i < index));
    root.querySelector(".step-text").innerHTML = `<h3>${STEPS[index][0]}</h3><p>${STEPS[index][1]}</p>`;
    root.querySelector(".cutoff").hidden = index !== 4;
    back.disabled = !index;
    next.textContent = index === STEPS.length - 1 ? "Start again" : "Next step";
    requestAnimationFrame(draw);
  };
  buttons.forEach((button, i) => button.addEventListener("click", () => show(i)));
  back.addEventListener("click", () => show(current - 1));
  next.addEventListener("click", () => show((current + 1) % STEPS.length));
  onSlide(root, "cutoff", (value) => { cutoff = value / 100; requestAnimationFrame(draw); });
  show(0);
}

// Area shared by two circles.
function shared(a, b, distance) {
  if (distance >= a + b) return 0;
  if (distance <= Math.abs(a - b)) return Math.PI * Math.min(a, b) ** 2;
  const first = (distance ** 2 + a ** 2 - b ** 2) / (2 * distance * a);
  const second = (distance ** 2 + b ** 2 - a ** 2) / (2 * distance * b);
  const kite = 0.5 * Math.sqrt((a + b - distance) * (distance + a - b) * (distance - a + b) * (distance + a + b));
  return a ** 2 * Math.acos(first) + b ** 2 * Math.acos(second) - kite;
}

function overlap(root) {
  const truth = { x: 330, y: 205, r: 95 };
  const examples = [
    ["Partly right", { x: 262, y: 236, r: 70 }], ["Perfect", truth], ["Too big", { x: 330, y: 205, r: 140 }],
    ["Found a small part", { x: 352, y: 190, r: 36 }], ["Wrong place", { x: 110, y: 300, r: 60 }],
  ];
  const stage = root.querySelector("svg");
  const guess = root.querySelector(".guess");
  const label = root.querySelector(".guess-label");
  const choices = root.querySelector(".choices");
  choices.innerHTML = examples.map(([name]) => `<button type="button">${name}</button>`).join("");
  const buttons = [...choices.children];
  const spot = {};
  const percent = (value) => `${Math.round(value * 100)}%`;
  const draw = (chosen = -1) => {
    press(buttons, chosen);
    for (const [name, value] of Object.entries({ cx: spot.x, cy: spot.y, r: spot.r })) guess.setAttribute(name, value);
    label.setAttribute("x", spot.x);
    label.setAttribute("y", spot.y + 6);
    const both = shared(truth.r, spot.r, Math.hypot(spot.x - truth.x, spot.y - truth.y));
    const [found, marked] = [truth.r, spot.r].map((r) => Math.PI * r ** 2);
    root.querySelector(".overlap-scores").innerHTML = `
      <div class="dice"><span>Dice</span><b>${((2 * both) / (found + marked)).toFixed(2)}</b></div>
      <div><b>${percent(both / found)}</b><span>of the bleed was found<br><small>Recall</small></span></div>
      <div><b>${percent(both / marked)}</b><span>of the marked area is really bleeding<br><small>Precision</small></span></div>`;
  };
  const setSize = onSlide(root, "blob-size", (value) => { spot.r = value; draw(); });
  const load = (i) => { Object.assign(spot, examples[i][1]); setSize(spot.r); draw(i); };
  buttons.forEach((button, i) => button.addEventListener("click", () => load(i)));

  const move = (x, y) => {
    spot.x = Math.min(570, Math.max(30, x));
    spot.y = Math.min(390, Math.max(30, y));
    draw();
  };
  let hold = null;
  const place = (event) => {
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(stage.getScreenCTM().inverse());
    return [point.x, point.y];
  };
  guess.addEventListener("pointerdown", (event) => {
    const [x, y] = place(event);
    hold = [x - spot.x, y - spot.y];
    guess.setPointerCapture(event.pointerId);
  });
  guess.addEventListener("pointermove", (event) => {
    if (!hold) return;
    const [x, y] = place(event);
    move(x - hold[0], y - hold[1]);
  });
  for (const type of ["pointerup", "pointercancel"]) guess.addEventListener(type, () => { hold = null; });
  guess.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[event.key];
    if (!step) return;
    event.preventDefault();
    move(spot.x + step[0], spot.y + step[1]);
  });
  load(0);
}

function results(root) {
  const tabs = [...root.querySelectorAll("header button")];
  const open = (chosen) => {
    press(tabs, chosen);
    root.querySelectorAll("[data-result]").forEach((panel, i) => { panel.hidden = i !== chosen; });
  };
  tabs.forEach((button, i) => button.addEventListener("click", () => open(i)));
  const amounts = [...root.querySelectorAll(".small button")];
  const choose = (chosen) => {
    press(amounts, chosen);
    const { count, text } = FALSE_ALARMS.marked[chosen];
    root.querySelectorAll(".dots i").forEach((dot, i) => dot.classList.toggle("on", i < count));
    root.querySelector(".dots-text").innerHTML = `<b>${count} of ${FALSE_ALARMS.total}</b> no-bleed scans had ${text} marked (${Math.round((count / FALSE_ALARMS.total) * 100)}%).`;
  };
  amounts.forEach((button, i) => button.addEventListener("click", () => choose(i)));
  choose(0);
  open(0);
}
