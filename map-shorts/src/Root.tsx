import { Composition } from "remotion";
import { audioDurationSec } from "./data/cues";
import { HEIGHT, WIDTH } from "./geo";
import { Main } from "./Main";
import { FPS } from "./story";

export const RemotionRoot: React.FC = () => (
  <Composition
    id="Main"
    component={Main}
    width={WIDTH}
    height={HEIGHT}
    fps={FPS}
    durationInFrames={Math.ceil(audioDurationSec * FPS)}
  />
);
