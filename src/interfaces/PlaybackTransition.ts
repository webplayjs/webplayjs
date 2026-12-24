import type { Playable } from "@/core/Playable";

/**
 * Represents an effective playback lifecycle transition.
 */
export interface PlaybackTransition {
	/** The playable affected by the transition. */
	readonly playable: Playable;

	/** The lifecycle event associated with the transition. */
	readonly event: "play" | "pause" | "stop" | "finish";

	/** The optional logical timestamp associated with the transition. */
	readonly timestamp?: number | undefined;
}
