#!/usr/bin/env python3
"""Synthesize royalty-free audio: public/<story>/music.wav and shared whoosh.wav, pulse.wav.

Usage: python3 scripts/make_audio.py <story>   (after make_voice.py; music matches the voiceover, max 180 s)
"""
import pathlib
import subprocess
import sys
import wave

import numpy as np

SR = 48000
OUT = pathlib.Path(__file__).resolve().parent.parent / "public"
rng = np.random.default_rng(1962)
STORY = sys.argv[1]
length = min(float(subprocess.check_output(
    ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0",
     str(OUT / STORY / "voiceover.mp3")])), 180)


def save(name, stereo, peak):
    stereo = stereo / np.abs(stereo).max() * peak
    with wave.open(str(OUT / name), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((stereo * 32767).astype("<i2").tobytes())


def band_noise(n, lo, hi):
    spec = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    return np.fft.irfft(spec * np.exp(-((np.log2(np.maximum(f, 1) / np.sqrt(lo * hi))) / np.log2(hi / lo)) ** 2 * 4), n)


# Music: slow minor-key pad (Dm, Bb, Gm, A) with a clock-like tick.
n = int(length * SR)
t = np.arange(n) / SR
music = np.zeros((n, 2))
chords = [(73.42, 146.83, 220.0, 349.23), (58.27, 116.54, 233.08, 293.66),
          (49.0, 98.0, 233.08, 293.66), (55.0, 110.0, 220.0, 277.18)]
bar = 6.0
for i in range(int(np.ceil(length / bar)) + 1):
    env = np.clip(1 - np.abs(t - (i + 0.5) * bar) / bar * 1.0, 0, 1)
    env = np.sin(env * np.pi / 2) ** 2
    for k, f in enumerate(chords[i % 4]):
        for h, a in ((1, 1), (2, .35), (3, .12)):
            for ch, det in ((0, .998), (1, 1.002)):
                music[:, ch] += env * a / (k + 1.5) * np.sin(2 * np.pi * f * h * det * t + k)
music *= (0.85 + 0.15 * np.sin(2 * np.pi * 0.13 * t))[:, None]
tick_n = int(.05 * SR)
tick = band_noise(tick_n, 1500, 4000) * np.exp(-np.arange(tick_n) / SR * 120)
tick *= .5 / np.abs(tick).max()
for i, at in enumerate(np.arange(1, length - .1, 1.0)):
    s = int(at * SR)
    music[s:s + tick_n] += tick[:n - s, None] * (1 if i % 2 else .6)
music *= np.clip(np.minimum(t / 1.0, (length - t) / 2.0), 0, 1)[:, None]
save(f"{STORY}/music.wav", music, .7)

# Whoosh: noise swelling through a rising band.
n = int(1.4 * SR)
t = np.arange(n) / SR
w = sum(band_noise(n, 200 * 2 ** k, 400 * 2 ** k)[:, None] * np.exp(-((t - .35 - .12 * k) / .22) ** 2)[:, None]
        for k in range(4))
pan = np.stack([1 - t / 1.4 * .6, .4 + t / 1.4 * .6], 1)
save("whoosh.wav", w * pan * np.sin(np.pi * t / 1.4)[:, None], .6)

# Pulse: low drop hit.
n = int(1.2 * SR)
t = np.arange(n) / SR
phase = 2 * np.pi * np.cumsum(48 + 50 * np.exp(-t * 14)) / SR
p = np.sin(phase) * np.exp(-t * 4) * np.clip(t / .004, 0, 1)
save("pulse.wav", np.stack([p, p], 1), .8)
