import type {StyleSpecification} from 'maplibre-gl';
import {sanitizeStyle} from './morocco';
import type {Basemap} from './types';

const FONT = ['Montserrat'];
export const ACCENT = '#ffc247';
export const HOT = '#ff5a3c';

/**
 * Relief comes from AWS Terrarium tiles; water, roads and city names from OpenFreeMap; country
 * shapes and names only from the bundled unified file. There is no `glyphs` URL on purpose:
 * MapLibre then draws labels with the page's own (bundled) font.
 */
export const buildStyle = (geoUrl: string, basemap: Basemap): StyleSpecification => {
	const osm = basemap === 'openfreemap';
	return sanitizeStyle({
		version: 8,
		projection: {type: 'globe'},
		sky: {
			'sky-color': '#0a1a33',
			'horizon-color': '#5f86a8',
			'fog-color': '#1b2f47',
			'fog-ground-blend': 0.75,
			'horizon-fog-blend': 0.6,
			'sky-horizon-blend': 0.7,
			'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.7, 3, 0.45, 6, 0],
		},
		light: {anchor: 'map', position: [1.5, 315, 45]},
		sources: {
			// Terrain and hillshade read separate sources; MapLibre degrades both if they share one.
			dem: dem(),
			relief: dem(),
			countries: {type: 'geojson', data: `${geoUrl}/countries.unified.geojson`, promoteId: 'iso3', tolerance: 0.2},
			ocean: {type: 'geojson', data: `${geoUrl}/ocean.geojson`, tolerance: 0.2},
			...(osm ? {osm: {type: 'vector' as const, url: 'https://tiles.openfreemap.org/planet'}} : {}),
		},
		layers: [
			{id: 'background', type: 'background', paint: {'background-color': '#0b2238'}},
			{
				id: 'elevation-tint',
				type: 'color-relief',
				source: 'relief',
				paint: {
					'color-relief-color': [
						'interpolate', ['linear'], ['elevation'],
						-6000, '#061426', -2500, '#0a2340', -460, '#12405f', -440, '#5d5a3a', 0, '#5a5f3c', 150, '#6b6d45', 500, '#94814f', 1000, '#ab8450',
						1800, '#a06c43', 2600, '#8c6a55', 3400, '#c9bfb4', 4500, '#ffffff',
					],
				},
			},
			...(osm
				? ([
						{
							id: 'wood', type: 'fill', source: 'osm', 'source-layer': 'landcover',
							filter: ['==', ['get', 'class'], 'wood'],
							paint: {'fill-color': '#2f4a2c', 'fill-opacity': 0.4},
						},
					] as StyleSpecification['layers'])
				: []),
			{
				id: 'hillshade', type: 'hillshade', source: 'relief',
				paint: {
					'hillshade-exaggeration': 0.55,
					'hillshade-shadow-color': '#0c0f1c',
					'hillshade-highlight-color': '#ffe9c4',
					'hillshade-accent-color': '#1a1a2a',
					'hillshade-illumination-direction': 315,
				},
			},
			{
				id: 'ocean', type: 'fill', source: 'ocean',
				paint: {
					'fill-color': '#0e3350', 'fill-antialias': false,
					// This coastline is too coarse for city views; OpenStreetMap's takes over there.
					'fill-opacity': osm ? ['interpolate', ['linear'], ['zoom'], 9, 0.8, 10.5, 0] : 0.8,
				},
			},
			...(osm
				? ([
						{
							id: 'water', type: 'fill', source: 'osm', 'source-layer': 'water',
							filter: ['!=', ['get', 'class'], 'ocean'],
							paint: {'fill-color': '#14486a', 'fill-opacity': 0.9},
						},
						{
							id: 'sea-close', type: 'fill', source: 'osm', 'source-layer': 'water', minzoom: 9,
							filter: ['==', ['get', 'class'], 'ocean'],
							paint: {
								'fill-color': '#0e3350',
								'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0, 10, 0.92],
							},
						},
						{
							id: 'rivers', type: 'line', source: 'osm', 'source-layer': 'waterway', minzoom: 6,
							filter: ['==', ['get', 'class'], 'river'],
							paint: {'line-color': '#3f87a6', 'line-width': 1.6, 'line-opacity': 0.7},
						},
						{
							id: 'roads', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 7,
							filter: [
								'any',
								['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary']]],
								['all', ['>=', ['zoom'], 12], ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary', 'minor']]]],
							],
							paint: {'line-color': '#ffdf9e', 'line-width': 1.4, 'line-opacity': 0.4},
						},
					] as StyleSpecification['layers'])
				: []),
			{
				id: 'country-borders', type: 'line', source: 'countries',
				paint: {
					'line-color': '#ffffff', 'line-width': 1.6,
					'line-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.42, 11.5, osm ? 0 : 0.42],
				},
			},
			{
				id: 'highlight-fill', type: 'fill', source: 'countries',
				paint: {
					'fill-color': HOT,
					// Strong on a whole country, faint up close where it would hide the relief.
					'fill-opacity': [
						'interpolate', ['linear'], ['zoom'],
						5, ['*', 0.34, ['coalesce', ['feature-state', 'glow'], 0]],
						8, ['*', 0.07, ['coalesce', ['feature-state', 'glow'], 0]],
					],
				},
			},
			{
				id: 'highlight-glow', type: 'line', source: 'countries',
				paint: {
					'line-color': ACCENT, 'line-width': 22, 'line-blur': 18,
					'line-opacity': ['*', 0.75, ['coalesce', ['feature-state', 'glow'], 0]],
				},
			},
			{
				id: 'highlight-line', type: 'line', source: 'countries',
				layout: {'line-join': 'round'},
				paint: {
					'line-color': '#fff1cf', 'line-width': 4,
					'line-opacity': ['coalesce', ['feature-state', 'glow'], 0],
				},
			},
			...(osm
				? ([
						{
							id: 'buildings', type: 'fill-extrusion', source: 'osm', 'source-layer': 'building', minzoom: 13,
							filter: ['!=', ['get', 'hide_3d'], true],
							paint: {
								'fill-extrusion-color': [
									'interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 5],
									0, '#b89a72', 20, '#d9bd92', 60, '#f3e3c4',
								],
								// Low-rise cities vanish at true scale from this far up, so heights are doubled.
								'fill-extrusion-height': ['*', 2, ['coalesce', ['get', 'render_height'], 5]],
								'fill-extrusion-base': ['*', 2, ['coalesce', ['get', 'render_min_height'], 0]],
								'fill-extrusion-opacity': 0.95,
							},
						},
						{
							id: 'cities', type: 'symbol', source: 'osm', 'source-layer': 'place', minzoom: 5.5,
							filter: ['all', ['==', ['get', 'class'], 'city'], ['<=', ['coalesce', ['get', 'rank'], 99], 7]],
							layout: {
								'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']],
								'text-font': FONT, 'text-size': 26, 'text-padding': 24,
							},
							paint: {'text-color': '#f4ead8', 'text-halo-color': '#0a1018', 'text-halo-width': 2, 'text-opacity': 0.85},
						},
					] as StyleSpecification['layers'])
				: []),
		],
	});
};

const dem = () =>
	({
		type: 'raster-dem' as const,
		tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
		encoding: 'terrarium' as const,
		tileSize: 256,
		maxzoom: 13,
	});
