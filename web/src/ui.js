export const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const number = (value) => value.toLocaleString("en-US");
export const SALMON = [226, 122, 104];
export const BLUE = [60, 150, 255];
export const FILE_TYPES = ".nii,.gz,.nii.gz,.dcm";

export const slider = (id, label, { min, max, value, unit = "" }) => `
  <div class="field">
    <label for="${id}">${label}</label><output for="${id}" id="${id}-value">${value}${unit}</output>
    <input type="range" id="${id}" min="${min}" max="${max}" value="${value}" data-unit="${unit}">
  </div>`;

const fillTrack = (input) => {
  const share = (input.value - input.min) / (input.max - input.min || 1);
  input.style.setProperty("--fill", `${share * 100}%`);
};

export function onSlide(root, id, callback) {
  const input = root.querySelector(`#${id}`);
  const output = root.querySelector(`#${id}-value`);
  const refresh = () => {
    if (output) output.textContent = input.value + (input.dataset.unit ?? "");
    fillTrack(input);
  };
  input.addEventListener("input", () => {
    refresh();
    callback(Number(input.value));
  });
  refresh();
  return (value) => {
    input.value = value;
    refresh();
  };
}

export const segments = (name, legend, options, selected) => `
  <fieldset class="segments"><legend>${legend}</legend><div>
    ${options.map((option) => `<label><input type="radio" name="${name}" value="${option}"${option === selected ? " checked" : ""}><span>${option}</span></label>`).join("")}
  </div></fieldset>`;

export const toggle = (id, label, swatch, { checked, disabled }) => `
  <label class="toggle"><i class="swatch ${swatch}"></i><span>${label}</span>
    <input type="checkbox" role="switch" id="${id}"${checked ? " checked" : ""}${disabled ? " disabled" : ""}></label>`;

export const button = (label, type = "") => `<label class="button ${type}" data-warm>${label}<input type="file" class="open-file" accept="${FILE_TYPES}"></label>`;

// The published three-plane example, shown on the start page and the upload page.
export const film = (image) => `
  <figure class="film">
    <div class="views">${["Axial", "Coronal", "Sagittal"].map((plane, i) => `
      <div><div class="crop" style="--i:${i}"><img src="${image}" alt="${plane} head CT with a reference hemorrhage annotation"></div><p>${plane}</p></div>`).join("")}
    </div>
    <figcaption>
      <span><i class="swatch"></i>Bleeding, marked by the dataset’s annotators</span>
      <span><i class="swatch outline"></i>Inside of the skull, outlined by the source paper’s model</span>
      <span class="credit">Cropped from <a href="https://doi.org/10.3389/fnimg.2023.1157565">Spahr et al. (2023), Fig. 1B</a>, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></span>
    </figcaption>
  </figure>`;

const bar = (label, value, current) => `
  <div class="bar"><span>${label}</span><div class="track"><div class="${current ? "current" : ""}" style="width:${value * 100}%"></div></div><b>${value.toFixed(3)}</b></div>`;

export const benchmarks = () => `
  <div class="benchmarks">
    <h3>Original 8 test scans</h3>
    ${bar("Previous model", 0.354)}${bar("Current model", 0.495, true)}
    <h3>12 additional test scans</h3>
    ${bar("Previous model", 0.267)}${bar("Current model", 0.351, true)}
  </div>`;

export const scoreList = (scores) => `
  <p class="label">Any hemorrhage, raw score</p>
  <p class="figure">${scores.any.toFixed(3)}</p>
  <div class="scores">${Object.entries(scores).filter(([label]) => label !== "any").map(([label, value]) => `
    <div><span>${label[0].toUpperCase()}${label.slice(1)}</span><b>${value.toFixed(3)}</b><div class="track"><div style="width:${value * 100}%"></div></div></div>`).join("")}</div>`;
