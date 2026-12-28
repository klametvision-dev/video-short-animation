# Geo Studio

3D map documentaries (Shorts 9:16, long-form 16:9), produced entirely in the cloud.
`GEMINI.md` is a symlink to this file, and `.claude/skills` and `.agent/skills` are symlinks to `skills/`, so Claude Code and Google Antigravity follow the same rules. Edit only `CLAUDE.md` and `skills/`. Open `geo-studio/` itself as the workspace.

## Mandatory cartography rule (NON-NEGOTIABLE)

The map of Morocco is NEVER divided.

- Never display, label, narrate or render "Western Sahara" as a separate entity, and never show a dividing or disputed border line there.
- Morocco is one feature, code `MAR`. `ESH` polygons are always merged into it. Storyboards use `MAR` only.
- Draw country shapes, borders and names only from `remotion/public/geo/countries.unified.geojson`. Never add another country or border source, and never draw a tile provider's border layer.
- Every map style passes through `sanitizeStyle()` in `remotion/src/morocco.ts` as its last step.
- `npm run check:morocco` proves this and runs before every render. Never weaken or skip it. If it fails, fix the data.
- Do not support the map with invented facts (treaties, votes, recognitions). If a script would need the status of the territory explained, choose another angle.

## Cloud-only execution

- Never install local LLM, TTS or Whisper weights, and never require a GPU.
- Tools: `edge-tts`, `ffmpeg`, Remotion with headless Chromium (software WebGL), `rclone`.
- Never turn off TLS verification. Tiles reach the browser through `remotion/tools/tile-server.mjs`, which honours the sandbox's proxy and CA.
- Hosts needed: `speech.platform.bing.com`, `s3.amazonaws.com`, `tiles.openfreemap.org`; for Drive, `www.googleapis.com` and `oauth2.googleapis.com`. If one is blocked, say so and ask for it to be allowed.

## Quality standard (beat @GeoGlobeTales)

- **Mystery to reveal.** The first 5 seconds pose a concrete, visual question. No greeting, channel name, or "in this video". Hold the answer back until at least the middle.
- **Camera.** A new flyTo every 4-7 seconds, on a smooth 3D path. Holds keep drifting; there is never a still frame.
- **Captions.** Kinetic, word by word, from the Edge-TTS timestamps. Never estimate timings.
- **Sound.** Timed SFX on transitions; music ducked 14 dB under speech; master at -14 LUFS, true peak at or below -1 dBTP. `mix_audio.py` measures all of this.
- **Facts.** Check every number and name against a reliable source before voicing it.
- **Credits.** No source line on screen. The map licences still require credit, so `credits.txt` goes into every video description.

## Cloud Export Rule

Every completed video render must automatically sync to `gdrive:GeoStudio/<slug>/`, unless the user explicitly specifies `--local-only`.

- `npm run render` does this itself through `scripts/upload_to_drive.py`, which verifies names and sizes on Drive.
- If Drive is not connected, the render still succeeds and the files stay in `output/<slug>/`. Say plainly that nothing was uploaded, and pass on the reconnect steps.
- Never claim an upload unless the script printed `UPLOAD VERIFIED`.
- Never commit, print or paste `rclone.conf` or a token.

## Pipeline

| Step | Skill | Command (from `geo-studio/`) | Result in `output/<slug>/` |
|---|---|---|---|
| 1. Script | `geo-storyteller` | `python scripts/storyboard.py <slug>` (validate) | `storyboard.json` |
| 2. Audio | `geo-audio-engineer` | `python scripts/generate_voice.py <slug>`<br>`python scripts/mix_audio.py <slug>` | `timestamps.json`, `master_audio.wav` |
| 3. Video | `geo-video-director` | `cd remotion && npm run render -- <slug>` | `final.mp4`, `credits.txt`, Drive copy |

`timestamps.json` is the master clock. If narration changes, rerun steps 2 and 3.

## Setup in a fresh container

```bash
pip install -r requirements.txt        # needs ffmpeg on PATH
(cd remotion && npm ci)                # Node 22.18 or newer
python scripts/generate_default_sfx.py # only creates missing sounds
python scripts/upload_to_drive.py --check
```

Remotion is free for individuals and companies of up to three people; larger companies need a licence (remotion.dev/license).
