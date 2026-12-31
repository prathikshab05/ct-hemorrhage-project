import teaching from "../../../assets/ct-seg-cq500-preview.webp";
import { warmUp } from "../state.js";
import { FILE_TYPES, film } from "../ui.js";

export function upload(root) {
  warmUp();
  root.innerHTML = `
    <section class="wrap open">
      <h1>Open a scan</h1>
      <label class="dropzone">
        <span class="button solid">Choose a file</span>
        <span>or drop it anywhere on this page</span>
        <input type="file" class="open-file" accept="${FILE_TYPES}" aria-label="Choose a scan">
      </label>
      <div class="kinds">
        <div><h2>CT volume</h2><p>A NIfTI file, .nii or .nii.gz. The model outlines possible bleeding on every slice.</p></div>
        <div><h2>DICOM slice</h2><p>A single CT image, .dcm. The classifier scores the slice for five types of bleed.</p></div>
      </div>
      <p class="note">Scans open in your browser and are never sent to a server. Use de-identified research scans only. Not for diagnostic purposes.</p>
      <details><summary>No scan on hand? Open the teaching scan</summary>${film(teaching)}</details>
    </section>`;
}
