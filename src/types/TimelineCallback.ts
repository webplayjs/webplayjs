import type { Playable } from "@/core/Playable";

/**
 * Defines a callback executed at a programmed timeline position.
 *
 * @param time - The programmed position in seconds.
 * @param playable - The playable that owns the timeline.
 */
export type TimelineCallback = (time: number, playable: Playable) => void | Promise<void>;
