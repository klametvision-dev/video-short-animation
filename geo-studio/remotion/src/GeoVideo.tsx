import '@fontsource/montserrat/latin-600.css';
import '@fontsource/montserrat/latin-800.css';
import '@fontsource/montserrat/latin-900.css';
import {useMemo} from 'react';
import {AbsoluteFill, Html5Audio, random, staticFile} from 'remotion';
import {Captions} from './Captions';
import {MapStage} from './MapStage';
import type {Basemap, Storyboard, TimedScene, Timestamps} from './types';

export type GeoVideoProps = {
	slug: string;
	/** Address of the local tile gateway, set by tools/render.mjs */
	tiles?: string;
	/** Overrides the storyboard's basemap */
	basemap?: Basemap;
	storyboard?: Storyboard;
	timestamps?: Timestamps;
};

export const joinTiming = (board: Storyboard, timing: Timestamps): TimedScene[] =>
	board.scenes.map((s, i) => {
		const t = timing.scenes[i];
		if (t?.id !== s.id) throw new Error('timestamps.json is out of date; rerun scripts/generate_voice.py');
		return {...s, start: t.start, end: t.end, words: t.words};
	});

const Stars = () => (
	<AbsoluteFill style={{background: 'radial-gradient(circle at 50% 42%, #10233f 0%, #050914 62%, #02040a 100%)'}}>
		{Array.from({length: 170}, (_, i) => (
			<div
				key={i}
				style={{
					position: 'absolute',
					left: `${random(`x${i}`) * 100}%`,
					top: `${random(`y${i}`) * 100}%`,
					width: 1.5 + random(`s${i}`) * 2.5,
					aspectRatio: 1,
					borderRadius: '50%',
					background: '#fff',
					opacity: 0.2 + random(`o${i}`) * 0.6,
				}}
			/>
		))}
	</AbsoluteFill>
);

export const GeoVideo: React.FC<GeoVideoProps> = ({slug, tiles, basemap, storyboard, timestamps}) => {
	if (!storyboard || !timestamps || !tiles) throw new Error('Project data missing; render through tools/render.mjs');
	const scenes = useMemo(() => joinTiming(storyboard, timestamps), [storyboard, timestamps]);
	const map = basemap ?? storyboard.basemap ?? 'openfreemap';
	return (
		<AbsoluteFill style={{backgroundColor: '#02040a'}}>
			<Stars />
			<MapStage tiles={tiles} scenes={scenes} basemap={map} />
			<AbsoluteFill
				style={{background: 'linear-gradient(180deg, rgba(0,0,0,.28) 0%, transparent 18%, transparent 55%, rgba(0,0,0,.5) 100%)'}}
			/>
			<Captions scenes={scenes} />
			<Html5Audio src={staticFile(`projects/${slug}/master_audio.wav`)} />
		</AbsoluteFill>
	);
};
