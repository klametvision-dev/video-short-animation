---
name: doc-map-shorts
description: Produce vertical (1080x1920, 30 fps) documentary-style animated map videos using Remotion, keyless MapLibre GL + Natural Earth GeoJSON, free edge-tts (or Kokoro ONNX fallback) voiceovers, Style 4 Documentary Serif captions, and -14.0 LUFS FFmpeg audio normalization.
---

# Documentary Map Shorts Production Skill

## Locked Visual & Audio Defaults
Never ask the user to re-specify these unless they explicitly request a change:
- **Resolution & Frame Rate:** `1080x1920` (9:16 vertical), `30 fps`, H.264 (`--codec=h264 --crf=18`).
- **Duration Target:** `60–120 seconds` (match the exact duration of the generated or uploaded voiceover).
- **Subtitle Style (Locked — Style 4: Documentary Serif):**
  - Font: `Source Serif Bold` (load via Google Fonts / `@remotion/google-fonts/SourceSerif4`).
  - Colors: Cream main text (`#F5EFE0`), Gold italic keywords (`#D4AF37`).
  - Casing & Effects: Sentence case, soft drop shadow, slow fade-in transition (`~8–12 frames`). No heavy black stroke outline.
  - Sizing: Clean, readable lower-third placement with generous safe margins for YouTube Shorts/TikTok UI.
- **Map Aesthetic:**
  - Deep ocean navy/dark blue background (`#071A2E`–`#0B2540`).
  - Real country borders loaded exclusively from `public/ne_50m_admin_0_countries.geojson` (never invent coordinates or rough polygons from memory).
  - Morocco is always one complete, undivided shape: never draw or label Western Sahara. After any fresh download of the borders file, run `python3 scripts/merge_morocco.py`.
  - Highlighted countries with subtle fill tint and crisp glowing border stroke.
  - Animated tactical arrows (glowing red `#E63946` or amber `#F4A261` dashed/solid arcs) drawn along accurate lat/lon great-circle paths.
  - Continuous, eased camera flight (`interpolate` with smooth cubic/sine easing) connecting each story beat—no jarring jump cuts.
- **Audio Mix Standard:**
  - Loudness target: `-14.0 LUFS` integrated, `-1.0 dBTP` true peak, stereo (`48 kHz`), normalized via FFmpeg `loudnorm`.
  - Background music ducked cleanly under voiceover with subtle SFX cues (whoosh on camera zoom, low pulse on border highlight/arrow draw).

## Voiceover Pipeline (Zero-Cost, No Paid APIs)
1. **Primary (`edge-tts`):**
   - Default English voice: `en-US-ChristopherNeural` (keep consistent across the channel unless the user specifies another language/voice).
   - Generate audio and timing file in one command:
     ```bash
     edge-tts --voice en-US-ChristopherNeural \
       --text "<SCRIPT>" \
       --write-media public/voiceover.mp3 \
       --write-subtitles public/subtitles.vtt
     ```
2. **Offline / Fallback (`kokoro-onnx`):**
   - If `edge-tts` fails, is rate-limited, or runs offline, fall back to `kokoro-onnx` using voice `am_michael`, saving to `public/voiceover.wav` (convert to `public/voiceover.mp3` via FFmpeg).
3. **Sync Rule:**
   - Parse `public/subtitles.vtt` (or generated timestamps) into a typed TypeScript cue array (`src/data/cues.ts`).
   - Drive every camera pan/zoom, country highlight, tactical arrow draw-on, and caption fade directly from those exact start/end timestamps.

## Project Layout (one file set per story)
- Script: `data/<story>.txt`. Run `python3 scripts/make_voice.py <story>` (works in cloud sessions where plain `edge-tts` fails), then `python3 scripts/make_audio.py <story>`. Files go to `public/<story>/` and `src/data/<story>.ts`, in place of the single-file paths above.
- Map scenes: `src/stories/<story>.ts`, registered in `src/stories/index.ts`. `current` there is what `Main` renders; each story also renders by its own id.
- For news topics, check the facts against at least two sources and attribute disputed claims.

## Production Workflow
1. **Script Prep:** If given a topic instead of a script, write a tight, high-retention 60–90s factual script structured around: Hook (0–5s) → Geographic Context → Key Event / Tactical Arrows → Escalation / Global Impact → Recap.
2. **Voice & Timing:** Run the Voiceover Pipeline to produce `public/voiceover.mp3` and `public/subtitles.vtt`, then inspect the total duration with `ffprobe`.
3. **Remotion Build:**
   - Set `<Composition>` duration dynamically to `Math.ceil(audioDurationSec * 30)` frames.
   - Render map layers via MapLibre GL (keyless) + `public/ne_50m_admin_0_countries.geojson`.
   - Overlay animated SVG/Canvas tactical routes and `Style 4 - Documentary Serif` captions synced to `src/data/cues.ts`.
4. **Headless Render:**
   ```bash
   npx remotion render Main out/raw_video.mp4 --codec=h264 --crf=18
   ```
5. **Loudness Normalization:**
   ```bash
   ffmpeg -y -i out/raw_video.mp4 \
     -af "loudnorm=I=-14.0:TP=-1.0:LRA=11" \
     -c:v copy -c:a aac -b:a 192k -ar 48000 \
     out/final_short.mp4
   ```
