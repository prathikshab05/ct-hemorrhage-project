// Region pins: [name, left %, top %, location, function].
export const REGIONS = [
  [
    "Frontal lobe",
    24,
    36,
    "Front of the cerebrum",
    "Helps with planning, decision-making, and voluntary movement."
  ],
  [
    "Parietal lobe",
    59,
    22,
    "Upper rear part of the cerebrum",
    "Processes touch and helps you keep track of where your body is in space."
  ],
  [
    "Temporal lobe",
    46,
    63,
    "Lower side of the cerebrum",
    "Supports hearing, memory, and understanding language."
  ],
  [
    "Occipital lobe",
    82,
    47,
    "Back of the cerebrum",
    "Processes visual information."
  ],
  [
    "Cerebellum",
    70,
    76,
    "Below the back of the cerebrum",
    "Helps coordinate movements and maintain balance."
  ]
];

export const GLOSSARY = {
  "CT and scan planes": [
    [
      "Axial",
      "A horizontal slice through the head."
    ],
    [
      "Coronal",
      "A slice that separates the front and back."
    ],
    [
      "Sagittal",
      "A slice that separates left and right."
    ],
    [
      "Hounsfield unit (HU)",
      "A value on the CT scale that measures how strongly tissue attenuates X-rays relative to water."
    ],
    [
      "Window width and level",
      "Width sets the range of CT values mapped to shades of gray. Level sets the center of that range."
    ]
  ],
  "Hemorrhage labels": [
    [
      "Intracranial hemorrhage",
      "Bleeding anywhere inside the skull."
    ],
    [
      "Epidural",
      "Bleeding between the skull and the dura, the outermost protective membrane."
    ],
    [
      "Subdural",
      "Bleeding between the dura and the arachnoid membrane."
    ],
    [
      "Subarachnoid",
      "Bleeding into the fluid-filled space between the arachnoid and pia membranes."
    ],
    [
      "Intraparenchymal",
      "Bleeding within brain tissue."
    ],
    [
      "Intraventricular",
      "Bleeding into the brain’s fluid-filled ventricles."
    ]
  ],
  "Model and evaluation": [
    [
      "Classification",
      "The DICOM classifier returns experimental scores for whether a slice contains hemorrhage and for each subtype."
    ],
    [
      "Segmentation",
      "The volume model marks individual pixels on axial slices. The marks form a predicted mask."
    ],
    [
      "Reference annotation",
      "The labeled region used to compare against the model’s mask."
    ],
    [
      "Voxel",
      "A pixel’s three-dimensional counterpart in a CT volume."
    ],
    [
      "Dice score",
      "How much two masks overlap, from 0 for no overlap to 1 for identical nonempty masks."
    ]
  ]
};
