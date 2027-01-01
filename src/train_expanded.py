"""Train the segmentation model on BHSD plus CT-ICH scans with and without a bleed.

Run src/prepare_training_data.py first. Progress is saved after every epoch, so
running the same command again continues where it stopped.
"""

import argparse
import csv
import math
import os
import time
from pathlib import Path

import nibabel as nib
import numpy as np
import torch
from torch import nn
from torch.optim.swa_utils import AveragedModel, get_ema_multi_avg_fn

from train_segmentation import ContextUNet, prepare_slices

THRESHOLDS = [round(0.3 + 0.05 * i, 2) for i in range(14)]


def read_case(row, folder, size):
    scan, mask = (nib.as_closest_canonical(nib.load(folder / row[key])) for key in ("scan", "mask"))
    if len(scan.shape) != 3 or scan.shape != mask.shape or not np.allclose(scan.affine, mask.affine, atol=0.01):
        raise ValueError(f"Scan and mask must share a 3D grid: {row['scan']}")
    if nib.aff2axcodes(scan.affine) != ("R", "A", "S"):
        raise ValueError(f"Expected an orientable axial volume: {row['scan']}")
    images = prepare_slices(scan.get_fdata(dtype=np.float32), 1, size)[:, 0].half()
    # BHSD masks use 0 and 1, CT-ICH masks use 0 and 255.
    marked = torch.from_numpy((np.asanyarray(mask.dataobj) > 0).astype(np.uint8).transpose(2, 1, 0).copy())
    labels = nn.functional.interpolate(marked[:, None], (size, size), mode="nearest-exact")[:, 0]
    pixel_ml = float(np.prod(nib.affines.voxel_sizes(scan.affine))) * np.prod(scan.shape[:2]) / size**2 / 1000
    return {"images": images, "labels": labels, "pixel_ml": pixel_ml, "source": row["source"],
            "has_bleed": row["has_bleed"] == "1"}


def stack(images, index, first, last):
    """Center slices with the slice before and after, repeated at the ends of a scan."""
    previous, following = torch.maximum(index - 1, first[index]), torch.minimum(index + 1, last[index])
    return torch.stack([images[previous], images[index], images[following]], dim=1).float()


def augment(images, labels):
    """Small random flips, rotations, scaling, shifts, and brightness changes."""
    count = len(images)
    angle = (torch.rand(count) - 0.5) * 0.5
    scale = 1 + (torch.rand(count) - 0.5) * 0.25
    flip = torch.where(torch.rand(count) < 0.5, -1.0, 1.0)
    shift = (torch.rand(count, 2) - 0.5) * 0.15
    cos, sin = angle.cos() * scale, angle.sin() * scale
    matrix = torch.stack([
        torch.stack([cos * flip, -sin, shift[:, 0]], dim=1),
        torch.stack([sin * flip, cos, shift[:, 1]], dim=1),
    ], dim=1)
    grid = nn.functional.affine_grid(matrix, images.shape, align_corners=False)
    images = nn.functional.grid_sample(images, grid, mode="bilinear", align_corners=False)
    labels = nn.functional.grid_sample(labels, grid, mode="nearest", align_corners=False)
    gain = 1 + (torch.rand(count, 1, 1, 1) - 0.5) * 0.2
    offset = (torch.rand(count, 1, 1, 1) - 0.5) * 0.1
    noise = torch.randn_like(images) * 0.03 * torch.rand(count, 1, 1, 1)
    return (images * gain + offset + noise).clamp(0, 1), labels


@torch.inference_mode()
def validate(model, cases):
    """Pick the cutoff that balances overlap on both datasets against false alarms."""
    model.eval()
    dice = {source: [] for source in {case["source"] for case in cases if case["has_bleed"]}}
    quiet = []
    for case in cases:
        count = len(case["images"])
        ends = torch.zeros(count, dtype=torch.long), torch.full((count,), count - 1)
        scores = torch.cat([model(stack(case["images"], index, *ends)).sigmoid()[:, 0]
                            for index in torch.arange(count).split(16)])
        target = case["labels"].bool()
        predicted = [scores >= threshold for threshold in THRESHOLDS]
        if case["has_bleed"]:
            dice[case["source"]].append([
                float(2 * (p & target).sum() / (p.sum() + target.sum()).clamp(min=1)) for p in predicted])
        else:
            # 1 when nothing is marked, 0.5 at 1 mL, close to 0 for large false marks.
            quiet.append([1 / (1 + int(p.sum()) * case["pixel_ml"]) for p in predicted])
    parts = {f"{source} Dice": np.mean(values, axis=0) for source, values in dice.items()}
    if quiet:
        parts["no-bleed score"] = np.mean(quiet, axis=0)
    total = np.mean(list(parts.values()), axis=0)
    best = int(total.argmax())
    return float(total[best]), THRESHOLDS[best], {name: float(value[best]) for name, value in parts.items()}


