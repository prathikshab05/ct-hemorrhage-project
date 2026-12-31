"""Write synthetic scans plus the Python app's results for them, used by parity.test.js.

Run from the repository root with the packages in src/requirements.txt:

    python web/tests/make_fixtures.py
"""

import gzip
import io
import json
import sys
from pathlib import Path

import nibabel as nib
import numpy as np
from pydicom.dataset import FileDataset, FileMetaDataset
from pydicom.uid import CTImageStorage, ExplicitVRLittleEndian, RLELossless, generate_uid

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src"))
OUTPUT = Path(__file__).with_name("fixtures")
CHECKPOINTS = ROOT / "assets" / "checkpoints"

from predict_segmentation import predict_mask  # noqa: E402
from research_model import load_model, score_slice  # noqa: E402
from viewer_app import volume_section  # noqa: E402


def head(shape, rng):
    """An ellipsoid skull with brain-like noise and one bright bleed (HU)."""
    grid = np.meshgrid(*(np.linspace(-1, 1, n) for n in shape), indexing="ij")
    radius = np.sqrt((grid[0] / 0.75) ** 2 + (grid[1] / 0.9) ** 2 + (grid[2] / 1.6) ** 2)
    volume = np.full(shape, -1000.0)
    volume[radius < 1] = 900
    brain = radius < 0.9
    volume[brain] = 33 + rng.normal(0, 4, brain.sum())
    bleed = ((grid[0] - 0.3) / 0.2) ** 2 + ((grid[1] + 0.1) / 0.28) ** 2 + (grid[2] / 0.6) ** 2 < 1
    volume[bleed] = 68 + rng.normal(0, 4, bleed.sum())
    return volume


def write_volume(name, scan):
    data = gzip.compress(scan.to_bytes(), mtime=0)
    (OUTPUT / f"{name}.nii.gz").write_bytes(data)
    canonical = nib.as_closest_canonical(nib.Nifti1Image.from_bytes(gzip.decompress(data)))
    values = canonical.get_fdata(dtype=np.float32)
    mask = predict_mask(canonical, CHECKPOINTS / "ct-segmenter-context-expanded.pt")
    packed = np.packbits(mask.ravel(order="F"))
    (OUTPUT / f"{name}.mask.gz").write_bytes(gzip.compress(packed.tobytes(), mtime=0))
    probes = [[int(rng_i) for rng_i in np.random.default_rng(i).integers(0, canonical.shape)] for i in range(40)]
    sections = {}
    for plane, axis in (("Axial", 2), ("Coronal", 1), ("Sagittal", 0)):
        view = volume_section(values, axis, values.shape[axis] // 3)
        sections[plane] = {"shape": view.shape, "corner": view[:3, :5].tolist(), "sum": float(view.sum(dtype=np.float64))}
    return {
        "shape": canonical.shape, "affine": canonical.affine[:3].tolist(), "marked": int(mask.sum()),
        "spacing": [float(v) for v in nib.affines.voxel_sizes(canonical.affine)],
        "probes": [[*p, float(values[tuple(p)])] for p in probes], "sections": sections,
    }


def write_dicom(name, hu, compress=False, photometric="MONOCHROME2"):
    meta = FileMetaDataset()
    meta.MediaStorageSOPClassUID = CTImageStorage
    meta.MediaStorageSOPInstanceUID = generate_uid(entropy_srcs=[name])
    meta.TransferSyntaxUID = ExplicitVRLittleEndian
    scan = FileDataset(None, {}, file_meta=meta, preamble=b"\0" * 128)
    scan.SOPClassUID, scan.SOPInstanceUID = CTImageStorage, meta.MediaStorageSOPInstanceUID
    scan.Modality, scan.PhotometricInterpretation = "CT", photometric
    scan.Rows, scan.Columns = hu.shape
    scan.SamplesPerPixel, scan.BitsAllocated, scan.BitsStored, scan.HighBit = 1, 16, 16, 15
    scan.PixelRepresentation, scan.RescaleSlope, scan.RescaleIntercept = 1, 1, -24
    scan.PixelData = (np.round(hu) + 24).astype("<i2").tobytes()
    if compress:
        scan.compress(RLELossless, generate_instance_uid=False)
    buffer = io.BytesIO()
    scan.save_as(buffer, enforce_file_format=True)
    (OUTPUT / f"{name}.dcm").write_bytes(buffer.getvalue())
    return score_slice(load_model(CHECKPOINTS / "ct-expanded-spatial.pt"), buffer.getvalue())


def main():
    OUTPUT.mkdir(exist_ok=True)
    rng = np.random.default_rng(7)
    volume = np.round(head((150, 170, 11), rng)).astype(np.int16)

    # Tilted, stored left-to-right and front-to-back flipped, with an intensity scale.
    tilt = np.radians(12)
    rotation = np.array([[1, 0, 0], [0, np.cos(tilt), -np.sin(tilt)], [0, np.sin(tilt), np.cos(tilt)]])
    affine = np.eye(4)
    affine[:3, :3] = rotation @ np.diag([-1.2, -1.1, 5])
    affine[:3, 3] = [90, 100, -30]
    tilted = nib.Nifti1Image((volume + 1024).astype(np.int16), affine)
    tilted.header.set_slope_inter(1, -1024)

    # Stored with permuted axes and only a quaternion orientation.
    permuted = nib.Nifti1Image(volume.transpose(2, 0, 1).copy(), None)
    axes = np.array([[0, 1.2, 0, -80], [0, 0, 1.1, -90], [5, 0, 0, -20], [0, 0, 0, 1.0]])
    permuted.set_sform(None, 0)
    permuted.set_qform(axes, 1)

    axial = head((256, 230, 3), rng)[:, :, 1].T
    expected = {
        "volumes": {"tilted": write_volume("tilted", tilted), "permuted": write_volume("permuted", permuted)},
        "slices": {
            "plain": write_dicom("plain", axial),
            "rle": write_dicom("rle", axial, compress=True, photometric="MONOCHROME1"),
        },
    }
    (OUTPUT / "expected.json").write_text(json.dumps(expected) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
