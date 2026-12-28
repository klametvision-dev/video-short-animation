/**
 * Local tile gateway for the headless browser.
 *
 * Remotion starts Chromium with --no-proxy-server, so inside a proxied cloud sandbox the browser
 * cannot reach tile hosts itself. Node can (it honours HTTPS_PROXY and NODE_EXTRA_CA_CERTS), so
 * the page asks this server instead. It also retries and keeps tiles in .cache/tiles, which makes
 * repeat renders fast and is considerate to the free tile hosts. The folder is safe to delete.
 */
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const CACHE = join(dirname(fileURLToPath(import.meta.url)), '../.cache/tiles');
const ALLOWED = ['s3.amazonaws.com/elevation-tiles-prod/', 'tiles.openfreemap.org/'];
const ATTEMPTS = 5;
const inFlight = new Map();

const download = async (url) => {
	for (let attempt = 1; ; attempt++) {
		try {
			const res = await fetch(url, {signal: AbortSignal.timeout(30_000)});
			if (res.status === 404) return {status: 404, body: Buffer.alloc(0)};
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			return {status: 200, body: Buffer.from(await res.arrayBuffer())};
		} catch (err) {
			if (attempt === ATTEMPTS) throw err;
			await new Promise((r) => setTimeout(r, 250 * 2 ** attempt));
		}
	}
};

const get = async (path) => {
	const url = `https://${path}`;
	const isTile = /\.(png|pbf)$/.test(path); // tile URLs are versioned; the TileJSON is not
	const file = join(CACHE, createHash('sha1').update(url).digest('hex'));
	if (isTile && existsSync(file)) return {status: 200, body: readFileSync(file)};
	const result = await download(url);
	if (isTile && result.status === 200) {
		const tmp = `${file}.${process.pid}.${Math.random()}`;
		writeFileSync(tmp, result.body);
		renameSync(tmp, file);
	}
	return result;
};

export const startTileServer = () =>
	new Promise((resolve, reject) => {
		mkdirSync(CACHE, {recursive: true});
		const server = createServer(async (req, res) => {
			res.setHeader('Access-Control-Allow-Origin', '*');
			const path = (req.url ?? '').slice(1);
			if (req.method !== 'GET' || path.includes('..') || !ALLOWED.some((p) => path.startsWith(p))) {
				res.writeHead(403).end();
				return;
			}
			try {
				if (!inFlight.has(path)) inFlight.set(path, get(path).finally(() => inFlight.delete(path)));
				const {status, body} = await inFlight.get(path);
				res.writeHead(status, {'Cache-Control': 'max-age=86400'}).end(body);
			} catch (err) {
				console.error(`tile failed: ${path}: ${err.cause?.message ?? err.message}`);
				res.writeHead(502).end();
			}
		});
		server.on('error', reject);
		server.listen(0, '127.0.0.1', () => {
			server.unref();
			resolve(`http://127.0.0.1:${server.address().port}`);
		});
	});
