import type { PlaybackPosition } from "@/interfaces/PlaybackPosition";
import type { LoopMode } from "@/types/LoopMode";

const INITIAL_TIME: number = 0;
const FIRST_ITERATION: number = 0;
const MIN_ITERATIONS: number = 1;
const ITERATION_INCREMENT: number = 1;
const DIRECTION_PERIOD: number = 2;
const REVERSE_PARITY: number = 1;

const REVERSE_MODE: LoopMode = "reverse";
const PING_PONG_MODE: LoopMode = "pingPong";
const NORMAL_MODE: LoopMode = "normal";

/**
 * Determines whether a playback iteration proceeds backwards.
 *
 * @param mode - The configured playback direction mode.
 * @param iterationIndex - The zero-based iteration index.
 * @returns Whether the iteration is reversed.
 */
export const isReverseIteration = (mode: LoopMode, iterationIndex: number): boolean =>
	mode === REVERSE_MODE || (mode === PING_PONG_MODE && iterationIndex % DIRECTION_PERIOD === REVERSE_PARITY);

/**
 * Validates the number of playback iterations.
 *
 * @param value - The requested number of iterations.
 * @returns A positive safe integer or positive infinity.
 * @throws {TypeError} If the value is not a number.
 * @throws {RangeError} If the number of iterations is invalid.
 */
export const normalizeIterations = (value: unknown): number => {
	if (typeof value !== "number") {
		throw new TypeError("Iterations must be a number.");
	}

	if (value === Infinity) {
		return value;
	}

	if (!Number.isSafeInteger(value) || value < MIN_ITERATIONS) {
		throw new RangeError("Invalid number of iterations.");
	}

	return value;
};

/**
 * Calculates the total duration of a playback sequence.
 *
 * @param duration - The duration of an individual iteration in milliseconds.
 * @param iterations - The total number of iterations.
 * @returns The total playback duration in milliseconds or positive infinity.
 * @throws {RangeError} If the duration or number of iterations is invalid.
 */
export const getPlaybackDuration = (duration: number, iterations: number): number => {
	if (!Number.isFinite(duration) || duration < INITIAL_TIME) {
		throw new RangeError("Invalid playback duration.");
	}

	const normalizedIterations: number = normalizeIterations(iterations);

	if (duration === INITIAL_TIME) {
		return INITIAL_TIME;
	}

	if (normalizedIterations === Infinity) {
		return Infinity;
	}

	const playbackDuration: number = duration * normalizedIterations;

	if (!Number.isFinite(playbackDuration)) {
		throw new RangeError("Total playback duration exceeds the supported range.");
	}

	return playbackDuration;
};

/**
 * Resolves the effective timeline position from the accumulated playback time.
 *
 * @param elapsedTime - The accumulated playback time in milliseconds.
 * @param duration - The duration of an individual iteration in milliseconds.
 * @param iterations - The total number of iterations.
 * @param mode - The directional behavior of playback.
 * @returns The resolved timeline position, iteration and direction.
 * @throws {RangeError} If the provided temporal values or iterations are invalid.
 */
export const resolvePlaybackPosition = (
	elapsedTime: number,
	duration: number,
	iterations: number,
	mode: LoopMode
): PlaybackPosition => {
	if (!Number.isFinite(elapsedTime) || elapsedTime < INITIAL_TIME) {
		throw new RangeError("Invalid elapsed playback time.");
	}

	const playbackDuration: number = getPlaybackDuration(duration, iterations);

	if (duration === INITIAL_TIME) {
		return {
			position: INITIAL_TIME,
			iterationIndex: FIRST_ITERATION,
			isReversed: isReverseIteration(mode, FIRST_ITERATION)
		};
	}

	const isComplete: boolean = elapsedTime >= playbackDuration;

	const iterationIndex: number = isComplete ? iterations - ITERATION_INCREMENT : Math.floor(elapsedTime / duration);

	const iterationTime: number = isComplete ? duration : elapsedTime % duration;

	const isReversed: boolean = isReverseIteration(mode, iterationIndex);
	const position: number = isReversed ? duration - iterationTime : iterationTime;

	return {
		position,
		iterationIndex,
		isReversed
	};
};

/**
 * Validates the directional behavior of repeated playback.
 *
 * @param value - The requested playback mode.
 * @returns The validated playback mode.
 * @throws {TypeError} If the mode is not a string.
 * @throws {RangeError} If the mode is unsupported.
 */
export const normalizeLoopMode = (value: unknown): LoopMode => {
	if (typeof value !== "string") {
		throw new TypeError("Playback mode must be a string.");
	}

	if (value === NORMAL_MODE || value === REVERSE_MODE || value === PING_PONG_MODE) {
		return value;
	}

	throw new RangeError("Unsupported playback mode.");
};

/**
 * Resolves a timeline position independently of the playback direction.
 *
 * @param time - The requested timeline position in milliseconds.
 * @param duration - The duration of a single iteration in milliseconds.
 * @param iterations - The number of playback iterations.
 * @param mode - The playback loop mode.
 * @returns The resolved position and its corresponding playback direction.
 */
export const resolveSeekPosition = (
	time: number,
	duration: number,
	iterations: number,
	mode: LoopMode
): PlaybackPosition => {
	const position: PlaybackPosition = resolvePlaybackPosition(time, duration, iterations, NORMAL_MODE);

	return {
		...position,
		isReversed: isReverseIteration(mode, position.iterationIndex)
	};
};

/**
 * Calculates the accumulated playback time corresponding to a timeline position.
 *
 * @param position - The effective playback position.
 * @param duration - The duration of a single iteration in milliseconds.
 * @returns The accumulated playback time in milliseconds.
 */
export const getPlaybackElapsedTime = (position: PlaybackPosition, duration: number): number => {
	const iterationTime: number = position.isReversed ? duration - position.position : position.position;

	return position.iterationIndex * duration + iterationTime;
};

/**
 * Resolves a timeline position while traversing accumulated playback time backwards.
 *
 * An exact iteration boundary belongs to the preceding iteration, preserving
 * its terminal position without changing the configured playback direction.
 *
 * @param elapsedTime - The accumulated playback time in milliseconds.
 * @param duration - The duration of an individual iteration in milliseconds.
 * @param iterations - The total number of iterations.
 * @param mode - The configured playback direction.
 * @returns The resolved playback position for backward traversal.
 * @throws {RangeError} If the provided temporal values or iterations are invalid.
 */
export const resolveBackwardPlaybackPosition = (
	elapsedTime: number,
	duration: number,
	iterations: number,
	mode: LoopMode
): PlaybackPosition => {
	const position: PlaybackPosition = resolvePlaybackPosition(elapsedTime, duration, iterations, mode);

	if (position.iterationIndex === FIRST_ITERATION || elapsedTime !== position.iterationIndex * duration) {
		return position;
	}

	const iterationIndex: number = position.iterationIndex - ITERATION_INCREMENT;
	const isReversed: boolean = isReverseIteration(mode, iterationIndex);

	return {
		position: isReversed ? INITIAL_TIME : duration,
		iterationIndex,
		isReversed
	};
};
