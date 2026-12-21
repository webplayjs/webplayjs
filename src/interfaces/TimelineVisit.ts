import type { PlaybackPosition } from "@/interfaces/PlaybackPosition";
import type { TimelineEntry } from "@/interfaces/TimelineEntry";

/**
 * Represents a visit to a programmed position during timeline traversal.
 */
export interface TimelineVisit {
	/** The resolved position within the playback iteration. */
	readonly position: PlaybackPosition;

	/** The accumulated playback time in milliseconds. */
	readonly elapsedTime: number;

	/** The entries registered at the visited position in FIFO order. */
	readonly entries: readonly TimelineEntry[];
}
