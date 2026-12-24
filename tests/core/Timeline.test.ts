import { describe, expect, it } from "vitest";

import { Timeline } from "@/core/Timeline";
import { TimelineActionType } from "@/enums/TimelineActionType";
import type { TimelineEntry } from "@/interfaces/TimelineEntry";
import type { TimelineMarker } from "@/interfaces/TimelineMarker";
import type { TimelineTrigger } from "@/interfaces/TimelineTrigger";

const MARKER: TimelineMarker = {
	type: TimelineActionType.Marker
};

const TRIGGER: TimelineTrigger = {
	type: TimelineActionType.Trigger,
	callback: (): void => {},
	once: false
};

describe("Timeline", (): void => {
	describe("constructor", (): void => {
		it("starts with an empty timeline", (): void => {
			const timeline: Timeline = new Timeline();

			expect(timeline.size).toBe(0);
			expect(timeline.duration).toBe(0);
		});
	});

	describe("register", (): void => {
		it("registers an action at a temporal position", (): void => {
			const timeline: Timeline = new Timeline();

			const id: number = timeline.register(2000, MARKER);

			expect(timeline.size).toBe(1);
			expect(timeline.duration).toBe(2000);
			expect(timeline.getEntry(id)).toEqual({
				id,
				time: 2000,
				action: MARKER
			});
		});

		it("assigns independent identifiers to repeated registrations", (): void => {
			const timeline: Timeline = new Timeline();

			const firstId: number = timeline.register(1000, TRIGGER);
			const secondId: number = timeline.register(1000, TRIGGER);

			expect(firstId).not.toBe(secondId);
			expect(timeline.size).toBe(2);
		});

		it("supports fractional millisecond positions", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(1000.5, MARKER);

			expect(timeline.duration).toBe(1000.5);
		});

		it("rejects negative positions", (): void => {
			const timeline: Timeline = new Timeline();

			expect(() => timeline.register(-1, MARKER)).toThrow(RangeError);
		});

		it("rejects non-finite positions", (): void => {
			const timeline: Timeline = new Timeline();

			expect(() => timeline.register(NaN, MARKER)).toThrow(RangeError);
			expect(() => timeline.register(Infinity, MARKER)).toThrow(RangeError);
		});

		it("rejects registrations after exhausting safe integer identifiers", (): void => {
			const timeline: Timeline = new Timeline();

			Reflect.set(timeline, "nextId", Number.MAX_SAFE_INTEGER);

			const id: number = timeline.register(1000, MARKER);

			expect(id).toBe(Number.MAX_SAFE_INTEGER);
			expect(() => timeline.register(2000, MARKER)).toThrow(RangeError);
			expect(timeline.size).toBe(1);
		});
	});

	describe("duration", (): void => {
		it("returns the greatest registered position", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(5000, MARKER);
			timeline.register(1000, MARKER);
			timeline.register(3000, MARKER);

			expect(timeline.duration).toBe(5000);
		});

		it("updates after registering a later position", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(1000, MARKER);

			expect(timeline.duration).toBe(1000);

			timeline.register(3000, MARKER);

			expect(timeline.duration).toBe(3000);
		});

		it("recalculates the greatest position after deferred mutations", (): void => {
			const timeline: Timeline = new Timeline();
			const lastId: number = timeline.register(5000, MARKER);

			timeline.register(1000, MARKER);

			expect(timeline.duration).toBe(5000);

			timeline.remove(lastId);
			timeline.register(3000, MARKER);
			timeline.register(2000, MARKER);

			expect(timeline.duration).toBe(3000);
			expect(timeline.getNextTime(0)).toBe(1000);
		});

		it("preserves the maximum position when another position is removed", (): void => {
			const timeline: Timeline = new Timeline();
			const firstId: number = timeline.register(1000, MARKER);

			timeline.register(5000, MARKER);

			timeline.remove(firstId);

			expect(timeline.duration).toBe(5000);
		});
	});

	describe("getEntry", (): void => {
		it("returns undefined for unknown identifiers", (): void => {
			const timeline: Timeline = new Timeline();

			expect(timeline.getEntry(1)).toBeUndefined();
		});
	});

	describe("getEntriesAt", (): void => {
		it("returns entries in registration order", (): void => {
			const timeline: Timeline = new Timeline();

			const firstId: number = timeline.register(2000, MARKER);
			timeline.register(1000, TRIGGER);
			const secondId: number = timeline.register(2000, TRIGGER);

			const entries: readonly TimelineEntry[] = timeline.getEntriesAt(2000);

			expect(entries.map((entry): number => entry.id)).toEqual([firstId, secondId]);
		});

		it("returns an empty array for unregistered positions", (): void => {
			const timeline: Timeline = new Timeline();

			expect(timeline.getEntriesAt(1000)).toEqual([]);
		});

		it("returns an independent snapshot", (): void => {
			const timeline: Timeline = new Timeline();
			const id: number = timeline.register(1000, MARKER);
			const snapshot: readonly TimelineEntry[] = timeline.getEntriesAt(1000);

			timeline.remove(id);
			timeline.register(1000, TRIGGER);

			expect(snapshot).toHaveLength(1);
			expect(snapshot).toEqual([{ id, time: 1000, action: MARKER }]);
		});
	});

	describe("getEntriesBetween", (): void => {
		it("returns crossed entries in forward temporal order", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(3000, MARKER);
			timeline.register(0, MARKER);
			timeline.register(2000, MARKER);
			timeline.register(1000, MARKER);

			const entries: readonly TimelineEntry[] = timeline.getEntriesBetween(1000, 3000);

			expect(entries.map((entry): number => entry.time)).toEqual([2000, 3000]);
		});

		it("returns crossed entries in reverse temporal order", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(1000, MARKER);
			timeline.register(3000, MARKER);
			timeline.register(2000, MARKER);
			timeline.register(0, MARKER);

			const entries: readonly TimelineEntry[] = timeline.getEntriesBetween(3000, 1000);

			expect(entries.map((entry): number => entry.time)).toEqual([2000, 1000]);
		});

		it("preserves FIFO ordering during forward and reverse traversal", (): void => {
			const timeline: Timeline = new Timeline();

			const firstId: number = timeline.register(2000, MARKER);
			const secondId: number = timeline.register(2000, TRIGGER);
			const thirdId: number = timeline.register(2000, TRIGGER);

			const forward: readonly TimelineEntry[] = timeline.getEntriesBetween(1000, 3000);
			const reversed: readonly TimelineEntry[] = timeline.getEntriesBetween(3000, 1000);

			expect(forward.map((entry): number => entry.id)).toEqual([firstId, secondId, thirdId]);
			expect(reversed.map((entry): number => entry.id)).toEqual([firstId, secondId, thirdId]);
		});

		it("returns entries between unregistered positions", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(1000, MARKER);
			timeline.register(2000, MARKER);
			timeline.register(3000, MARKER);

			const entries: readonly TimelineEntry[] = timeline.getEntriesBetween(1500, 2500);

			expect(entries.map((entry): number => entry.time)).toEqual([2000]);
		});

		it("returns no entries when the position has not changed", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(1000, TRIGGER);

			expect(timeline.getEntriesBetween(1000, 1000)).toEqual([]);
		});

		it("returns no entries when the timeline is empty", (): void => {
			const timeline: Timeline = new Timeline();

			expect(timeline.getEntriesBetween(0, 5000)).toEqual([]);
		});
	});

	describe("getNextTime", (): void => {
		it("returns the next position during forward traversal", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(3000, MARKER);
			timeline.register(1000, MARKER);
			timeline.register(2000, MARKER);

			expect(timeline.getNextTime(0)).toBe(1000);
			expect(timeline.getNextTime(1000)).toBe(2000);
			expect(timeline.getNextTime(1500)).toBe(2000);
			expect(timeline.getNextTime(3000)).toBeNull();
		});

		it("returns the next position during reverse traversal", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(0, MARKER);
			timeline.register(1000, MARKER);
			timeline.register(2000, MARKER);

			expect(timeline.getNextTime(3000, true)).toBe(2000);
			expect(timeline.getNextTime(2000, true)).toBe(1000);
			expect(timeline.getNextTime(1500, true)).toBe(1000);
			expect(timeline.getNextTime(1000, true)).toBe(0);
			expect(timeline.getNextTime(0, true)).toBeNull();
		});

		it("returns null when the timeline is empty", (): void => {
			const timeline: Timeline = new Timeline();

			expect(timeline.getNextTime(0)).toBeNull();
			expect(timeline.getNextTime(0, true)).toBeNull();
		});
	});

	describe("remove", (): void => {
		it("removes an existing entry", (): void => {
			const timeline: Timeline = new Timeline();
			const id: number = timeline.register(1000, MARKER);

			const removed: boolean = timeline.remove(id);

			expect(removed).toBe(true);
			expect(timeline.size).toBe(0);
			expect(timeline.getEntry(id)).toBeUndefined();
			expect(timeline.duration).toBe(0);
		});

		it("preserves other entries at the same position", (): void => {
			const timeline: Timeline = new Timeline();
			const markerId: number = timeline.register(1000, MARKER);
			const triggerId: number = timeline.register(1000, TRIGGER);

			timeline.remove(markerId);

			expect(timeline.size).toBe(1);
			expect(timeline.duration).toBe(1000);
			expect(timeline.getEntry(triggerId)).toBeDefined();
		});

		it("updates the greatest registered position", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(1000, MARKER);
			const id: number = timeline.register(3000, MARKER);

			expect(timeline.duration).toBe(3000);

			timeline.remove(id);

			expect(timeline.duration).toBe(1000);
		});

		it("ignores unknown identifiers", (): void => {
			const timeline: Timeline = new Timeline();

			expect(timeline.remove(1)).toBe(false);
			expect(timeline.size).toBe(0);
		});

		it("supports repeated removal", (): void => {
			const timeline: Timeline = new Timeline();
			const id: number = timeline.register(1000, MARKER);

			timeline.remove(id);

			expect(timeline.remove(id)).toBe(false);
		});
	});

	describe("clearAt", (): void => {
		it("removes all entries at the specified position", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(1000, MARKER);
			timeline.register(2000, MARKER);
			timeline.register(2000, TRIGGER);

			timeline.clearAt(2000);

			expect(timeline.size).toBe(1);
			expect(timeline.duration).toBe(1000);
			expect(timeline.getEntriesAt(2000)).toEqual([]);
		});

		it("removes only markers when requested", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(2000, MARKER);
			const triggerId: number = timeline.register(2000, TRIGGER);
			timeline.register(2000, MARKER);

			timeline.clearAt(2000, true);

			expect(timeline.size).toBe(1);
			expect(timeline.duration).toBe(2000);
			expect(timeline.getEntry(triggerId)).toBeDefined();
		});

		it("ignores unregistered positions", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(1000, MARKER);

			timeline.clearAt(2000);

			expect(timeline.size).toBe(1);
		});
	});

	describe("clear", (): void => {
		it("removes all entries and temporal positions", (): void => {
			const timeline: Timeline = new Timeline();
			const id: number = timeline.register(1000, MARKER);

			timeline.register(2000, TRIGGER);

			expect(timeline.duration).toBe(2000);

			timeline.clear();

			expect(timeline.size).toBe(0);
			expect(timeline.duration).toBe(0);
			expect(timeline.getEntry(id)).toBeUndefined();
			expect(timeline.getNextTime(0)).toBeNull();
		});

		it("supports subsequent registrations", (): void => {
			const timeline: Timeline = new Timeline();
			const firstId: number = timeline.register(1000, MARKER);

			timeline.clear();

			const secondId: number = timeline.register(3000, TRIGGER);

			expect(secondId).toBeGreaterThan(firstId);
			expect(timeline.size).toBe(1);
			expect(timeline.duration).toBe(3000);
		});

		it("supports repeated clearing", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.clear();
			timeline.clear();

			expect(timeline.size).toBe(0);
			expect(timeline.duration).toBe(0);
		});
	});

	describe("getNextActionTime", (): void => {
		it("skips marker-only positions", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(1000, {
				type: TimelineActionType.Marker
			});

			timeline.register(2000, {
				type: TimelineActionType.Trigger,
				callback: (): void => {},
				once: false
			});

			timeline.register(3000, {
				type: TimelineActionType.Marker
			});

			expect(timeline.getNextActionTime(0)).toBe(2000);
			expect(timeline.getNextActionTime(2000)).toBeNull();
		});

		it("includes the requested position when specified", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(2000, {
				type: TimelineActionType.Trigger,
				callback: (): void => {},
				once: false
			});

			expect(timeline.getNextActionTime(2000, false, true)).toBe(2000);
		});

		it("resolves executable positions in reverse order", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(1000, {
				type: TimelineActionType.Trigger,
				callback: (): void => {},
				once: false
			});

			timeline.register(2000, {
				type: TimelineActionType.Marker
			});

			expect(timeline.getNextActionTime(3000, true)).toBe(1000);
			expect(timeline.getNextActionTime(1000, true)).toBeNull();
			expect(timeline.getNextActionTime(1000, true, true)).toBe(1000);
		});

		it("recognizes executable actions alongside markers", (): void => {
			const timeline: Timeline = new Timeline();

			timeline.register(2000, {
				type: TimelineActionType.Marker
			});

			timeline.register(2000, {
				type: TimelineActionType.Trigger,
				callback: (): void => {},
				once: false
			});

			expect(timeline.getNextActionTime(0)).toBe(2000);
		});

		it("returns null when no actions are registered", (): void => {
			const timeline: Timeline = new Timeline();

			expect(timeline.getNextActionTime(0)).toBeNull();
		});

		it("excludes removed executable actions", (): void => {
			const timeline: Timeline = new Timeline();

			const id: number = timeline.register(2000, {
				type: TimelineActionType.Trigger,
				callback: (): void => {},
				once: false
			});

			timeline.register(2000, {
				type: TimelineActionType.Marker
			});

			timeline.remove(id);

			expect(timeline.getNextActionTime(0)).toBeNull();
		});
	});
});