def save(path, content):
    partial = path.with_suffix(".partial")
    torch.save(content, partial)
    os.replace(partial, path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path, nargs="?", default=Path("data/training/development.csv"))
    parser.add_argument("--output", type=Path, default=Path("models/ct-segmenter-no-bleed.pt"))
    parser.add_argument("--epochs", type=int, default=30)
    parser.add_argument("--slices-per-epoch", type=int, default=4000)
    parser.add_argument("--size", type=int, choices=(128, 192), default=192)
    parser.add_argument("--width", type=int, default=16)
    args = parser.parse_args()
    if args.epochs < 1 or args.slices_per_epoch < 16:
        parser.error("Use at least one epoch and 16 slices per epoch.")
    if not args.manifest.is_file():
        parser.error(f"{args.manifest} not found. Run src/prepare_training_data.py first.")
    with args.manifest.open(newline="", encoding="utf-8") as source:
        rows = list(csv.DictReader(source))
    if any(row["split"] not in ("train", "validation") for row in rows):
        parser.error("The training file must not contain test scans.")
    patients = {split: {r["patient_id"] for r in rows if r["split"] == split} for split in ("train", "validation")}
    if patients["train"] & patients["validation"]:
        parser.error("A patient appears in both training and validation.")

    print(f"Loading {len(rows)} scans", flush=True)
    train, validation = [], []
    for row in rows:
        (train if row["split"] == "train" else validation).append(read_case(row, args.manifest.parent, args.size))
    images = torch.cat([case["images"] for case in train])
    labels = torch.cat([case["labels"] for case in train])
    lengths = torch.tensor([len(case["images"]) for case in train])
    starts = lengths.cumsum(0) - lengths
    first = starts.repeat_interleave(lengths)
    last = (starts + lengths - 1).repeat_interleave(lengths)
    has_bleed = torch.tensor([case["has_bleed"] for case in train]).repeat_interleave(lengths)
    train_count = len(train)
    del train
    marked = labels.flatten(1).any(dim=1).bool()
    # Half the batch shows a bleed, a quarter comes from scans with no bleed at all.
    weights = torch.zeros(len(images))
    for group, share in ((marked, 0.5), (~marked & has_bleed, 0.25), (~marked & ~has_bleed, 0.25)):
        if group.any():
            weights[group] = share / group.sum()
    print(f"{train_count} training scans ({len(images)} slices, {int(marked.sum())} with a bleed), "
          f"{len(validation)} validation scans", flush=True)

    torch.manual_seed(31)
    model = ContextUNet(3, args.width).to(memory_format=torch.channels_last)
    average = AveragedModel(model, multi_avg_fn=get_ema_multi_avg_fn(0.995), use_buffers=True)
    optimizer = torch.optim.AdamW(model.parameters(), lr=0.002, weight_decay=0.01)
    steps = args.slices_per_epoch // 16
    schedule = torch.optim.lr_scheduler.LambdaLR(optimizer, lambda step: min(1, (step + 1) / steps) * (
        0.02 + 0.98 * 0.5 * (1 + math.cos(math.pi * min(1, step / (steps * args.epochs))))))
    settings = {key: getattr(args, key) for key in ("epochs", "slices_per_epoch", "size", "width")}
    progress = args.output.with_suffix(".progress")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    start, best = 0, -1.0
    if progress.is_file():
        state = torch.load(progress, map_location="cpu", weights_only=True)
        if state["settings"] != settings:
            parser.error(f"{progress} is from a run with other settings. Move it away or choose another --output.")
        for item, name in ((model, "model"), (average, "average"), (optimizer, "optimizer"), (schedule, "schedule")):
            item.load_state_dict(state[name])
        start, best = state["epoch"], state["best"]
        print(f"Continuing after epoch {start}", flush=True)

    for epoch in range(start, args.epochs):
        began, losses = time.time(), []
        torch.manual_seed(1000 + epoch)
        model.train()
        for index in torch.multinomial(weights, steps * 16, replacement=True).split(16):
            x, y = augment(stack(images, index, first, last), labels[index][:, None].float())
            optimizer.zero_grad()
            logits = model(x.contiguous(memory_format=torch.channels_last))
            p = logits.sigmoid()
            dice_loss = 1 - (2 * (p * y).sum() + 1) / (p.sum() + y.sum() + 1)
            pixel_loss = nn.functional.binary_cross_entropy_with_logits(logits, y, pos_weight=torch.tensor(3.0))
            loss = pixel_loss + dice_loss
            loss.backward()
            optimizer.step()
            schedule.step()
            average.update_parameters(model)
            losses.append(loss.item())
        score, threshold, parts = validate(average, validation)
        if score > best:
            best = score
            save(args.output, {
                "architecture": "context-unet", "weights": average.module.state_dict(), "input_size": args.size,
                "input_channels": 3, "width": args.width, "threshold": threshold, "epoch": epoch + 1,
            })
        save(progress, {"model": model.state_dict(), "average": average.state_dict(),
                        "optimizer": optimizer.state_dict(), "schedule": schedule.state_dict(),
                        "epoch": epoch + 1, "best": best, "settings": settings})
        minutes = (time.time() - began) * (args.epochs - epoch - 1) / 60
        details = ", ".join(f"{name} {value:.3f}" for name, value in parts.items())
        print(f"Epoch {epoch + 1}/{args.epochs}: loss {np.mean(losses):.3f}, {details}, cutoff {threshold:.2f}"
              f"{' (best so far)' if score == best else ''}, about {minutes:.0f} min left", flush=True)
    print(f"Training finished. Best model saved to {args.output}")


if __name__ == "__main__":
    main()
