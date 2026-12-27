import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { staticFile, useDelayRender } from "remotion";
import { Camera, HEIGHT, mapCenter, WIDTH } from "./geo";
import { fade, Highlight } from "./engine";

const asset = (file: string) =>
  new URL(staticFile(file), window.location.href).href;

const strength = (t: number, windows: [number, number][]) =>
  Math.max(...windows.map(([a, b]) => fade(t, a, b, 0.6)));

/** Any pixel redder than the ocean (#071A2E). */
const hasLand = (ctx: CanvasRenderingContext2D) => {
  const { data } = ctx.getImageData(0, 0, WIDTH, HEIGHT);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] > 20) return true;
  }
  return false;
};

export const MapLayer: React.FC<{
  cam: Camera;
  t: number;
  highlights: Highlight[];
}> = ({ cam, t, highlights }) => {
  const ref = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLCanvasElement>(null);
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const [loading] = useState(() => delayRender("Loading map"));
  const [map, setMap] = useState<maplibregl.Map | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    maplibregl.setWorkerUrl(asset("maplibre/maplibre-gl-worker.mjs"));
    const m = new maplibregl.Map({
      container: ref.current,
      interactive: false,
      attributionControl: false,
      fadeDuration: 0,
      canvasContextAttributes: {
        preserveDrawingBuffer: true,
        antialias: false,
      },
      center: [-79, 27],
      zoom: 3.6,
      style: {
        version: 8,
        // eslint-disable-next-line @remotion/non-pure-animation -- transitions off
        transition: { duration: 0, delay: 0 },
        sources: {
          countries: {
            type: "geojson",
            data: asset("ne_50m_admin_0_countries.geojson"),
          },
        },
        layers: [
          {
            id: "ocean",
            type: "background",
            paint: { "background-color": "#071A2E" },
          },
          {
            id: "coast",
            type: "line",
            source: "countries",
            paint: {
              "line-color": "#2F6690",
              "line-width": 16,
              "line-blur": 16,
              "line-opacity": 0.45,
            },
          },
          {
            id: "land",
            type: "fill",
            source: "countries",
            paint: { "fill-color": "#1D3A55" },
          },
          {
            id: "borders",
            type: "line",
            source: "countries",
            paint: {
              "line-color": "#5B7F9E",
              "line-width": 1.6,
              "line-opacity": 0.8,
            },
          },
          ...highlights.flatMap(({ id, codes, color }) => {
            const base = {
              source: "countries",
              filter: [
                "in",
                ["get", "ADM0_A3"],
                ["literal", codes],
              ] as maplibregl.FilterSpecification,
            };
            return [
              {
                ...base,
                id: `${id}-fill`,
                type: "fill" as const,
                paint: { "fill-color": color, "fill-opacity": 0 },
              },
              {
                ...base,
                id: `${id}-glow`,
                type: "line" as const,
                paint: {
                  "line-color": color,
                  "line-width": 14,
                  "line-blur": 12,
                  "line-opacity": 0,
                },
              },
              {
                ...base,
                id: `${id}-edge`,
                type: "line" as const,
                paint: {
                  "line-color": color,
                  "line-width": 3,
                  "line-opacity": 0,
                },
              },
            ];
          }),
        ],
      },
    });
    m.on("error", (e) => cancelRender(e.error));
    m.once("idle", () => {
      setMap(m);
      continueRender(loading);
    });
  }, [loading, continueRender, cancelRender, highlights]);

  useLayoutEffect(() => {
    if (!map) return;
    const handle = delayRender("Drawing map frame");
    for (const { id, windows } of highlights) {
      const s = strength(t, windows);
      map.setPaintProperty(`${id}-fill`, "fill-opacity", 0.28 * s);
      map.setPaintProperty(`${id}-glow`, "line-opacity", 0.7 * s);
      map.setPaintProperty(`${id}-edge`, "line-opacity", s);
    }
    map.jumpTo({ center: mapCenter(cam), zoom: cam.zoom });
    // Screenshots occasionally miss a fresh WebGL frame, which flashes an empty
    // map. Copy the frame to a 2D canvas and release it only once the land
    // MapLibre reports is really in the pixels.
    const ctx = plate.current!.getContext("2d", { willReadFrequently: true })!;
    let withLand = 0;
    let openOcean = 0;
    const check = () => {
      if (map.areTilesLoaded()) {
        if (map.queryRenderedFeatures({ layers: ["land"] }).length === 0) {
          openOcean++;
        } else {
          ctx.drawImage(map.getCanvas(), 0, 0, WIDTH, HEIGHT);
          if (hasLand(ctx)) withLand++;
        }
      }
      if (withLand >= 2 || openOcean >= 30) {
        if (withLand === 0) {
          ctx.drawImage(map.getCanvas(), 0, 0, WIDTH, HEIGHT);
        }
        map.off("idle", check);
        continueRender(handle);
      } else {
        map.triggerRepaint();
      }
    };
    map.on("idle", check);
    map.triggerRepaint();
  }, [map, cam, t, highlights, delayRender, continueRender]);

  return (
    <>
      <div
        ref={ref}
        style={{ width: WIDTH, height: HEIGHT, visibility: "hidden" }}
      />
      <canvas
        ref={plate}
        width={WIDTH}
        height={HEIGHT}
        style={{ position: "absolute", inset: 0 }}
      />
    </>
  );
};
