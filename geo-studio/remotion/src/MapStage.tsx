import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {useEffect, useRef, useState} from 'react';
import {AbsoluteFill, cancelRender, getRemotionEnvironment, staticFile, useCurrentFrame, useDelayRender, useVideoConfig} from 'remotion';
import {poseAt, sceneIndexAt, smooth, transitionOf} from './camera';
import {EffectsLayer, type EffectState} from './EffectsLayer';
import {unifyCountryCodes} from './morocco';
import {buildStyle} from './style';
import type {Basemap, TimedScene} from './types';

/**
 * Chromium pauses requestAnimationFrame in tabs that are not in front, and Remotion renders in
 * several tabs at once. MapLibre repaints on requestAnimationFrame, so give it a clock that never
 * pauses. The clock slows down while tiles arrive: every repaint is expensive in software WebGL, and
 * one repaint per batch of tiles is enough.
 */
let repaintDelay = 0;
if (getRemotionEnvironment().isRendering) {
	window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), repaintDelay);
	window.cancelAnimationFrame = (id) => window.clearTimeout(id);
}

/** Sends tile traffic through the gateway in tools/tile-server.mjs. */
const viaGateway = (tiles: string, url: string) => (url.startsWith('https://') ? `${tiles}/${url.slice(8)}` : url);

