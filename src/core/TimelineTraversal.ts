import type { Timeline } from "@/core/Timeline";
import type { PlaybackPosition } from "@/interfaces/PlaybackPosition";
import type { TimelineEntry } from "@/interfaces/TimelineEntry";
import type { TimelineVisit } from "@/interfaces/TimelineVisit";
import type { LoopMode } from "@/types/LoopMode";
import { isReverseIteration } from "@/utils/playbackPosition";

const INITIAL_TIME: number = 0;

/**
 * Traverses programmed timeline positions across playback iterations.
 */
export class TimelineTraversal {
	/**
	 * Creates a traversal associated with a timeline.
	 *
	 * @param timeline - The timeline to traverse.
	 */
	public constructor(private readonly timeline: Timeline) {}

	/**
	 * Produces visits between two resolved playback positions.
	 *
	 * The previous position is excluded and the current position is included.
	 * New iterations include their initial position.
	 *
	 * @param previous - The previously evaluated playback position.
	 * @param current - The target playback position.
	 * @param duration - The duration of a single iteration in milliseconds.
	 * @param mode - The configured playback direction mode.
	 * @param registrationLimit - The greatest registration identifier eligible for traversal.
	 * @returns A generator of temporal visits in traversal order.
	 */
	public *getVisits(
		previous: PlaybackPosition,
		current: PlaybackPosition,
		duration: number,
		mode: LoopMode,
		registrationLimit: number = this.timeline.lastRegistrationId
	): Generator<TimelineVisit, void, unknown> {
		for (let iteration: number = previous.iterationIndex; iteration <= current.iterationIndex; iteration++) {
			const isReversed: boolean = isReverseIteration(mode, iteration);

			const initialPosition: number = isReversed ? duration : INITIAL_TIME;
			const finalPosition: number = isReversed ? INITIAL_TIME : duration;

			const from: number = iteration === previous.iterationIndex ? previous.position : initialPosition;

			const to: number = iteration === current.iterationIndex ? current.position : finalPosition;

			if (iteration !== previous.iterationIndex) {
				yield* this.groupEntries(
					this.timeline.getEntriesAt(from),
					iteration,
					isReversed,
					duration,
					registrationLimit
				);
			}

			yield* this.groupEntries(
				this.timeline.getEntriesBetween(from, to),
				iteration,
				isReversed,
				duration,
				registrationLimit
			);
		}
	}

	private *groupEntries(
		entries: readonly TimelineEntry[],
		iterationIndex: number,
		isReversed: boolean,
		duration: number,
		registrationLimit: number
	): Generator<TimelineVisit, void, unknown> {
		let time: number | null = null;
		let groupedEntries: TimelineEntry[] = [];

		for (const entry of entries) {
			if (entry.id > registrationLimit) {
				continue;
			}

			if (time !== null && entry.time !== time) {
				yield this.createVisit(time, iterationIndex, isReversed, duration, groupedEntries);

				groupedEntries = [];
			}

			time = entry.time;
			groupedEntries.push(entry);
		}

		if (time !== null) {
			yield this.createVisit(time, iterationIndex, isReversed, duration, groupedEntries);
		}
	}

	private createVisit(
		time: number,
		iterationIndex: number,
		isReversed: boolean,
		duration: number,
		entries: readonly TimelineEntry[]
	): TimelineVisit {
		const iterationTime: number = isReversed ? duration - time : time;

		return {
			position: {
				position: time,
				iterationIndex,
				isReversed
			},
			elapsedTime: iterationIndex * duration + iterationTime,
			entries
		};
	}
}
