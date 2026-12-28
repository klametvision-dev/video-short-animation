import {type CalculateMetadataFunction, Composition, staticFile} from 'remotion';
import {GeoVideo, type GeoVideoProps} from './GeoVideo';
import type {Storyboard, Timestamps} from './types';

const read = async <T,>(path: string): Promise<T> => {
	const res = await fetch(staticFile(path));
	if (!res.ok) throw new Error(`Cannot read ${path}; start through npm run render / still / studio -- <slug>`);
	return res.json();
};

const calculateMetadata: CalculateMetadataFunction<GeoVideoProps> = async ({props}) => {
	const [storyboard, timestamps] = await Promise.all([
		read<Storyboard>(`projects/${props.slug}/storyboard.json`),
		read<Timestamps>(`projects/${props.slug}/timestamps.json`),
	]);
	const fps = storyboard.fps ?? 30;
	const [width, height] = storyboard.format === '16:9' ? [1920, 1080] : [1080, 1920];
	return {
		fps, width, height,
		durationInFrames: Math.round(timestamps.duration * fps),
		props: {...props, storyboard, timestamps},
	};
};

export const Root = () => (
	<Composition
		id="GeoVideo"
		component={GeoVideo}
		width={1080}
		height={1920}
		fps={30}
		durationInFrames={1}
		defaultProps={{slug: 'atlas-demo'} as GeoVideoProps}
		calculateMetadata={calculateMetadata}
	/>
);
