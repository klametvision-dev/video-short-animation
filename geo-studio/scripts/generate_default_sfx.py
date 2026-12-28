#!/usr/bin/env python3
"""Synthesises the starter sounds with FFmpeg. Original audio, no licence to clear.

    python scripts/generate_default_sfx.py [--force]

Existing files are kept unless --force is given, so your own uploads are never overwritten.
"""
import subprocess
import sys

from storyboard import MUSIC_DIR, SFX_DIR

LOOP = 24  # seconds; every partial of the bed completes whole cycles in this, so it loops cleanly


def pad(freqs, detune):
    """Slow-breathing chord. Frequencies snap to 1/LOOP Hz to make the loop seamless."""
    parts = []
    for i, f in enumerate(freqs):
        f = round((f + detune) * LOOP) / LOOP
        cycles = 1 + i % 3
        amp = 0.20 / (1 + 0.45 * i)
        parts.append(f"{amp:.3f}*sin(2*PI*{f:.5f}*t)*(0.62+0.38*sin(2*PI*{cycles}*t/{LOOP}+{i * 1.3:.2f}))")
    return "+".join(parts)


CHORD = (55, 110, 164.81, 220, 261.63, 329.63)  # A minor, low and open

# name -> (folder, lavfi graph, sample rate)
SOUNDS = {
    "whoosh_deep": (SFX_DIR, (
        "anoisesrc=d=1.6:c=brown:r=48000:a=0.9:seed=7,highpass=f=70,lowpass=f=700,"
        "volume='pow(sin(PI*min(t/1.6,1)),3)*2.2':eval=frame[low];"
        "anoisesrc=d=1.6:c=pink:r=48000:a=0.6:seed=8,highpass=f=700,lowpass=f=3800,"
        "volume='pow(sin(PI*min(t/1.6,1)),6)*0.55':eval=frame[air];"
        "aevalsrc='0.45*sin(2*PI*(95*t-17*t*t))*pow(sin(PI*t/1.6),2)':d=1.6:s=48000[sub];"
        "[low][air][sub]amix=3:normalize=0,pan=stereo|c0=c0|c1=c0,aecho=0.9:0.5:28:0.18,"
        "alimiter=limit=0.8:level=0,afade=t=out:st=1.5:d=0.1"), 48000),
    "pop": (SFX_DIR, (
        "aevalsrc='0.7*sin(2*PI*(320*t+900*t*t))*exp(-26*t)*min(t/0.002,1)"
        "+0.18*sin(2*PI*1900*t)*exp(-70*t)*min(t/0.001,1)':d=0.28:s=48000,"
        "pan=stereo|c0=c0|c1=c0,afade=t=out:st=0.2:d=0.08"), 48000),
    "riser": (SFX_DIR, (
        "anoisesrc=d=2.4:c=pink:r=48000:a=0.7:seed=11,lowpass=f=1100,"
        "volume='pow(t/2.4,1.6)*(1-0.6*t/2.4)':eval=frame[lo];"
        "anoisesrc=d=2.4:c=white:r=48000:a=0.35:seed=12,highpass=f=1800,lowpass=f=8500,"
        "volume='pow(t/2.4,3)*0.9':eval=frame[hi];"
        "aevalsrc='0.22*pow(t/2.4,2)*(sin(2*PI*(140*t+85*t*t))+0.5*sin(2*PI*(210*t+128*t*t)))':d=2.4:s=48000[tone];"
        "[lo][hi][tone]amix=3:normalize=0,pan=stereo|c0=c0|c1=c0,"
        "alimiter=limit=0.8:level=0,afade=t=out:st=2.34:d=0.06"), 48000),
    "ambient_bed": (MUSIC_DIR, (
        f"aevalsrc='{pad(CHORD, 0)}|{pad(CHORD, 0.35)}':d={LOOP}:s=32000,"
        "volume=0.5"), 32000),
}


def main() -> None:
    force = "--force" in sys.argv[1:]
    for name, (folder, graph, rate) in SOUNDS.items():
        path = folder / f"{name}.wav"
        if path.exists() and not force:
            print(f"kept    {path.name}")
            continue
        folder.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-filter_complex", f"{graph}[out]",
             "-map", "[out]", "-ar", str(rate), "-ac", "2", "-c:a", "pcm_s16le", str(path)], check=True)
        print(f"created {path.name}")


if __name__ == "__main__":
    main()
