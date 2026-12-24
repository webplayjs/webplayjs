import { describe, expect, it } from "vitest";

import { Timeline } from "@/core/Timeline";
import { TimelineTraversal } from "@/core/TimelineTraversal";
import { TimelineActionType } from "@/enums/TimelineActionType";
import type { PlaybackPosition } from "@/interfaces/PlaybackPosition";
import type { TimelineMarker } from "@/interfaces/TimelineMarker";
import type { TimelineVisit } from "@/interfaces/TimelineVisit";
import { resolveBackwardPlaybackPosition, resolvePlaybackPosition } from "@/utils/playbackPosition";

const DURATION: number = 5000;

const MARKER: TimelineMarker = {
	type: TimelineActionType.Marker
};

const createTimeline = (...times: number[]): Timeline => {
	const timeline: Timeline = new Timeline();

	for (const time of times) {
		timeline.register(time, MARKER);
	}

	return timeline;
};

const createPosition = (
	position: number,
	iterationIndex: number = 0,
	isReversed: boolean = false
): PlaybackPosition => ({
	position,
	iterationIndex,
	isReversed
});

const summarizeVisits = (visits: Iterable<TimelineVisit>): [number, number, number][] =>
	Array.from(visits, (visit): [number, number, number] => [
		visit.position.iterationIndex,
		visit.position.position,
		visit.elapsedTime
	]);

const ITERATIONS: number = 3;

const registerTrigger = (timeline: Timeline, time: number): number =>
	timeline.register(time, {
		type: TimelineActionType.Trigger,
		callback: (): void => {},
		once: false
	});

