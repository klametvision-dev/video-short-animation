import type {CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap} from 'maplibre-gl';
import * as THREE from 'three';
import {ACCENT, HOT} from './style';
import type {Effect} from './types';

export type EffectState = {
	kind: Effect;
	lng: number;
	lat: number;
	from?: {lat: number; lng: number};
	/** 0..1 entrance and exit, and seconds since the camera landed */
	reveal: number;
	fade: number;
	age: number;
};

const EARTH_M = 6371008.8;
const RAD = Math.PI / 180;

/**
 * Three.js callouts drawn in MapLibre's own WebGL context, so terrain and the globe occlude them.
 * Geometry is rebuilt per frame in the current projection (unit sphere or web mercator), relative
 * to the callout, which avoids float32 jitter at high zoom.
 */
export class EffectsLayer implements CustomLayerInterface {
	id = 'callouts';
	type = 'custom' as const;
	renderingMode = '3d' as const;
	effects: EffectState[] = [];
	private map!: MapLibreMap;
	private renderer!: THREE.WebGLRenderer;
	private camera = new THREE.Camera();
	private globe = true;
	private origin = new THREE.Vector3();

	onAdd(map: MapLibreMap, gl: WebGL2RenderingContext | WebGLRenderingContext) {
		this.map = map;
		this.renderer = new THREE.WebGLRenderer({
			canvas: map.getCanvas(),
			context: gl as WebGL2RenderingContext,
			antialias: true,
		});
		this.renderer.autoClear = false;
	}

	render(_gl: WebGL2RenderingContext | WebGLRenderingContext, args: CustomRenderMethodInput) {
		const active = this.effects.filter((e) => e.kind !== 'none' && e.fade > 0.001);
		if (!active.length) return;
		this.globe = args.defaultProjectionData.projectionTransition > 0.5;
		const main = new THREE.Matrix4().fromArray(Array.from(args.defaultProjectionData.mainMatrix));

		for (const e of active) {
			this.origin.set(0, 0, 0);
			this.origin.copy(this.project(e.lng, e.lat, 0));
			const scene = new THREE.Scene();
			this.build(scene, e);
			this.camera.projectionMatrix = main
				.clone()
				.multiply(new THREE.Matrix4().makeTranslation(this.origin.x, this.origin.y, this.origin.z));
			this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
			this.renderer.resetState();
			this.renderer.render(scene, this.camera);
			scene.traverse((o) => {
				if (o instanceof THREE.Mesh) {
					o.geometry.dispose();
					(o.material as THREE.Material).dispose();
				}
			});
		}
		this.renderer.resetState();
	}

