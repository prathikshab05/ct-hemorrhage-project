import { benchmarks } from "../ui.js";

const REPOSITORY = "https://github.com/prathikshab05/ct-hemorrhage-project";

export function methodology(root) {
  root.innerHTML = `
    <div class="method wrap">
      <h1>Methodology</h1>
      <section class="split"><h2>Data</h2><div>
        <p><strong>BHSD</strong> supplied CT volumes with voxel-level annotations for the segmentation experiment. <strong>RSNA</strong> supplied labeled DICOM slices for a separate classifier.</p>
        <ul>
          <li><a href="https://huggingface.co/datasets/Wendy-Fly/BHSD">Brain Hemorrhage Segmentation Dataset</a></li>
          <li><a href="https://www.kaggle.com/competitions/rsna-intracranial-hemorrhage-detection">RSNA Intracranial Hemorrhage Detection</a></li>
          <li><a href="https://doi.org/10.3389/fnimg.2023.1157565">Seg-CQ500 figure used on the start page</a></li>
        </ul></div></section>
      <section class="split"><h2>Training</h2><div>
        <p>The segmentation model is a 2D U-Net. It reads three neighboring axial slices and predicts a mask for the middle one. It used 59 volumes for training, 15 to choose the cutoff, and two test sets of 8 and 12 volumes.</p>
        <p>It trained for eight epochs with AdamW, horizontal flips, and a combined weighted binary cross-entropy and Dice loss. All bleed subtypes share one label. Scans were grouped by archive identifier because distinct patient identities could not be verified.</p></div></section>
      <section class="split"><header><h2>Results</h2><p class="lead">Mean Dice, from 0 for no overlap to 1 for a perfect match.</p></header><div>
        ${benchmarks()}
        <p>On the original 8 scans, the current model averaged 67.1% voxel precision and 45.3% voxel recall.</p></div></section>
      <section class="split"><h2>Limits</h2><div>
        <p>Overlap varied a lot across both test sets. Every test scan had an annotated bleed, so these results don’t show how often the model marks a scan without one.</p>
        <p>They also don’t show how it performs across hospitals or for individual bleed subtypes. The classifier’s scores are uncalibrated.</p></div></section>
      <section class="split"><h2>Code</h2><div><ul>
        <li><a href="${REPOSITORY}/blob/main/src/train_segmentation.py">Segmentation trainer</a></li>
        <li><a href="${REPOSITORY}/blob/main/src/evaluate_segmentation.py">Evaluation on the original voxel grid</a></li>
        <li><a href="${REPOSITORY}#segmentation-evaluation">Reproduction steps and experiment notes</a></li>
      </ul></div></section>
      <p class="note">Research prototype. Not for diagnostic purposes.</p>
    </div>`;
}
