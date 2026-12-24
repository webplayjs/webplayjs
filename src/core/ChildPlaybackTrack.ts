import { PlaybackState } from "@/enums/PlaybackState";
import type { ChildPlaybackCheckpoint } from "@/interfaces/ChildPlaybackCheckpoint";
import type { ChildPlaybackResolution } from "@/interfaces/ChildPlaybackResolution";
import type { ChildPlaybackState } from "@/interfaces/ChildPlaybackState";
import type { TimelineChildEntry } from "@/interfaces/TimelineChildEntry";
import type { LoopMode } from "@/types/LoopMode";
import {
	advanceChildPlayback,
	applyChildPlaybackCommand,
	createChildPlaybackState,
	getRemainingChildPlaybackDuration
} from "@/utils/childPlayback";

const INITIAL_TIME: number = 0;
const INITIAL_INDEX: number = 0;
const INDEX_INCREMENT: number = 1;
const BINARY_SEARCH_DIVISOR: number = 2;

const PING_PONG_MODE: LoopMode = "pingPong";

/**
 * Represents a compiled sequence of child playback instructions.
 *
 * All temporal values are expressed in milliseconds.
 */
export class ChildPlaybackTrack {
	/**
	 * Creates a track from chronologically ordered child playback instructions.
	 *
	 * @param duration - The child timeline duration in milliseconds.
	 * @param entries - The ordered playback instructions.
	 * @throws {RangeError} If the calculated end time exceeds the supported range.
	 */
	public constructor(
		private readonly duration: number,
		entries: readonly TimelineChildEntry[]
	) {
		let state: ChildPlaybackState = createChildPlaybackState();
		let time: number = INITIAL_TIME;

		for (const entry of entries) {
			state = advanceChildPlayback(state, this.duration, entry.time - time);
			state = applyChildPlaybackCommand(state, this.duration, entry.action.command);

			time = entry.time;

			this.checkpoints.push({
				time,
				instructionId: entry.id,
				state
			});
		}

		this.finalTime = time + getRemainingChildPlaybackDuration(state, this.duration);

		if (!Number.isFinite(this.finalTime)) {
			throw new RangeError("Child playback end time exceeds the supported range.");
		}
	}

	/**
	 * Returns the final parent timeline position required by the programmed child playback.
	 */
	public get endTime(): number {
		return this.finalTime;
	}

	/**
	 * Resolves the programmed child state at a parent timeline position.
	 *
	 * Instructions at the requested position are included in the resulting state.
	 *
	 * @param time - The parent timeline position in milliseconds.
	 * @returns The calculated child playback state.
	 */
	public resolve(time: number): ChildPlaybackState {
		return this.resolveAt(time).state;
	}

	/**
	 * Resolves the programmed child state and its latest applicable instruction.
	 *
	 * Instructions at the requested position are included in the resolution.
	 *
	 * @param time - The parent timeline position in milliseconds.
	 * @returns The calculated playback state and corresponding instruction identifier.
	 */
	public resolveAt(time: number): ChildPlaybackResolution {
		const checkpoint: ChildPlaybackCheckpoint | undefined = this.getCheckpoint(time, true);

		if (checkpoint === undefined) {
			return {
				state: createChildPlaybackState(),
				instructionId: null
			};
		}

		return {
			state: advanceChildPlayback(checkpoint.state, this.duration, time - checkpoint.time),
			instructionId: checkpoint.instructionId
		};
	}

	/**
	 * Resolves the programmed child playback immediately before a parent timeline position.
	 *
	 * Instructions registered at the requested position are excluded.
	 * Natural completion and iteration boundaries preserve their preceding playback state.
	 *
	 * @param time - The parent timeline position in milliseconds.
	 * @returns The preceding playback state and corresponding instruction identifier.
	 */
	public resolveBefore(time: number): ChildPlaybackResolution {
		const checkpoint: ChildPlaybackCheckpoint | undefined = this.getCheckpoint(time, false);

		if (checkpoint === undefined) {
			return {
				state: createChildPlaybackState(),
				instructionId: null
			};
		}

		return {
			state: this.resolveStateBefore(checkpoint, time),
			instructionId: checkpoint.instructionId
		};
	}

	/**
	 * Returns the previous programmed instruction or natural playback completion boundary.
	 *
	 * Independent playback and infinite playback do not introduce natural completion boundaries.
	 *
	 * @param time - The parent timeline position in milliseconds.
	 * @param includeCurrent - Whether to include a boundary at the requested position.
	 * @returns The previous boundary in milliseconds, or null if none exists.
	 */
	public getPreviousBoundary(time: number, includeCurrent: boolean = false): number | null {
		const checkpoint: ChildPlaybackCheckpoint | undefined = this.getCheckpoint(time, includeCurrent);

		if (checkpoint === undefined) {
			return null;
		}

		const remainingTime: number = getRemainingChildPlaybackDuration(checkpoint.state, this.duration);
		const completionTime: number = checkpoint.time + remainingTime;

		const includesCompletion: boolean = includeCurrent ? completionTime <= time : completionTime < time;

		if (remainingTime > INITIAL_TIME && includesCompletion) {
			return completionTime;
		}

		return checkpoint.time;
	}

	private readonly checkpoints: ChildPlaybackCheckpoint[] = [];
	private readonly finalTime: number;

	private getCheckpoint(time: number, includeCurrent: boolean): ChildPlaybackCheckpoint | undefined {
		let start: number = INITIAL_INDEX;
		let end: number = this.checkpoints.length;

		while (start < end) {
			const middle: number = Math.floor((start + end) / BINARY_SEARCH_DIVISOR);
			const checkpoint: ChildPlaybackCheckpoint = this.checkpoints[middle] as ChildPlaybackCheckpoint;

			const includesCheckpoint: boolean = includeCurrent ? checkpoint.time <= time : checkpoint.time < time;

			if (includesCheckpoint) {
				start = middle + INDEX_INCREMENT;
			} else {
				end = middle;
			}
		}

		return this.checkpoints[start - INDEX_INCREMENT];
	}

	private resolveStateBefore(checkpoint: ChildPlaybackCheckpoint, time: number): ChildPlaybackState {
		const deltaTime: number = time - checkpoint.time;
		const state: ChildPlaybackState = advanceChildPlayback(checkpoint.state, this.duration, deltaTime);

		if (checkpoint.state.state !== PlaybackState.Playing || checkpoint.state.independent) {
			return state;
		}

		if (state.state === PlaybackState.Finished) {
			if (deltaTime === getRemainingChildPlaybackDuration(checkpoint.state, this.duration)) {
				return {
					...state,
					state: PlaybackState.Playing
				};
			}

			return state;
		}

		if (state.elapsedTime % this.duration !== INITIAL_TIME) {
			return state;
		}

		const isReversed: boolean =
			state.mode === PING_PONG_MODE ? !state.position.isReversed : state.position.isReversed;

		return {
			...state,
			position: {
				position: isReversed ? INITIAL_TIME : this.duration,
				iterationIndex: state.position.iterationIndex - INDEX_INCREMENT,
				isReversed
			}
		};
	}
}
