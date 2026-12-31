import brain from "../../../assets/neon-brain.webp";
import { rail } from "../ui.js";
import { GLOSSARY, REGIONS } from "./anatomy-data.js";

export function anatomy(root) {
  const pins = REGIONS.map(([name, x, y], i) => `
    <button type="button" class="ct-anatomy-pin${i ? "" : " is-selected"}" style="left:${x}%;top:${y}%"
      data-region="${i}" aria-controls="ct-region-${i}" aria-pressed="${!i}"><span>${name}</span></button>`).join("");
  const details = REGIONS.map(([name, , , location, purpose], i) => `
    <article id="ct-region-${i}"${i ? " hidden" : ""}><h2>${name}</h2>
      <p class="ct-anatomy-location">${location}</p><p>${purpose}</p></article>`).join("");
  const topics = Object.entries(GLOSSARY).map(([title, terms], i) => `
    <details class="card"${i ? "" : " open"}><summary>${title}</summary>
      <dl class="ct-anatomy-glossary">${terms.map(([term, meaning]) => `<dt>${term}</dt><dd>${meaning}</dd>`).join("")}</dl>
      ${title === "Hemorrhage labels" ? '<p><a href="https://www.ncbi.nlm.nih.gov/books/NBK470242/">Hemorrhage terminology · NCBI Bookshelf</a></p>' : ""}
    </details>`).join("");

  root.innerHTML = `
    ${rail("EDUCATIONAL REFERENCE")}
    <h1>Interactive anatomy</h1>
    <div class="ct-anatomy-explorer">
      <figure class="ct-anatomy-figure">
        <div class="ct-anatomy-image">
          <img src="${brain}" alt="Neon side view of the brain">
          <div class="ct-anatomy-pins" role="group" aria-label="Explore a brain region">${pins}</div>
        </div>
        <figcaption>Educational illustration · Approximate locations · Not a patient scan</figcaption>
      </figure>
      <section class="ct-anatomy-detail">
        <div aria-live="polite">${details}</div>
        <a href="https://www.ninds.nih.gov/sites/default/files/2025-05/know-your-brain-brian-basics.pdf">Brain anatomy reference · NINDS</a>
      </section>
    </div>
    <h2>CT and model glossary</h2>
    ${topics}`;

  root.querySelector(".ct-anatomy-pins").addEventListener("click", (event) => {
    const selected = event.target.closest(".ct-anatomy-pin");
    if (!selected) return;
    for (const pin of root.querySelectorAll(".ct-anatomy-pin")) {
      const active = pin === selected;
      pin.classList.toggle("is-selected", active);
      pin.setAttribute("aria-pressed", String(active));
      root.querySelector(`#ct-region-${pin.dataset.region}`).hidden = !active;
    }
  });
}
