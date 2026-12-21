import type { TimelineChildOperation } from "@/enums/TimelineChildOperation";
import type { LoopMode } from "@/types/LoopMode";

/**
 * Represents a normalized playback instruction for a child playable.
 *
 * Temporal values are expressed in milliseconds.
 */
export type TimelineChildCommand =
	| {
			readonly operation: TimelineChildOperation.Play | TimelineChildOperation.Reverse;
			readonly independent: boolean;
	  }
	| {
			readonly operation: TimelineChildOperation.Loop;
			readonly independent: boolean;
			readonly iterations: number;
			readonly mode: LoopMode;
	  }
	| {
			readonly operation: TimelineChildOperation.Pause | TimelineChildOperation.Stop;
			readonly all: boolean;
	  }
	| {
			readonly operation: TimelineChildOperation.Seek;
			readonly time: number;
	  }
	| {
			readonly operation: TimelineChildOperation.Finish;
	  };
