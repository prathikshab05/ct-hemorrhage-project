export const REGIONS = [
  { name: "Frontal lobe", x: 24, y: 36, place: "Front of the cerebrum", job: "Helps with planning, decision-making, and voluntary movement.",
    example: "decide to lift one finger, then lift it.", clue: "Which part helps you plan and decide?" },
  { name: "Parietal lobe", x: 59, y: 22, place: "Upper rear part of the cerebrum", job: "Processes touch and helps you keep track of where your body is in space.",
    example: "close your eyes and touch your nose.", clue: "Which part tracks touch and where your body is?" },
  { name: "Temporal lobe", x: 46, y: 63, place: "Lower side of the cerebrum", job: "Supports hearing, memory, and understanding language.",
    example: "recall a song you know well.", clue: "Which part supports hearing and memory?" },
  { name: "Occipital lobe", x: 82, y: 47, place: "Back of the cerebrum", job: "Processes visual information.",
    example: "look around and name a color you see.", clue: "Which part handles what you see?" },
  { name: "Cerebellum", x: 70, y: 76, place: "Below the back of the cerebrum", job: "Helps coordinate movements and maintain balance.",
    example: "stand on one foot for a moment, next to something steady.", clue: "Which part helps you keep your balance?" },
];

// From outside to inside. Blood sits just under the layer named in `after`, or inside the one named in `within`.
export const LAYERS = ["Skull", "Dura", "Arachnoid", "Brain tissue", "Ventricles"];

export const BLEEDS = [
  { name: "Epidural", after: "Skull", where: "Between the skull and the dura", look: "The dura is the brain’s tough outer lining. Blood that pushes it off the skull often forms a lens shape on CT." },
  { name: "Subdural", after: "Dura", where: "Between the dura and the arachnoid", look: "Blood spreads along the surface of the brain, so it often looks like a thin crescent. Thin ones can blend into the skull." },
  { name: "Subarachnoid", after: "Arachnoid", where: "Between the arachnoid and the brain’s surface", look: "This space normally holds fluid. Blood here follows the grooves of the brain." },
  { name: "Intraparenchymal", within: "Brain tissue", where: "Inside the brain tissue", look: "Blood collects within the brain itself, often as a bright patch." },
  { name: "Intraventricular", within: "Ventricles", where: "Inside the ventricles", look: "The ventricles are fluid-filled spaces deep in the brain. Blood makes these usually dark spaces look bright." },
];

// [level, width, what it is for]
export const WINDOWS = {
  Brain: [40, 80, "Shows small differences between brain, fluid and blood."],
  Subdural: [80, 200, "A wider range, so thin blood next to the skull stands out more."],
  Bone: [600, 2800, "Shows the skull clearly, while the brain turns flat gray."],
};

export const TERMS = [
  ["Axial", "A horizontal slice through the head."],
  ["Coronal", "A slice that separates the front and back."],
  ["Sagittal", "A slice that separates left and right."],
  ["Hounsfield unit (HU)", "A value on the CT scale that measures how strongly tissue attenuates X-rays relative to water."],
  ["Window width and level", "Width sets the range of CT values mapped to shades of gray. Level sets the center of that range."],
  ["Voxel", "A pixel’s three-dimensional counterpart in a CT volume."],
  ["Intracranial hemorrhage", "Bleeding anywhere inside the skull."],
  ["Classification", "The DICOM classifier returns experimental scores for whether a slice contains hemorrhage and for each subtype."],
  ["Segmentation", "The volume model marks individual pixels on axial slices. The marks form a predicted mask."],
  ["Reference annotation", "The labeled region used to compare against the model’s mask."],
  ["Dice score", "How much two masks overlap, from 0 for no overlap to 1 for identical nonempty masks."],
  ["False alarm", "A scan without a bleed where the model still marks something."],
];
