---
name: geo-storyteller
description: Writes cinematic geography and history scripts for 3D map videos (Shorts 9:16 or long-form 16:9) and saves them as output/<slug>/storyboard.json with camera, terrain, highlight, 3D effect and SFX data per scene. Use when the user asks for a new geo video, a map documentary, a script or a storyboard, or wants to change one.
---

# Geo Storyteller

Read `CLAUDE.md` first. The undivided-Morocco rule applies to every word, label and coordinate.

## Workflow

1. Pick one question that a map can answer. "Why does nobody live here?" works; "Facts about Chile" does not.
2. Research it. Confirm every figure, date, name and coordinate with a reliable source. Drop what you cannot confirm.
3. Write the narration, then choreograph the camera.
4. For news, attribute every claim that only one side makes, say what is disputed, and list the sources in `output/<slug>/sources.md`. If a brief gives you a "fact" that reports contradict, correct it and tell the user.
5. Save `output/<slug>/storyboard.json` (slug: lowercase, digits, hyphens) and run `python scripts/storyboard.py <slug>`. Fix every error it reports.

## Story arc

| Part | Short (30-60 s) | Long-form | Job |
|---|---|---|---|
| Hook | 0-5 s | 0-5 s | A strange, visible fact. No greeting, no topic announcement. |
| Mystery | to ~50% | first third | Clues that deepen the question. Do not name the answer. |
| Reveal | ~50-60% | middle | The answer, with the biggest camera move and a `riser` in the scene before. |
| Proof | to the end | second half | Why it is true: terrain, distance, history. |
| Last line | final scene | final scene | A consequence, or a line that leads back to the hook. |

- One idea per scene, 9-18 words, which is 4-7 seconds. Split longer scenes.
- Short sentences, active verbs, spoken rhythm. Read it aloud.
- Write numbers and units the way they should be spoken.

## Scene format

```json
{
  "slug": "atlas-demo", "title": "The Wall That Stops the Sahara",
  "format": "9:16", "voice": "en-US-AndrewNeural", "rate": "+4%",
  "scenes": [{
    "id": "s04",
    "narration": "Its highest peak, Toubkal, rises more than four thousand meters.",
    "lat": 31.06, "lng": -7.915, "zoom": 9.6, "pitch": 66, "bearing": 35,
    "transition_sec": 2.6,
    "highlight_country": "MAR",
    "extrude_terrain": 1.8,
    "label": "Toubkal · 4,167 m",
    "3d_effect": "beam",
    "sfx": ["whoosh_deep", "pop"]
  }]
}
```

All scene fields are required.

| Field | Values |
|---|---|
| `lat`, `lng` | The subject. It lands just above the centre, clear of the captions. |
| `zoom` | 2-3 globe, 4-5 country, 6-8 region, 9-11 mountain or city, 13.5-15 streets with 3D buildings (OpenFreeMap only). Most terrain drama is at 8-11. |
| `pitch` | 0-30 for globe and countries, 45-70 for terrain. Maximum 75. |
| `bearing` | Degrees. Change it by 20-60 between scenes for parallax. |
| `transition_sec` | 1.8-3. Must be at least 0.5 s shorter than the scene. |
| `highlight_country` | ISO3 code, list of codes, or `null`. Morocco is `MAR`, never `ESH`. |
| `extrude_terrain` | `false` flat, `true` 1.5x, or a number up to 5. Use 1.5-2.5. |
| `label` | At most ~22 characters, or `""`. |
| `3d_effect` | `none`, `pulse` (area), `beam` (landmark), `pin` (place), `arc` (movement through the air), `distance` (flat line over the ground). The last two need `"arc_from": {"lat", "lng"}` and may set `arc_to`; otherwise they end at the scene's `lat`, `lng`. |
| `sfx` | A file name from `assets/sfx/`, a list, or `null`. `whoosh_deep` plays at the start, `pop` when the camera lands, `riser` ends on the next cut. Override with `{"name", "at": "start|land|end", "gain_db"}`. |

Optional per scene: `label_offset` `[right, down]` in pixels, to move a label off the country it names.

Optional at the top level: `music` (file in `assets/music/`), `voice_pitch`, `fps` (default 30), `basemap` (`openfreemap` or `terrain`).

## Camera rules

- Alternate scales: globe, region, close-up, pull back. Never use two similar shots in a row.
- Very long jumps already arc out and back in. Give them 2.5 s or more.
- Do not name or label the answer before the reveal, and do not highlight its country either.
- To show all of Morocco, use about `lat 28.6, lng -9.6, zoom 4.2`, from Tangier to Lagouira.
