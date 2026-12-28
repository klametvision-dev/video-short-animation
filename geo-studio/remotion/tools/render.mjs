/**
 * Stages output/<slug>/ for Remotion and renders it with the headless CLI.
 *
 *   npm run render -- <slug>                     → output/<slug>/final.mp4, then Google Drive
 *   npm run still  -- <slug> --frame=120         → output/<slug>/frame-120.png
 *   npm run studio -- <slug>                     → interactive preview
 *
 * --local-only skips the Google Drive upload. A partial or scaled render (--frames,
 * --every-nth-frame, --scale) is a draft: it becomes preview.mp4 and is never uploaded.
 * --basemap=terrain renders without OpenFreeMap. Other flags go to the Remotion CLI.
 */
import {spawn, spawnSync} from 'node:child_process';
import {cpSync, existsSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {startTileServer} from './tile-server.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const studio = join(app, '..');
const argv = process.argv.slice(2);
const slug = argv.find((a) => !a.startsWith('--'));
const flag = (name) => argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const die = (msg) => {
	console.error(`error: ${msg}`);
	process.exit(1);
};
const run = (cmd, args, cwd) => {
	const {status} = spawnSync(cmd, args, {cwd, stdio: 'inherit'});
	if (status !== 0) process.exit(status ?? 1);
};

if (!slug) die('usage: npm run render -- <slug>');
const basemap = flag('basemap');
if (basemap && !['openfreemap', 'terrain'].includes(basemap)) die('--basemap must be openfreemap or terrain');

run('python3', ['scripts/storyboard.py', slug], studio);
run('node', ['tools/check-morocco.mjs'], app);

const project = join(studio, 'output', slug);
const staged = join(app, 'public/projects', slug);
const files = {
	'storyboard.json': 'storyboard.json',
	'timestamps.json': 'timestamps.json',
	'master_audio.wav': 'master_audio.wav',
};
for (const f of Object.keys(files)) {
	if (!existsSync(join(project, f))) die(`${f} is missing; run generate_voice.py, then mix_audio.py`);
}
rmSync(staged, {recursive: true, force: true});
mkdirSync(staged, {recursive: true});
for (const [from, to] of Object.entries(files)) cpSync(join(project, from), join(staged, to));

mkdirSync(join(app, 'public/vendor'), {recursive: true});
for (const f of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) {
	cpSync(join(app, 'node_modules/maplibre-gl/dist', f), join(app, 'public/vendor', f));
}

// Check the tile hosts now, not ten minutes into a render.
const {default: board} = await import(join(project, 'storyboard.json'), {with: {type: 'json'}});
const hosts = {'AWS terrain': 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/0/0/0.png'};
if ((basemap ?? board.basemap ?? 'openfreemap') === 'openfreemap') {
	hosts.OpenFreeMap = 'https://tiles.openfreemap.org/planet';
}
for (const [name, url] of Object.entries(hosts)) {
	const ok = await fetch(url, {signal: AbortSignal.timeout(20_000)}).then((r) => r.ok, () => false);
	if (!ok) {
		die(`${name} is unreachable (${new URL(url).host}). Allow the host in this environment's network settings` +
			(name === 'OpenFreeMap' ? ', or pass --basemap=terrain.' : '.'));
	}
}

const own = ['--still', '--local-only', '--studio', '--basemap=', '--frame='];
const extra = argv.filter((a) => a !== slug && !own.some((o) => a.startsWith(o)));
const tiles = await startTileServer();
const props = `--props=${JSON.stringify({slug, tiles, ...(basemap ? {basemap} : {})})}`;

const draft = extra.some((a) => /^--(frames|every-nth-frame|scale)\b/.test(a));
const isRender = !argv.includes('--studio') && !argv.includes('--still');
let command;
if (argv.includes('--studio')) {
	command = ['studio', 'src/index.ts', props, ...extra];
} else if (argv.includes('--still')) {
	const frame = flag('frame') ?? '0';
	command = ['still', 'src/index.ts', 'GeoVideo', join(project, `frame-${frame}.png`), `--frame=${frame}`, props, ...extra];
} else {
	if (!extra.some((a) => a.startsWith('--concurrency'))) {
		extra.push('--concurrency=1'); // software WebGL already uses every core; more tabs are slower
	}
	command = ['render', 'src/index.ts', 'GeoVideo', join(project, draft ? 'preview.mp4' : 'final.mp4'), props, ...extra];
}
// Not spawnSync: the tile server above has to keep answering while Remotion runs.
spawn('npx', ['remotion', ...command], {cwd: app, stdio: 'inherit'}).on('exit', (code) => {
	if (code !== 0) process.exit(code ?? 1);
	if (isRender && !draft) {
		// The map data licences require credit. It is not on screen, so it belongs in the description.
		writeFileSync(join(project, 'credits.txt'), [
			'Paste into the video description:', '',
			...(hosts.OpenFreeMap ? ['Map data © OpenStreetMap contributors (openstreetmap.org/copyright), © OpenMapTiles, OpenFreeMap'] : []),
			'Terrain: Mapzen Terrain Tiles on AWS (github.com/tilezen/joerd/blob/master/docs/attribution.md)',
			'Country shapes: Natural Earth', '',
		].join('\n'));
		run('python3', ['scripts/upload_to_drive.py', `output/${slug}/`,
			...(argv.includes('--local-only') ? ['--local-only'] : [])], studio);
	}
	process.exit(0);
});