/** Ground height in metres, read straight from a Terrarium tile so that every frame agrees. */
const groundElevation = async (tiles: string, lng: number, lat: number): Promise<number> => {
	const z = 10;
	const n = 2 ** z;
	const x = ((lng + 180) / 360) * n;
	const rad = (lat * Math.PI) / 180;
	const y = (0.5 - Math.log(Math.tan(Math.PI / 4 + rad / 2)) / (2 * Math.PI)) * n;
	const [tx, ty] = [Math.min(n - 1, Math.floor(x)), Math.floor(y)];
	const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${tx}/${ty}.png`;
	const res = await fetch(viaGateway(tiles, url));
	if (!res.ok) throw new Error(`Terrain tile HTTP ${res.status}: ${url}`);
	const bitmap = await createImageBitmap(await res.blob());
	const ctx = new OffscreenCanvas(256, 256).getContext('2d')!;
	ctx.drawImage(bitmap, 0, 0);
	const [r, g, b] = ctx.getImageData(Math.floor((x - tx) * 256), Math.floor((y - ty) * 256), 1, 1).data;
	return Math.max(0, r * 256 + g + b / 256 - 32768);
};

type Props = {scenes: TimedScene[]; basemap: Basemap; tiles: string};

export const MapStage: React.FC<Props> = ({scenes, basemap, tiles}) => {
	const container = useRef<HTMLDivElement>(null);
	const label = useRef<HTMLDivElement>(null);
	const layer = useRef(new EffectsLayer());
	const ground = useRef<number[]>([]);
	const [map, setMap] = useState<maplibregl.Map | null>(null);
	const {delayRender, continueRender} = useDelayRender();
	const [loading] = useState(() => delayRender('Loading map'));
	const frame = useCurrentFrame();
	const {fps, width, height} = useVideoConfig();
	const sec = frame / fps;
	const vertical = height > width;

	useEffect(() => {
		if (!container.current) return;
		maplibregl.setWorkerUrl(new URL(staticFile('vendor/maplibre-gl-worker.mjs'), window.location.href).href);
		const fail = (err: unknown) => cancelRender(err instanceof Error ? err : new Error(String(err)));
		// Open on the frame being rendered, so that no tiles are loaded for a view nobody sees.
		const first = poseAt(scenes, sec, scenes.map(() => 0), Math.max(width, height));
		const instance = new maplibregl.Map({
			container: container.current,
			center: [first.lng, first.lat],
			zoom: first.zoom,
			pitch: first.pitch,
			bearing: first.bearing,
			style: buildStyle(new URL(staticFile('geo'), window.location.href).href, basemap),
			interactive: false,
			attributionControl: false,
			fadeDuration: 0,
			pixelRatio: 1,
			maxPitch: 80,
			centerClampedToGround: false,
			canvasContextAttributes: {preserveDrawingBuffer: true, antialias: true},
			transformRequest: (url) => ({url: viaGateway(tiles, url)}),
		});
		const gl = instance.getCanvas().getContext('webgl2');
		instance.on('render', () => {
			repaintDelay = instance.areTilesLoaded() ? 0 : 300;
			// Reading one pixel waits for the GPU; otherwise repaints queue up faster than they are drawn.
			gl?.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
		});
		// A half-loaded map must never end up in a finished video.
		instance.on('error', (e) => {
			if ((e.error as Error)?.name !== 'AbortError') fail(e.error);
		});
		const loaded = new Promise<void>((resolve) => instance.once('load', () => resolve()));
		const fonts = document.fonts.load('600 26px "Montserrat"');
		Promise.all([loaded, fonts, Promise.all(scenes.map((s) => groundElevation(tiles, s.lng, s.lat)))])
			.then(([, , heights]) => {
				ground.current = heights;
				instance.addLayer(layer.current);
				setMap(instance);
				continueRender(loading);
			})
			.catch(fail);
		// Runs once per tab: `sec` only picks the opening view.
	}, [basemap, continueRender, loading, scenes, tiles]);

	useEffect(() => {
		if (!map) return;
		const handle = delayRender(`Map frame ${frame}`);
		const i = sceneIndexAt(scenes, sec);
		const pose = poseAt(scenes, sec, ground.current, Math.max(width, height));

		if ((map.getTerrain()?.exaggeration ?? 0) !== pose.exaggeration) {
			map.setTerrain(pose.exaggeration > 0 ? {source: 'dem', exaggeration: pose.exaggeration} : null);
		}
		// MapLibre refreshes draped terrain textures one tile per repaint, to stay interactive. Offline
		// that costs ~15 repaints per video frame, so drop stale ones and let a single pass redraw all.
		// While tiles are still arriving, dropping would redraw everything per tile, so wait for them.
		const dropStaleTextures = () => map.terrain?.tileManager.releaseAllRTT();
		const onRender = () => {
			if (map.painter.renderToTexture?.needsFollowUpFrame && map.areTilesLoaded()) dropStaleTextures();
		};
		dropStaleTextures();
		map.on('render', onRender);
		map.jumpTo({
			center: [pose.lng, pose.lat],
			zoom: pose.zoom,
			pitch: pose.pitch,
			bearing: pose.bearing,
			elevation: pose.elevation,
			// Lift the subject clear of the captions.
			padding: {top: 0, left: 0, right: 0, bottom: height * (vertical ? 0.2 : 0.12)},
		});

		const progress = (n: number) => (sec - scenes[n].start) / transitionOf(scenes[n]);
		const arrive = smooth((progress(i) - 0.45) / 0.55);
		const leave = i > 0 ? 1 - smooth(progress(i) / 0.45) : 0;

		// Highlights cross-fade; a country lit in both scenes stays lit.
		const current = unifyCountryCodes(scenes[i].highlight_country);
		const previous = i > 0 ? unifyCountryCodes(scenes[i - 1].highlight_country) : [];
		map.removeFeatureState({source: 'countries'});
		for (const id of new Set([...current, ...previous])) {
			const glow = current.includes(id) && previous.includes(id) ? 1 : current.includes(id) ? arrive : leave;
			map.setFeatureState({source: 'countries', id}, {glow});
		}

		const effect = (n: number, fade: number): EffectState => {
			const s = scenes[n];
			const age = Math.max(0, sec - s.start - transitionOf(s) * 0.8);
			return {
				kind: s['3d_effect'] ?? 'none', lng: s.arc_to?.lng ?? s.lng, lat: s.arc_to?.lat ?? s.lat, from: s.arc_from,
				reveal: smooth(age / (s.arc_from ? 2.2 : 0.7)), fade, age,
			};
		};
		layer.current.effects = [effect(i, progress(i) > 0.8 ? 1 : 0), ...(i > 0 ? [effect(i - 1, leave)] : [])];

		map.once('idle', () => {
			map.off('render', onRender);
			const el = label.current;
			if (el) {
				const p = map.project([scenes[i].lng, scenes[i].lat]);
				el.style.left = `${p.x}px`;
				el.style.top = `${p.y}px`;
			}
			continueRender(handle);
		});
		map.triggerRepaint();
	}, [continueRender, delayRender, frame, height, map, scenes, sec, vertical, width]);

	const scene = scenes[sceneIndexAt(scenes, sec)];
	const shown = sec - scene.start - transitionOf(scene) * 0.85;
	const enter = smooth(shown / 0.35);
	const exit = smooth((scene.end - sec) / 0.2);
	const [dx, dy] = scene.label_offset ?? [0, 0];
	const lift = {none: 0, pulse: 80, arc: 90, distance: 0, pin: 220, beam: 300}[scene['3d_effect'] ?? 'none'];

	return (
		<AbsoluteFill>
			<div ref={container} style={{position: 'absolute', width, height}} />
			{/* Always mounted, so that the ref exists when the map goes idle. */}
			<div ref={label} style={{position: 'absolute', width: 0, height: 0}}>
				{scene.label ? (
					<div
						style={{
							position: 'absolute',
							transform: `translate(-50%, -50%) translate(${dx}px, ${dy - lift + (1 - enter) * 40}px) scale(${0.7 + 0.3 * enter})`,
							opacity: enter * exit,
							whiteSpace: 'nowrap',
							font: `800 ${vertical ? 54 : 50}px Montserrat, sans-serif`,
							color: '#fff',
							padding: '14px 30px',
							borderRadius: 16,
							background: 'rgba(9, 14, 24, 0.78)',
							borderBottom: '5px solid #ffc247',
						}}
					>
						{scene.label}
					</div>
				) : null}
			</div>
		</AbsoluteFill>
	);
};
