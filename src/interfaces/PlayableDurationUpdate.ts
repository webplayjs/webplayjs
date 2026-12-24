import type { ChildPlaybackTrack } from "@/core/ChildPlaybackTrack";
import type { Playable } from "@/core/Playable";

/**
 * Represents a validated duration update and its associated child track changes.
 */
export interface PlayableDurationUpdate {
	readonly playable: Playable;
	readonly duration: number;
	readonly playbackDuration: number;
	readonly childTrackEndTime: number;
	readonly tracks: ReadonlyMap<Playable, ChildPlaybackTrack | null>;
}
