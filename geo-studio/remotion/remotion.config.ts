import {existsSync} from 'node:fs';
import {Config} from '@remotion/cli/config';

// Cloud containers often ship Chromium already; otherwise Remotion downloads its own.
const browser = [process.env.GEO_BROWSER, '/opt/pw-browsers/chromium_headless_shell'].find(
	(p) => p && existsSync(p),
);
if (browser) Config.setBrowserExecutable(browser);

// Software WebGL on Linux: no GPU required.
Config.setChromiumOpenGlRenderer(process.platform === 'linux' ? 'swangle' : 'angle');
Config.setCodec('h264');
Config.setPixelFormat('yuv420p');
Config.setColorSpace('bt709'); // standard video range and tags, so players and platforms agree on colour
Config.setCrf(18);
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(95);
Config.setDelayRenderTimeoutInMilliseconds(180_000);
Config.setOverwriteOutput(true);
