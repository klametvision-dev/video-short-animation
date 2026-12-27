import { useMemo } from "react";
import {
  AbsoluteFill,
  Html5Audio,
  interpolate,
  Sequence,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { Captions } from "./Captions";
import { cues } from "./data/cues";
import { MapLayer } from "./MapLayer";
import { Overlay } from "./Overlay";
import { cameraAt, FPS, sfx } from "./story";

/** Music level: low under speech, swelling in pauses. */
const musicVolume = (frame: number) => {
  const t = frame / FPS;
  const gap = Math.min(...cues.map((c) => Math.max(c.start - t, t - c.end, 0)));
  return interpolate(gap, [0, 0.4], [0.16, 0.3], { extrapolateRight: "clamp" });
};

export const Main: React.FC = () => {
  const t = useCurrentFrame() / FPS;
  const cam = useMemo(() => cameraAt(t), [t]);
  return (
    <AbsoluteFill style={{ backgroundColor: "#071A2E" }}>
      <MapLayer cam={cam} t={t} />
      <Overlay cam={cam} t={t} />
      <Captions t={t} />
      <Html5Audio src={staticFile("voiceover.mp3")} />
      <Html5Audio src={staticFile("music.wav")} volume={musicVolume} />
      {(["whoosh", "pulse"] as const).flatMap((name) =>
        sfx[name].map((at) => (
          <Sequence
            key={`${name}-${at}`}
            from={Math.max(0, Math.round(at * FPS))}
            durationInFrames={45}
            layout="none"
          >
            <Html5Audio
              src={staticFile(`${name}.wav`)}
              volume={name === "whoosh" ? 0.22 : 0.4}
            />
          </Sequence>
        )),
      )}
    </AbsoluteFill>
  );
};
