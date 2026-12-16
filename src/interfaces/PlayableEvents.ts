/**
 * Defines the events emitted during the lifecycle of a playable.
 */
export interface PlayableEvents {
	play: [];
	pause: [];
	finish: [];
	durationChange: [duration: number, playbackDuration: number];
}
