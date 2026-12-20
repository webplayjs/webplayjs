/**
 * Defines the events emitted during the lifecycle of a playable.
 */
export interface PlayableEvents {
	play: [];
	pause: [];
	stop: [];
	finish: [];
	seek: [position: number, previousPosition: number, clamped: boolean];
	durationChange: [duration: number, playbackDuration: number];
}
