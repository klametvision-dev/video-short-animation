import { Easing, interpolate } from "remotion";
import { cues } from "./data/cues";
import { Camera, geoArc, greatCircle, LngLat } from "./geo";

export const FPS = 30;

/** Start or end time (seconds) of the first caption containing `phrase`. */
export const at = (phrase: string, edge: "start" | "end" = "start") => {
  const cue = cues.find((c) => c.text.replace(/\*/g, "").includes(phrase));
  if (!cue) throw new Error(`No caption contains "${phrase}"`);
  return cue[edge];
};

const beat = (name: string) => {
  const cue = cues.find((c) => c.beat === name);
  if (!cue) throw new Error(`No beat "${name}"`);
  return cue.start;
};

const END = cues[cues.length - 1].end;

export const T = {
  cuba: beat("cuba"),
  spy: beat("spy"),
  range: beat("range"),
  quarantine: beat("quarantine"),
  ships: beat("ships"),
  shootdown: beat("shootdown"),
  deal: beat("deal"),
  recap: beat("recap"),
  ninety: at("ninety miles"),
  sites: at("missile sites"),
  thousand: at("a thousand miles"),
  miami: at("Miami"),
  washington: at("Washington"),
  line: at("naval quarantine"),
  breath: at("held its breath"),
  shot: at("shot down"),
  remove: at("remove the missiles"),
  secret: at("secretly agreed"),
  turkey: at("out of Turkey"),
  end: END,
};

export const place = {
  sanCristobal: [-83.05, 22.72],
  keyWest: [-81.78, 24.555],
  cubaCoast: [-81.837, 23.163],
  miami: [-80.19, 25.76],
  atlanta: [-84.39, 33.75],
  washington: [-77.04, 38.91],
  banes: [-75.71, 20.97],
  izmir: [27.01, 38.51],
  moscow: [37.62, 55.75],
  capeMaisi: [-74.14, 20.24],
} satisfies Record<string, LngLat>;

// Zoom ends shortly after each beat starts, then drifts slowly to the next one.
const keys: [number, LngLat, number][] = [
  [0, [-79, 27], 3.6],
  [T.cuba - 0.4, [-80, 25.5], 4.15],
  [T.cuba + 1.6, [-81, 23.8], 5.7],
  [T.spy - 0.4, [-81.6, 23.7], 5.95],
  [T.sites, [-82.6, 23.3], 6.7],
  [T.range - 0.3, [-82.7, 23.2], 6.85],
  [T.thousand + 0.4, [-81.5, 28.8], 4.35],
  [T.quarantine - 0.3, [-81, 29.6], 4.45],
  [T.line + 0.3, [-74, 24], 4.35],
  [T.ships - 0.2, [-73, 24.2], 4.25],
  [T.ships + 2.2, [-18, 39], 2.5],
  [T.shootdown - 0.8, [-20, 38], 2.52],
  [T.shot, [-76.2, 21.4], 6.1],
  [T.deal - 0.3, [-75.9, 21.2], 6.35],
  [T.remove, [-18, 40], 2.5],
  [T.secret - 0.2, [-16, 40], 2.52],
  [T.turkey + 0.6, [32, 39.5], 4.5],
  [T.recap - 0.3, [32.5, 39.5], 4.6],
  [T.recap + 2.6, [-81, 24.2], 5.5],
  [END + 0.8, [-81, 24.6], 5.15],
];

