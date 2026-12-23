import type { PlaybackPosition } from "@/interfaces/PlaybackPosition";

/**
 * Represents the playback position at which a timeline action was registered.
 *
 * Prevents newly registered actions from executing retroactively during traversal.
 */
export interface TimelineRegistrationPosition {
	/** The traversal generation in which the action was registered. */
	readonly generation: symbol;

	/** The resolved playback position at the time of registration. */
	readonly position: PlaybackPosition;
}
