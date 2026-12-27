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
import { cameraAt, Cue, FPS } from "./engine";
import { MapLayer } from "./MapLayer";
import { Overlay } from "./Overlay";
import { stories, StoryId } from "./stories";

/** Music level: low under speech, swelling in pauses. */
const musicVolume = (cues: Cue[], frame: number) => {
  const t = frame / FPS;
  const gap = Math.min(...cues.map((c) => Math.max(c.start - t, t - c.end, 0)));
  return interpolate(gap, [0, 0.4], [0.16, 0.3], { extrapolateRight: "clamp" });
};

export const Main: React.FC<{ storyId: StoryId }> = ({ storyId }) => {
  const story = stories[storyId];
  const t = useCurrentFrame() / FPS;
  const cam = useMemo(() => cameraAt(story, t), [story, t]);
  return (
    <AbsoluteFill style={{ backgroundColor: "#071A2E" }}>
      <MapLayer cam={cam} t={t} highlights={story.highlights} />
      <Overlay cam={cam} t={t} routes={story.routes} markers={story.markers} />
      <Captions t={t} cues={story.cues} chips={story.chips} />
      <Html5Audio src={staticFile(`${story.id}/voiceover.mp3`)} />
      <Html5Audio
        src={staticFile(`${story.id}/music.wav`)}
        volume={(f) => musicVolume(story.cues, f)}
      />
      {(["whoosh", "pulse"] as const).flatMap((name) =>
        story.sfx[name].map((at) => (
          <Sequence
            key={`${name}-${at}`}
            from={Math.max(0, Math.round(at * FPS))}
            durationInFrames={45}
            layout="none"
          >
            <Html5Audio
              src={staticFile(`${name}.wav`)}
              volume={name === "whoosh" ? 0.2 : 0.25}
            />
          </Sequence>
        )),
      )}
    </AbsoluteFill>
  );
};
