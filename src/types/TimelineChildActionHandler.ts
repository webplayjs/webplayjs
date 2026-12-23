import type { TimelineChildAction } from "@/interfaces/TimelineChildAction";

/**
 * Executes a programmed playback instruction targeting a child playable.
 *
 * @param action - The child playback action to execute.
 */
export type TimelineChildActionHandler = (action: TimelineChildAction) => void;
