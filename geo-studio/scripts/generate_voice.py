#!/usr/bin/env python3
"""Storyboard narration -> one MP3 per scene + word-level timestamps.json, via Edge-TTS.

    python scripts/generate_voice.py <slug> [--voice en-US-AndrewNeural] [--rate +4%] [--force]

Word times come from Edge-TTS WordBoundary events, so there is no Whisper step or model download.
timestamps.json is the master clock: the audio mix and the Remotion render both follow it.
Unchanged scenes are reused from output/<slug>/audio/.
"""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import edge_tts
from edge_tts import communicate as _communicate

from storyboard import StoryboardError, load, project_dir

DEFAULT_VOICE = "en-US-AndrewNeural"
TICKS = 10_000_000  # Edge-TTS offsets are in 100 ns units
LEAD_SEC = 0.10     # silence between a scene starting and its voice clip
TAIL_SEC = 0.30     # breathing room after the last word
FINAL_TAIL_SEC = 1.5
SCENE_RANGE = (4.0, 7.0)
ATTEMPTS = 4


def trust_configured_ca() -> None:
    """edge-tts only trusts certifi's list; also trust the CA this machine is configured with.

    Cloud sandboxes often route HTTPS through a proxy with its own CA. Verification stays on.
    """
    ca = os.environ.get("SSL_CERT_FILE")
    ctx = getattr(_communicate, "SSL_CTX", None)
    if ca and ctx is not None and Path(ca).is_file():
        ctx.load_verify_locations(ca)


def media_duration(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        check=True, capture_output=True, text=True).stdout
    return float(out)


def caption_words(narration: str, events: list[dict]) -> list[dict]:
    """One entry per written word, with the script's punctuation put back.

    Edge drops punctuation and may report several written words as one event ("1,000 years"),
    so events are located in the script and long ones are split in proportion to word length.
    """
    tokens = [(m.start(), m.end(), m.group()) for m in re.finditer(r"\S+", narration)]
    timed: dict[int, list[float]] = {}
    cursor = 0
    for ev in events:
        at = narration.find(ev["text"], cursor)
        if at < 0:
            continue
        stop = at + len(ev["text"])
        cursor = stop
        hits = [i for i, (a, b, _) in enumerate(tokens) if a < stop and b > at]
        total = sum(min(tokens[i][1], stop) - max(tokens[i][0], at) for i in hits)
        t = ev["start"]
        for i in hits:
            share = (min(tokens[i][1], stop) - max(tokens[i][0], at)) / total
            t_end = t + (ev["end"] - ev["start"]) * share
            span = timed.setdefault(i, [t, t_end])
            span[1] = max(span[1], t_end)
            t = t_end
    words: list[dict] = []
    for i, (_, _, text) in enumerate(tokens):
        if i in timed:
            words.append({"text": text, "start": timed[i][0], "end": timed[i][1]})
        elif words:  # a dash or symbol that is not spoken stays with the previous word
            words[-1]["text"] += f" {text}"
    return words


async def synthesize(text: str, voice: str, rate: str, pitch: str, mp3: Path) -> list[dict]:
    for attempt in range(1, ATTEMPTS + 1):
        audio, events = bytearray(), []
        try:
            stream = edge_tts.Communicate(
                text, voice, rate=rate, pitch=pitch, boundary="WordBoundary").stream()
            async for chunk in stream:
                if chunk["type"] == "audio":
                    audio += chunk["data"]
                elif chunk["type"] == "WordBoundary":
                    start = chunk["offset"] / TICKS
                    events.append({"text": chunk["text"], "start": start,
                                   "end": start + chunk["duration"] / TICKS})
            if not audio or not events:
                raise RuntimeError("Edge-TTS returned no audio or no word boundaries")
            tmp = mp3.with_suffix(".part")
            tmp.write_bytes(audio)
            tmp.replace(mp3)
            return events
        except Exception as e:  # network and service errors come in many types
            if attempt == ATTEMPTS:
                raise RuntimeError(f"voice failed for {mp3.stem} with {voice}: {e}") from e
            await asyncio.sleep(2 ** attempt)
    raise AssertionError("unreachable")


