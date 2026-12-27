import { Easing, interpolate } from "remotion";
import type { Camera, LngLat } from "./geo";

export const FPS = 30;
export const RED = "#E63946";
export const AMBER = "#F4A261";
export const BLUE = "#6FA8DC";

/** One caption. `*word*` marks a gold italic keyword; times are seconds. */
export type Cue = { beat: string; text: string; start: number; end: number };

export type Route = {
  path: LngLat[];
  color: string;
  from: number;
  draw: number;
  until: number;
  arrow?: boolean;
  dashed?: boolean;
  width?: number;
};

export type Marker = {
  at: LngLat;
  label: string;
  from: number;
  until: number;
  color?: string;
  side?: "left" | "right" | "top" | "bottom";
  kind?: "dot" | "cross" | "country" | "none";
};

export type Highlight = {
  id: string;
  /** ADM0_A3 codes from the Natural Earth file. */
  codes: string[];
  color: string;
  windows: [number, number][];
};

export type Story = {
  /** Folder under public/ holding voiceover.mp3 and music.wav. */
  id: string;
  cues: Cue[];
  audioDurationSec: number;
  /** [time, center, zoom]; the camera eases between keys. */
  keys: [number, LngLat, number][];
  /** [from, to, zoom levels] pull back mid-flight, for ocean crossings. */
  pullBacks?: [number, number, number][];
  routes: Route[];
  markers: Marker[];
  highlights: Highlight[];
  chips: { text: string; from: number; until: number }[];
  sfx: { whoosh: number[]; pulse: number[] };
};

/** Look up times by spoken phrase or beat name. */
export const timing = (cues: Cue[]) => ({
  at: (phrase: string) => {
    const cue = cues.find((c) => c.text.replace(/\*/g, "").includes(phrase));
    if (!cue) throw new Error(`No caption contains "${phrase}"`);
    return cue.start;
  },
  beat: (name: string) => {
    const cue = cues.find((c) => c.beat === name);
    if (!cue) throw new Error(`No beat "${name}"`);
    return cue.start;
  },
  end: cues[cues.length - 1].end,
});

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const cameraAt = (
  { keys, pullBacks = [] }: Story,
  t: number,
): Camera => {
  const times = keys.map((k) => k[0]);
  const track = (values: number[]) =>
    interpolate(t, times, values, {
      easing: Easing.inOut(Easing.sin),
      ...clamp,
    });
  const dip = pullBacks.reduce((sum, [from, to, amount]) => {
    const p = interpolate(t, [from, to], [0, 1], clamp);
    return sum + amount * Math.sin(Math.PI * p) ** 2;
  }, 0);
  return {
    center: [track(keys.map((k) => k[1][0])), track(keys.map((k) => k[1][1]))],
    zoom: track(keys.map((k) => k[2])) - dip,
  };
};

/** 0-1 visibility with soft fades. */
export const fade = (t: number, from: number, until: number, secs = 0.4) =>
  interpolate(t, [from, from + secs, until, until + secs], [0, 1, 1, 0], clamp);
