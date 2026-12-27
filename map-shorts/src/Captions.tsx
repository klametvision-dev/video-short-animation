import { AbsoluteFill, interpolate } from "remotion";
import { fontFamily } from "./font";
import { Cue, fade, FPS, Story } from "./engine";

const shadow = "0 3px 14px rgba(0,0,0,0.75), 0 1px 3px rgba(0,0,0,0.6)";

/** Style 4: Documentary Serif. */
export const Captions: React.FC<{
  t: number;
  cues: Cue[];
  chips: Story["chips"];
}> = ({ t, cues, chips }) => {
  const i = cues.filter((c) => t >= c.start).length - 1;
  const cue = cues[i];
  // Hold through short gaps so captions do not blink between phrases.
  const next = cues[i + 1]?.start ?? Infinity;
  const until = cue ? Math.min(next, cue.end + 0.7) : 0;
  const clamp = {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  } as const;
  return (
    <>
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(to bottom, rgba(4,14,26,0.75) 0%, transparent 22%, transparent 58%, rgba(4,14,26,0.8) 78%, rgba(4,14,26,0.9) 100%)",
        }}
      />
      {chips.map((d) => (
        <div
          key={d.text}
          style={{
            position: "absolute",
            top: 210,
            width: "100%",
            textAlign: "center",
            fontFamily,
            fontWeight: 700,
            fontSize: 52,
            color: "#F5EFE0",
            textShadow: shadow,
            opacity: fade(t, d.from, d.until, 0.3),
          }}
        >
          {d.text}
          <div
            style={{
              width: 90,
              height: 3,
              background: "#D4AF37",
              margin: "16px auto 0",
            }}
          />
        </div>
      ))}
      {cue && t < until ? (
        <div
          style={{
            position: "absolute",
            left: 120,
            right: 120,
            top: 1290,
            height: 210,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity:
              interpolate(t, [cue.start, cue.start + 8 / FPS], [0, 1], clamp) *
              interpolate(t, [until - 3 / FPS, until], [1, 0], clamp),
          }}
        >
          <div
            style={{
              fontFamily,
              fontWeight: 700,
              fontSize: 72,
              lineHeight: 1.2,
              textAlign: "center",
              textWrap: "balance",
              color: "#F5EFE0",
              textShadow: shadow,
            }}
          >
            {cue.text /* keep "U-2" on one line */
              .replace(/-/g, "\u2060-\u2060")
              .split("*")
              .map((part, k) =>
                k % 2 ? (
                  <em key={k} style={{ color: "#D4AF37" }}>
                    {part}
                  </em>
                ) : (
                  part
                ),
              )}
          </div>
        </div>
      ) : null}
      <div
        style={{
          position: "absolute",
          top: 1530,
          width: "100%",
          textAlign: "center",
          fontFamily,
          fontWeight: 700,
          fontSize: 24,
          color: "rgba(245,239,224,0.6)",
        }}
      >
        Modern borders · Adapted from Natural Earth
      </div>
    </>
  );
};
