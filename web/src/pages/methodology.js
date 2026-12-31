import { benchmarks, rail } from "../ui.js";

const REPOSITORY = "https://github.com/prathikshab05/ct-hemorrhage-project";

export function methodology(root) {
  root.innerHTML = `
    ${rail()}
    <div class="heading"><h1>Methodology</h1><a class="button" href="${REPOSITORY}">View source on GitHub</a></div>
    <p class="note">Research prototype. Not for diagnostic purposes.</p>
    <div class="method-grid">
      <section class="card">
        <h2>Data sources</h2>
        <p><strong>BHSD</strong> supplied CT volumes with voxel-level annotations for the segmentation experiment. <strong>RSNA</strong> supplied labeled DICOM slices for a separate classifier.</p>
        <details><summary>Dataset links and image credits</summary><ul>
          <li><a href="https://huggingface.co/datasets/Wendy-Fly/BHSD">Brain Hemorrhage Segmentation Dataset</a></li>
          <li><a href="https://www.kaggle.com/competitions/rsna-intracranial-hemorrhage-detection">RSNA Intracranial Hemorrhage Detection</a></li>
          <li><a href="https://doi.org/10.3389/fnimg.2023.1157565">Seg-CQ500 figure used on the landing page</a></li>
        </ul></details>
      </section>
      <section class="card">
        <h2>Training and validation</h2>
        <p><strong>2D U-Net</strong> · three adjacent axial slices → center-slice mask. The expanded run used 59 volumes for training, 15 for threshold selection, and two holdouts of 8 and 12 volumes.</p>
        <details><summary>Training and split details</summary>
          <p>The model trained for eight epochs with AdamW, horizontal flips, and a combined weighted binary cross-entropy and Dice loss. Hemorrhage subtypes share one foreground label. Archive identifiers were used for grouping because distinct patient identities could not be verified.</p>
        </details>
      </section>
      <section class="card limits">
        <h2>Current limitations</h2>
        <p>Overlap varied substantially across both test sets. All contained annotated hemorrhage, so scan-level specificity was unmeasured.</p>
        <details><summary>What the evaluation can tell us</summary>
          <p>The evaluation gives a preliminary measure of mask overlap on this held-out subset. It does not establish performance on bleed-negative scans, across hospitals, or for individual hemorrhage subtypes. The classifier’s scores are uncalibrated.</p>
        </details>
      </section>
    </div>
    ${benchmarks()}
    <details class="card"><summary>Find the training and evaluation code</summary><ul>
      <li><a href="${REPOSITORY}/blob/main/src/train_segmentation.py">Segmentation trainer</a></li>
      <li><a href="${REPOSITORY}/blob/main/src/evaluate_segmentation.py">Native-grid evaluator</a></li>
      <li><a href="${REPOSITORY}#segmentation-evaluation">Reproduction steps and experiment notes</a></li>
    </ul></details>`;
}
