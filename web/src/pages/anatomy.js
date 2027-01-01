import brain from "../../../assets/neon-brain.webp";
import { describe, phantom } from "../lib/phantom.js";
import { paint, planeInfo, section } from "../lib/render.js";
import { onSlide, segments, slider } from "../ui.js";
import { BLEEDS, LAYERS, REGIONS, TERMS, WINDOWS } from "./anatomy-data.js";

const shuffle = (items) => items.map((item) => [Math.random(), item]).sort(([a], [b]) => a - b).map(([, item]) => item);
const press = (buttons, chosen) => buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === chosen)));

export function anatomy(root) {
  root.innerHTML = `
    <header class="wrap page-head">
      <h1>Explore the brain</h1>
      <nav class="jump" aria-label="On this page"><a href="#regions">Brain regions</a><a href="#bleeds">Types of bleeding</a><a href="#ct">Read a CT</a><a href="#terms">Look up a term</a></nav>
    </header>
    <section class="brain" id="regions" aria-label="Brain regions"><div class="wrap">
      <figure>
        <div class="brain-image"><img src="${brain}" alt="Side view of the brain">
          <div role="group" aria-label="Brain regions">${REGIONS.map(({ name, x, y }, i) => `
            <button type="button" class="pin" style="left:${x}%;top:${y}%" data-region="${i}"><span>${name}</span></button>`).join("")}</div></div>
        <figcaption>Educational illustration with approximate locations. Not a patient scan.</figcaption>
      </figure>
      <div class="region">
        <div class="modes" role="group" aria-label="Mode"><button type="button" data-mode="explore">Explore</button><button type="button" data-mode="quiz">Quiz me</button></div>
        <div class="region-text" aria-live="polite"></div>
        <div class="region-actions"></div>
      </div>
    </div></section>
    <section class="white" id="bleeds"><div class="wrap bleeds">
      <div class="bleed-side">
        <h2>Where can a brain bleed?</h2>
        <p class="lead">Each type is named after the space the blood collects in. Pick one to see it.</p>
        <div class="choices" role="group" aria-label="Type of bleeding">${BLEEDS.map(({ name }) => `<button type="button">${name}</button>`).join("")}</div>
        <div class="bleed-text" aria-live="polite"></div>
        <p class="note"><a href="https://www.ncbi.nlm.nih.gov/books/NBK470242/">Hemorrhage terminology, NCBI Bookshelf</a></p>
      </div>
      <figure class="bleed-figure">${headDrawing()}<figcaption class="note">Simplified drawing of the head from above. The gaps between layers are drawn wider than they are.</figcaption></figure>
      <ol class="layers" aria-label="Layers from outside to inside"></ol>
    </div></section>
    <section class="lab" id="ct"><div class="wrap">
      <figure>
        <div class="lab-stage"><canvas role="img" aria-label="Slice of a drawn head"></canvas></div>
        <figcaption class="probe" aria-live="off">Point at the image to read its CT value.</figcaption>
      </figure>
      <div class="lab-side">
        <h2>Read a CT yourself</h2>
        <p class="lead">This head is drawn for practice, not a patient scan. Find the bleed, then switch the view and contrast.</p>
        ${segments("lab-plane", "View", ["Axial", "Coronal", "Sagittal"], "Axial")}
        <p class="lab-note" data-note="plane"></p>
        ${slider("lab-slice", "Slice", { min: 1, max: 2, value: 1 })}
        ${segments("lab-window", "Contrast", Object.keys(WINDOWS), "Brain")}
        <p class="lab-note" data-note="window"></p>
        <button type="button" class="button light" id="show-bleed">Show me the bleed</button>
      </div>
    </div></section>
    <section class="wrap terms" id="terms">
      <div><h2>Look up a term</h2><p class="lead">The words this site uses, in plain language.</p>
        <div class="term-text" aria-live="polite"></div></div>
      <div class="choices" role="group" aria-label="Terms">${TERMS.map(([term]) => `<button type="button">${term}</button>`).join("")}</div>
    </section>`;

  regions(root.querySelector(".brain"));
  bleeds(root.querySelector("#bleeds"));
  lab(root.querySelector(".lab"));

  const terms = [...root.querySelectorAll("#terms .choices button")];
  const define = (i) => {
    press(terms, i);
    root.querySelector(".term-text").innerHTML = `<h3>${TERMS[i][0]}</h3><p>${TERMS[i][1]}</p>`;
  };
  terms.forEach((button, i) => button.addEventListener("click", () => define(i)));
  define(0);
}

