import { PlaybackState } from "@/enums/PlaybackState";
import { TimelinePlaybackOperation } from "@/enums/TimelinePlaybackOperation";
import type { ChildPlaybackState } from "@/interfaces/ChildPlaybackState";
import type { PlaybackPosition } from "@/interfaces/PlaybackPosition";
import type { LoopMode } from "@/types/LoopMode";
import type { TimelinePlaybackCommand } from "@/types/TimelinePlaybackCommand";
import {
	getPlaybackDuration,
	getPlaybackElapsedTime,
	resolvePlaybackPosition,
	resolveSeekPosition
} from "@/utils/playbackPosition";

const INITIAL_TIME: number = 0;
const FIRST_ITERATION: number = 0;
const SINGLE_ITERATION: number = 1;
const ITERATION_INCREMENT: number = 1;

const NORMAL_MODE: LoopMode = "normal";
const REVERSE_MODE: LoopMode = "reverse";

/**
 * Creates the initial calculated playback state of a child.
 *
 * @returns The initial playback state.
 */
export const createChildPlaybackState = (): ChildPlaybackState => ({
	state: PlaybackState.Stopped,
	position: {
		position: INITIAL_TIME,
		iterationIndex: FIRST_ITERATION,
		isReversed: false
	},
	elapsedTime: INITIAL_TIME,
	mode: NORMAL_MODE,
	iterations: SINGLE_ITERATION,
	independent: false
});

/**
 * Advances a calculated child playback state by a parent timeline interval.
 *
 * Independent playback does not advance as part of the parent timeline.
 *
 * @param state - The current calculated playback state.
 * @param duration - The child timeline duration in milliseconds.
 * @param deltaTime - The non-negative elapsed parent timeline time in milliseconds.
 * @returns The resulting playback state.
 */
export const advanceChildPlayback = (
	state: ChildPlaybackState,
	duration: number,
	deltaTime: number
): ChildPlaybackState => {
	if (state.state !== PlaybackState.Playing) {
		return state;
	}

	const playbackDuration: number = getPlaybackDuration(duration, state.iterations);

	const elapsedTime: number = Math.min(
		state.elapsedTime + (state.independent ? INITIAL_TIME : deltaTime),
		playbackDuration
	);

	if (elapsedTime >= playbackDuration) {
		return {
			...state,
			state: PlaybackState.Finished,
			elapsedTime,
			position: resolvePlaybackPosition(elapsedTime, duration, state.iterations, state.mode)
		};
	}

	if (elapsedTime === state.elapsedTime) {
		return state;
	}

	return {
		...state,
		elapsedTime,
		position: resolvePlaybackPosition(elapsedTime, duration, state.iterations, state.mode)
	};
};

const startChildPlayback = (
	state: ChildPlaybackState,
	duration: number,
	mode: LoopMode,
	iterations: number,
	independent: boolean
): ChildPlaybackState => {
	let elapsedTime: number = state.elapsedTime;
	let position: PlaybackPosition = state.position;

	if (state.state === PlaybackState.Stopped || state.state === PlaybackState.Finished) {
		elapsedTime = INITIAL_TIME;
		position = resolvePlaybackPosition(elapsedTime, duration, iterations, mode);
	} else if (state.mode !== mode || state.iterations !== iterations) {
		elapsedTime = getPlaybackElapsedTime(
			{
				position: state.position.position,
				iterationIndex: FIRST_ITERATION,
				isReversed: mode === REVERSE_MODE
			},
			duration
		);

		position = resolvePlaybackPosition(elapsedTime, duration, iterations, mode);
	}

	return advanceChildPlayback(
		{
			state: PlaybackState.Playing,
			position,
			elapsedTime,
			mode,
			iterations,
			independent
		},
		duration,
		INITIAL_TIME
	);
};

const pauseChildPlayback = (state: ChildPlaybackState): ChildPlaybackState => {
	if (state.state !== PlaybackState.Playing) {
		return state;
	}

	return {
		...state,
		state: PlaybackState.Paused
	};
};

