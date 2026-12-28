/** Proves the undivided-Morocco rule on the shipped geometry and style. Exits 1 on any breach. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {allowedPlace, sanitizeStyle, unifyCountryCodes} from '../src/morocco.ts';

const {features} = JSON.parse(readFileSync(new URL('../public/geo/countries.unified.geojson', import.meta.url)));

const inRing = ([x, y], ring) => {
	let inside = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [[xi, yi], [xj, yj]] = [ring[i], ring[j]];
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
	}
	return inside;
};
const contains = (f, p) =>
	f.geometry.coordinates.some(([outer, ...holes]) => inRing(p, outer) && !holes.some((h) => inRing(p, h)));

// Geometry: one Morocco, no second entity, no hole, no internal line.
const morocco = features.filter((f) => f.properties.iso3 === 'MAR');
assert.equal(morocco.length, 1, 'exactly one Morocco feature');
assert.equal(morocco[0].geometry.coordinates.length, 1, 'Morocco is a single polygon');
assert.equal(morocco[0].geometry.coordinates[0].length, 1, 'Morocco has no holes');
assert.ok(
	!features.some((f) => ['ESH', 'EH', 'SAH'].includes(f.properties.iso3) || /sahara|sahrawi/i.test(f.properties.name)),
	'no separate entity in the data',
);
const places = {
	Tangier: [-5.85, 35.74], Rabat: [-6.8, 33.98], Marrakesh: [-7.99, 31.63], Laayoune: [-13.18, 27.14],
	Smara: [-11.67, 26.74], Boujdour: [-14.45, 26.12], Tifariti: [-10.57, 26.16], Awsard: [-14.32, 22.55],
	Tichla: [-14.97, 21.6], Guerguerat: [-16.9, 21.45], Lagouira: [-17.08, 20.95],
};
for (const [name, p] of Object.entries(places)) {
	const owners = features.filter((f) => contains(f, p)).map((f) => f.properties.iso3);
	assert.deepEqual(owners, ['MAR'], `${name} belongs to Morocco only`);
}
// A border may not pass between any two points along 27.67°N, where the seam used to be.
for (let lng = -12.9; lng < -8.8; lng += 0.1) {
	for (const lat of [27.5, 27.6667, 27.8]) assert.ok(contains(morocco[0], [lng, lat]), `gap at ${lng},${lat}`);
}

// Style: third-party borders are gone and place labels are filtered.
const styled = sanitizeStyle({
	version: 8, sources: {},
	layers: [
		{id: 'a', type: 'line', source: 's', 'source-layer': 'boundary'},
		{id: 'b', type: 'line', source: 's', 'source-layer': 'disputed_areas'},
		{id: 'c', type: 'symbol', source: 's', 'source-layer': 'place'},
	],
});
assert.deepEqual(styled.layers.map((l) => l.id), ['c'], 'tile border layers are removed');
assert.deepEqual(styled.layers[0].filter, allowedPlace, 'place labels are filtered');
assert.deepEqual(unifyCountryCodes(['ESH', 'MAR', 'dza']), ['MAR', 'DZA'], 'aliases resolve to MAR');

console.log('Morocco rule OK: one undivided polygon, no internal border, no separate label');
