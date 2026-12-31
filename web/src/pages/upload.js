import teaching from "../../../assets/ct-seg-cq500-preview.webp";
import { openScan } from "../state.js";

const zone = (id, title, format, purpose, accept) => `
  <div class="upload-option">
    <h2>${title}</h2>
    <p class="note">${format}</p>
    <p>${purpose}</p>
    <label class="dropzone" for="${id}">
      <span class="button">Choose a file</span><span class="note">or drop it here</span>
      <input type="file" id="${id}" accept="${accept}" aria-label="Upload: ${title}">
    </label>
  </div>`;

export function upload(root, go) {
  root.innerHTML = `
    <div class="rail"><a href="/">CT HEMORRHAGE</a><span>SCIENTIFIC PROTOTYPE</span></div>
    <header class="upload-intro">
      <h1>Upload a scan for analysis</h1>
      <p>Choose a CT volume or a single DICOM slice to open the scan viewer.</p>
    </header>
    <section class="upload-panel">
      ${zone("upload-volume", "CT volume", "3D NIfTI · .nii or .nii.gz", "Generate an experimental overlay for a full scan.", ".nii,.gz,.nii.gz")}
      ${zone("upload-dicom", "DICOM slice", "Single CT image · .dcm", "Run the classifier to view experimental subtype scores.", ".dcm")}
    </section>
    <p class="status" role="status"></p>
    <section class="upload-teaching">
      <h2>No scan on hand?</h2>
      <p class="note">Explore a published CT example without uploading a file.</p>
      <details class="card">
        <summary>Open teaching scan</summary>
        <figure>
          <img src="${teaching}" alt="Axial, coronal, and sagittal views of one head CT with a reference hemorrhage annotation" loading="lazy">
          <figcaption class="note">Axial, coronal, and sagittal views of one Seg-CQ500 case. Salmon shows the reference hemorrhage annotation. Blue shows the cavity outline from the source paper’s U-Net. This is a static teaching example.
            <a href="https://doi.org/10.3389/fnimg.2023.1157565">Spahr et al. (2023), Fig. 1B</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
        </figure>
      </details>
    </section>
    <p class="upload-foot">Scans open in your browser and are never sent to a server. Use de-identified research scans only. Scientific prototype. Not for diagnostic purposes.</p>`;

  const status = root.querySelector(".status");
  let busy = false;
  const open = async (file) => {
    if (!file || busy) return;
    busy = true;
    status.className = "status";
    status.textContent = `Opening ${file.name}…`;
    try {
      await openScan(file);
      if (root.isConnected) go("/viewer");
    } catch (error) {
      status.className = "status error";
      status.textContent = `Unable to open the scan. ${error.message}`;
    } finally {
      busy = false;
    }
  };
  for (const area of root.querySelectorAll(".dropzone")) {
    const input = area.querySelector("input");
    input.addEventListener("change", async () => {
      await open(input.files[0]);
      input.value = "";
    });
    area.addEventListener("dragover", () => area.classList.add("is-over"));
    area.addEventListener("dragleave", () => area.classList.remove("is-over"));
    area.addEventListener("drop", (event) => {
      area.classList.remove("is-over");
      open(event.dataTransfer.files[0]);
    });
  }
}