	/** Longitude, latitude and metres to the active projection, relative to the current origin. */
	private project(lng: number, lat: number, alt: number) {
		const v = new THREE.Vector3();
		if (this.globe) {
			const r = 1 + alt / EARTH_M;
			const c = Math.cos(lat * RAD);
			v.set(Math.sin(lng * RAD) * c * r, Math.sin(lat * RAD) * r, Math.cos(lng * RAD) * c * r);
		} else {
			v.set(
				(lng + 180) / 360,
				0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)) / (2 * Math.PI),
				alt / (2 * Math.PI * EARTH_M * Math.cos(lat * RAD)),
			);
		}
		return v.sub(this.origin);
	}

	private unitsPerMeter(lat: number) {
		return this.globe ? 1 / EARTH_M : 1 / (2 * Math.PI * EARTH_M * Math.cos(lat * RAD));
	}

	private tube(points: THREE.Vector3[], radius: number, color: string, alpha: (t: number) => number, depthTest = true) {
		const segments = Math.max(2, points.length * 2);
		const geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segments, radius, 10, false);
		const count = geometry.getAttribute('position').count;
		const c = new THREE.Color(color);
		const rgba = new Float32Array(count * 4);
		for (let i = 0; i < count; i++) {
			rgba.set([c.r, c.g, c.b, alpha(Math.floor(i / 11) / segments)], i * 4);
		}
		geometry.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
		return new THREE.Mesh(
			geometry,
			new THREE.MeshBasicMaterial({
				vertexColors: true, transparent: true, depthWrite: false, depthTest,
				side: THREE.DoubleSide, toneMapped: false,
			}),
		);
	}

	private build(scene: THREE.Scene, e: EffectState) {
		// Size callouts in screen pixels, converted to metres at this zoom.
		const px = (2 * Math.PI * EARTH_M * Math.cos(e.lat * RAD)) / (512 * 2 ** this.map.getZoom());
		const unit = this.unitsPerMeter(e.lat);
		const ground = this.map.queryTerrainElevation([e.lng, e.lat]) ?? 0;
		const add = (o: THREE.Object3D) => scene.add(o);
		const dot = (at: THREE.Vector3, sizePx: number, color: string, opacity: number) => {
			const mesh = new THREE.Mesh(
				new THREE.SphereGeometry(sizePx * px * unit, 20, 14),
				new THREE.MeshBasicMaterial({color, transparent: true, opacity, depthTest: false, toneMapped: false}),
			);
			mesh.position.copy(at);
			add(mesh);
		};
		const ring = (radiusPx: number, widthPx: number, color: string, opacity: number) => {
			const r = (radiusPx * px) / EARTH_M / RAD;
			const points = Array.from({length: 73}, (_, i) => {
				const a = (i / 72) * 2 * Math.PI;
				return this.project(e.lng + (r * Math.cos(a)) / Math.cos(e.lat * RAD), e.lat + r * Math.sin(a), ground);
			});
			add(this.tube(points, widthPx * px * unit, color, () => opacity, false));
		};
		const pulses = (strength: number) => {
			for (const offset of [0, 0.5]) {
				const p = (e.age / 1.8 + offset) % 1;
				ring(20 + 190 * p, 3.2, ACCENT, strength * (1 - p) * e.reveal * e.fade);
			}
		};
		const column = (heightPx: number, widthPx: number, color: string, base: number, tip: number) => {
			const top = Math.max(1, heightPx * px * e.reveal);
			const points = [0, 0.25, 0.5, 0.75, 1].map((t) => this.project(e.lng, e.lat, ground + top * t));
			add(this.tube(points, widthPx * px * unit, color, (t) => (base + (tip - base) * t) * e.fade));
			return points[4];
		};

		if (e.kind === 'pulse') {
			pulses(0.95);
			dot(this.project(e.lng, e.lat, ground), 11, HOT, e.reveal * e.fade);
		} else if (e.kind === 'beam') {
			column(430, 22, ACCENT, 0.3, 0);
			column(430, 5, '#fff6dd', 1, 0.15);
			pulses(0.7);
		} else if (e.kind === 'pin') {
			const top = column(170, 3.5, '#ffffff', 0.9, 0.9);
			const bob = 1 + 0.06 * Math.sin(e.age * 3);
			dot(top, 26 * e.reveal * bob, HOT, e.fade);
			pulses(0.5);
		} else if ((e.kind === 'arc' || e.kind === 'distance') && e.from) {
			const flat = e.kind === 'distance';
			const start = new THREE.Vector3().setFromSphericalCoords(1, (90 - e.from.lat) * RAD, e.from.lng * RAD);
			const end = new THREE.Vector3().setFromSphericalCoords(1, (90 - e.lat) * RAD, e.lng * RAD);
			const angle = Math.max(1e-6, start.angleTo(end));
			const groundFrom = this.map.queryTerrainElevation([e.from.lng, e.from.lat]) ?? 0;
			const at = (t: number) => {
				const p = start.clone().multiplyScalar(Math.sin((1 - t) * angle))
					.add(end.clone().multiplyScalar(Math.sin(t * angle))).divideScalar(Math.sin(angle));
				const height = (flat ? 0 : angle * EARTH_M * 0.28 * Math.sin(Math.PI * t)) + groundFrom + (ground - groundFrom) * t;
				return this.project(Math.atan2(p.x, p.z) / RAD, Math.asin(Math.min(1, Math.max(-1, p.y))) / RAD, height);
			};
			const drawn = Math.max(0.01, e.reveal);
			const points = Array.from({length: 49}, (_, i) => at((i / 48) * drawn));
			if (flat) {
				add(this.tube(points, 5 * px * unit, ACCENT, () => 0.95 * e.fade, false));
				dot(points[0], 13, '#ffffff', e.fade);
				dot(points[48], 13, '#ffffff', e.fade);
				return;
			}
			// Three nested tubes read as a glow around a hot core.
			add(this.tube(points, 26 * px * unit, HOT, (t) => 0.13 * t * e.fade));
			add(this.tube(points, 13 * px * unit, HOT, (t) => 0.32 * t * e.fade));
			add(this.tube(points, 4.5 * px * unit, '#fff0cc', (t) => (0.35 + 0.65 * t) * e.fade));
			dot(points[48], 11, '#ffffff', e.fade);
			if (e.reveal >= 1) pulses(0.7);
		}
	}
}
