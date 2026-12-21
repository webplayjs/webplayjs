import { describe, expect, it } from "vitest";

import { Timeline } from "@/core/Timeline";
import { TimelineTraversal } from "@/core/TimelineTraversal";
import { TimelineActionType } from "@/enums/TimelineActionType";
import type { PlaybackPosition } from "@/interfaces/PlaybackPosition";
import type { TimelineMarker } from "@/interfaces/TimelineMarker";
import type { TimelineVisit } from "@/interfaces/TimelineVisit";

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
	});
});
