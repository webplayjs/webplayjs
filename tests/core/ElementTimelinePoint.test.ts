import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";

import { ElementRegistry } from "@/core/ElementRegistry";
import { ElementTimelinePoint } from "@/core/ElementTimelinePoint";
import { Playable } from "@/core/Playable";
import { Timeline } from "@/core/Timeline";
import { TimelineActionType } from "@/enums/TimelineActionType";

import { createFakeElement } from "../helpers/createFakeElement";

const getTimeline = (playable: Playable): Timeline => {
	const timeline: unknown = Reflect.get(playable, "timeline");

	if (!(timeline instanceof Timeline)) {
		throw new TypeError("Playable timeline is not available.");
	}

	return timeline;
};

describe("ElementTimelinePoint", (): void => {
	beforeEach((): void => {
		vi.stubGlobal("Element", EventTarget);
	});

	afterEach((): void => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	describe("at", (): void => {
		it("creates an element and temporal reference", (): void => {
			const playable: Playable = new Playable();
			const point: ElementTimelinePoint = playable.element(createFakeElement()).at(2, { opacity: 1 });

			expect(point).toBeInstanceOf(ElementTimelinePoint);
			expect(playable.duration).toBe(2);
			expect(getTimeline(playable).size).toBe(0);
		});

		it("registers markers without losing the element selection", (): void => {
			const playable: Playable = new Playable();
			const element: Element = createFakeElement();

			const addKeyframe: MockInstance<ElementRegistry["addKeyframe"]> = vi.spyOn(
				ElementRegistry.prototype,
				"addKeyframe"
			);

			playable.element(element).at(2, { opacity: 1 }).at(5).at(8, { opacity: 0 });

			expect(playable.duration).toBe(8);

			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
				{
					action: { type: TimelineActionType.Marker }
				}
			]);

			expect(addKeyframe.mock.calls.map(([elements]) => elements)).toEqual([[element], [element]]);

			expect(addKeyframe.mock.calls.map(([, keyframe]) => keyframe.time)).toEqual([2000, 8000]);
		});

		it("creates independent absolute temporal references", (): void => {
			const playable: Playable = new Playable();

			const first: ElementTimelinePoint = playable.element(createFakeElement()).at(2);

			const second: ElementTimelinePoint = first.at(5);

			const callback: () => void = (): void => {};

			first.call(callback);
			second.once(callback);

			expect(second).not.toBe(first);

			expect(getTimeline(playable).getEntriesAt(2000)).toMatchObject([{ action: { callback, once: false } }]);

			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([{ action: { callback, once: true } }]);
		});

		it("registers callbacks without introducing intermediate markers", (): void => {
			const playable: Playable = new Playable();
			const callback: () => void = (): void => {};

			playable.element(createFakeElement()).at(2, callback).at(5, { opacity: 1 });

			expect(getTimeline(playable).size).toBe(1);
			expect(getTimeline(playable).getEntriesAt(2000)).toMatchObject([{ action: { callback } }]);

			expect(playable.duration).toBe(5);
		});

		it("does not introduce duration for empty CSS declarations", (): void => {
			const playable: Playable = new Playable();

			const point: ElementTimelinePoint = playable.element(createFakeElement()).at(5, {});

			expect(playable.duration).toBe(0);

			point.call((): void => {});

			expect(playable.duration).toBe(5);
		});
	});

	describe("atMillis", (): void => {
		it("preserves the element selection at millisecond positions", (): void => {
			const playable: Playable = new Playable();

			playable.element(createFakeElement()).at(2, { opacity: 0 }).atMillis(3500, { opacity: 1 });

			expect(playable.duration).toBe(3.5);
		});
	});

	describe("element", (): void => {
		it("changes the selection while preserving its temporal position", (): void => {
			const playable: Playable = new Playable();

			const first: Element = createFakeElement();
			const second: Element = createFakeElement();

			const addKeyframe: MockInstance<ElementRegistry["addKeyframe"]> = vi.spyOn(
				ElementRegistry.prototype,
				"addKeyframe"
			);

			playable.element(first).at(2, { opacity: 0 }).element(second, { opacity: 1 }).at(5, { opacity: 0 });

			expect(addKeyframe.mock.calls.map(([elements]) => elements)).toEqual([[first], [second], [second]]);

			expect(addKeyframe.mock.calls.map(([, keyframe]) => keyframe.time)).toEqual([2000, 2000, 5000]);
		});

		it("changes the selection without registering visual declarations", (): void => {
			const playable: Playable = new Playable();

			const first: Element = createFakeElement();
			const second: Element = createFakeElement();

			const addKeyframe: MockInstance<ElementRegistry["addKeyframe"]> = vi.spyOn(
				ElementRegistry.prototype,
				"addKeyframe"
			);

			const point: ElementTimelinePoint = playable.at(2).element(first);

			const selected: ElementTimelinePoint = point.element(second);

			expect(addKeyframe).not.toHaveBeenCalled();
			expect(getTimeline(playable).size).toBe(1);

			selected.at(5, { opacity: 0 });

			expect(addKeyframe).toHaveBeenCalledTimes(1);

			expect(addKeyframe.mock.calls.map(([elements]) => elements)).toEqual([[second]]);
		});

		it("preserves previously created element references", (): void => {
			const playable: Playable = new Playable();

			const first: Element = createFakeElement();
			const second: Element = createFakeElement();

			const addKeyframe: MockInstance<ElementRegistry["addKeyframe"]> = vi.spyOn(
				ElementRegistry.prototype,
				"addKeyframe"
			);

			const firstPoint: ElementTimelinePoint = playable.element(first).at(2);

			const secondPoint: ElementTimelinePoint = firstPoint.element(second);

			firstPoint.at(4, { opacity: 0 });
			secondPoint.at(5, { opacity: 1 });

			expect(secondPoint).not.toBe(firstPoint);

			expect(addKeyframe.mock.calls.map(([elements]) => elements)).toEqual([[first], [second]]);
		});

		it("preserves the interpolation defaults of each selection", (): void => {
			const playable: Playable = new Playable();

			const addKeyframe: MockInstance<ElementRegistry["addKeyframe"]> = vi.spyOn(
				ElementRegistry.prototype,
				"addKeyframe"
			);

			playable
				.element(createFakeElement(), { easing: "ease-in" })
				.at(2, { opacity: 0 })
				.at(4, { opacity: 1 }, { easing: "step-end" })
				.at(5, { opacity: 0 })
				.element(createFakeElement(), { opacity: 1 }, { easing: "ease-out" })
				.at(8, { opacity: 0 });

			expect(addKeyframe.mock.calls.map(([, keyframe]) => keyframe.easing)).toEqual([
				"ease-in",
				"step-end",
				"ease-in",
				"ease-out",
				"ease-out"
			]);
		});
	});

	describe("timeline actions", (): void => {
		it("preserves the selection when registering timeline actions", (): void => {
			const playable: Playable = new Playable();
			const child: Playable = new Playable();

			child.at(3);
			playable.addChild(child);

			const point: ElementTimelinePoint = playable.element(createFakeElement()).at(2);

			const result: ElementTimelinePoint = point.call((): void => {}).play(child);

			expect(result).toBe(point);

			result.at(8, { opacity: 0 });

			expect(playable.duration).toBe(8);
		});
	});

	describe("atEnd", (): void => {
		it("preserves the element selection when referencing the timeline end", (): void => {
			const playable: Playable = new Playable();
			const element: Element = createFakeElement();

			const addKeyframe: MockInstance<ElementRegistry["addKeyframe"]> = vi.spyOn(
				ElementRegistry.prototype,
				"addKeyframe"
			);

			const point: ElementTimelinePoint = playable.element(element).at(2, { opacity: 0 });

			playable.at(5);

			const end: ElementTimelinePoint = point.atEnd();

			const callback: () => void = (): void => {};

			end.call(callback);
			end.at(8, { opacity: 1 });

			expect(end).not.toBe(point);

			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
				{ action: { type: TimelineActionType.Marker } },
				{ action: { callback } }
			]);

			expect(addKeyframe.mock.calls.map(([elements]) => elements)).toEqual([[element], [element]]);

			expect(addKeyframe.mock.calls.map(([, keyframe]) => keyframe.time)).toEqual([2000, 8000]);
		});
	});
});
