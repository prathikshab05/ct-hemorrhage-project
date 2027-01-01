"""Collect the training scans and fix which ones are only used for testing.

Downloads the BHSD volumes that are not on this computer yet, then writes the
split files for src/train_expanded.py. CT-ICH scans are read where they are and
never leave this computer.
"""

import argparse
import csv
import io
import os
import random
import shutil
import struct
import time
import urllib.request
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import nibabel as nib
import numpy as np

from evaluate_false_alarms import read_labels, scan_key

ARCHIVE = "https://huggingface.co/datasets/Wendy-Fly/BHSD/resolve/main/label_192.zip"
FIELDS = ("patient_id", "scan", "mask", "source", "has_bleed", "split")


def download(url, span):
    for attempt in range(4):
        try:
            request = urllib.request.Request(url, headers={"Range": f"bytes={span}"})
            with urllib.request.urlopen(request, timeout=60) as response:
                if response.status != 206:
                    raise OSError("The server ignored the partial download request.")
                return response.read(), int(response.headers["Content-Range"].split("/")[-1])
        except OSError:
            if attempt == 3:
                raise
            time.sleep(2 ** attempt)


class ArchiveEnd(io.RawIOBase):
    """The end of a remote ZIP, which is all that zipfile needs to list it."""

    def __init__(self, url):
        self.tail, self.size = download(url, "-1000000")
        self.position = 0

    def seekable(self):
        return True

    def tell(self):
        return self.position

    def seek(self, offset, whence=0):
        self.position = offset + (0, self.position, self.size)[whence]
        return self.position

    def read(self, count=-1):
        start = self.position - (self.size - len(self.tail))
        if start < 0:
            raise OSError("Unexpected archive layout.")
        data = self.tail[start:] if count < 0 else self.tail[start:start + count]
        self.position += len(data)
        return data


def member(url, info, end):
    """Download one file from the archive and check it."""
    raw, _ = download(url, f"{info.header_offset}-{end - 1}")
    name_length, extra_length = struct.unpack("<HH", raw[26:30])
    start = 30 + name_length + extra_length
    data = raw[start:start + info.compress_size]
    if info.compress_type == zipfile.ZIP_DEFLATED:
        data = zlib.decompress(data, -15)
    if zlib.crc32(data) != info.CRC:
        raise OSError(f"Damaged download: {info.filename}")
    return data


def read_image(data):
    return nib.Nifti1Image.from_bytes(zlib.decompress(data, 31))


def fetch_bhsd(url, folder, cached):
    """Return the names of every usable BHSD pair in folder, downloading what is missing."""
    with zipfile.ZipFile(ArchiveEnd(url)) as archive:
        entries = sorted(archive.infolist(), key=lambda info: info.header_offset)
        ends = [info.header_offset for info in entries[1:]] + [archive.start_dir]
    files = {info.filename: (info, end) for info, end in zip(entries, ends)}
    images, masks = "label_192/images/", "label_192/ground truths/"
    names = sorted(name.removeprefix(images) for name in files
                   if name.startswith(images) and name.endswith(".nii.gz")
                   and masks + name.removeprefix(images) in files)
    folder.mkdir(parents=True, exist_ok=True)

    def fetch(name):
        targets = folder / f"scan-{name}", folder / f"mask-{name}"
        if all(path.is_file() for path in targets):
            return name
        for source in cached:
            found = source / targets[0].name, source / targets[1].name
            if all(path.is_file() for path in found):
                for path, target in zip(found, targets):
                    shutil.copyfile(path, target)
                return name
        try:
            scan_bytes = member(url, *files[images + name])
            scan, mask = read_image(scan_bytes), read_image(member(url, *files[masks + name]))
            if scan.shape != mask.shape or not np.allclose(scan.affine, mask.affine, atol=0.01):
                print(f"  Skipped {name}: the scan and mask do not line up", flush=True)
                return None
            # Published subtype labels become one foreground mask.
            binary = (np.asanyarray(mask.dataobj) > 0).astype(np.uint8)
            partial = folder / f"partial-{name}"
            nib.save(nib.Nifti1Image(binary, mask.affine), partial)
            os.replace(partial, targets[1])
            partial.write_bytes(scan_bytes)
            os.replace(partial, targets[0])
            print(f"  Downloaded {name}", flush=True)
            return name
        except (OSError, ValueError, zlib.error, nib.filebasedimages.ImageFileError) as error:
            print(f"  Skipped {name}: {error}", flush=True)
            return None

    with ThreadPoolExecutor(max_workers=6) as pool:
        return [name for name in pool.map(fetch, names) if name]


