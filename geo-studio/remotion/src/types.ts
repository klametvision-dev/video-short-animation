export type Effect = 'none' | 'beam' | 'arc' | 'distance' | 'pulse' | 'pin';

export type Scene = {
	id: string;
	narration: string;
	lat: number;
	lng: number;
	zoom: number;
	pitch: number;
	bearing: number;
	transition_sec: number;
	highlight_country: string | string[] | null;
	/** false = flat, true = 1.5x, number = exaggeration */
	extrude_terrain: boolean | number;
	label: string | null;
	/** Pixels right and down from the default label position */
	label_offset?: [number, number];
	'3d_effect': Effect | null;
	/** Ends of an arc or distance line; arc_to defaults to the scene's own lat/lng */
	arc_from?: {lat: number; lng: number};
	arc_to?: {lat: number; lng: number};
};

export type Basemap = 'openfreemap' | 'terrain';

export type Storyboard = {
	slug: string;
	title: string;
	format: '9:16' | '16:9';
	fps?: number;
	basemap?: Basemap;
	scenes: Scene[];
};

export type Word = {text: string; start: number; end: number};

export type Timestamps = {
	duration: number;
	scenes: {id: string; start: number; end: number; words: Word[]}[];
};

/** A storyboard scene joined with its place on the clock. */
export type TimedScene = Scene & {start: number; end: number; words: Word[]};
