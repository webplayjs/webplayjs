import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";

import { Playable } from "@/core/Playable";
import { Timeline } from "@/core/Timeline";
import type { TimelinePoint } from "@/core/TimelinePoint";
import { TimelineActionType } from "@/enums/TimelineActionType";
import { TimelinePlaybackOperation } from "@/enums/TimelinePlaybackOperation";
import type { TimelineEntry } from "@/interfaces/TimelineEntry";
import type { TimelineCallback } from "@/types/TimelineCallback";
import type { TimeValue } from "@/types/TimeValue";

import { createFakeElement } from "../helpers/createFakeElement";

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

	describe("element", (): void => {
		beforeEach((): void => {
			vi.stubGlobal("Element", EventTarget);
		});

		afterEach((): void => {
			vi.unstubAllGlobals();
		});

		it("registers a visual declaration at the bound temporal position", (): void => {
			const playable: Playable = new Playable();
			const point: TimelinePoint = playable.at(5);

			const result: TimelinePoint = point.element(createFakeElement(), {
				opacity: 0
			});

			expect(result).not.toBe(point);
			expect(playable.duration).toBe(5);
		});

		it("supports multiple visual declarations at the same position", (): void => {
			const playable: Playable = new Playable();

			const point: TimelinePoint = playable.at(5);

			const result: TimelinePoint = point
				.element(createFakeElement(), { opacity: 0 })
				.element(createFakeElement(), { left: 100 });

			expect(result).not.toBe(point);
			expect(playable.duration).toBe(5);
		});

		it("supports chaining visual declarations at absolute temporal positions", (): void => {
			const playable: Playable = new Playable();
			const element: Element = createFakeElement();

			playable.at(2).element(element, { opacity: 0 }).atMillis(3500).element(element, { opacity: 1 });

			expect(playable.duration).toBe(3.5);
		});

		it("supports visual declarations at the initial position", (): void => {
			const playable: Playable = new Playable();

			playable.at(0).element(createFakeElement(), { opacity: 0 });

			expect(playable.duration).toBe(0);
		});

		it("supports visual interpolation options", (): void => {
			const playable: Playable = new Playable();

			const point: TimelinePoint = playable.at(5);

			const result: TimelinePoint = point.element(createFakeElement(), { opacity: 1 }, { easing: "step-end" });

			expect(result).not.toBe(point);
			expect(playable.duration).toBe(5);
		});

		it("shares the duration with element selections", (): void => {
			const playable: Playable = new Playable();
			const element: Element = createFakeElement();

			playable.element(element).at(2, { opacity: 0 });
			playable.at(5).element(element, { opacity: 1 });

			expect(playable.duration).toBe(5);

			playable.clearAt(5);

			expect(playable.duration).toBe(2);
		});

		it("supports combining visual declarations and child playback instructions", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			child.at(5);
			parent.addChild(child);

			parent.at(2).element(createFakeElement(), { opacity: 0 }).play(child);

			expect(parent.duration).toBe(7);
		});

		it("supports combining visual declarations and callbacks", (): void => {
			const playable: Playable = new Playable();

			const point: TimelinePoint = playable.at(5);

			const result: TimelinePoint = point.element(createFakeElement(), { opacity: 0 }).call((): void => {});

			expect(result).not.toBe(point);
			expect(playable.duration).toBe(5);
		});

		it("replaces its marker when registering a visual declaration", (): void => {
			const playable: Playable = new Playable();
			const point: TimelinePoint = playable.at(5);

			const remove: MockInstance<Timeline["remove"]> = vi.spyOn(Timeline.prototype, "remove");

			try {
				point.element(createFakeElement(), { opacity: 0 });

				expect(remove).toHaveBeenCalledTimes(1);

				point.element(createFakeElement(), { opacity: 1 });

				expect(remove).toHaveBeenCalledTimes(1);
				expect(playable.duration).toBe(5);
			} finally {
				remove.mockRestore();
			}
		});

		it("preserves its marker when registering empty visual declarations", (): void => {
			const playable: Playable = new Playable();
			const point: TimelinePoint = playable.at(5);

			const remove: MockInstance<Timeline["remove"]> = vi.spyOn(Timeline.prototype, "remove");

			try {
				point.element(createFakeElement(), {});

				expect(remove).not.toHaveBeenCalled();
				expect(playable.duration).toBe(5);

				point.element(createFakeElement(), { opacity: 0 });

				expect(remove).toHaveBeenCalledTimes(1);
			} finally {
				remove.mockRestore();
			}
		});

		it("preserves its marker when no elements match the selector", (): void => {
			const playable: Playable = new Playable();
			const point: TimelinePoint = playable.at(5);

			vi.stubGlobal("document", {
				querySelectorAll: (): Element[] => []
			});

			const warning: MockInstance<typeof console.warn> = vi
				.spyOn(console, "warn")
				.mockImplementation((): void => {});

			const remove: MockInstance<Timeline["remove"]> = vi.spyOn(Timeline.prototype, "remove");

			try {
				point.element(".missing", { opacity: 0 });

				expect(warning).toHaveBeenCalledTimes(1);
				expect(remove).not.toHaveBeenCalled();

				point.element(createFakeElement(), { opacity: 0 });

				expect(remove).toHaveBeenCalledTimes(1);
				expect(playable.duration).toBe(5);
			} finally {
				remove.mockRestore();
				warning.mockRestore();
			}
		});

		it("preserves its marker when CSS normalization fails", (): void => {
			const playable: Playable = new Playable();
			const point: TimelinePoint = playable.at(5);

			const remove: MockInstance<Timeline["remove"]> = vi.spyOn(Timeline.prototype, "remove");

			try {
				expect(() => point.element(createFakeElement(), { left: Infinity })).toThrow(RangeError);

				expect(remove).not.toHaveBeenCalled();

				point.element(createFakeElement(), { left: 100 });

				expect(remove).toHaveBeenCalledTimes(1);
			} finally {
				remove.mockRestore();
			}
		});

		it("preserves visual declarations when clearing only markers", (): void => {
			const playable: Playable = new Playable();

			playable.at(5).element(createFakeElement(), { opacity: 0 });

			playable.clearAt(5, { markersOnly: true });

			expect(playable.duration).toBe(5);

			playable.clearAt(5);

			expect(playable.duration).toBe(0);
		});

		it("supports registering visual declarations after clearing the temporal position", (): void => {
			const playable: Playable = new Playable();
			const point: TimelinePoint = playable.at(5);

			point.element(createFakeElement(), { opacity: 0 });

			playable.clearAt(5);

			expect(playable.duration).toBe(0);

			point.element(createFakeElement(), { opacity: 1 });

			expect(playable.duration).toBe(5);
		});
	});

	describe("atEnd", (): void => {
		it("creates a reference at the current calculated duration", (): void => {
			const playable: Playable = new Playable();
			const point: TimelinePoint = playable.at(2);

			playable.at(5);

			const end: TimelinePoint = point.atEnd();

			point.call(callbackA);
			end.call(callbackB);

			expect(end).not.toBe(point);

			expect(getTimeline(playable).getEntriesAt(2000)).toMatchObject([{ action: { callback: callbackA } }]);

			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
				{ action: { type: TimelineActionType.Marker } },
				{ action: { callback: callbackB } }
			]);
		});
	});

	describe("self playback controls", (): void => {
		it("registers playback instructions without requiring a child", (): void => {
			const playable: Playable = new Playable();
			const point: TimelinePoint = playable.at(5);

			const result: TimelinePoint = point
				.play({ independent: true })
				.reverse()
				.loop({ iterations: 2, mode: "pingPong" })
				.pause({ all: true })
				.stop({ all: true })
				.seek("2s")
				.seekMillis(2500)
				.finish();

			expect(result).toBe(point);

			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
				{
					action: {
						type: TimelineActionType.Self,
						command: {
							operation: TimelinePlaybackOperation.Play,
							independent: true
						}
					}
				},
				{
					action: {
						type: TimelineActionType.Self,
						command: {
							operation: TimelinePlaybackOperation.Reverse,
							independent: false
						}
					}
				},
				{
					action: {
						type: TimelineActionType.Self,
						command: {
							operation: TimelinePlaybackOperation.Loop,
							independent: false,
							iterations: 2,
							mode: "pingPong"
						}
					}
				},
				{
					action: {
						type: TimelineActionType.Self,
						command: {
							operation: TimelinePlaybackOperation.Pause,
							all: true
						}
					}
				},
				{
					action: {
						type: TimelineActionType.Self,
						command: {
							operation: TimelinePlaybackOperation.Stop,
							all: true
						}
					}
				},
				{
					action: {
						type: TimelineActionType.Self,
						command: {
							operation: TimelinePlaybackOperation.Seek,
							time: 2000
						}
					}
				},
				{
					action: {
						type: TimelineActionType.Self,
						command: {
							operation: TimelinePlaybackOperation.Seek,
							time: 2500
						}
					}
				},
				{
					action: {
						type: TimelineActionType.Self,
						command: {
							operation: TimelinePlaybackOperation.Finish
						}
					}
				}
			]);

			expect(getTimeline(playable).getChildEntries(playable)).toHaveLength(0);
		});

		it("rejects child seeks without a target position", (): void => {
			const playable: Playable = new Playable();
			const child: Playable = new Playable();

			playable.addChild(child);

			const point: TimelinePoint = playable.at(5);

			expect(() => point.seek(child, undefined as unknown as TimeValue)).toThrow(TypeError);

			expect(() => point.seekMillis(child, undefined as unknown as number)).toThrow(TypeError);

			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
				{ action: { type: TimelineActionType.Marker } }
			]);
		});
	});
});