describe("TimelineTraversal", (): void => {
	describe("getVisits", (): void => {
		it("traverses positions in forward temporal order", (): void => {
			const timeline: Timeline = createTimeline(0, 1000, 2000, 3000, 5000);
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(createPosition(1000), createPosition(3000), DURATION, "normal")
			);

			expect(summarizeVisits(visits)).toEqual([
				[0, 2000, 2000],
				[0, 3000, 3000]
			]);
		});

		it("traverses positions in reverse temporal order", (): void => {
			const timeline: Timeline = createTimeline(0, 1000, 2000, 3000, 5000);
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(createPosition(3000, 0, true), createPosition(1000, 0, true), DURATION, "reverse")
			);

			expect(summarizeVisits(visits)).toEqual([
				[0, 2000, 3000],
				[0, 1000, 4000]
			]);

			expect(visits.every((visit): boolean => visit.position.isReversed)).toBe(true);
		});

		it("returns no visits when the position has not changed", (): void => {
			const timeline: Timeline = createTimeline(0, 2000, 5000);
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(createPosition(2000), createPosition(2000), DURATION, "normal")
			);

			expect(visits).toEqual([]);
		});

		it("returns no visits for an empty timeline", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(createPosition(0), createPosition(5000), DURATION, "normal")
			);

			expect(visits).toEqual([]);
		});

		it("groups entries at the same temporal position", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			const firstId: number = timeline.register(2000, MARKER);
			const secondId: number = timeline.register(2000, MARKER);

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(createPosition(0), createPosition(3000), DURATION, "normal")
			);

			expect(visits).toMatchObject([
				{
					position: {
						position: 2000
					},
					entries: [{ id: firstId }, { id: secondId }]
				}
			]);
		});

		it("preserves FIFO order within reverse visits", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			const firstId: number = timeline.register(2000, MARKER);
			const secondId: number = timeline.register(2000, MARKER);

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(createPosition(3000, 0, true), createPosition(1000, 0, true), DURATION, "reverse")
			);

			expect(visits).toMatchObject([
				{
					position: {
						isReversed: true
					},
					entries: [{ id: firstId }, { id: secondId }]
				}
			]);
		});

		it("includes the initial position of a new forward iteration", (): void => {
			const timeline: Timeline = createTimeline(0, 2000, 5000);
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(createPosition(4000), createPosition(2000, 1), DURATION, "normal")
			);

			expect(summarizeVisits(visits)).toEqual([
				[0, 5000, 5000],
				[1, 0, 5000],
				[1, 2000, 7000]
			]);
		});

		it("includes the initial position of a new reverse iteration", (): void => {
			const timeline: Timeline = createTimeline(0, 2000, 5000);
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(createPosition(1000, 0, true), createPosition(2000, 1, true), DURATION, "reverse")
			);

			expect(summarizeVisits(visits)).toEqual([
				[0, 0, 5000],
				[1, 5000, 5000],
				[1, 2000, 8000]
			]);
		});

		it("visits the shared ping-pong endpoint for both iterations", (): void => {
			const timeline: Timeline = createTimeline(0, 2000, 5000);
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(createPosition(4000), createPosition(2000, 1, true), DURATION, "pingPong")
			);

			expect(summarizeVisits(visits)).toEqual([
				[0, 5000, 5000],
				[1, 5000, 5000],
				[1, 2000, 8000]
			]);
		});

		it("traverses multiple complete iterations", (): void => {
			const timeline: Timeline = createTimeline(0, 2000, 5000);
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(createPosition(1000), createPosition(2000, 2), DURATION, "pingPong")
			);

			expect(summarizeVisits(visits)).toEqual([
				[0, 2000, 2000],
				[0, 5000, 5000],
				[1, 5000, 5000],
				[1, 2000, 8000],
				[1, 0, 10000],
				[2, 0, 10000],
				[2, 2000, 12000]
			]);
		});

		it("includes a new iteration start at the same accumulated time", (): void => {
			const timeline: Timeline = createTimeline(0, 5000);
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(createPosition(5000), createPosition(0, 1), DURATION, "normal")
			);

			expect(summarizeVisits(visits)).toEqual([[1, 0, 5000]]);
		});

		it("excludes actions registered during an active traversal", (): void => {
			const timeline: Timeline = createTimeline(0, 2000, 5000);
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);
			const visits: TimelineVisit[] = [];

			let registered: boolean = false;

			for (const visit of traversal.getVisits(createPosition(0), createPosition(2000, 1), DURATION, "normal")) {
				visits.push(visit);

				if (!registered) {
					timeline.register(1000, MARKER);
					timeline.register(2000, MARKER);
					registered = true;
				}
			}

			expect(summarizeVisits(visits)).toEqual([
				[0, 2000, 2000],
				[0, 5000, 5000],
				[1, 0, 5000],
				[1, 2000, 7000]
			]);

			expect(visits.every((visit): boolean => visit.entries.length === 1)).toBe(true);
			expect(timeline.size).toBe(5);
		});

		it("supports terminating traversal before all visits are produced", (): void => {
			const timeline: Timeline = createTimeline(0, 1000, 2000, 5000);
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);
			const visits: TimelineVisit[] = [];

			for (const visit of traversal.getVisits(createPosition(0), createPosition(5000, 2), DURATION, "normal")) {
				visits.push(visit);

				break;
			}

			expect(summarizeVisits(visits)).toEqual([[0, 1000, 1000]]);
		});

		it("merges reverse playback boundaries with registered timeline visits", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);
			const boundaries: number[] = [8000, 6000, 3000, 1000];

			timeline.register(6000, {
				type: TimelineActionType.Trigger,
				callback: (): void => {},
				once: false
			});

			timeline.register(2000, {
				type: TimelineActionType.Trigger,
				callback: (): void => {},
				once: false
			});

			const previous: PlaybackPosition = {
				position: 9000,
				iterationIndex: 0,
				isReversed: true
			};

			const current: PlaybackPosition = {
				position: 1000,
				iterationIndex: 0,
				isReversed: true
			};

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(
					previous,
					current,
					10000,
					"reverse",
					timeline.lastRegistrationId,
					false,
					(time: number): number | null => boundaries.find((boundary) => boundary < time) ?? null
				)
			);

			expect(visits.map((visit) => visit.position.position)).toEqual([8000, 6000, 3000, 2000, 1000]);

			expect(visits.map((visit) => visit.entries.length)).toEqual([0, 1, 0, 1, 0]);
		});

		it("visits empty iteration boundaries when explicitly requested", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			const previous: PlaybackPosition = {
				position: 4000,
				iterationIndex: 0,
				isReversed: false
			};

			const current: PlaybackPosition = {
				position: 1000,
				iterationIndex: 1,
				isReversed: false
			};

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(
					previous,
					current,
					5000,
					"normal",
					timeline.lastRegistrationId,
					false,
					undefined,
					true
				)
			);

			expect(visits).toEqual([
				{
					position: {
						position: 0,
						iterationIndex: 1,
						isReversed: false
					},
					elapsedTime: 5000,
					entries: []
				}
			]);
		});

		it("traverses normal iterations in descending order", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 0);
			registerTrigger(timeline, 3000);
			registerTrigger(timeline, 5000);

			const previous: PlaybackPosition = resolvePlaybackPosition(9000, DURATION, ITERATIONS, "normal");

			const current: PlaybackPosition = resolveBackwardPlaybackPosition(2000, DURATION, ITERATIONS, "normal");

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(previous, current, DURATION, "normal", timeline.lastRegistrationId, true)
			);

			expect(visits.map((visit) => visit.position.position)).toEqual([3000, 0, 5000, 3000]);

			expect(visits.map((visit) => visit.position.iterationIndex)).toEqual([1, 1, 0, 0]);

			expect(visits.map((visit) => visit.elapsedTime)).toEqual([8000, 5000, 5000, 3000]);
		});

		it("traverses reversed iterations in ascending timeline order", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 2000);
			registerTrigger(timeline, 3000);

			const previous: PlaybackPosition = resolvePlaybackPosition(4500, DURATION, ITERATIONS, "reverse");

			const current: PlaybackPosition = resolveBackwardPlaybackPosition(1000, DURATION, ITERATIONS, "reverse");

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(previous, current, DURATION, "reverse", timeline.lastRegistrationId, true)
			);

			expect(visits.map((visit) => visit.position.position)).toEqual([2000, 3000]);

			expect(visits.map((visit) => visit.elapsedTime)).toEqual([3000, 2000]);

			expect(visits.every((visit) => visit.position.isReversed)).toBe(true);
		});

		it("visits shared ping-pong endpoints independently", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 3000);
			registerTrigger(timeline, 5000);

			const previous: PlaybackPosition = resolvePlaybackPosition(9000, DURATION, ITERATIONS, "pingPong");

			const current: PlaybackPosition = resolveBackwardPlaybackPosition(4000, DURATION, ITERATIONS, "pingPong");

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(previous, current, DURATION, "pingPong", timeline.lastRegistrationId, true)
			);

			expect(visits.map((visit) => visit.position.position)).toEqual([3000, 5000, 5000]);

			expect(visits.map((visit) => visit.position.iterationIndex)).toEqual([1, 1, 0]);
		});

		it("preserves FIFO ordering and registration limits while traversing backwards", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			const first: number = registerTrigger(timeline, 3000);
			const second: number = registerTrigger(timeline, 3000);
			const registrationLimit: number = timeline.lastRegistrationId;

			registerTrigger(timeline, 3000);

			const previous: PlaybackPosition = resolvePlaybackPosition(4000, DURATION, ITERATIONS, "normal");

			const current: PlaybackPosition = resolveBackwardPlaybackPosition(2000, DURATION, ITERATIONS, "normal");

			const visits: TimelineVisit[] = Array.from(
				traversal.getVisits(previous, current, DURATION, "normal", registrationLimit, true)
			);

			expect(visits.flatMap((visit) => visit.entries.map((entry) => entry.id))).toEqual([first, second]);
		});
	});

	describe("getNextDeadline", (): void => {
		const createPosition = (
			position: number,
			iterationIndex: number = 0,
			isReversed: boolean = false
		): PlaybackPosition => ({
			position,
			iterationIndex,
			isReversed
		});

		const registerTrigger = (timeline: Timeline, time: number): void => {
			timeline.register(time, {
				type: TimelineActionType.Trigger,
				callback: (): void => {},
				once: false
			});
		};

		it("resolves the next executable position during forward playback", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 2000);
			registerTrigger(timeline, 4000);

			const deadline: number | null = traversal.getNextDeadline(createPosition(1000), 5000, 1, "normal");

			expect(deadline).toBe(2000);
		});

		it("resolves the accumulated time of a reverse playback action", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 2000);

			const deadline: number | null = traversal.getNextDeadline(
				createPosition(4000, 0, true),
				5000,
				1,
				"reverse"
			);

			expect(deadline).toBe(3000);
		});

		it("resolves natural completion after the final action", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 2000);

			const deadline: number | null = traversal.getNextDeadline(createPosition(3000), 5000, 1, "normal");

			expect(deadline).toBe(5000);
		});

		it("includes initial actions from subsequent iterations", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 0);

			const deadline: number | null = traversal.getNextDeadline(createPosition(4000), 5000, 3, "normal");

			expect(deadline).toBe(5000);
		});

		it("resolves the next action across iteration boundaries", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 2000);

			const deadline: number | null = traversal.getNextDeadline(createPosition(4000), 5000, 3, "normal");

			expect(deadline).toBe(7000);
		});

		it("accounts for direction changes during ping-pong playback", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 2000);

			const deadline: number | null = traversal.getNextDeadline(createPosition(4000), 5000, 3, "pingPong");

			expect(deadline).toBe(8000);
		});

		it("includes iteration boundaries when explicitly requested", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 2000);

			const deadline: number | null = traversal.getNextDeadline(createPosition(4000), 5000, 3, "normal", true);

			expect(deadline).toBe(5000);
		});

		it("skips empty finite iterations until playback completion", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			timeline.register(5000, {
				type: TimelineActionType.Marker
			});

			const deadline: number | null = traversal.getNextDeadline(createPosition(0), 5000, 10000, "normal");

			expect(deadline).toBe(50000000);
		});

		it("does not require evaluations for empty infinite playback", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			timeline.register(5000, {
				type: TimelineActionType.Marker
			});

			const deadline: number | null = traversal.getNextDeadline(createPosition(0), 5000, Infinity, "normal");

			expect(deadline).toBeNull();
		});

		it("resolves immediate completion for zero-duration playback", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			const deadline: number | null = traversal.getNextDeadline(createPosition(0), 0, 1, "normal");

			expect(deadline).toBe(0);
		});
	});

	describe("getPreviousDeadline", (): void => {
		it("finds the previous action within a normal iteration", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 3000);

			const position: PlaybackPosition = resolvePlaybackPosition(9000, DURATION, ITERATIONS, "normal");

			expect(traversal.getPreviousDeadline(position, DURATION, "normal")).toBe(8000);
		});

		it("finds the previous action within a reversed iteration", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 3000);

			const position: PlaybackPosition = resolvePlaybackPosition(9000, DURATION, ITERATIONS, "reverse");

			expect(traversal.getPreviousDeadline(position, DURATION, "reverse")).toBe(7000);
		});

		it("returns the iteration boundary when explicitly requested", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 3000);

			const position: PlaybackPosition = resolvePlaybackPosition(6000, DURATION, ITERATIONS, "normal");

			expect(traversal.getPreviousDeadline(position, DURATION, "normal", true)).toBe(5000);
		});

		it("finds an action at the preceding iteration endpoint", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 5000);

			const position: PlaybackPosition = resolvePlaybackPosition(6000, DURATION, ITERATIONS, "normal");

			expect(traversal.getPreviousDeadline(position, DURATION, "normal")).toBe(5000);
		});

		it("finds an action within a preceding reversed iteration", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 3000);

			const position: PlaybackPosition = resolvePlaybackPosition(11000, DURATION, ITERATIONS, "pingPong");

			expect(traversal.getPreviousDeadline(position, DURATION, "pingPong")).toBe(7000);
		});

		it("returns zero when no preceding executable actions exist", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			timeline.register(3000, {
				type: TimelineActionType.Marker
			});

			const position: PlaybackPosition = resolvePlaybackPosition(9000, DURATION, ITERATIONS, "normal");

			expect(traversal.getPreviousDeadline(position, DURATION, "normal")).toBe(0);
		});

		it("returns zero before the first action in the first iteration", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			registerTrigger(timeline, 3000);

			const position: PlaybackPosition = resolvePlaybackPosition(1000, DURATION, ITERATIONS, "normal");

			expect(traversal.getPreviousDeadline(position, DURATION, "normal")).toBe(0);
		});

		it("returns zero for a zero-duration timeline", (): void => {
			const timeline: Timeline = new Timeline();
			const traversal: TimelineTraversal = new TimelineTraversal(timeline);

			const position: PlaybackPosition = resolveBackwardPlaybackPosition(0, 0, ITERATIONS, "normal");

			expect(traversal.getPreviousDeadline(position, 0, "normal")).toBe(0);
		});
	});
});
