import preview from "../../../assets/ct-seg-cq500-preview.webp";
import { FALSE_ALARMS } from "../evaluation.js";
import { benchmarks, button, film } from "../ui.js";

export function home(root) {
  root.innerHTML = `
    <section class="hero wrap">
      <h1>See where a model finds bleeding on a head CT</h1>
      <div>
        <p class="lead">Open a scan, let the model outline what it thinks is blood, and check it slice by slice. Scans stay in your browser.</p>
        <p class="actions">${button("Open a scan", "solid")}<a class="down" href="#why">Why it exists <span aria-hidden="true">↓</span></a></p>
        <p class="hint">NIfTI volume or DICOM slice. You can also drop a file anywhere.</p>
      </div>
    </section>
    ${film(preview)}
    <section class="why wrap split" id="why" tabindex="-1" aria-labelledby="why-title">
      <header>
        <h2 id="why-title">Why this prototype exists</h2>
        <p class="lead">It helps students and imaging researchers see what AI outlines on a head CT, and where it gets it wrong.</p>
      </header>
      <div class="reasons">
        <article><h3>Which scan gets read first?</h3>
          <p>Suspected bleeding can need urgent review. FDA-cleared tools such as Aidoc BriefCase already flag scans so a radiologist sees them earlier. <a href="https://www.accessdata.fda.gov/cdrh_docs/pdf18/K180647.pdf">FDA clearance summary</a></p></article>
        <article><h3>When the radiologist is off-site</h3>
          <p>Some rural hospitals rely on remote radiologists. Flagging urgent scans matters in those queues too. <a href="https://car.ca/wp-content/uploads/2025/10/CAR_Position_Statement_on_Remote_Reporting_EN_2025-09.pdf">Canadian Association of Radiologists</a></p></article>
        <article><h3>Small bleeds are hard to see</h3>
          <p>A thin subdural bleed can blend into the edge of the skull. Subtle findings are a real test for a second reader. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5307932/">Imaging review</a></p></article>
        <article><h3>Where is it, and has it grown?</h3>
          <p>Outlines across slices can help estimate a bleed’s volume and track changes between scans. <a href="https://doi.org/10.1161/STR.0000000000000407">AHA/ASA guideline</a></p></article>
      </div>
    </section>
    <section class="peach"><div class="wrap split">
      <header>
        <h2>How well it does so far</h2>
        <p class="lead">Dice measures how much the model’s outline overlaps the reference, from 0 to 1.</p>
        <p class="lead">On ${FALSE_ALARMS.total} scans without a bleed, it still marked something on ${FALSE_ALARMS.marked[0].count}.</p>
        <p><a href="/methodology">How it was trained and tested</a></p>
      </header>
      ${benchmarks()}
    </div></section>
    <footer class="foot wrap"><span>Research prototype. Not for diagnostic purposes.</span>
      <a href="https://github.com/prathikshab05/ct-hemorrhage-project">Source on GitHub</a></footer>`;

  const why = root.querySelector(".why");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  root.querySelector(".down").addEventListener("click", (event) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    why.focus({ preventScroll: true });
    why.scrollIntoView({ behavior: calm.matches ? "instant" : "smooth" });
  });
}
