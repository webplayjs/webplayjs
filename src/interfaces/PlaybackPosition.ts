/**
 * Represents the resolved position within a playback iteration.
 */
export interface PlaybackPosition {
	/** The effective timeline position in milliseconds. */
	readonly position: number;

	/** The zero-based index of the current iteration. */
	readonly iterationIndex: number;

	/** Indicates whether the current iteration runs in reverse. */
	readonly isReversed: boolean;
}
