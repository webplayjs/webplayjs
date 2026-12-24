import { describe, expect, it } from "vitest";

import { Timeline } from "@/core/Timeline";
import { TimelineTraversal } from "@/core/TimelineTraversal";
import { TimelineActionType } from "@/enums/TimelineActionType";
import type { PlaybackPosition } from "@/interfaces/PlaybackPosition";
import type { TimelineVisit } from "@/interfaces/TimelineVisit";
import {
	getPlaybackElapsedTime,
	resolveBackwardPlaybackPosition,
	resolvePlaybackPosition
} from "@/utils/playbackPosition";

const DURATION: number = 5000;
const ITERATIONS: number = 3;

const registerTrigger = (timeline: Timeline, time: number): number =>
	timeline.register(time, {
		type: TimelineActionType.Trigger,
		callback: (): void => {},
		once: false
	});

describe("Backward playback traversal", (): void => {
	describe("resolveBackwardPlaybackPosition", (): void => {
		it("preserves positions within an iteration", (): void => {
			const position: PlaybackPosition = resolveBackwardPlaybackPosition(7000, DURATION, ITERATIONS, "normal");

			expect(position).toEqual({
				position: 2000,
				iterationIndex: 1,
				isReversed: false
			});
		});

		it("preserves the beginning of the playback sequence", (): void => {
			const position: PlaybackPosition = resolveBackwardPlaybackPosition(0, DURATION, ITERATIONS, "normal");

			expect(position).toEqual({
				position: 0,
				iterationIndex: 0,
				isReversed: false
			});
		});

		it("resolves iteration boundaries to the preceding normal iteration", (): void => {
			const position: PlaybackPosition = resolveBackwardPlaybackPosition(5000, DURATION, ITERATIONS, "normal");

			expect(position).toEqual({
				position: 5000,
				iterationIndex: 0,
				isReversed: false
			});

			expect(getPlaybackElapsedTime(position, DURATION)).toBe(5000);
		});

		it("resolves iteration boundaries to the preceding reversed iteration", (): void => {
			const position: PlaybackPosition = resolveBackwardPlaybackPosition(10000, DURATION, ITERATIONS, "pingPong");

			expect(position).toEqual({
				position: 0,
				iterationIndex: 1,
				isReversed: true
			});

			expect(getPlaybackElapsedTime(position, DURATION)).toBe(10000);
		});

		it("preserves the terminal position of a finite sequence", (): void => {
			const position: PlaybackPosition = resolveBackwardPlaybackPosition(15000, DURATION, ITERATIONS, "normal");

			expect(position).toEqual({
				position: 5000,
				iterationIndex: 2,
				isReversed: false
			});
		});

		it("supports backward traversal of infinite sequences", (): void => {
			const position: PlaybackPosition = resolveBackwardPlaybackPosition(20000, DURATION, Infinity, "normal");

			expect(position).toEqual({
				position: 5000,
				iterationIndex: 3,
				isReversed: false
			});
		});
	});

	describe("getVisits", (): void => {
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
