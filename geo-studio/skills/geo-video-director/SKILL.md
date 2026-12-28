---
name: geo-video-director
description: Renders 3D map videos from storyboard.json and timestamps.json with Remotion, MapLibre GL JS (OpenFreeMap tiles, AWS Terrarium terrain) and Three.js callouts, then uploads the result to Google Drive. Use to preview, render, re-render or fix the look of a geo video, or to upload a finished one.
---

# Geo Video Director

Read `CLAUDE.md` first. Run the commands below from `geo-studio/remotion/`.

## 1. Check the look

```bash
npm run still -- <slug> --frame=120                    # one frame → output/<slug>/frame-120.png
npm run render -- <slug> --every-nth-frame=30 --muted  # quick draft → output/<slug>/preview.mp4
npm run studio -- <slug>                               # interactive preview, if a browser can reach it
```

Look at one still per scene, taken after its transition. Check that the subject is framed, the label is readable and clear of the captions, and the terrain is not clipped. Fix problems in the storyboard before touching code.

## 2. Render

```bash
npm run render -- <slug>               # → output/<slug>/final.mp4 (H.264), credits.txt, Google Drive
npm run render -- <slug> --local-only  # the same without the upload; only if the user asks
```

Software WebGL needs about 2 s per frame on 4 cores (roughly 1 hour per minute of video at 30 fps), so run the render in the background. The time left is printed. Leave concurrency at 1; more tabs are slower. Tiles are cached in `.cache/tiles`, so a second render is faster.

If OpenFreeMap is blocked, ask for `tiles.openfreemap.org` to be allowed. `--basemap=terrain` renders without it, but has no rivers, roads or city names. Tell the user if you used it.

## 3. Upload to Google Drive (mandatory)

The full render uploads by itself. After `final.mp4` exists, always confirm it from `geo-studio/`:

```bash
python scripts/upload_to_drive.py output/<slug>/
```

This only copies what changed and then verifies names and sizes. Skip it only for `--local-only`.

## 4. Final report

Always include:

- the path, duration and resolution of `final.mp4`
- **Drive destination:** `gdrive:GeoStudio/<slug>/`
- **Upload status:** exactly what the script printed: `UPLOAD VERIFIED`, `UPLOAD INCOMPLETE`, `DRIVE NOT CONNECTED` (with the reconnect steps) or `UPLOAD SKIPPED`
- the text of `credits.txt`, for the video description

## Morocco rule in code

These guards are mandatory; `npm run check:morocco` tests them before every render.

- `tools/build-countries.mjs` dissolves the `MAR` and `ESH` polygons into one. Rebuild with `npm run build:geo`.
- `src/morocco.ts`: `sanitizeStyle()` removes tile border layers and filters place names; `unifyCountryCodes()` maps `ESH` to `MAR`.
- All fills, borders and highlights use the `countries` source. Never add another.

After changing the style or the data, also look at a still of the whole country (`lat 26, lng -12, zoom 5`): no line and no separate name may appear.

## Code map

| File | Role |
|---|---|
| `src/camera.ts` | Camera as a pure function of time (the flyTo curve, plus drift during holds) |
| `src/style.ts` | Colours and map layers |
| `src/MapStage.tsx` | Drives MapLibre frame by frame; highlights and labels |
| `src/EffectsLayer.ts` | Three.js beams, arcs, pulses and pins inside the map |
| `src/Captions.tsx` | Kinetic captions |

Everything must depend only on the current frame. Never use CSS animations, timers, `Math.random()` or MapLibre's own `flyTo()`: frames render out of order in parallel tabs.