export const cameraAt = (t: number): Camera => {
  const times = keys.map((k) => k[0]);
  const ease = {
    easing: Easing.inOut(Easing.sin),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  } as const;
  const track = (values: number[]) => interpolate(t, times, values, ease);
  // Pull back mid-flight on ocean crossings so shots are not empty water.
  const pullBack = (from: number, to: number, amount: number) => {
    const p = interpolate(t, [from, to], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    return amount * Math.sin(Math.PI * p) ** 2;
  };
  const dip =
    pullBack(T.deal - 0.3, T.remove, 1.5) +
    pullBack(T.recap - 0.3, T.recap + 2.6, 2.1);
  return {
    center: [track(keys.map((k) => k[1][0])), track(keys.map((k) => k[1][1]))],
    zoom: track(keys.map((k) => k[2])) - dip,
  };
};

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

const RED = "#E63946";
const AMBER = "#F4A261";
const { sanCristobal, miami, atlanta, washington } = place;

export const routes: Route[] = [
  // Cold open.
  {
    path: greatCircle(sanCristobal, washington),
    color: RED,
    from: 0.8,
    draw: 2.4,
    until: T.cuba - 0.3,
    arrow: true,
  },
  // Closest approach, Key West to Cuba.
  {
    path: greatCircle(place.keyWest, place.cubaCoast),
    color: AMBER,
    from: T.ninety,
    draw: 0.8,
    until: T.spy,
    width: 6,
  },
  {
    path: greatCircle(place.keyWest, place.cubaCoast),
    color: AMBER,
    from: T.recap + 1.4,
    draw: 0.8,
    until: T.recap + 2.4,
    width: 6,
  },
  // U-2 overflight, south to north (schematic).
  {
    path: greatCircle([-83.3, 20.6], sanCristobal, [-81.32, 28.43]),
    color: AMBER,
    from: T.spy + 0.8,
    draw: 3.2,
    until: T.range + 0.6,
    arrow: true,
    dashed: true,
    width: 6,
  },
  // Missile reach.
  {
    path: greatCircle(sanCristobal, miami),
    color: RED,
    from: T.range + 0.2,
    draw: 1,
    until: T.quarantine + 0.4,
    arrow: true,
  },
  {
    path: greatCircle(sanCristobal, atlanta),
    color: RED,
    from: T.miami + 0.1,
    draw: 1.1,
    until: T.quarantine + 0.4,
    arrow: true,
  },
  {
    path: greatCircle(sanCristobal, washington),
    color: RED,
    from: T.washington - 0.4,
    draw: 1.1,
    until: T.quarantine + 0.4,
    arrow: true,
  },
  {
    path: geoArc(sanCristobal, 1931),
    color: RED,
    from: T.thousand,
    draw: 1.6,
    until: T.quarantine + 0.8,
    dashed: true,
    width: 4,
  },
  // Quarantine arc, 500 nautical miles from Cape Maisi.
  {
    path: geoArc(place.capeMaisi, 926, -20, 125),
    color: AMBER,
    from: T.line,
    draw: 1.4,
    until: T.deal + 1.6,
    dashed: true,
    width: 7,
  },
  // Soviet shipping: Baltic and Black Sea lanes (schematic).
  {
    path: greatCircle(
      [19.9, 54.8],
      [13.6, 55.0],
      [12.6, 56.1],
      [10.9, 57.9],
      [7.5, 58.1],
      [-2.3, 59.4],
      [-9, 59.4],
      [-66.4, 25.6],
    ),
    color: RED,
    from: T.ships + 0.5,
    draw: 3.4,
    until: T.deal + 0.8,
    arrow: true,
  },
  {
    path: greatCircle(
      [30.9, 46.2],
      [29.3, 41.4],
      [28.6, 40.8],
      [26.6, 40.3],
      [25.6, 39.6],
      [24.6, 37.7],
      [23.1, 36.1],
      [16, 36.3],
      [11.2, 37.4],
      [9.6, 37.7],
      [-1, 36.6],
      [-5.6, 35.95],
      [-9, 35.9],
      [-65.3, 22.6],
    ),
    color: RED,
    from: T.ships + 0.9,
    draw: 3.4,
    until: T.deal + 0.8,
    arrow: true,
  },
  // Missiles shipped home.
  {
    path: greatCircle(
      [-73.5, 22.5],
      [-66.4, 25.6],
      [-9, 59.4],
      [-2.3, 59.4],
      [7.5, 58.1],
      [10.9, 57.9],
      [12.6, 56.1],
      [13.6, 55.0],
      [19.9, 54.8],
    ),
    color: AMBER,
    from: T.remove,
    draw: 2.4,
    until: T.turkey,
    arrow: true,
    dashed: true,
    width: 7,
  },
  // Finale: arrows across the Florida Straits.
  {
    path: greatCircle(sanCristobal, miami),
    color: RED,
    from: T.recap + 2.4,
    draw: 1,
    until: T.end + 9,
    arrow: true,
  },
  {
    path: greatCircle(sanCristobal, atlanta),
    color: RED,
    from: T.recap + 2.7,
    draw: 1.4,
    until: T.end + 9,
    arrow: true,
  },
  {
    path: greatCircle(sanCristobal, washington),
    color: RED,
    from: T.recap + 3,
    draw: 1.6,
    until: T.end + 9,
    arrow: true,
  },
];

export type Marker = {
  at: LngLat;
  label: string;
  from: number;
  until: number;
  color?: string;
  side?: "left" | "right" | "top" | "bottom";
  kind?: "dot" | "cross" | "country" | "none";
};

export const markers: Marker[] = [
  {
    at: [-79.0, 21.75],
    label: "CUBA",
    from: T.cuba,
    until: T.sites,
    kind: "country",
  },
  {
    at: [-81.5, 27.9],
    label: "FLORIDA",
    from: T.cuba + 0.8,
    until: T.spy + 0.6,
    kind: "country",
  },
  {
    at: [-81.8, 23.86],
    label: "90 miles",
    from: T.ninety + 0.4,
    until: T.spy,
    color: AMBER,
    side: "right",
    kind: "none",
  },
  {
    at: sanCristobal,
    label: "San Cristóbal",
    from: T.sites,
    until: T.thousand,
    color: RED,
    side: "bottom",
  },
  {
    at: miami,
    label: "Miami",
    from: T.miami,
    until: T.quarantine + 0.4,
    side: "right",
  },
  {
    at: atlanta,
    label: "Atlanta",
    from: T.miami + 0.7,
    until: T.quarantine + 0.4,
    side: "left",
  },
  {
    at: washington,
    label: "Washington",
    from: T.washington,
    until: T.quarantine + 0.4,
    side: "top",
  },
  {
    at: [-71.6, 30.2],
    label: "Quarantine line",
    from: T.line + 0.9,
    until: T.ships + 0.4,
    color: AMBER,
    kind: "none",
    side: "top",
  },
  {
    at: [35, 56.5],
    label: "USSR",
    from: T.ships + 1,
    until: T.shootdown - 0.4,
    kind: "country",
  },
  {
    at: place.banes,
    label: "U-2 shot down",
    from: T.shot,
    until: T.deal - 0.2,
    color: RED,
    side: "bottom",
    kind: "cross",
  },
  {
    at: [35.2, 39.1],
    label: "TURKEY",
    from: T.secret + 0.6,
    until: T.recap + 0.6,
    kind: "country",
  },
  {
    at: place.izmir,
    label: "Jupiter missiles",
    from: T.turkey,
    until: T.recap + 0.4,
    color: AMBER,
    side: "bottom",
  },
  {
    at: [-79.0, 21.75],
    label: "CUBA",
    from: T.recap + 1.2,
    until: T.end + 9,
    kind: "country",
  },
  {
    at: [-81.8, 23.86],
    label: "90 miles",
    from: T.recap + 1.8,
    until: T.recap + 2.4,
    color: AMBER,
    side: "left",
    kind: "none",
  },
];

const USSR = [
  "RUS",
  "UKR",
  "BLR",
  "EST",
  "LVA",
  "LTU",
  "MDA",
  "GEO",
  "ARM",
  "AZE",
  "KAZ",
  "UZB",
  "TKM",
  "KGZ",
  "TJK",
];

export const highlights: {
  id: string;
  codes: string[];
  color: string;
  windows: [number, number][];
}[] = [
  { id: "cuba", codes: ["CUB"], color: RED, windows: [[-1, T.end + 9]] },
  {
    id: "usa",
    codes: ["USA"],
    color: "#6FA8DC",
    windows: [
      [-1, T.ships + 1],
      [T.recap, T.end + 9],
    ],
  },
  {
    id: "ussr",
    codes: USSR,
    color: RED,
    windows: [
      [T.ships, T.shootdown],
      [T.deal, T.recap + 0.6],
    ],
  },
  {
    id: "turkey",
    codes: ["TUR"],
    color: AMBER,
    windows: [[T.secret, T.recap + 0.8]],
  },
];

/** 0-1 visibility with soft fades. */
export const fade = (t: number, from: number, until: number, secs = 0.4) =>
  interpolate(t, [from, from + secs, until, until + secs], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

export const dates = [
  { text: "October 1962", from: 0.3, until: T.spy - 0.4 },
  { text: "14 October 1962", from: T.spy, until: T.quarantine - 0.4 },
  { text: "22 October 1962", from: T.quarantine, until: T.shootdown - 0.4 },
  { text: "27 October 1962", from: T.shootdown, until: T.deal - 0.4 },
  { text: "28 October 1962", from: T.deal, until: T.recap - 0.4 },
  { text: "16–28 October 1962", from: T.recap, until: T.end + 9 },
];

export const sfx = {
  whoosh: [
    T.cuba - 0.4,
    T.range - 0.2,
    T.ships,
    T.shootdown - 0.6,
    T.deal,
    T.secret - 0.1,
    T.recap,
  ],
  pulse: [
    T.cuba + 0.3,
    T.sites,
    T.miami,
    T.washington,
    T.line,
    T.shot,
    T.turkey,
    T.recap + 2.4,
  ],
};
