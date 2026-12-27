/**
 * Note: When using the Node.JS APIs, the config file
 * doesn't apply. Instead, pass options directly to the APIs.
 *
 * All configuration options: https://remotion.dev/docs/config
 */

import { existsSync } from "node:fs";
import { Config } from "@remotion/cli/config";

Config.setRspack(true);
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setColorSpace("bt709");
Config.setDefaultPremountInSeconds(2);
// MapLibre needs WebGL in headless Chrome.
Config.setChromiumOpenGlRenderer("angle");

// Claude Code cloud containers ship Chromium here and block Remotion's own
// browser download. Elsewhere Remotion downloads its browser as usual.
const cloudChromium = "/opt/pw-browsers/chromium";
if (existsSync(cloudChromium)) {
  Config.setBrowserExecutable(cloudChromium);
}
