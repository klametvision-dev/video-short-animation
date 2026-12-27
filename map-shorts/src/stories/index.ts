import { cuba } from "./cuba";
import { hormuz } from "./hormuz";
import { morocco } from "./morocco";

export const stories = { cuba, hormuz, morocco };
export type StoryId = keyof typeof stories;

/** The story the "Main" composition renders. */
export const current: StoryId = "morocco";
