import type { Playable } from "@/core/Playable";

/**
 * Represents an effective playback lifecycle transition.
 */
export interface PlaybackTransition {
	readonly playable: Playable;
	readonly event: "play" | "pause" | "stop" | "finish";
}
