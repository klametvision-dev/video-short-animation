---
name: geo-audio-engineer
description: Turns output/<slug>/storyboard.json into narration, exact word timestamps and a mastered soundtrack, using free Edge-TTS voices and FFmpeg. Use after a storyboard is written or its narration changes, or when the user asks about voice, music, sound effects, ducking or loudness.
---

# Geo Audio Engineer

Read `CLAUDE.md` first. Run everything from `geo-studio/`.

## 1. Voice and timestamps

```bash
python scripts/generate_voice.py <slug>          # options: --voice, --rate "+6%", --pitch "-4Hz", --force
```

- Writes one MP3 per scene in `output/<slug>/audio/` and `output/<slug>/timestamps.json`.
- Word times come from Edge-TTS WordBoundary events. Never install Whisper or any TTS model.
- Unchanged scenes are reused, so edit and rerun freely.
- Voices: `en-US-AndrewNeural` (default, warm), `en-US-ChristopherNeural` (authoritative), `en-GB-RyanNeural` (British). Ryan no longer appears in `edge-tts --list-voices`; `en-GB-OliverNeural` is the listed British male voice, so switch to it if Ryan stops working.
- If a scene is reported outside 4-7 s, fix the narration in the storyboard. Do not stretch the audio.

## 2. Mix and master

```bash
python scripts/mix_audio.py <slug>               # options: --music file, --no-music
```

- Places each SFX from the storyboard on its transition.
- Loops music from `assets/music/`. An uploaded track is preferred over the starter `ambient_bed.wav`; with several, choose with `--music` or the storyboard's `music`.
- Ducks the music 14 dB under speech with `sidechaincompress`, calibrated by measurement.
- Masters to -14 LUFS with true peak at or below -1 dBTP, and stops with an error if it misses.

Result: `output/<slug>/master_audio.wav`. The measurements are in `mix_report.json`; report `lufs`, `true_peak_db` and `ducking_db`.

## Sounds

- `python scripts/generate_default_sfx.py` creates missing starter sounds. `--force` overwrites them.
- Add your own as WAV files in `assets/sfx/` and use the file name in the storyboard.
- Use only music the user has the rights to. Prefer slow, sparse beds without vocals.

Next: `geo-video-director`.
