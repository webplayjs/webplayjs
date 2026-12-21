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

describe("Playable timeline", (): void => {
	describe("at", (): void => {
		it("registers a temporal marker using seconds", (): void => {
			const playable: Playable = new Playable();

			playable.at(2);

			expect(getTimeline(playable).getEntriesAt(2000)).toMatchObject([
				{
					time: 2000,
					action: { type: TimelineActionType.Marker }
				}
			]);
		});

		it("supports textual temporal positions", (): void => {
			const playable: Playable = new Playable();

			playable.at("1m 30s");

			expect(getTimeline(playable).duration).toBe(90000);
		});

		it("registers a callback without retaining a marker", (): void => {
			const playable: Playable = new Playable();

			playable.at(5, callbackA);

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

		it("rejects negative temporal positions", (): void => {
			const playable: Playable = new Playable();

			expect(() => playable.at(-1)).toThrow(RangeError);
			expect(getTimeline(playable).size).toBe(0);
		});

		it("rejects invalid textual temporal positions", (): void => {
			const playable: Playable = new Playable();

			expect(() => playable.at("invalid")).toThrow(RangeError);
		});

		it("rejects invalid callbacks without registering a marker", (): void => {
			const playable: Playable = new Playable();

			expect(() => playable.at(5, null as unknown as TimelineCallback)).toThrow(TypeError);
			expect(getTimeline(playable).size).toBe(0);
		});
	});

	describe("atMillis", (): void => {
		it("registers a temporal position in milliseconds", (): void => {
			const playable: Playable = new Playable();

			playable.atMillis(1500.5);

			expect(getTimeline(playable).duration).toBe(1500.5);
		});

		it("registers callbacks at millisecond positions", (): void => {
			const playable: Playable = new Playable();

			playable.atMillis(1500, callbackA);

			expect(getTimeline(playable).getEntriesAt(1500)).toMatchObject([
				{
					action: {
						type: TimelineActionType.Trigger,
						callback: callbackA,
						once: false
					}
				}
			]);
		});

		it("rejects non-finite temporal positions", (): void => {
			const playable: Playable = new Playable();

			expect(() => playable.atMillis(Infinity)).toThrow(RangeError);
		});
	});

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

	describe("clearAt", (): void => {
		it("removes all actions at a temporal position", (): void => {
			const playable: Playable = new Playable();

			playable.at(5);
			playable.at(5, callbackA);
			playable.at(10, callbackB);

			playable.clearAt(5);

			expect(getTimeline(playable).getEntriesAt(5000)).toEqual([]);
			expect(getTimeline(playable).size).toBe(1);
		});

		it("removes only markers when requested", (): void => {
			const playable: Playable = new Playable();

			playable.at(5);
			playable.at(5, callbackA);

			playable.clearAt(5, { markersOnly: true });

			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
				{ action: { type: TimelineActionType.Trigger } }
			]);
		});
	});

	describe("clearAtMillis", (): void => {
		it("removes actions at millisecond positions", (): void => {
			const playable: Playable = new Playable();

			playable.atMillis(1500, callbackA);

			playable.clearAtMillis(1500);

			expect(getTimeline(playable).size).toBe(0);
		});

		it("supports removing only markers at millisecond positions", (): void => {
			const playable: Playable = new Playable();

			playable.atMillis(1500);
			playable.atMillis(1500, callbackA);

			playable.clearAtMillis(1500, { markersOnly: true });

			expect(getTimeline(playable).size).toBe(1);
			expect(getTimeline(playable).getEntriesAt(1500)).toMatchObject([{ action: { callback: callbackA } }]);
		});

		it("preserves subsequent markers when reusing a cleared temporal reference", (): void => {
			const playable: Playable = new Playable();
			const point: TimelinePoint = playable.atMillis(1500);

			playable.clearAtMillis(1500);
			playable.atMillis(1500);
			point.call(callbackA);

			expect(getTimeline(playable).getEntriesAt(1500)).toMatchObject([
				{ action: { type: TimelineActionType.Marker } },
				{ action: { type: TimelineActionType.Trigger, callback: callbackA } }
			]);
		});
	});

	describe("clear", (): void => {
		it("clears the timeline", (): void => {
			const playable: Playable = new Playable();

			playable.at(5, callbackA);
			playable.at(10);

			playable.clear();

			expect(getTimeline(playable).size).toBe(0);
		});

		it("recursively clears child timelines by default", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);
			parent.at(5);
			child.at(10, callbackA);

			parent.clear();

			expect(getTimeline(parent).size).toBe(0);
			expect(getTimeline(child).size).toBe(0);
		});

		it("preserves child timelines when cascade is disabled", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);
			parent.at(5);
			child.at(10, callbackA);

			parent.clear({ cascade: false });

			expect(getTimeline(parent).size).toBe(0);
			expect(getTimeline(child).size).toBe(1);
		});
	});

	describe("duration", (): void => {
		it("derives the duration from the greatest registered temporal position", (): void => {
			const playable: Playable = new Playable();

			playable.at(10);
			playable.at(2);
			playable.atMillis(12500);

			expect(playable.duration).toBe(12.5);
			expect(playable.playbackDuration).toBe(12.5);
		});

		it("includes callback positions in the calculated duration", (): void => {
			const playable: Playable = new Playable();

			playable.at(5, callbackA);
			playable.at(10).once(callbackB);

			expect(playable.duration).toBe(10);
		});

		it("updates the duration after clearing the greatest temporal position", (): void => {
			const playable: Playable = new Playable();

			playable.at(5);
			playable.at(10, callbackA);

			playable.clearAt(10);

			expect(playable.duration).toBe(5);
			expect(playable.playbackDuration).toBe(5);
		});

		it("preserves the duration when clearing markers alongside triggers", (): void => {
			const playable: Playable = new Playable();

			playable.at(5);
			playable.at(5, callbackA);

			playable.clearAt(5, { markersOnly: true });

			expect(playable.duration).toBe(5);
		});

		it("emits durationChange without reporting intermediate marker replacements", (): void => {
			const playable: Playable = new Playable();
			const durations: [number, number][] = [];

			playable.on("durationChange", (duration, playbackDuration): void => {
				durations.push([duration, playbackDuration]);
			});

			playable.at(5).call(callbackA).once(callbackB);
			playable.at(2);
			playable.clearAt(5);

			expect(durations).toEqual([
				[5, 5],
				[2, 2]
			]);
		});

		it("resets the calculated duration when clearing the playable", (): void => {
			const playable: Playable = new Playable();

			playable.at(10);

			playable.clear();

			expect(playable.duration).toBe(0);
			expect(playable.playbackDuration).toBe(0);
		});

		it("returns zero duration when the last temporal position is removed", (): void => {
			const playable: Playable = new Playable();

			playable.at(10);

			playable.clearAt(10);

			expect(playable.duration).toBe(0);
			expect(playable.playbackDuration).toBe(0);
		});
	});
	describe("initial triggers", (): void => {
		it("executes triggers registered at the initial position immediately", (): void => {
			const playable: Playable = new Playable();
			const positions: number[] = [];

			playable.at(0, (time): void => {
				positions.push(time);
			});

			expect(positions).toEqual([0]);
		});

		it("executes initial triggers registered through temporal references", (): void => {
			const playable: Playable = new Playable();
			const order: string[] = [];

			playable
				.at(0)
				.call((): void => {
					order.push("first");
				})
				.once((): void => {
					order.push("second");
				});

			expect(order).toEqual(["first", "second"]);
		});

		it("does not immediately execute triggers registered at future positions", (): void => {
			const playable: Playable = new Playable();

			let count: number = 0;

			playable.at(5, (): void => {
				count++;
			});

			expect(count).toBe(0);
		});

		it("does not immediately execute initial triggers outside the initial state", (): void => {
			const playable: Playable = new Playable();

			let count: number = 0;

			playable.at(10);
			playable.seek(5);

			playable.at(0, (): void => {
				count++;
			});

			expect(count).toBe(0);
		});

		it("defers new initial triggers registered during an active trigger execution", (): void => {
			const playable: Playable = new Playable();
			const order: string[] = [];

			playable.at(0, (): void => {
				order.push("first");

				playable.at(0, (): void => {
					order.push("second");
				});
			});

			expect(order).toEqual(["first"]);
			expect(getTimeline(playable).size).toBe(2);
		});

		it("allows new initial one-shot registrations after clearing the playable", (): void => {
			const playable: Playable = new Playable();

			let count: number = 0;

			const callback: TimelineCallback = (): void => {
				count++;
			};

			playable.at(0).once(callback);
			playable.clear();
			playable.at(0).once(callback);

			expect(count).toBe(2);
		});
	});
});