async def voice_scene(scene: dict, args, audio_dir: Path, gate: asyncio.Semaphore) -> list[dict]:
    text = " ".join(scene["narration"].split())
    key = hashlib.sha256(
        json.dumps([text, args.voice, args.rate, args.pitch]).encode()).hexdigest()
    mp3, cache = audio_dir / f"{scene['id']}.mp3", audio_dir / f"{scene['id']}.json"
    if not args.force and mp3.is_file() and cache.is_file():
        cached = json.loads(cache.read_text())
        if cached["key"] == key:
            return cached["events"]
    async with gate:
        events = await synthesize(text, args.voice, args.rate, args.pitch, mp3)
    cache.write_text(json.dumps({"key": key, "events": events}))
    return events


async def run(args) -> int:
    board = load(args.slug)
    args.voice = args.voice or board.get("voice") or DEFAULT_VOICE
    args.rate = args.rate or board.get("rate") or "+0%"
    args.pitch = args.pitch or board.get("voice_pitch") or "+0Hz"
    out = project_dir(args.slug)
    audio_dir = out / "audio"
    audio_dir.mkdir(parents=True, exist_ok=True)

    trust_configured_ca()
    gate = asyncio.Semaphore(3)
    scenes = board["scenes"]
    all_events = await asyncio.gather(*(voice_scene(s, args, audio_dir, gate) for s in scenes))

    clock, timed, warnings = 0.0, [], []
    for i, (scene, events) in enumerate(zip(scenes, all_events)):
        mp3 = audio_dir / f"{scene['id']}.mp3"
        tail = FINAL_TAIL_SEC if i == len(scenes) - 1 else TAIL_SEC
        spoken_end = events[-1]["end"]
        if spoken_end > media_duration(mp3) + 0.25:
            raise RuntimeError(f"{mp3.name} is shorter than its word timings; rerun with --force")
        voice_start = clock + LEAD_SEC
        length = LEAD_SEC + spoken_end + tail
        words = [{"text": w["text"], "start": round(voice_start + w["start"], 3),
                  "end": round(voice_start + w["end"], 3)}
                 for w in caption_words(" ".join(scene["narration"].split()), events)]
        if not SCENE_RANGE[0] <= length <= SCENE_RANGE[1] + (tail - TAIL_SEC):
            warnings.append(f"{scene['id']}: {length:.1f}s; aim for 4-7s so the camera keeps moving")
        if scene["transition_sec"] > length - 0.5:
            warnings.append(f"{scene['id']}: transition_sec {scene['transition_sec']} fills the scene"
                            f" ({length:.1f}s); the render will shorten it")
        timed.append({"id": scene["id"], "start": round(clock, 3), "end": round(clock + length, 3),
                      "voice_start": round(voice_start, 3), "audio": f"audio/{mp3.name}",
                      "words": words})
        clock += length

    result = {"slug": args.slug, "voice": args.voice, "rate": args.rate,
              "duration": round(clock, 3), "scenes": timed}
    (out / "timestamps.json").write_text(
        json.dumps(result, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    for w in warnings:
        print(f"warning: {w}", file=sys.stderr)
    print(f"{len(timed)} scenes, {sum(len(s['words']) for s in timed)} words, "
          f"{clock:.1f}s, {args.voice} -> {out / 'timestamps.json'}")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("slug")
    ap.add_argument("--voice", help=f"default: storyboard 'voice', else {DEFAULT_VOICE}")
    ap.add_argument("--rate", help='for example "+6%%" (default: storyboard "rate", else +0%%)')
    ap.add_argument("--pitch", help='for example "-4Hz"')
    ap.add_argument("--force", action="store_true", help="regenerate every scene")
    try:
        return asyncio.run(run(ap.parse_args()))
    except (StoryboardError, RuntimeError, ValueError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
