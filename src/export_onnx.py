"""Export the bundled PyTorch checkpoints to ONNX for the browser app in web/.

Run this again whenever a checkpoint under assets/checkpoints/ changes:

    pip install onnx
    python src/export_onnx.py
"""

import json
from pathlib import Path

import torch

from research_model import LABELS, load_model
from train_segmentation import SEGMENTERS

ROOT = Path(__file__).resolve().parents[1]
CHECKPOINTS = ROOT / "assets" / "checkpoints"
OUTPUT = ROOT / "web" / "public" / "models"


def export(model, shape, path):
    torch.onnx.export(
        model, torch.zeros(shape), str(path), input_names=["input"], output_names=["logits"],
        dynamic_axes={"input": {0: "batch"}, "logits": {0: "batch"}}, opset_version=17, dynamo=False,
    )


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    export(load_model(CHECKPOINTS / "ct-expanded-spatial.pt"), (1, 3, 96, 96), OUTPUT / "classifier.onnx")

    saved = torch.load(CHECKPOINTS / "ct-segmenter-context-expanded.pt", map_location="cpu", weights_only=True)
    if saved["input_size"] != 128 or saved["input_channels"] != 3 or saved["architecture"] != "context-unet":
        raise ValueError("The browser app expects a 128x128 context U-Net with three input slices.")
    segmenter = SEGMENTERS[saved["architecture"]](saved["input_channels"])
    segmenter.load_state_dict(saved["weights"])
    export(segmenter.eval(), (2, 3, 128, 128), OUTPUT / "segmenter.onnx")

    settings = {"labels": LABELS, "threshold": float(saved["threshold"])}
    (OUTPUT / "models.json").write_text(json.dumps(settings, indent=2) + "\n", encoding="utf-8")
    print(f"Exported both models to {OUTPUT}")


if __name__ == "__main__":
    main()
