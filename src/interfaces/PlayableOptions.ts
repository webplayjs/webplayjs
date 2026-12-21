import type { Scheduler } from "@/core/Scheduler";
import type { TimeSource } from "@/types/TimeSource";

/**
 * Defines the initial configuration of a playable.
 */
export interface PlayableOptions {
	/** The scheduler used to coordinate playback updates. */
	scheduler?: Scheduler;

	/** The monotonic temporal source used by the playback clock. */
	timeSource?: TimeSource;
}
