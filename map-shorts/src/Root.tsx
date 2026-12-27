import { Composition } from "remotion";
import { FPS } from "./engine";
import { HEIGHT, WIDTH } from "./geo";
import { Main } from "./Main";
import { current, stories, StoryId } from "./stories";

const composition = (id: string, storyId: StoryId) => (
  <Composition
    key={id}
    id={id}
    component={Main}
    defaultProps={{ storyId }}
    width={WIDTH}
    height={HEIGHT}
    fps={FPS}
    durationInFrames={Math.ceil(stories[storyId].audioDurationSec * FPS)}
  />
);

export const RemotionRoot: React.FC = () => (
  <>
    {composition("Main", current)}
    {(Object.keys(stories) as StoryId[]).map((id) => composition(id, id))}
  </>
);
