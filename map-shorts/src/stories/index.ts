import { cuba } from "./cuba";
import { hormuz } from "./hormuz";

export const stories = { cuba, hormuz };
export type StoryId = keyof typeof stories;

/** The story the "Main" composition renders. */
export const current: StoryId = "hormuz";
