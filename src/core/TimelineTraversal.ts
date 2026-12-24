import type { Timeline } from "@/core/Timeline";
import type { PlaybackPosition } from "@/interfaces/PlaybackPosition";
import type { TimelineEntry } from "@/interfaces/TimelineEntry";
import type { TimelineVisit } from "@/interfaces/TimelineVisit";
import type { LoopMode } from "@/types/LoopMode";
import { getPlaybackDuration, getPlaybackElapsedTime, isReverseIteration } from "@/utils/playbackPosition";

const INITIAL_TIME: number = 0;
const FIRST_ITERATION: number = 0;
const ITERATION_INCREMENT: number = 1;
const EMPTY_SIZE: number = 0;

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
	 * Entering another iteration includes its first position in the traversal
	 * direction.
	 *
	 * @param previous - The previously evaluated playback position.
	 * @param current - The target playback position.
	 * @param duration - The duration of a single iteration in milliseconds.
	 * @param mode - The configured playback direction mode.
	 * @param registrationLimit - The greatest registration identifier eligible for traversal.
	 * @param backward - Whether accumulated playback time is traversed backwards.
	 * @param getPreviousBoundary - An optional lookup for additional reverse playback boundaries.
	 * @param visitIterationBoundary - Whether entering an iteration requires a visit without registered actions.
	 * @returns A generator of temporal visits in traversal order.
	 */
	public *getVisits(
		previous: PlaybackPosition,
		current: PlaybackPosition,
		duration: number,
		mode: LoopMode,
		registrationLimit: number = this.timeline.lastRegistrationId,
		backward: boolean = false,
		getPreviousBoundary?: (time: number) => number | null,
		visitIterationBoundary: boolean = false
	): Generator<TimelineVisit, void, unknown> {
		const iterationStep: number = backward ? -ITERATION_INCREMENT : ITERATION_INCREMENT;

		for (
			let iteration: number = previous.iterationIndex;
			backward ? iteration >= current.iterationIndex : iteration <= current.iterationIndex;
			iteration += iterationStep
		) {
			const isReversed: boolean = isReverseIteration(mode, iteration);
			const traversesBackward: boolean = isReversed !== backward;

			const initialPosition: number = traversesBackward ? duration : INITIAL_TIME;
			const finalPosition: number = traversesBackward ? INITIAL_TIME : duration;

			const from: number = iteration === previous.iterationIndex ? previous.position : initialPosition;
			const to: number = iteration === current.iterationIndex ? current.position : finalPosition;

			if (iteration !== previous.iterationIndex) {
				const entries: TimelineEntry[] = this.timeline
					.getEntriesAt(from)
					.filter((entry): boolean => entry.id <= registrationLimit);

				if (entries.length > EMPTY_SIZE || visitIterationBoundary) {
					yield this.createVisit(from, iteration, isReversed, duration, entries);
				}
			}

			const visits: Generator<TimelineVisit, void, unknown> = this.groupEntries(
				this.timeline.getEntriesBetween(from, to),
				iteration,
				isReversed,
				duration,
				registrationLimit
			);

			if (!traversesBackward || getPreviousBoundary === undefined) {
				yield* visits;

				continue;
			}

			let boundary: number | null = getPreviousBoundary(from);

			for (const visit of visits) {
				while (boundary !== null && boundary > visit.position.position) {
					yield this.createVisit(boundary, iteration, isReversed, duration, []);

					boundary = getPreviousBoundary(boundary);
				}

				if (boundary === visit.position.position) {
					boundary = getPreviousBoundary(boundary);
				}

				yield visit;
			}

			while (boundary !== null && boundary >= to) {
				yield this.createVisit(boundary, iteration, isReversed, duration, []);

				boundary = getPreviousBoundary(boundary);
			}
		}
	}

	/**
	 * Resolves the next accumulated playback time requiring evaluation.
	 *
	 * Evaluations may be required by timeline actions, iteration boundaries
	 * or natural playback completion.
	 *
	 * @param position - The previously evaluated playback position.
	 * @param duration - The duration of a single iteration in milliseconds.
	 * @param iterations - The configured number of playback iterations.
	 * @param mode - The configured playback direction mode.
	 * @param visitIterationBoundary - Whether iteration boundaries require evaluation.
	 * @returns The next accumulated playback time, or null if no evaluation is required.
	 */
	public getNextDeadline(
		position: PlaybackPosition,
		duration: number,
		iterations: number,
		mode: LoopMode,
		visitIterationBoundary: boolean = false
	): number | null {
		const playbackDuration: number = getPlaybackDuration(duration, iterations);

		if (duration === INITIAL_TIME) {
			return INITIAL_TIME;
		}

		const nextTime: number | null = this.timeline.getNextActionTime(position.position, position.isReversed);

		if (nextTime !== null) {
			return getPlaybackElapsedTime(
				{
					...position,
					position: nextTime
				},
				duration
			);
		}

		const nextIteration: number = position.iterationIndex + ITERATION_INCREMENT;

		if (nextIteration < iterations) {
			if (visitIterationBoundary) {
				return nextIteration * duration;
			}

			const isReversed: boolean = isReverseIteration(mode, nextIteration);
			const initialPosition: number = isReversed ? duration : INITIAL_TIME;

			const nextActionTime: number | null = this.timeline.getNextActionTime(initialPosition, isReversed, true);

			if (nextActionTime !== null) {
				return getPlaybackElapsedTime(
					{
						position: nextActionTime,
						iterationIndex: nextIteration,
						isReversed
					},
					duration
				);
			}
		}

		return Number.isFinite(playbackDuration) ? playbackDuration : null;
	}

	/**
	 * Resolves the next evaluation time while traversing accumulated playback time backwards.
	 *
	 * Evaluations may be required by timeline actions, iteration boundaries
	 * or reaching the beginning of the playback sequence.
	 *
	 * @param position - The previously evaluated playback position.
	 * @param duration - The duration of a single iteration in milliseconds.
	 * @param mode - The configured playback direction mode.
	 * @param visitIterationBoundary - Whether iteration boundaries require evaluation.
	 * @returns The previous accumulated playback time in milliseconds.
	 */
	public getPreviousDeadline(
		position: PlaybackPosition,
		duration: number,
		mode: LoopMode,
		visitIterationBoundary: boolean = false
	): number {
		if (duration === INITIAL_TIME) {
			return INITIAL_TIME;
		}

		const nextTime: number | null = this.timeline.getNextActionTime(position.position, !position.isReversed);

		if (nextTime !== null) {
			return getPlaybackElapsedTime(
				{
					...position,
					position: nextTime
				},
				duration
			);
		}

		if (position.iterationIndex === FIRST_ITERATION) {
			return INITIAL_TIME;
		}

		if (visitIterationBoundary) {
			return position.iterationIndex * duration;
		}

		const previousIteration: number = position.iterationIndex - ITERATION_INCREMENT;
		const isReversed: boolean = isReverseIteration(mode, previousIteration);
		const terminalPosition: number = isReversed ? INITIAL_TIME : duration;

		const nextActionTime: number | null = this.timeline.getNextActionTime(terminalPosition, !isReversed, true);

		if (nextActionTime === null) {
			return INITIAL_TIME;
		}

		return getPlaybackElapsedTime(
			{
				position: nextActionTime,
				iterationIndex: previousIteration,
				isReversed
			},
			duration
		);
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
