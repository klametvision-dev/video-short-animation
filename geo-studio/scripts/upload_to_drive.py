#!/usr/bin/env python3
"""Copies a finished project to Google Drive with rclone, then verifies what arrived.

    python scripts/upload_to_drive.py output/<slug>/ [--local-only]
    python scripts/upload_to_drive.py --check          # connectivity only; creates GeoStudio/

Destination: gdrive:GeoStudio/<slug>/

If rclone or the gdrive: remote is missing or unreachable, this warns and exits 0, so it never
fails a finished render: the files stay in output/<slug>/. It exits 1 only for a bad argument, or
when an upload to a working Drive did not arrive complete.
"""
from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

from storyboard import OUTPUT, StoryboardError, project_dir

REMOTE = "gdrive:"
BASE = f"{REMOTE}GeoStudio"
DELIVERABLES = ("final.mp4", "storyboard.json", "timestamps.json", "master_audio.wav", "credits.txt")

RECONNECT = f"""\
  Reconnect Google Drive:
    - remote exists but its login expired:  rclone config reconnect {REMOTE}
    - no remote in this container yet:      rclone config   (name it "gdrive", type "drive")
    - no browser here: run  rclone authorize "drive"  on your own computer and paste the token
      when rclone config asks for it.
    - rclone missing:                       apt-get install -y rclone   (or https://rclone.org/install/)
  Cloud containers are temporary, so ~/.config/rclone/rclone.conf has to be restored in each new one.
  The config holds a login token: never commit it."""


class DriveUnavailable(Exception):
    pass


def rclone(*args: str, timeout: int = 60) -> str:
    try:
        r = subprocess.run(["rclone", *args, "--retries", "2", "--low-level-retries", "3"],
                           capture_output=True, text=True, timeout=timeout, stdin=subprocess.DEVNULL)
    except subprocess.TimeoutExpired:
        raise DriveUnavailable(f"rclone {args[0]} timed out") from None
    if r.returncode:
        lines = r.stderr.strip().splitlines() or ["unknown error"]
        raise DriveUnavailable(f"rclone {args[0]} failed: {lines[-1]}")
    return r.stdout


def connect() -> None:
    """Raises DriveUnavailable unless gdrive:GeoStudio/ can be used right now."""
    if not shutil.which("rclone"):
        raise DriveUnavailable("rclone is not installed in this container")
    if REMOTE not in rclone("listremotes").split():
        raise DriveUnavailable(f"no {REMOTE} remote is configured in this container")
    rclone("lsd", REMOTE)
    rclone("mkdir", BASE)  # does nothing if the folder exists


def upload(folder: Path) -> bool:
    slug, dest = folder.name, f"{BASE}/{folder.name}/"
    files = {n: (folder / n).stat().st_size for n in DELIVERABLES if (folder / n).is_file()}
    if "final.mp4" not in files:
        print(f"error: {folder}/final.mp4 does not exist; render first", file=sys.stderr)
        return False
    includes = [a for n in files for a in ("--include", f"/{n}")]
    print(f"Uploading {slug} -> {dest}", flush=True)
    copied = subprocess.run(["rclone", "copy", str(folder), dest, *includes, "--progress"],
                            stdin=subprocess.DEVNULL).returncode == 0

    listing = rclone("lsf", dest, "--files-only", "--format", "sp", "--separator", "\t")
    remote = {name: int(size) for size, name in
              (line.split("\t", 1) for line in listing.splitlines())}
    complete = copied
    for name, size in files.items():
        good = remote.get(name) == size
        complete &= good
        print(f"  {'ok     ' if good else 'MISSING'} {name:<18} {size / 1e6:8.2f} MB")
    print(f"UPLOAD {'VERIFIED' if complete else 'INCOMPLETE'}: {dest}")
    return complete


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("project", nargs="?", help="output/<slug>/ or just the slug")
    ap.add_argument("--local-only", action="store_true", help="keep the files here, upload nothing")
    ap.add_argument("--check", action="store_true", help="test the connection and exit")
    args = ap.parse_args()

    folder = None
    if not args.check:
        if not args.project:
            ap.error("give output/<slug>/ or --check")
        try:
            folder = project_dir(Path(args.project).name)
        except StoryboardError as e:
            ap.error(str(e))
        if not folder.is_dir():
            ap.error(f"no such project: {folder.relative_to(OUTPUT.parent)}")
        if args.local_only:
            print(f"UPLOAD SKIPPED (--local-only): files are in {folder}")
            return 0
    try:
        connect()
        if args.check:
            print(f"DRIVE CONNECTED: {BASE}/ is ready")
            return 0
        return 0 if upload(folder) else 1
    except DriveUnavailable as e:
        where = f"\n  Your files are safe in {folder}" if folder else ""
        print(f"WARNING: DRIVE NOT CONNECTED, nothing confirmed as uploaded: {e}{where}\n{RECONNECT}",
              file=sys.stderr)
        return 0


if __name__ == "__main__":
    sys.exit(main())
