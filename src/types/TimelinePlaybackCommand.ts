import type { TimelinePlaybackOperation } from "@/enums/TimelinePlaybackOperation";
import type { LoopMode } from "@/types/LoopMode";

/**
 * Represents a normalized scheduled playback instruction.
 *
 * Temporal values are expressed in milliseconds.
 */
export type TimelinePlaybackCommand =
	| {
			readonly operation: TimelinePlaybackOperation.Play | TimelinePlaybackOperation.Reverse;
			readonly independent: boolean;
	  }
	| {
			readonly operation: TimelinePlaybackOperation.Loop;
			readonly independent: boolean;
			readonly iterations: number;
			readonly mode: LoopMode;
	  }
	| {
			readonly operation: TimelinePlaybackOperation.Pause | TimelinePlaybackOperation.Stop;
			readonly all: boolean;
	  }
	| {
			readonly operation: TimelinePlaybackOperation.Seek;
			readonly time: number;
	  }
	| {
			readonly operation: TimelinePlaybackOperation.Finish;
	  };
