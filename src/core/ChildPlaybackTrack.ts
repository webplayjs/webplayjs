import type { ChildPlaybackCheckpoint } from "@/interfaces/ChildPlaybackCheckpoint";
import type { ChildPlaybackResolution } from "@/interfaces/ChildPlaybackResolution";
import type { ChildPlaybackState } from "@/interfaces/ChildPlaybackState";
import type { TimelineChildEntry } from "@/interfaces/TimelineChildEntry";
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
		let start: number = INITIAL_INDEX;
		let end: number = this.checkpoints.length;

		while (start < end) {
			const middle: number = Math.floor((start + end) / BINARY_SEARCH_DIVISOR);
			const checkpoint: ChildPlaybackCheckpoint = this.checkpoints[middle] as ChildPlaybackCheckpoint;

			if (checkpoint.time <= time) {
				start = middle + INDEX_INCREMENT;
			} else {
				end = middle;
			}
		}

		const checkpoint: ChildPlaybackCheckpoint | undefined = this.checkpoints[start - INDEX_INCREMENT];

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

	private readonly checkpoints: ChildPlaybackCheckpoint[] = [];
	private readonly finalTime: number;
}
