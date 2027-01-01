// Every model number the site shows. Update this file after retraining.

export const MODEL = { size: 128, cutoff: 0.8 };

// Mean Dice per test set. The last entry is the model the site runs.
export const OVERLAP = [
  { title: "Original 8 test scans", scores: [["Previous model", 0.354], ["Current model", 0.495]] },
  { title: "12 additional test scans", scores: [["Previous model", 0.267], ["Current model", 0.351]] },
  { title: "36 scans from another hospital", scores: [["Current model", 0.252]] },
];

// CT-ICH scans without a bleed, and how many had more than each amount marked.
export const FALSE_ALARMS = {
  total: 39,
  marked: [
    { label: "Anything", text: "at least one voxel", count: 34 },
    { label: "Over 0.5 mL", text: "more than 0.5 mL", count: 22 },
    { label: "Over 1 mL", text: "more than 1 mL", count: 18 },
    { label: "Over 5 mL", text: "more than 5 mL", count: 11 },
  ],
};

export const SPLIT = [
  { label: "Training", count: 59, text: "The model learned from these." },
  { label: "Choosing the cutoff", count: 15, text: "Used to pick the score a pixel needs to be marked." },
  { label: "Testing", count: 20, text: "Kept out until the end, so the scores are a fair check." },
];
