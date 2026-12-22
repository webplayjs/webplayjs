import type { Playable } from "@/core/Playable";
import type { PlaybackDeadlineCallback } from "@/types/PlaybackDeadlineCallback";

/**
 * Represents a pending playback evaluation.
 */
export interface PlaybackDeadline {
	readonly id: number;
	readonly playable: Playable;
	readonly timestamp: number;
	readonly callback: PlaybackDeadlineCallback;
}
