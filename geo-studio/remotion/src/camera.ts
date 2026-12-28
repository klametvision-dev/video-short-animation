import type {TimedScene} from './types';

export type Pose = {
	lng: number;
	lat: number;
	zoom: number;
	pitch: number;
	bearing: number;
	/** Metres the camera target sits above sea level, and terrain exaggeration. */
	elevation: number;
	exaggeration: number;
};

const RAD = Math.PI / 180;
const mercX = (lng: number) => (lng + 180) / 360;
const mercY = (lat: number) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)) / (2 * Math.PI);
const latOf = (y: number) => (2 * Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) - Math.PI / 2) / RAD;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const shortest = (from: number, to: number) => from + ((((to - from) % 360) + 540) % 360) - 180;
export const smooth = (t: number) => {
	const c = Math.min(1, Math.max(0, t));
	return c * c * c * (c * (c * 6 - 15) + 10);
};

export const exaggerationOf = (v: boolean | number) => (v === true ? 1.5 : v === false ? 0 : v);

/** The zoom-pan curve of Van Wijk & Nuij, which is what MapLibre's own flyTo follows. */
const flyPath = (a: Pose, b: Pose, t: number, viewport: number) => {
	const rho = 1.25;
	const w0 = viewport / (512 * 2 ** a.zoom);
	const w1 = viewport / (512 * 2 ** b.zoom);
	const [x0, y0] = [mercX(a.lng), mercY(a.lat)];
	let dx = mercX(b.lng) - x0;
	if (Math.abs(dx) > 0.5) dx -= Math.sign(dx); // cross the antimeridian
	const dy = mercY(b.lat) - y0;
	const u1 = Math.hypot(dx, dy);
	let w: number;
	let along: number;
	if (u1 < 1e-7) {
		w = w0 * (w1 / w0) ** t;
		along = t;
	} else {
		const r = (from: 0 | 1) => {
			const wi = from ? w1 : w0;
			const sign = from ? -1 : 1;
			const k = (w1 * w1 - w0 * w0 + sign * rho ** 4 * u1 * u1) / (2 * wi * rho * rho * u1);
			return -Math.asinh(k);
		};
		const r0 = r(0);
		const s = t * (r(1) - r0);
		w = (w0 * Math.cosh(r0)) / Math.cosh(r0 + s);
		along = (w0 * (Math.cosh(r0) * Math.tanh(r0 + s) - Math.sinh(r0))) / (rho * rho * u1);
	}
	const lng = (x0 + dx * along) * 360 - 180;
	return {
		lng: ((((lng + 180) % 360) + 360) % 360) - 180,
		lat: latOf(y0 + dy * along),
		zoom: Math.log2(viewport / (512 * w)),
	};
};

/** Transitions always leave at least half a second of hold. */
export const transitionOf = (s: TimedScene) => Math.max(0.3, Math.min(s.transition_sec, s.end - s.start - 0.5));

/** The camera at a scene's target, plus a slow orbit so that a hold is never a still frame. */
const hold = (scenes: TimedScene[], i: number, sec: number, ground: number[]): Pose => {
	const s = scenes[i];
	const landed = s.start + transitionOf(s);
	const drift = sec - landed;
	const exaggeration = exaggerationOf(s.extrude_terrain);
	const direction = i % 2 ? -1 : 1;
	return {
		lng: s.lng,
		lat: s.lat,
		zoom: s.zoom + drift * 0.025,
		pitch: s.pitch,
		bearing: s.bearing + drift * 1.6 * direction,
		elevation: ground[i] * exaggeration,
		exaggeration,
	};
};

export const sceneIndexAt = (scenes: TimedScene[], sec: number) => {
	const i = scenes.findIndex((s) => sec < s.end);
	return i < 0 ? scenes.length - 1 : i;
};

/**
 * Pure function of time. Both ends keep drifting during a flight, so camera velocity is
 * continuous through every cut.
 */
export const poseAt = (scenes: TimedScene[], sec: number, ground: number[], viewport: number): Pose => {
	const i = sceneIndexAt(scenes, sec);
	const s = scenes[i];
	const b = hold(scenes, i, sec, ground);
	// The opening shot has no predecessor: push in from further out.
	const a = i > 0 ? hold(scenes, i - 1, sec, ground) : {...b, zoom: b.zoom - 1.1, pitch: b.pitch * 0.4, lng: b.lng - 12};
	const t = i > 0 ? smooth((sec - s.start) / transitionOf(s)) : easeOut((sec - s.start) / transitionOf(s));
	if (t >= 1) return b;
	return {
		...flyPath(a, b, t, viewport),
		pitch: mix(a.pitch, b.pitch, t),
		bearing: mix(a.bearing, shortest(a.bearing, b.bearing), t),
		elevation: mix(a.elevation, b.elevation, t),
		exaggeration: mix(a.exaggeration, b.exaggeration, t),
	};
};

/** The first frame must already be moving. */
const easeOut = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
