export type LngLat = [number, number];
export type Camera = { center: LngLat; zoom: number };
export type Point = { x: number; y: number };

export const WIDTH = 1080;
export const HEIGHT = 1920;
// The camera looks at this screen point, above the captions.
const FOCUS_Y = 800;

const rad = Math.PI / 180;
const mercX = (lng: number) => lng / 360 + 0.5;
const mercY = (lat: number) =>
  0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2)) / (2 * Math.PI);
const latFromMercY = (y: number) =>
  (2 * Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) - Math.PI / 2) / rad;

const worldSize = (zoom: number) => 512 * 2 ** zoom;

/** Same Web Mercator math as MapLibre at zero pitch and bearing. */
export const project = ([lng, lat]: LngLat, cam: Camera): Point => ({
  x: (mercX(lng) - mercX(cam.center[0])) * worldSize(cam.zoom) + WIDTH / 2,
  y: (mercY(lat) - mercY(cam.center[1])) * worldSize(cam.zoom) + FOCUS_Y,
});

/** MapLibre centers on the middle of the canvas, so shift by the focus offset. */
export const mapCenter = (cam: Camera): LngLat => [
  cam.center[0],
  latFromMercY(
    mercY(cam.center[1]) + (HEIGHT / 2 - FOCUS_Y) / worldSize(cam.zoom),
  ),
];

const toVec = ([lng, lat]: LngLat) => [
  Math.cos(lat * rad) * Math.cos(lng * rad),
  Math.cos(lat * rad) * Math.sin(lng * rad),
  Math.sin(lat * rad),
];

/** Great-circle path through every stop. */
export const greatCircle = (...stops: LngLat[]): LngLat[] => {
  const out: LngLat[] = [stops[0]];
  for (let s = 1; s < stops.length; s++) {
    const a = toVec(stops[s - 1]);
    const b = toVec(stops[s]);
    const angle = Math.acos(
      Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]),
    );
    const steps = Math.max(8, Math.ceil(angle / rad / 0.5));
    for (let i = 1; i <= steps; i++) {
      const p = Math.sin((1 - i / steps) * angle) / Math.sin(angle);
      const q = Math.sin((i / steps) * angle) / Math.sin(angle);
      const [x, y, z] = [0, 1, 2].map((k) => p * a[k] + q * b[k]);
      out.push([Math.atan2(y, x) / rad, Math.asin(z) / rad]);
    }
  }
  return out;
};

/** Points at a fixed ground distance, between two compass bearings. */
export const geoArc = (
  [lng, lat]: LngLat,
  km: number,
  fromBearing = 0,
  toBearing = 360,
): LngLat[] => {
  const d = km / 6371;
  return Array.from({ length: 121 }, (_, i) => {
    const brg = (fromBearing + ((toBearing - fromBearing) * i) / 120) * rad;
    const lat2 = Math.asin(
      Math.sin(lat * rad) * Math.cos(d) +
        Math.cos(lat * rad) * Math.sin(d) * Math.cos(brg),
    );
    const lng2 =
      lng * rad +
      Math.atan2(
        Math.sin(brg) * Math.sin(d) * Math.cos(lat * rad),
        Math.cos(d) - Math.sin(lat * rad) * Math.sin(lat2),
      );
    return [lng2 / rad, lat2 / rad] as LngLat;
  });
};

/** Sea lane through waypoints, with rounded corners. */
export const seaLane = (...stops: LngLat[]): LngLat[] => {
  let pts = stops;
  for (let pass = 0; pass < 3; pass++) {
    const next: LngLat[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      const mix = (k: number): LngLat => [
        a[0] + (b[0] - a[0]) * k,
        a[1] + (b[1] - a[1]) * k,
      ];
      if (i > 0) next.push(mix(0.25));
      if (i < pts.length - 2) next.push(mix(0.75));
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }
  return greatCircle(...pts);
};
