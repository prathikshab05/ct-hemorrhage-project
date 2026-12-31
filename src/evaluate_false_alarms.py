"""Measure how often the segmentation model marks head CTs that have no bleed."""

import argparse
import csv
import re
from pathlib import Path
from statistics import median

import nibabel as nib
import numpy as np

from predict_segmentation import predict_mask

DEFAULT_CHECKPOINT = (Path(__file__).resolve().parents[1]
                      / "assets" / "checkpoints" / "ct-segmenter-context-expanded.pt")


def scan_key(value):
    """Match IDs such as 49, 49.0, and 049."""
    value = str(value).strip()
    return str(int(float(value))) if re.fullmatch(r"\d+(\.0+)?", value) else value


def read_labels(path):
    """Return {scan: has_bleed} from per-slice or per-scan CT-ICH style labels."""
    with path.open(newline="", encoding="utf-8-sig") as source:
        reader = csv.DictReader(source)
        headers = reader.fieldnames or []
        names = {re.sub(r"[^a-z]", "", header.lower()): header for header in headers}
        patient = next((names[n] for n in names if n.startswith("patient")), None)
        no_bleed = next((names[n] for n in names if n.startswith("nohemorrhage")), None)
        if patient is None or no_bleed is None:
            raise ValueError(f"Expected patient number and No_Hemorrhage columns, found: {headers}")
        labels = {}
        for row in reader:
            if not (row[patient] or "").strip():
                continue
            value = (row[no_bleed] or "").strip()
            if value not in ("0", "1", "0.0", "1.0"):
                raise ValueError(f"No_Hemorrhage must be 0 or 1 for scan {row[patient]}.")
            key = scan_key(row[patient])
            # One slice with a bleed makes the whole scan positive.
            labels[key] = labels.get(key, False) or float(value) == 0
    return labels


def wilson_interval(count, total, z=1.96):
    share = count / total
    center = share + z * z / (2 * total)
    spread = z * (share * (1 - share) / total + z * z / (4 * total * total)) ** 0.5
    scale = 1 + z * z / total
    return max(0.0, (center - spread) / scale), min(1.0, (center + spread) / scale)


def measure(path, checkpoint):
    scan = nib.load(path)
    if len(scan.shape) != 3:
        raise ValueError("Expected a 3D volume.")
    values = scan.get_fdata(dtype=np.float32)
    # Air is about -1000 HU. Windowed 0-255 images would give meaningless masks.
    if values.min() > -200:
        raise ValueError("Intensities do not look like Hounsfield units.")
    marked = int(predict_mask(scan, checkpoint).sum())
    voxel_ml = float(np.prod(nib.affines.voxel_sizes(scan.affine))) / 1000
    return marked, marked * voxel_ml


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scans", type=Path, help="Folder of NIfTI scans named by patient number")
    parser.add_argument("labels", type=Path, help="CSV with patient number and No_Hemorrhage columns")
    parser.add_argument("--checkpoint", type=Path, default=DEFAULT_CHECKPOINT)
    parser.add_argument("--output", type=Path, default=Path("outputs/false-alarms.csv"))
    parser.add_argument("--volumes-ml", type=float, nargs="+", default=[0, 0.5, 1, 5],
                        help="Report scans whose marked volume is above each of these sizes")
    args = parser.parse_args()
    if not args.checkpoint.is_file():
        parser.error(f"No checkpoint found at {args.checkpoint}.")
    if any(cutoff < 0 for cutoff in args.volumes_ml):
        parser.error("Volume cutoffs cannot be negative.")
    try:
        labels = read_labels(args.labels)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    paths = sorted(p for p in args.scans.glob("*") if p.name.lower().endswith((".nii", ".nii.gz")))
    if not paths:
        parser.error(f"No NIfTI scans found in {args.scans}.")

    results, skipped = [], []
    for path in paths:
        name = re.sub(r"\.nii(\.gz)?$", "", path.name, flags=re.IGNORECASE)
        key = scan_key(name)
        if key not in labels:
            skipped.append((name, "no label"))
            continue
        try:
            marked, volume = measure(path, args.checkpoint)
        except (OSError, EOFError, ValueError, nib.filebasedimages.ImageFileError) as error:
            skipped.append((name, str(error)))
            continue
        results.append((name, labels[key], marked, volume))
        print(f"{name}: {'bleed' if labels[key] else 'no bleed'}, {volume:.2f} mL marked", flush=True)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", newline="", encoding="utf-8") as target:
        writer = csv.writer(target)
        writer.writerow(["scan", "has_bleed", "marked_voxels", "marked_ml"])
        writer.writerows((n, int(b), m, f"{v:.4f}") for n, b, m, v in results)

    print(f"\nScored {len(results)} scans, skipped {len(skipped)}")
    for name, reason in skipped:
        print(f"  Skipped {name}: {reason}")
    for has_bleed, title in ((False, "False alarms on scans without a bleed"),
                             (True, "Flagged scans with a bleed (anywhere in the scan)")):
        volumes = [v for _, bleed, _, v in results if bleed == has_bleed]
        print(f"\n{title}: {len(volumes)} scans")
        if not volumes:
            continue
        print(f"  Median marked volume {median(volumes):.2f} mL, largest {max(volumes):.2f} mL")
        for cutoff in args.volumes_ml:
            count = sum(v > cutoff for v in volumes)
            low, high = wilson_interval(count, len(volumes))
            print(f"  More than {cutoff:g} mL marked: {count}/{len(volumes)} "
                  f"({count / len(volumes):.0%}, 95% CI {low:.0%} to {high:.0%})")
    print(f"\nPer-scan results saved to {args.output}")


if __name__ == "__main__":
    main()
