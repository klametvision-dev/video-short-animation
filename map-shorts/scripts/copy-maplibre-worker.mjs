// MapLibre v6 loads its worker as a separate module. Serve it locally so
// renders need no CDN.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/maplibre", { recursive: true });
for (const file of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) {
  copyFileSync(
    `node_modules/maplibre-gl/dist/${file}`,
    `public/maplibre/${file}`,
  );
}
