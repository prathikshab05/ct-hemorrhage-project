import preview from "../../../assets/ct-seg-cq500-preview.webp";

export function home(root, go) {
  root.innerHTML = `
        <div class="ct-title-scene">
          <div class="ct-title-splash">
          <header class="ct-title-rail">
            <span><i></i> CT SLICE LAB</span>
            <span>SCIENTIFIC PROTOTYPE</span>
          </header>
          <div class="ct-title-copy">
            <h1><span>CT</span> HEMORRHAGE</h1>
            <p>Head CT imaging research</p>
          </div>
          <figure class="ct-title-figure">
            <div class="ct-title-views" style="--ct-preview: url(${preview})">
              <div class="ct-title-view">
                <span>Axial</span>
                <div class="ct-title-scan" role="img" aria-label="Axial head CT with a reference hemorrhage mask"></div>
              </div>
              <div class="ct-title-view">
                <span>Coronal</span>
                <div class="ct-title-scan" role="img" aria-label="Coronal head CT with a reference hemorrhage mask"></div>
              </div>
              <div class="ct-title-view">
                <span>Sagittal</span>
                <div class="ct-title-scan" role="img" aria-label="Sagittal head CT with a reference hemorrhage mask"></div>
              </div>
            </div>
            <figcaption>
              <span class="ct-title-legend">
                <span><i class="ct-mask-key"></i>Reference hemorrhage mask</span>
                <span><i class="ct-cavity-key"></i>Intracranial cavity outline (source U-Net)</span>
              </span>
              <span>Published Seg-CQ500 example · Cropped from
                <a href="https://doi.org/10.3389/fnimg.2023.1157565">Spahr et al. (2023), Fig. 1B</a> ·
                <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
              </span>
            </figcaption>
          </figure>
          <div class="ct-title-actions">
            <a class="ct-title-enter" href="/upload">
              <span>Access research prototype</span><span aria-hidden="true">→</span>
            </a>
            <p>Scientific prototype. Not for diagnostic purposes.</p>
            <a class="ct-title-down" href="#prototype-purpose">
              Why this prototype exists <span aria-hidden="true">&darr;</span>
            </a>
          </div>
          </div>
          <section class="ct-title-purpose" id="prototype-purpose" tabindex="-1"
                   aria-labelledby="prototype-purpose-heading">
            <header>
              <h2 id="prototype-purpose-heading">Why this prototype exists</h2>
              <p>CT Slice Lab helps students and medical imaging researchers explore how AI outlines bleeding on head CT and see where its predictions differ from reference annotations.</p>
            </header>
            <div class="ct-purpose-grid">
              <article>
                <h3>Which scan gets reviewed first?</h3>
                <p>Suspected bleeding inside the skull can need urgent review. FDA-cleared tools such as Aidoc BriefCase flag suspected bleeds for earlier review by a radiologist. <a href="https://www.accessdata.fda.gov/cdrh_docs/pdf18/K180647.pdf">FDA clearance summary</a></p>
              </article>
              <article>
                <h3>When the radiologist is off-site</h3>
                <p>Some rural hospitals rely on remote radiologists. Flagging suspected urgent findings is relevant to those reading queues too. <a href="https://car.ca/wp-content/uploads/2025/10/CAR_Position_Statement_on_Remote_Reporting_EN_2025-09.pdf">Canadian Association of Radiologists</a></p>
              </article>
              <article>
                <h3>Small bleeds can be hard to see</h3>
                <p>A thin subdural bleed can blend into the edge of the skull on CT. Subtle findings are an important test of any proposed second reader. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5307932/">Imaging review</a></p>
              </article>
              <article>
                <h3>Where is it, and has it grown?</h3>
                <p>Segmentation outlines a region across slices. With known voxel sizes, those outlines can help estimate bleed volume and track changes between scans. <a href="https://doi.org/10.1161/STR.0000000000000407">AHA/ASA guideline</a></p>
              </article>
            </div>
            <div class="ct-purpose-next">
              <div>
                <h3>Try the teaching scan</h3>
                <p>Open the built-in example to see a reference bleed annotation on three CT views, or open a de-identified research scan to run the models on it. This prototype is for education and research only.</p>
              </div>
              <a class="ct-title-enter" href="/upload">
                Open scan workspace <span aria-hidden="true">&rarr;</span>
              </a>
            </div>
          </section>
          <section class="ct-title-evidence" aria-label="Prototype research details">
            <article>
              <h2>Dataset</h2>
              <p class="ct-title-fact">BHSD + RSNA</p>
              <p><a href="https://huggingface.co/datasets/Wendy-Fly/BHSD">BHSD</a> supplied 94 annotated volumes for the segmentation experiment.
                <a href="https://www.kaggle.com/competitions/rsna-intracranial-hemorrhage-detection">RSNA</a> supplied labeled slices for the separate classifier.</p>
            </article>
            <article>
              <h2>Model architecture</h2>
              <p class="ct-title-fact">2D U-Net with adjacent slices</p>
              <p>The segmentation model uses three neighboring axial slices to predict a binary mask for the center slice.</p>
            </article>
            <article>
              <h2>Held-out evaluation</h2>
              <p class="ct-title-fact">0.495 mean Dice</p>
              <p>Mean mask overlap rose from 0.354 to 0.495 on the original eight BHSD test scans and from 0.267 to 0.351 on 12 additional test scans.</p>
            </article>
          </section>
        </div>`;

  const scene = root.querySelector(".ct-title-scene");
  const purpose = root.querySelector(".ct-title-purpose");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const modified = (event) => event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
  root.querySelector(".ct-title-down").addEventListener("click", (event) => {
    if (modified(event)) return;
    event.preventDefault();
    purpose.focus({ preventScroll: true });
    purpose.scrollIntoView({ behavior: reducedMotion.matches ? "instant" : "smooth" });
    if (!reducedMotion.matches) {
      purpose.querySelector("header").animate(
        [{ opacity: 0.5, transform: "translateY(12px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 460, easing: "ease-out" },
      );
    }
  });
  root.querySelectorAll(".ct-title-enter").forEach((link) => link.addEventListener("click", (event) => {
    if (modified(event) || reducedMotion.matches) return;
    event.preventDefault();
    if (scene.classList.contains("ct-title-leaving")) return;
    scene.classList.add("ct-title-leaving");
    setTimeout(() => { if (root.isConnected) go("/upload"); }, 340);
  }));
}
