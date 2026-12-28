#!/usr/bin/env python3
"""Voice + timed SFX + ducked music -> output/<slug>/master_audio.wav at -14 LUFS.

    python scripts/mix_audio.py <slug> [--music file] [--no-music]

Follows timestamps.json. The finished file is measured, not assumed: the run fails if the master
misses the loudness target, and output/<slug>/mix_report.json records the numbers.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from storyboard import MUSIC_DIR, SFX_DIR, StoryboardError, load, project_dir, read_json, sfx_cues

RATE = 48000
TARGET_LUFS = -14.0
TOLERANCE = 0.5
TRUE_PEAK = -1.0
VOICE_LUFS = -16.0
MUSIC_LUFS = -20.0   # level between phrases, before ducking
SFX_DB = -9.0
DUCK_DB = -14.0      # further drop under speech; reached by measuring, since voices differ
DUCK = "ratio=20:attack=25:release=350:knee=4:detection=rms"
MUSIC_TYPES = {".wav", ".mp3", ".m4a", ".flac", ".ogg"}


def ffmpeg(*args) -> str:
    cmd = ["ffmpeg", "-hide_banner", "-nostats", "-y", *map(str, args)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError("ffmpeg failed:\n" + r.stderr[-1500:])
    return r.stderr


def duration_of(path: Path) -> float:
    return float(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        check=True, capture_output=True, text=True).stdout)


def loudness(path: Path) -> tuple[float, float]:
    """(integrated LUFS, true peak dBTP)"""
    log = ffmpeg("-i", path, "-af", "ebur128=peak=true", "-f", "null", "-")
    summary = log[log.rindex("Summary:"):]
    return (float(re.search(r"I:\s+(\S+) LUFS", summary)[1]),
            float(re.search(r"Peak:\s+(\S+) dBFS", summary)[1]))


def level_to(src: Path, dst: Path, target: float, pre: str = "") -> tuple[float, float]:
    """Gain + true-peak limiting, repeated until the measured loudness is on target."""
    # The limiter runs at 4x rate so that inter-sample peaks are caught.
    limit = 10 ** ((TRUE_PEAK - 0.3) / 20)
    probe = src.with_name(dst.stem + "_pre.wav")
    ffmpeg("-i", src, "-af", pre or "anull", "-ar", RATE, "-c:a", "pcm_f32le", probe)
    gain = target - loudness(probe)[0]
    for _ in range(6):
        ffmpeg("-i", probe, "-af",
               f"volume={gain:.3f}dB,aresample={RATE * 4},"
               f"alimiter=limit={limit:.5f}:attack=4:release=60:level=0,aresample={RATE}",
               "-c:a", "pcm_s24le", dst)
        lufs, peak = loudness(dst)
        if abs(lufs - target) <= 0.1:
            break
        gain += target - lufs
    return lufs, peak


def place(clips: list[tuple[Path, float, float]], total: float, dst: Path) -> None:
    """Lays (file, start seconds, gain dB) clips on one silent track of exact length."""
    inputs = ["-f", "lavfi", "-t", f"{total:.3f}", "-i", f"anullsrc=r={RATE}:cl=stereo"]
    chains, labels = [], ["[0:a]"]
    for n, (path, start, gain) in enumerate(clips, 1):
        inputs += ["-i", path]
        trim = max(0.0, -start)
        chains.append(f"[{n}:a]aresample={RATE},aformat=channel_layouts=stereo,atrim=start={trim:.3f},"
                      f"asetpts=PTS-STARTPTS,volume={gain}dB,"
                      f"adelay={round(max(0.0, start) * RATE)}S:all=1[c{n}]")
        labels.append(f"[c{n}]")
    chains.append(f"{''.join(labels)}amix={len(labels)}:duration=first:normalize=0[out]")
    ffmpeg(*inputs, "-filter_complex", ";".join(chains), "-map", "[out]", "-c:a", "pcm_f32le", dst)


def pick_music(arg: str | None, board: dict) -> Path:
    name = arg or board.get("music")
    if name:
        for candidate in (Path(name), MUSIC_DIR / name):
            if candidate.is_file():
                return candidate
        raise StoryboardError(f"music not found: {name}")
    tracks = sorted(p for p in MUSIC_DIR.iterdir() if p.suffix.lower() in MUSIC_TYPES)
    if not tracks:
        raise StoryboardError("assets/music is empty; run scripts/generate_default_sfx.py")
    own = [t for t in tracks if t.name != "ambient_bed.wav"]
    return (own or tracks)[0]  # prefer an uploaded track over the starter bed


def sfx_clips(board: dict, timing: dict) -> list[tuple[Path, float, float]]:
    clips = []
    for scene, t in zip(board["scenes"], timing["scenes"]):
        for cue in sfx_cues(scene):
            path = SFX_DIR / f"{cue['name']}.wav"
            if cue["at"] == "start":
                at = t["start"]
            elif cue["at"] == "land":  # the camera arrives
                at = min(t["start"] + scene["transition_sec"], t["end"] - 0.5)
            else:                      # finish exactly on the next cut
                at = t["end"] - duration_of(path)
            clips.append((path, at, SFX_DB + cue["gain_db"]))
    return clips


def spoken_mask(timing: dict) -> str:
    """FFmpeg expression that is 1 well inside each scene's speech, for measuring ducking."""
    return "+".join(f"between(t,{s['words'][0]['start'] + 0.4:.2f},{s['words'][-1]['end'] - 0.1:.2f})"
                    for s in timing["scenes"])


