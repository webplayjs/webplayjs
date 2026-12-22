import type { ChildPlaybackState } from "@/interfaces/ChildPlaybackState";

/**
 * Associates a calculated child playback state with a parent timeline position.
 */
export interface ChildPlaybackCheckpoint {
	readonly time: number;
	readonly state: ChildPlaybackState;
}