def identifiers(name):
    """ID_a_ID_b.nii.gz -> (a, b). Volumes that share either one stay together."""
    return tuple(name.removeprefix("scan-").removesuffix(".nii.gz").split("_")[1::2])


def split_bhsd(names, reserved, validation_share=0.12):
    """Keep every volume related to a test scan out of training."""
    groups = {}
    for name in names:
        if reserved.isdisjoint(identifiers(name)):
            groups.setdefault(identifiers(name)[0], []).append(name)
    order = random.Random(31).sample(sorted(groups), len(groups))
    validation = set(order[:max(1, round(len(order) * validation_share))])
    return [(group, name, "validation" if group in validation else "train")
            for group in sorted(groups) for name in groups[group]]


def split_ct_ich(labels):
    """Half of the scans, balanced by label, are only ever used for testing."""
    splits = {}
    for has_bleed in (False, True):
        keys = sorted((key for key, bleed in labels.items() if bleed == has_bleed), key=lambda k: (len(k), k))
        random.Random(31).shuffle(keys)
        test = len(keys) // 2
        validation = test + round((len(keys) - test) * 0.35)
        for index, key in enumerate(keys):
            splits[key] = "test" if index < test else "validation" if index < validation else "train"
    return splits


def read_manifest(path):
    with path.open(newline="", encoding="utf-8-sig") as source:
        return list(csv.DictReader(source))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path("data"))
    parser.add_argument("--archive", default=ARCHIVE)
    args = parser.parse_args()
    data, output = args.data, args.data / "training"
    previous = data / "bhsd-expanded-v2"
    labels_path = next(iter(sorted((data / "ct-ich").rglob("hemorrhage_diagnosis_raw_ct.csv"))), None)
    if labels_path is None:
        parser.error(f"No CT-ICH labels found under {data / 'ct-ich'}.")

    print("Getting BHSD volumes", flush=True)
    bhsd = data / "bhsd-full"
    names = fetch_bhsd(args.archive, bhsd, [previous, data / "bhsd-expanded", data / "bhsd-pilot"])
    tests = {name: read_manifest(previous / f"held-out-{name}.csv") for name in ("original", "fresh")}
    reserved = {part for rows in tests.values() for row in rows for part in identifiers(row["scan"])}
    source = data / "annotated_case" / "source.txt"
    if source.is_file():
        reserved.update(identifiers(source.read_text().splitlines()[1].rsplit("/", 1)[-1]))

    def row(patient, scan, mask, origin, bleed, split):
        paths = [os.path.relpath(path, output).replace("\\", "/") for path in (scan, mask)]
        return dict(zip(FIELDS, (patient, *paths, origin, int(bleed), split)))

    rows = [row(f"bhsd-{group}", bhsd / f"scan-{name}", bhsd / f"mask-{name}", "bhsd", True, split)
            for group, name, split in split_bhsd(names, reserved)]
    test_rows = []
    labels = read_labels(labels_path)
    splits = split_ct_ich(labels)
    for scan in sorted((labels_path.parent / "ct_scans").glob("*.nii*")):
        key = scan_key(scan.name.split(".")[0])
        mask = labels_path.parent / "masks" / scan.name
        if key in labels and mask.is_file():
            entry = row(f"ct-ich-{key}", scan, mask, "ct-ich", labels[key], splits[key])
            (test_rows if splits[key] == "test" else rows).append(entry)

    output.mkdir(parents=True, exist_ok=True)
    for name, content in (("development.csv", rows), ("ct-ich-test.csv", test_rows)):
        with (output / name).open("w", newline="", encoding="utf-8") as target:
            writer = csv.DictWriter(target, FIELDS)
            writer.writeheader()
            writer.writerows(content)
    for origin in ("bhsd", "ct-ich"):
        for split in ("train", "validation", "test"):
            group = [r for r in rows + test_rows if r["source"] == origin and r["split"] == split]
            if group:
                bleeds = sum(r["has_bleed"] for r in group)
                print(f"{origin} {split}: {len(group)} scans, {bleeds} with a bleed, {len(group) - bleeds} without")
    print(f"Wrote the split files to {output}")


if __name__ == "__main__":
    main()
