import { Easing, interpolate } from "remotion";
import { fontFamily } from "./font";
import { Camera, HEIGHT, Point, project, WIDTH } from "./geo";
import { fade, Marker, Route } from "./engine";

const CREAM = "#F5EFE0";

/** Cut a screen polyline to the first `progress` of its length. */
const partial = (pts: Point[], progress: number) => {
  const seg = pts
    .slice(1)
    .map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
  let left = seg.reduce((a, b) => a + b, 0) * progress;
  const out = [pts[0]];
  for (let i = 0; i < seg.length && left > 0; i++) {
    const k = Math.min(1, left / (seg[i] || 1));
    out.push({
      x: pts[i].x + (pts[i + 1].x - pts[i].x) * k,
      y: pts[i].y + (pts[i + 1].y - pts[i].y) * k,
    });
    left -= seg[i];
  }
  return out;
};

const RouteLine: React.FC<{ route: Route; cam: Camera; t: number }> = ({
  route,
  cam,
  t,
}) => {
  const opacity = fade(t, route.from, route.until, 0.25);
  if (opacity === 0) return null;
  const progress = interpolate(
    t,
    [route.from, route.from + route.draw],
    [0.001, 1],
    {
      easing: Easing.inOut(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );
  const pts = partial(
    route.path.map((p) => project(p, cam)),
    progress,
  );
  const tip = pts[pts.length - 1];
  // Aim the head along the last ~30px so it does not twitch at bends.
  const back =
    [...pts].reverse().find((p) => Math.hypot(tip.x - p.x, tip.y - p.y) > 30) ??
    pts[0];
  const angle = (Math.atan2(tip.y - back.y, tip.x - back.x) * 180) / Math.PI;
  const width = route.width ?? 9;
  const line = {
    points: pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" "),
    fill: "none",
    strokeLinejoin: "round" as const,
    strokeLinecap: "round" as const,
    strokeDasharray: route.dashed ? `${width * 2.4} ${width * 2.4}` : undefined,
  };
  const head = (
    <polygon
      points="16,0 -26,-21 -15,0 -26,21"
      transform={`translate(${tip.x} ${tip.y}) rotate(${angle})`}
    />
  );
  return (
    <g opacity={opacity}>
      <g filter="url(#glow)" opacity={0.9} fill={route.color}>
        <polyline {...line} stroke={route.color} strokeWidth={width * 2} />
        {route.arrow ? head : null}
      </g>
      <polyline {...line} stroke={route.color} strokeWidth={width} />
      {route.arrow ? (
        <g fill={route.color} stroke={CREAM} strokeWidth={2}>
          {head}
        </g>
      ) : null}
    </g>
  );
};

const offsets = {
  left: { dx: -26, dy: 12, anchor: "end" },
  right: { dx: 26, dy: 12, anchor: "start" },
  top: { dx: 0, dy: -30, anchor: "middle" },
  bottom: { dx: 0, dy: 58, anchor: "middle" },
} as const;

const MarkerView: React.FC<{ marker: Marker; cam: Camera; t: number }> = ({
  marker,
  cam,
  t,
}) => {
  const opacity = fade(t, marker.from, marker.until);
  if (opacity === 0) return null;
  const { x, y } = project(marker.at, cam);
  const kind = marker.kind ?? "dot";
  const color = marker.color ?? CREAM;
  const country = kind === "country";
  const o = country
    ? { dx: 0, dy: 14, anchor: "middle" as const }
    : offsets[marker.side ?? "right"];
  const ring = ((t - marker.from) % 1.4) / 1.4;
  return (
    <g opacity={opacity} transform={`translate(${x} ${y})`}>
      {kind === "dot" ? (
        <>
          <circle
            r={12 + ring * 34}
            fill="none"
            stroke={color}
            strokeWidth={3}
            opacity={1 - ring}
          />
          <circle r={11} fill={color} stroke="#071A2E" strokeWidth={3} />
        </>
      ) : null}
      {kind === "cross" ? (
        <>
          <circle
            r={26 + ring * 50}
            fill="none"
            stroke={color}
            strokeWidth={4}
            opacity={1 - ring}
          />
          <path
            d="M-20,-20 L20,20 M20,-20 L-20,20"
            stroke={color}
            strokeWidth={10}
            strokeLinecap="round"
          />
        </>
      ) : null}
      <text
        x={o.dx}
        y={o.dy + (kind === "cross" ? 22 : 0)}
        textAnchor={o.anchor}
        fontFamily={fontFamily}
        fontWeight={700}
        fontSize={country ? 46 : 40}
        letterSpacing={country ? 8 : 0}
        fill={kind === "none" ? color : CREAM}
        style={{ filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.9))" }}
      >
        {marker.label}
      </text>
    </g>
  );
};

export const Overlay: React.FC<{
  cam: Camera;
  t: number;
  routes: Route[];
  markers: Marker[];
}> = ({ cam, t, routes, markers }) => (
  <svg width={WIDTH} height={HEIGHT} style={{ position: "absolute", inset: 0 }}>
    <defs>
      <filter
        id="glow"
        filterUnits="userSpaceOnUse"
        x={0}
        y={0}
        width={WIDTH}
        height={HEIGHT}
      >
        <feGaussianBlur stdDeviation={11} />
      </filter>
    </defs>
    {routes.map((route, i) => (
      <RouteLine key={i} route={route} cam={cam} t={t} />
    ))}
    {markers.map((marker, i) => (
      <MarkerView key={i} marker={marker} cam={cam} t={t} />
    ))}
  </svg>
);
