/**
 * Identifies the playback operations that can be scheduled for a child playable.
 */
export enum TimelineChildOperation {
	Play = "play",
	Reverse = "reverse",
	Loop = "loop",
	Pause = "pause",
	Stop = "stop",
	Seek = "seek",
	Finish = "finish"
}
