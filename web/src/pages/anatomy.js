import brain from "../../../assets/neon-brain.webp";
import { GLOSSARY, REGIONS } from "./anatomy-data.js";

export function anatomy(root) {
  const pins = REGIONS.map(([name, x, y], i) => `
    <button type="button" class="pin" style="left:${x}%;top:${y}%" data-region="${i}" aria-controls="region" aria-pressed="${!i}"><span>${name}</span></button>`).join("");
  const topics = Object.entries(GLOSSARY).map(([title, terms]) => `
    <section class="split"><h2>${title}</h2><div>
      <dl>${terms.map(([term, meaning]) => `<div><dt>${term}</dt><dd>${meaning}</dd></div>`).join("")}</dl>
      ${title === "Hemorrhage labels" ? '<p><a href="https://www.ncbi.nlm.nih.gov/books/NBK470242/">Hemorrhage terminology, NCBI Bookshelf</a></p>' : ""}
    </div></section>`).join("");

  root.innerHTML = `
    <h1 class="wrap">Interactive anatomy</h1>
    <div class="brain"><div class="wrap">
      <figure>
        <div class="brain-image"><img src="${brain}" alt="Side view of the brain">
          <div role="group" aria-label="Choose a brain region">${pins}</div></div>
        <figcaption>Educational illustration with approximate locations. Not a patient scan.</figcaption>
      </figure>
      <section id="region" aria-live="polite"></section>
    </div></div>
    <div class="glossary wrap">${topics}</div>`;

  const detail = root.querySelector("#region");
  const choose = (index) => {
    const [name, , , location, purpose] = REGIONS[index];
    detail.innerHTML = `<h2>${name}</h2><p class="note">${location}</p><p>${purpose}</p>
      <p><a href="https://www.ninds.nih.gov/sites/default/files/2025-05/know-your-brain-brian-basics.pdf">Brain anatomy reference, NINDS</a></p>`;
    root.querySelectorAll(".pin").forEach((pin, i) => pin.setAttribute("aria-pressed", String(i === index)));
  };
  root.querySelector(".brain-image").addEventListener("click", (event) => {
    const pin = event.target.closest(".pin");
    if (pin) choose(Number(pin.dataset.region));
  });
  choose(0);
}
