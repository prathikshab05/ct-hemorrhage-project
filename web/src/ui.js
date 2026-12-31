export const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const number = (value) => value.toLocaleString("en-US");

export const rail = (label = "SCIENTIFIC PROTOTYPE") => (
  `<div class="rail"><span>CT HEMORRHAGE</span><span>${label}</span></div>`
);

export const slider = (id, label, { min, max, value, unit = "" }) => `
  <div class="field">
    <label for="${id}">${label}</label><output for="${id}" id="${id}-value">${value}${unit}</output>
    <input type="range" id="${id}" min="${min}" max="${max}" value="${value}" data-unit="${unit}">
  </div>`;

export function onSlide(root, id, callback) {
  const input = root.querySelector(`#${id}`);
  const output = root.querySelector(`#${id}-value`);
  input.addEventListener("input", () => {
    output.textContent = input.value + input.dataset.unit;
    callback(Number(input.value));
  });
  return (value) => {
    input.value = value;
    output.textContent = input.value + input.dataset.unit;
  };
}

export const segments = (name, legend, options, selected) => `
  <fieldset class="segments"><legend>${legend}</legend><div>
    ${options.map((option) => `<label><input type="radio" name="${name}" value="${option}"${option === selected ? " checked" : ""}><span>${option}</span></label>`).join("")}
  </div></fieldset>`;

export const metric = (label, value) => `<div class="metric"><span>${label}</span><strong>${value}</strong></div>`;

export const benchmarks = () => `
  <section class="card benchmarks">
    <h2>Held-out segmentation results</h2>
    <div class="metrics">
      ${metric("Mean Dice", "0.495")}${metric("Mean voxel precision", "67.1%")}${metric("Mean voxel recall", "45.3%")}
    </div>
    <p class="note">Original holdout · 8 BHSD volumes. The previous model scored 0.354 mean Dice.</p>
    <p class="note">Fresh holdout · 12 BHSD volumes. Mean Dice rose from 0.267 to 0.351. Both cohorts contained only scans with annotated hemorrhage.</p>
  </section>`;

export const scoreList = (scores) => `
  ${metric("Any hemorrhage · raw score", scores.any.toFixed(3))}
  <h3>Subtype scores</h3>
  ${Object.entries(scores).filter(([label]) => label !== "any").map(([label, value]) => `
    <div class="score"><span>${label[0].toUpperCase()}${label.slice(1)} · ${value.toFixed(3)}</span>
      <progress max="1" value="${value}" aria-label="${label} score"></progress></div>`).join("")}`;