function regions(root) {
  const pins = [...root.querySelectorAll(".pin")];
  const text = root.querySelector(".region-text");
  const actions = root.querySelector(".region-actions");
  const modes = [...root.querySelectorAll(".modes button")];
  let chosen = 0;
  let quiz = null;

  const choose = (index) => {
    chosen = (index + REGIONS.length) % REGIONS.length;
    const { name, place, job, example } = REGIONS[chosen];
    press(pins, chosen);
    text.innerHTML = `<h2>${name}</h2><p class="note">${place}</p><p>${job}</p><p class="example"><b>Try it:</b> ${example}</p>
      <p class="note"><a href="https://www.ninds.nih.gov/sites/default/files/2025-05/know-your-brain-brian-basics.pdf">Brain anatomy reference, NINDS</a></p>`;
  };
  const explore = () => {
    quiz = null;
    press(modes, 0);
    root.classList.remove("quiz");
    pins.forEach((pin, i) => { pin.className = "pin"; pin.setAttribute("aria-label", REGIONS[i].name); });
    actions.innerHTML = '<button type="button" class="button ghost" data-step="-1">Previous</button><button type="button" class="button light" data-step="1">Next region</button>';
    choose(chosen);
  };
  const ask = () => {
    const { order, turn } = quiz;
    pins.forEach((pin, i) => { pin.className = "pin"; pin.setAttribute("aria-label", `Spot ${i + 1}`); pin.setAttribute("aria-pressed", "false"); });
    quiz.tries = 0;
    text.innerHTML = `<p class="note">Question ${turn + 1} of ${order.length}</p><h2>${REGIONS[order[turn]].clue}</h2><p>Click the spot on the brain.</p>`;
    actions.innerHTML = "";
  };
  const begin = () => {
    quiz = { order: shuffle(REGIONS.map((_, i) => i)), turn: 0, score: 0, tries: 0, open: true };
    press(modes, 1);
    root.classList.add("quiz");
    ask();
  };
  const answer = (index) => {
    if (!quiz.open) return;
    const right = quiz.order[quiz.turn];
    const { name, job } = REGIONS[right];
    if (index !== right) {
      quiz.tries += 1;
      pins[index].classList.add("wrong");
      pins[index].setAttribute("aria-label", REGIONS[index].name);
      text.lastElementChild.textContent = `That’s the ${REGIONS[index].name.toLowerCase()}. Try another spot.`;
      return;
    }
    if (!quiz.tries) quiz.score += 1;
    quiz.open = false;
    pins[index].classList.add("right");
    pins[index].setAttribute("aria-label", name);
    const done = quiz.turn === quiz.order.length - 1;
    text.innerHTML = `<p class="note">${quiz.tries ? "Got there" : "Correct"}</p><h2>${name}</h2><p>${job}</p>
      ${done ? `<p class="score">You got ${quiz.score} of ${quiz.order.length} on the first try.</p>` : ""}`;
    actions.innerHTML = `<button type="button" class="button light" data-next>${done ? "Play again" : "Next question"}</button>`;
  };

  root.addEventListener("click", (event) => {
    const target = event.target.closest("button");
    if (!target) return;
    if (target.dataset.mode) (target.dataset.mode === "quiz" ? begin : explore)();
    else if (target.dataset.step) choose(chosen + Number(target.dataset.step));
    else if (target.dataset.region) (quiz ? answer : choose)(Number(target.dataset.region));
    else if ("next" in target.dataset) {
      if (quiz.turn === quiz.order.length - 1) { begin(); return; }
      quiz.turn += 1;
      quiz.open = true;
      ask();
    }
  });
  explore();
}

// Points on an oval head, so every layer and bleed follows the same outline.
const spot = (r, turn) => `${(260 + 205 * r * Math.cos(turn)).toFixed(1)},${(300 + 255 * r * Math.sin(turn)).toFixed(1)}`;
const line = (radius, from = 0, to = 2 * Math.PI, steps = 240) => (
  Array.from({ length: steps + 1 }, (_, i) => spot(radius(i / steps), from + ((to - from) * i) / steps)));
const closed = (points) => `M${points.join("L")}Z`;
const surface = (turn) => 0.845 - 0.075 * Math.max(0, Math.cos(turn * 15)) ** 10;