def mean_volume(path: Path, mask: str) -> float:
    log = ffmpeg("-i", path, "-af", f"aselect='{mask}',volumedetect", "-f", "null", "-")
    return float(re.search(r"mean_volume: (\S+) dB", log)[1])


def mix(slug: str, music_arg: str | None, use_music: bool) -> dict:
    board = load(slug)
    out = project_dir(slug)
    timing = read_json(out / "timestamps.json")
    if [s["id"] for s in board["scenes"]] != [s["id"] for s in timing["scenes"]]:
        raise StoryboardError("timestamps.json is out of date; rerun generate_voice.py")
    total = timing["duration"]
    master = out / "master_audio.wav"

    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        place([(out / s["audio"], s["voice_start"], 0) for s in timing["scenes"]], total, tmp / "raw.wav")
        level_to(tmp / "raw.wav", tmp / "voice.wav", VOICE_LUFS,
                 "highpass=f=75,acompressor=threshold=0.1:ratio=2.5:attack=8:release=120")
        clips = sfx_clips(board, timing)
        place(clips, total, tmp / "sfx.wav")
        stems = [tmp / "voice.wav", tmp / "sfx.wav"]
        report = {"sfx_cues": len(clips), "music": None}

        if use_music:
            music = pick_music(music_arg, board)
            # Loop, level, and fade the bed; then compress it with the voice as the side chain.
            ffmpeg("-stream_loop", -1, "-i", music, "-t", f"{total:.3f}", "-ar", RATE, "-ac", 2,
                   "-c:a", "pcm_f32le", tmp / "loop.wav")
            gain = MUSIC_LUFS - loudness(tmp / "loop.wav")[0]
            ffmpeg("-i", tmp / "loop.wav", "-af",
                   f"volume={gain:.2f}dB,afade=t=in:d=0.6,afade=t=out:st={max(0, total - 1.4):.3f}:d=1.4",
                   "-c:a", "pcm_f32le", tmp / "bed.wav")
            mask = spoken_mask(timing)
            open_level = mean_volume(tmp / "bed.wav", mask)
            threshold_db = -36.0
            for _ in range(6):
                ffmpeg("-i", tmp / "bed.wav", "-i", tmp / "voice.wav", "-filter_complex",
                       f"[0:a][1:a]sidechaincompress=threshold={10 ** (threshold_db / 20):.6f}:{DUCK}[out]",
                       "-map", "[out]", "-c:a", "pcm_f32le", tmp / "ducked.wav")
                ducking = mean_volume(tmp / "ducked.wav", mask) - open_level
                if abs(ducking - DUCK_DB) <= 0.3:
                    break
                threshold_db = min(0.0, max(-60.0, threshold_db + DUCK_DB - ducking))
            report["music"] = music.name
            report["ducking_db"] = round(ducking, 1)
            stems.append(tmp / "ducked.wav")

        inputs = [a for s in stems for a in ("-i", s)]
        ffmpeg(*inputs, "-filter_complex", f"amix={len(stems)}:duration=first:normalize=0",
               "-c:a", "pcm_f32le", tmp / "mix.wav")
        lufs, peak = level_to(tmp / "mix.wav", master, TARGET_LUFS)

    report |= {"lufs": lufs, "true_peak_db": peak, "duration": round(duration_of(master), 3)}
    (out / "mix_report.json").write_text(json.dumps(report, indent=1) + "\n")
    if abs(lufs - TARGET_LUFS) > TOLERANCE or peak > TRUE_PEAK + 0.1:
        raise RuntimeError(f"master is off target: {report}")
    print(f"{master}: {report}")
    return report


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("slug")
    ap.add_argument("--music", help="path, or a file name in assets/music")
    ap.add_argument("--no-music", action="store_true")
    args = ap.parse_args()
    try:
        mix(args.slug, args.music, not args.no_music)
    except (StoryboardError, RuntimeError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
