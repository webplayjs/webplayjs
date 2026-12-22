import type { PlaybackState } from "@/enums/PlaybackState";
import type { PlaybackPosition } from "@/interfaces/PlaybackPosition";
import type { LoopMode } from "@/types/LoopMode";

/**
 * Represents the calculated playback state of a child within a programmed timeline.
 *
 * All temporal values are expressed in milliseconds.
 */
export interface ChildPlaybackState {
	readonly state: PlaybackState;
	readonly position: PlaybackPosition;
	readonly elapsedTime: number;
	readonly mode: LoopMode;
	readonly iterations: number;
	readonly independent: boolean;
}
