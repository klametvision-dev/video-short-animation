#!/usr/bin/env python3
"""Storyboard loading and validation, shared by the other scripts.

    python scripts/storyboard.py <slug>     # validate only

Any error stops the pipeline.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "output"
SFX_DIR = ROOT / "assets" / "sfx"
MUSIC_DIR = ROOT / "assets" / "music"

EFFECTS = {"none", "beam", "arc", "distance", "pulse", "pin"}
RANGES = {"lat": (-85, 85), "lng": (-180, 180), "zoom": (0, 16), "pitch": (0, 75),
          "bearing": (-360, 360), "transition_sec": (0.5, 6)}
REQUIRED = ("id", "narration", *RANGES, "highlight_country", "extrude_terrain",
            "label", "3d_effect", "sfx")

# Mandatory cartography rule (see CLAUDE.md): the territory is Morocco, code MAR, always.
FORBIDDEN_TEXT = re.compile(
    r"western\s+sahara|sahara\s+occidental|sahrawi|saharawi|الصحراء الغربية", re.I)
FORBIDDEN_CODES = {"ESH", "EH", "SAH"}


class StoryboardError(Exception):
    pass


def project_dir(slug: str) -> Path:
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", slug):
        raise StoryboardError(f"slug must be lowercase letters, digits and hyphens: {slug!r}")
    return OUTPUT / slug


def read_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise StoryboardError(f"missing file: {path}") from None
    except json.JSONDecodeError as e:
        raise StoryboardError(f"invalid JSON in {path}: {e}") from None


def sfx_cues(scene: dict) -> list[dict]:
    """Normalises `sfx` (null | "name" | {name, at, gain_db} | list of those)."""
    raw = scene.get("sfx")
    if raw in (None, "", "none"):
        return []
    default_at = {"pop": "land", "riser": "end"}
    cues = []
    for item in raw if isinstance(raw, list) else [raw]:
        cue = {"name": item} if isinstance(item, str) else dict(item)
        cue["name"] = str(cue.get("name", "")).removesuffix(".wav")
        cue.setdefault("at", default_at.get(cue["name"], "start"))
        cue.setdefault("gain_db", 0)
        cues.append(cue)
    return cues


def _is_number(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def validate(board: dict) -> list[str]:
    errors: list[str] = []

    if board.get("format") not in ("9:16", "16:9"):
        errors.append('format must be "9:16" or "16:9"')
    if not str(board.get("title", "")).strip():
        errors.append("title is required")
    scenes = board.get("scenes")
    if not isinstance(scenes, list) or not scenes:
        return errors + ["scenes must be a non-empty list"]

    for match in FORBIDDEN_TEXT.finditer(json.dumps(board, ensure_ascii=False)):
        errors.append(f"cartography rule: remove {match.group(0)!r}; the territory is Morocco (MAR)")

    seen = set()
    for i, s in enumerate(scenes):
        where = f"scene {s.get('id', i)!r}"
        missing = [k for k in REQUIRED if k not in s]
        if missing:
            errors.append(f"{where}: missing {', '.join(missing)}")
            continue
        if not re.fullmatch(r"[A-Za-z0-9_-]+", str(s["id"])):
            errors.append(f"{where}: id may only use letters, digits, _ and -")
        if s["id"] in seen:
            errors.append(f"{where}: duplicate id")
        seen.add(s["id"])
        if not str(s["narration"]).strip():
            errors.append(f"{where}: narration is empty")
        for key, (lo, hi) in RANGES.items():
            if not _is_number(s[key]) or not lo <= s[key] <= hi:
                errors.append(f"{where}: {key} must be a number in [{lo}, {hi}]")
        codes = s["highlight_country"] or []
        for code in [codes] if isinstance(codes, str) else codes:
            if code in FORBIDDEN_CODES:
                errors.append(f"{where}: cartography rule: highlight MAR, not {code}")
            elif not re.fullmatch(r"[A-Z]{3}", str(code)):
                errors.append(f"{where}: highlight_country needs ISO3 codes, got {code!r}")
        terrain = s["extrude_terrain"]
        if not isinstance(terrain, bool) and not (_is_number(terrain) and 0 <= terrain <= 5):
            errors.append(f"{where}: extrude_terrain must be true, false or an exaggeration 0-5")
        if s["3d_effect"] not in EFFECTS | {None}:
            errors.append(f"{where}: 3d_effect must be one of {sorted(EFFECTS)}")
        if s["3d_effect"] in ("arc", "distance") and "arc_from" not in s:
            errors.append(f"{where}: {s['3d_effect']} needs arc_from {{lat, lng}}")
        for key in ("arc_from", "arc_to"):
            point = s.get(key)
            if key in s and not (isinstance(point, dict) and _is_number(point.get("lat"))
                                 and _is_number(point.get("lng"))):
                errors.append(f"{where}: {key} must be {{lat, lng}}")
        offset = s.get("label_offset", [0, 0])
        if not (isinstance(offset, list) and len(offset) == 2 and all(map(_is_number, offset))):
            errors.append(f"{where}: label_offset must be [right, down] in pixels")
        for cue in sfx_cues(s):
            if not (SFX_DIR / f"{cue['name']}.wav").is_file():
                errors.append(f"{where}: no such sound assets/sfx/{cue['name']}.wav")
            if cue["at"] not in ("start", "land", "end"):
                errors.append(f"{where}: sfx 'at' must be start, land or end")

    first = str(scenes[0].get("narration", "")).lower()
    if re.match(r"\s*(hi|hey|hello|welcome|in this video|today)\b", first):
        errors.append("scene 1 opens with a generic intro; open on the mystery instead")
    return errors


def load(slug: str) -> dict:
    board = read_json(project_dir(slug) / "storyboard.json")
    errors = validate(board)
    if errors:
        raise StoryboardError("storyboard rejected:\n  - " + "\n  - ".join(errors))
    return board


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    try:
        b = load(sys.argv[1])
    except StoryboardError as e:
        sys.exit(f"error: {e}")
    print(f"OK: {len(b['scenes'])} scenes, {b['format']}")