const stopChildPlayback = (state: ChildPlaybackState, duration: number): ChildPlaybackState => {
	if (state.state === PlaybackState.Stopped) {
		return state;
	}

	return {
		...state,
		state: PlaybackState.Stopped,
		elapsedTime: INITIAL_TIME,
		position: resolveSeekPosition(INITIAL_TIME, duration, state.iterations, state.mode)
	};
};

const seekChildPlayback = (state: ChildPlaybackState, duration: number, time: number): ChildPlaybackState => {
	const playbackDuration: number = getPlaybackDuration(duration, state.iterations);

	const targetTime: number = Math.max(INITIAL_TIME, Math.min(time, playbackDuration));

	const position: PlaybackPosition = resolveSeekPosition(targetTime, duration, state.iterations, state.mode);

	const isPlaying: boolean = state.state === PlaybackState.Playing;
	const isInitial: boolean = targetTime === INITIAL_TIME;

	const elapsedTime: number = !isPlaying && isInitial ? INITIAL_TIME : getPlaybackElapsedTime(position, duration);

	let playbackState: PlaybackState = state.state;

	if (!isPlaying) {
		playbackState = isInitial ? PlaybackState.Stopped : PlaybackState.Paused;
	}

	return advanceChildPlayback(
		{
			...state,
			state: playbackState,
			position,
			elapsedTime
		},
		duration,
		INITIAL_TIME
	);
};

const finishChildPlayback = (state: ChildPlaybackState, duration: number): ChildPlaybackState => {
	const finalIterations: number =
		state.iterations === Infinity ? state.position.iterationIndex + ITERATION_INCREMENT : state.iterations;

	const elapsedTime: number = getPlaybackDuration(duration, finalIterations);

	return {
		...state,
		state: PlaybackState.Finished,
		elapsedTime,
		position: resolvePlaybackPosition(elapsedTime, duration, finalIterations, state.mode)
	};
};

/**
 * Applies a programmed playback instruction to a calculated child state.
 *
 * @param state - The current calculated playback state.
 * @param duration - The child timeline duration in milliseconds.
 * @param command - The normalized playback instruction.
 * @returns The resulting playback state.
 */
export const applyChildPlaybackCommand = (
	state: ChildPlaybackState,
	duration: number,
	command: TimelinePlaybackCommand
): ChildPlaybackState => {
	switch (command.operation) {
		case TimelinePlaybackOperation.Play:
			return startChildPlayback(state, duration, NORMAL_MODE, SINGLE_ITERATION, command.independent);

		case TimelinePlaybackOperation.Reverse:
			return startChildPlayback(state, duration, REVERSE_MODE, SINGLE_ITERATION, command.independent);

		case TimelinePlaybackOperation.Loop:
			return startChildPlayback(state, duration, command.mode, command.iterations, command.independent);

		case TimelinePlaybackOperation.Pause:
			return pauseChildPlayback(state);

		case TimelinePlaybackOperation.Stop:
			return stopChildPlayback(state, duration);

		case TimelinePlaybackOperation.Seek:
			return seekChildPlayback(state, duration, command.time);

		case TimelinePlaybackOperation.Finish:
			return finishChildPlayback(state, duration);
	}
};

/**
 * Calculates the remaining finite playback time contributing to the parent timeline.
 *
 * Infinite and independent playback do not extend the parent timeline.
 *
 * @param state - The calculated child playback state.
 * @param duration - The child timeline duration in milliseconds.
 * @returns The remaining dependent playback duration in milliseconds.
 */
export const getRemainingChildPlaybackDuration = (state: ChildPlaybackState, duration: number): number => {
	if (state.state !== PlaybackState.Playing || state.independent) {
		return INITIAL_TIME;
	}

	const playbackDuration: number = getPlaybackDuration(duration, state.iterations);

	if (playbackDuration === Infinity) {
		return INITIAL_TIME;
	}

	return playbackDuration - state.elapsedTime;
};
