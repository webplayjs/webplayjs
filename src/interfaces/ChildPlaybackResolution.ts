import type { ChildPlaybackState } from "@/interfaces/ChildPlaybackState";

/**
 * Represents the resolved playback state of a child at a parent timeline position.
 */
export interface ChildPlaybackResolution {
	/** The calculated playback state at the requested position. */
	readonly state: ChildPlaybackState;

	/** The latest applicable timeline instruction, or null before the first instruction. */
	readonly instructionId: number | null;
}
