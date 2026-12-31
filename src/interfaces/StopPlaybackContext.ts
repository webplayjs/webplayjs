import type { PlaybackTransition } from "@/interfaces/PlaybackTransition";

/**
 * Maintains the transitions and notifications collected during
 * a hierarchical stop operation.
 */
export interface StopPlaybackContext {
	/** The actual stop transitions requiring initial timeline visits. */
	readonly transitions: PlaybackTransition[];

	/** The notifications dispatched after the hierarchy is updated. */
	readonly notifications: (() => void)[];

	/** Indicates whether scheduled child playback was reconstructed. */
	reconstructed: boolean;

	/** Whether native animation effects must be released during restoration. */
	readonly restore: boolean;
}