function headDrawing() {
  const gap = (from, to, outer, inner) => closed([...line(outer, from, to), ...line(inner, from, to).reverse()]);
  const brainOutline = closed(line((t) => surface(t * 2 * Math.PI)));
  const ventricle = "M247 215C222 205 205 222 212 252C220 285 236 290 236 318C236 345 212 352 206 388C226 396 250 362 252 318C254 280 254 240 247 215Z";
  const shapes = {
    Epidural: `<path d="${gap(-0.75, 0.35, () => 0.93, (t) => 0.93 - 0.25 * Math.sin(Math.PI * t))}"/>`,
    Subdural: `<path d="${gap(-1.25, 1.15, () => 0.905, (t) => 0.905 - 0.115 * Math.sin(Math.PI * t) ** 0.45)}"/>`,
    Subarachnoid: `<path fill-rule="evenodd" d="${gap(-1.5, 1.5, () => 0.875, (t) => surface(-1.5 + 3 * t))}"/>`,
    Intraparenchymal: '<path d="M352 262C380 250 404 274 402 306C400 340 376 362 350 352C326 344 322 322 328 300C332 282 336 268 352 262Z"/>',
    Intraventricular: `<path d="${ventricle}"/><path d="${ventricle}" transform="matrix(-1 0 0 1 520 0)"/>`,
  };
  return `<svg viewBox="0 0 520 600" role="img" aria-label="Head from above with the skull, its lining, the brain and the ventricles">
    <path class="bone" fill-rule="evenodd" d="${closed(line(() => 1.05))}${closed(line(() => 0.93))}"/>
    <path class="fluid" d="${closed(line(() => 0.93))}"/>
    <path class="dura" d="${closed(line(() => 0.915))}"/><path class="arachnoid" d="${closed(line(() => 0.88))}"/>
    <path class="tissue" d="${brainOutline}"/><path class="midline" d="M260 92V205M260 400V508"/>
    <path class="space" d="${ventricle}"/><path class="space" d="${ventricle}" transform="matrix(-1 0 0 1 520 0)"/>
    ${Object.entries(shapes).map(([name, shape]) => `<g class="blood" data-type="${name}">${shape}</g>`).join("")}
  </svg>`;
}

function bleeds(root) {
  const buttons = [...root.querySelectorAll(".choices button")];
  const choose = (i) => {
    const { name, where, look, after, within } = BLEEDS[i];
    press(buttons, i);
    root.querySelector(".bleed-text").innerHTML = `<h3>${where}</h3><p>${look}</p>`;
    root.querySelectorAll(".blood").forEach((shape) => shape.classList.toggle("on", shape.dataset.type === name));
    root.querySelector(".layers").innerHTML = LAYERS.map((layer) => (
      `<li${layer === within ? ' class="here"' : ""}>${layer}${layer === within ? ", with blood inside" : ""}</li>${layer === after ? '<li class="here">Blood collects here</li>' : ""}`)).join("");
  };
  buttons.forEach((button, i) => button.addEventListener("click", () => choose(i)));
  choose(0);
}

function lab(root) {
  const canvas = root.querySelector("canvas");
  const probe = root.querySelector(".probe");
  const notes = {
    Axial: "Looking up from the feet, one level at a time.",
    Coronal: "Facing the person, moving from back to front.",
    Sagittal: "From the side, moving from one ear to the other.",
  };
  // Axial, Coronal and Sagittal slices through the middle of the drawn bleed.
  const bleedAt = { Axial: 69, Coronal: 83, Sagittal: 103 };
  let plane = "Axial";
  let index = 95;
  let view;
  let head;
  let waiting = false;
  const draw = () => {
    waiting = false;
    if (!root.isConnected) return;
    head ??= phantom();
    view = section(head.values, head.shape, plane, index - 1);
    const [center, width] = WINDOWS[root.querySelector('[name="lab-window"]:checked').value];
    paint(canvas, view, { center, width, ratio: planeInfo(plane, head).ratio });
  };
  const redraw = () => {
    if (!waiting) requestAnimationFrame(draw);
    waiting = true;
  };
  const input = root.querySelector("#lab-slice");
  const setSlice = onSlide(root, "lab-slice", (value) => { index = value; redraw(); });
  const sizes = { Axial: 120, Coronal: 180, Sagittal: 150 };
  const setPlane = (next, slice) => {
    plane = next;
    root.querySelector(`[name="lab-plane"][value="${next}"]`).checked = true;
    root.querySelector('[data-note="plane"]').textContent = notes[next];
    input.max = sizes[next];
    index = slice ?? Math.round(sizes[next] / 2);
    setSlice(index);
    redraw();
  };
  const setWindow = () => {
    const [center, width, note] = WINDOWS[root.querySelector('[name="lab-window"]:checked').value];
    root.querySelector('[data-note="window"]').textContent = `${note} Width ${width}, level ${center} HU.`;
    redraw();
  };
  root.addEventListener("change", ({ target }) => {
    if (target.name === "lab-plane") setPlane(target.value);
    if (target.name === "lab-window") setWindow();
  });
  root.querySelector("#show-bleed").addEventListener("click", () => {
    root.querySelector('[name="lab-window"][value="Brain"]').checked = true;
    setWindow();
    setPlane(plane, bleedAt[plane]);
    probe.innerHTML = "<b>The bright oval is the bleed.</b> Fresh blood looks lighter than brain on CT.";
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!view) return;
    const box = canvas.getBoundingClientRect();
    const col = Math.min(view.cols - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * view.cols)));
    const row = Math.min(view.rows - 1, Math.max(0, Math.floor(((event.clientY - box.top) / box.height) * view.rows)));
    const value = view.values[row * view.cols + col];
    probe.innerHTML = `<b>${value < 0 ? "−" : ""}${Math.abs(value)} HU</b> In this drawing, that’s ${describe(value)}.`;
  });
  setPlane("Axial", 95);
  setWindow();
}
