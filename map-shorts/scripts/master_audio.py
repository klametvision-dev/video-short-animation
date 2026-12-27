#!/usr/bin/env python3
"""Two-pass loudness master: -14 LUFS, true peak at or under -1 dBTP.

Usage: python3 scripts/master_audio.py out/raw_video.mp4 out/final_short.mp4
Aims below the peak limit because AAC encoding overshoots a little.
"""
import json
import re
import subprocess
import sys

src, dst = sys.argv[1:3]


def measure(path, target="I=-14:TP=-1:LRA=11"):
    log = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-vn", "-af",
                          f"loudnorm={target}:print_format=json", "-f", "null", "-"],
                         capture_output=True, text=True, check=True).stderr
    return json.loads(re.findall(r"\{[^{}]*\}", log)[-1])


m = measure(src)
loudness, peak = -14.0, -1.5
for _ in range(4):
    norm = (f"loudnorm=I={loudness:.2f}:TP={peak:.2f}:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}"
            f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-af", norm, "-c:v", "copy", "-c:a", "aac",
                    "-b:a", "192k", "-ar", "48000", dst], check=True)
    out = measure(dst)
    i, tp = float(out["input_i"]), float(out["input_tp"])
    print(f"{i:.2f} LUFS, {tp:.2f} dBTP")
    if abs(i + 14) <= 0.15 and tp <= -1:
        break
    loudness -= i + 14
    if tp > -1:
        peak -= tp + 1.1
else:
    sys.exit("could not reach the loudness target")
