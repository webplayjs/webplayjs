import { describe, expect, it } from "vitest";

import { Playable } from "@/core/Playable";
import { Timeline } from "@/core/Timeline";
import type { TimelinePoint } from "@/core/TimelinePoint";
import { TimelineActionType } from "@/enums/TimelineActionType";
import type { TimelineEntry } from "@/interfaces/TimelineEntry";
import type { TimelineCallback } from "@/types/TimelineCallback";

const getTimeline = (playable: Playable): Timeline => {
	const timeline: unknown = Reflect.get(playable, "timeline");

	if (!(timeline instanceof Timeline)) {
		throw new TypeError("Playable timeline is not available.");
	}

	return timeline;
};

const callbackA: TimelineCallback = (): void => {};
const callbackB: TimelineCallback = (): void => {};

describe("TimelinePoint", (): void => {
	describe("call", (): void => {
		it("replaces its marker with a persistent trigger", (): void => {
			const playable: Playable = new Playable();
			const point: TimelinePoint = playable.at(5);

			const result: TimelinePoint = point.call(callbackA);

			expect(result).toBe(point);
			expect(getTimeline(playable).size).toBe(1);
			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
				{
					action: {
						type: TimelineActionType.Trigger,
						callback: callbackA,
						once: false
					}
				}
			]);
		});

		it("supports multiple actions at the same temporal point", (): void => {
			const playable: Playable = new Playable();

			playable.at(5).call(callbackA).call(callbackB);

			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
				{ action: { callback: callbackA } },
				{ action: { callback: callbackB } }
			]);
		});

		it("preserves markers created by other temporal references", (): void => {
			const playable: Playable = new Playable();

			playable.at(5);
			playable.at(5).call(callbackA);

			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
				{ action: { type: TimelineActionType.Marker } },
				{ action: { type: TimelineActionType.Trigger } }
			]);
		});

		it("preserves action registration order independently of reference creation", (): void => {
			const playable: Playable = new Playable();
			const first: TimelinePoint = playable.at(5);
			const second: TimelinePoint = playable.at(5);

			second.call(callbackB);
			first.call(callbackA);

			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
				{ action: { callback: callbackB } },
				{ action: { callback: callbackA } }
			]);
		});

		it("rejects invalid callbacks without removing the marker", (): void => {
			const playable: Playable = new Playable();
			const point: TimelinePoint = playable.at(5);

			expect(() => point.call(null as unknown as TimelineCallback)).toThrow(TypeError);
			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
				{ action: { type: TimelineActionType.Marker } }
			]);
		});
	});

	describe("once", (): void => {
		it("registers a one-shot trigger", (): void => {
			const playable: Playable = new Playable();
			const point: TimelinePoint = playable.at(5);

			const result: TimelinePoint = point.once(callbackA);

			expect(result).toBe(point);
			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
				{
					action: {
						type: TimelineActionType.Trigger,
						callback: callbackA,
						once: true
					}
				}
			]);
		});

		it("supports persistent and one-shot triggers at the same position", (): void => {
			const playable: Playable = new Playable();

			playable.at(5).call(callbackA).once(callbackB);

			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
				{ action: { callback: callbackA, once: false } },
				{ action: { callback: callbackB, once: true } }
			]);
		});
	});

	describe("at", (): void => {
		it("creates independent absolute temporal references", (): void => {
			const playable: Playable = new Playable();
			const first: TimelinePoint = playable.at(5);
			const second: TimelinePoint = first.at(10);

			first.call(callbackA);
			second.call(callbackB);

			expect(second).not.toBe(first);
			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([{ action: { callback: callbackA } }]);
			expect(getTimeline(playable).getEntriesAt(10000)).toMatchObject([{ action: { callback: callbackB } }]);
		});

		it("supports chained callback registration", (): void => {
			const playable: Playable = new Playable();

			playable.at(2, callbackA).at(5, callbackB);

			const entries: readonly TimelineEntry[] = getTimeline(playable).getEntriesBetween(0, 5000);

			expect(entries).toMatchObject([
				{ time: 2000, action: { callback: callbackA } },
				{ time: 5000, action: { callback: callbackB } }
			]);
		});
	});

	describe("atMillis", (): void => {
		it("supports absolute millisecond references", (): void => {
			const playable: Playable = new Playable();

			playable.at(5).atMillis(1500, callbackA);

			expect(getTimeline(playable).getEntriesAt(1500)).toMatchObject([{ action: { callback: callbackA } }]);
		});
	});
});
