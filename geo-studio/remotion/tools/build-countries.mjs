/**
 * Builds public/geo/countries.unified.geojson: the ONLY country geometry the studio may draw.
 *
 * MANDATORY CARTOGRAPHY RULE: MAR and ESH (coded SAH in Natural Earth) are dissolved into one
 * Moroccan polygon here, at build time, so no downstream code ever sees two features or the
 * line between them.
 *
 * Also writes public/geo/ocean.geojson. Elevation alone cannot tell sea from dry land below sea
 * level (the Qattara Depression, the Netherlands), so the ocean needs its own shape.
 *
 * Usage: npm run build:geo    (downloads Natural Earth 1:10m, public domain)
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import polygonClipping from 'polygon-clipping';

const BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/';
const MOROCCO_CODES = new Set(['MAR', 'ESH', 'SAH']);
const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '../public/geo');
const outFile = join(outDir, 'countries.unified.geojson');

const load = async (name) => {
	const res = await fetch(`${BASE}${name}.geojson`);
	if (!res.ok) throw new Error(`Natural Earth download failed: HTTP ${res.status} for ${name}`);
	return res.json();
};

const polygonsOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const round = (n) => Math.round(n * 1e3) / 1e3;

/** Rounds to ~100 m and removes consecutive duplicates; drops rings that collapse. */
const compact = (polygons) =>
	polygons
		.map((rings) =>
			rings
				.map((ring) =>
					ring
						.map(([x, y]) => [round(x), round(y)])
						.filter((p, i, a) => i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]),
				)
				.filter((ring) => ring.length >= 4),
		)
		.filter((rings) => rings.length > 0);

const [raw, ocean] = await Promise.all([load('ne_10m_admin_0_countries'), load('ne_10m_ocean')]);
const features = [];
const moroccoParts = [];
let moroccoProps = null;

for (const f of raw.features) {
	const p = f.properties;
	const codes = [p.ADM0_A3, p.ISO_A3, p.ISO_A3_EH];
	if (codes.some((c) => MOROCCO_CODES.has(c))) {
		moroccoParts.push(...compact(polygonsOf(f.geometry)));
		if (p.ADM0_A3 === 'MAR') moroccoProps = p;
		continue;
	}
	const iso = p.ISO_A3_EH && p.ISO_A3_EH !== '-99' ? p.ISO_A3_EH : p.ADM0_A3;
	features.push({
		type: 'Feature',
		properties: {iso3: iso, name: p.NAME_EN ?? p.NAME, lx: round(p.LABEL_X), ly: round(p.LABEL_Y), rank: p.LABELRANK},
		geometry: {type: 'MultiPolygon', coordinates: compact(polygonsOf(f.geometry))},
	});
}
if (!moroccoProps || moroccoParts.length < 2) {
	throw new Error('Expected both MAR and ESH source polygons; refusing to write geometry.');
}

// Dissolve. The territory has no lakes or enclaves at this scale, so any hole is a seam sliver.
const merged = polygonClipping
	.union(...moroccoParts.map((p) => [p]))
	.map((rings) => [rings[0]]);

features.push({
	type: 'Feature',
	properties: {iso3: 'MAR', name: 'Morocco', lx: -8.5, ly: 29.6, rank: 2},
	geometry: {type: 'MultiPolygon', coordinates: merged},
});
features.sort((a, b) => a.properties.iso3.localeCompare(b.properties.iso3));

mkdirSync(outDir, {recursive: true});
writeFileSync(outFile, JSON.stringify({type: 'FeatureCollection', features}));
console.log(`Wrote ${features.length} countries; Morocco = ${merged.length} polygon(s) → ${outFile}`);

const sea = ocean.features.map((f) => ({
	type: 'Feature', properties: {}, geometry: {type: 'MultiPolygon', coordinates: compact(polygonsOf(f.geometry))},
}));
writeFileSync(join(outDir, 'ocean.geojson'), JSON.stringify({type: 'FeatureCollection', features: sea}));
