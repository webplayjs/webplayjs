import type { ChildPlaybackState } from "@/interfaces/ChildPlaybackState";

/**
 * Represents the calculated child playback state immediately after
 * a programmed timeline instruction.
 */
export interface ChildPlaybackCheckpoint {
	/** The parent timeline position in milliseconds. */
	readonly time: number;

	/** The identifier of the corresponding timeline instruction. */
	readonly instructionId: number;

	/** The calculated playback state. */
	readonly state: ChildPlaybackState;
}
