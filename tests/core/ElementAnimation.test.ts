import { describe, expect, it } from "vitest";

import { ElementAnimation } from "@/core/ElementAnimation";
import type { ElementKeyframe } from "@/interfaces/ElementKeyframe";
import type { NormalizedCSSValue } from "@/types/NormalizedCSSValue";
import { normalizeCSSProperties } from "@/utils/cssNormalization";

const createAnimation = (): ElementAnimation => {
	const element: Element = new EventTarget() as unknown as Element;

	return new ElementAnimation(element);
};

describe("ElementAnimation", (): void => {
	describe("constructor", (): void => {
		it("starts without keyframes and with zero duration", (): void => {
			const animation: ElementAnimation = createAnimation();

			expect(animation.duration).toBe(0);
			expect(animation.keyframes).toEqual([]);
		});
	});

	describe("addKeyframe", (): void => {
		it("registers normalized CSS declarations", (): void => {
			const animation: ElementAnimation = createAnimation();
			const properties: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties({
				opacity: 0.5,
				left: 100
			});

			animation.addKeyframe(1000, properties);

			expect(animation.keyframes).toEqual([
				{
					time: 1000,
					properties,
					easing: "linear"
				}
			]);
			expect(animation.duration).toBe(1000);
		});

		it("supports explicit easing", (): void => {
			const animation: ElementAnimation = createAnimation();
			const properties: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties({ opacity: 1 });

			animation.addKeyframe(1000, properties, "ease-in");

			expect(animation.keyframes[0]?.easing).toBe("ease-in");
		});

		it("supports declarations at the initial position", (): void => {
			const animation: ElementAnimation = createAnimation();

			animation.addKeyframe(0, normalizeCSSProperties({ opacity: 0 }));

			expect(animation.keyframes).toHaveLength(1);
			expect(animation.keyframes[0]?.time).toBe(0);
			expect(animation.duration).toBe(0);
		});

		it("derives its duration from the greatest registered position", (): void => {
			const animation: ElementAnimation = createAnimation();

			animation.addKeyframe(5000, normalizeCSSProperties({ opacity: 1 }));
			animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 0.5 }));
			animation.addKeyframe(7000, normalizeCSSProperties({ opacity: 0 }));

			expect(animation.duration).toBe(7000);
		});

		it("preserves declarations registered at the same position", (): void => {
			const animation: ElementAnimation = createAnimation();
			const first: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties({ opacity: 1 });
			const second: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties({ left: 200 });

			animation.addKeyframe(2000, first, "ease-in");
			animation.addKeyframe(2000, second, "ease-out");

			expect(animation.keyframes).toEqual([
				{
					time: 2000,
					properties: first,
					easing: "ease-in"
				},
				{
					time: 2000,
					properties: second,
					easing: "ease-out"
				}
			]);
		});

		it("preserves independent structured transformation declarations", (): void => {
			const animation: ElementAnimation = createAnimation();
			const first: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties({
				transform: { rotate: 90 }
			});
			const second: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties({
				transform: { translateX: 200 }
			});

			animation.addKeyframe(2000, first);
			animation.addKeyframe(2000, second);

			expect(animation.keyframes).toHaveLength(2);
			expect(animation.keyframes[0]?.properties).toBe(first);
			expect(animation.keyframes[1]?.properties).toBe(second);
		});

		it("ignores empty declarations", (): void => {
			const animation: ElementAnimation = createAnimation();

			animation.addKeyframe(5000, normalizeCSSProperties({}));

			expect(animation.keyframes).toEqual([]);
			expect(animation.duration).toBe(0);
		});

		it("rejects negative temporal positions", (): void => {
			const animation: ElementAnimation = createAnimation();

			expect(() => animation.addKeyframe(-1, normalizeCSSProperties({ opacity: 1 }))).toThrow(RangeError);
		});

		it("rejects non-finite temporal positions", (): void => {
			const animation: ElementAnimation = createAnimation();

			expect(() => animation.addKeyframe(NaN, normalizeCSSProperties({ opacity: 1 }))).toThrow(RangeError);
			expect(() => animation.addKeyframe(Infinity, normalizeCSSProperties({ opacity: 1 }))).toThrow(RangeError);
		});
	});

	describe("keyframes", (): void => {
		it("returns declarations in chronological order", (): void => {
			const animation: ElementAnimation = createAnimation();

			animation.addKeyframe(4000, normalizeCSSProperties({ opacity: 1 }));
			animation.addKeyframe(0, normalizeCSSProperties({ opacity: 0 }));
			animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 0.5 }));

			const times: number[] = animation.keyframes.map((keyframe): number => keyframe.time);

			expect(times).toEqual([0, 2000, 4000]);
		});

		it("returns an independent snapshot of keyframe declarations", (): void => {
			const animation: ElementAnimation = createAnimation();

			animation.addKeyframe(1000, normalizeCSSProperties({ opacity: 1 }));

			const snapshot: readonly ElementKeyframe[] = animation.keyframes;

			animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 0 }));

			expect(snapshot).toHaveLength(1);
			expect(animation.keyframes).toHaveLength(2);
		});
	});

	describe("clearAt", (): void => {
		it("removes all declarations at a temporal position", (): void => {
			const animation: ElementAnimation = createAnimation();

			animation.addKeyframe(1000, normalizeCSSProperties({ opacity: 1 }));
			animation.addKeyframe(1000, normalizeCSSProperties({ left: 200 }));
			animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 0 }));

			const removed: boolean = animation.clearAt(1000);

			expect(removed).toBe(true);
			expect(animation.keyframes).toHaveLength(1);
			expect(animation.keyframes[0]?.time).toBe(2000);
			expect(animation.duration).toBe(2000);
		});

		it("recalculates duration after removing the greatest position", (): void => {
			const animation: ElementAnimation = createAnimation();

			animation.addKeyframe(3000, normalizeCSSProperties({ opacity: 1 }));
			animation.addKeyframe(1000, normalizeCSSProperties({ opacity: 0 }));

			animation.clearAt(3000);

			expect(animation.duration).toBe(1000);
		});

		it("resets duration after removing the last temporal position", (): void => {
			const animation: ElementAnimation = createAnimation();

			animation.addKeyframe(3000, normalizeCSSProperties({ opacity: 1 }));

			animation.clearAt(3000);

			expect(animation.duration).toBe(0);
			expect(animation.keyframes).toEqual([]);
		});

		it("ignores unregistered temporal positions", (): void => {
			const animation: ElementAnimation = createAnimation();

			animation.addKeyframe(1000, normalizeCSSProperties({ opacity: 1 }));

			const removed: boolean = animation.clearAt(2000);

			expect(removed).toBe(false);
			expect(animation.duration).toBe(1000);
		});

		it("rejects invalid temporal positions", (): void => {
			const animation: ElementAnimation = createAnimation();

			expect(() => animation.clearAt(-1)).toThrow(RangeError);
			expect(() => animation.clearAt(NaN)).toThrow(RangeError);
		});
	});

	describe("clear", (): void => {
		it("removes all declarations and resets duration", (): void => {
			const animation: ElementAnimation = createAnimation();

			animation.addKeyframe(1000, normalizeCSSProperties({ opacity: 1 }));
			animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 0 }));

			animation.clear();

			expect(animation.keyframes).toEqual([]);
			expect(animation.duration).toBe(0);
		});

		it("supports registering new declarations after clearing", (): void => {
			const animation: ElementAnimation = createAnimation();

			animation.addKeyframe(5000, normalizeCSSProperties({ opacity: 1 }));
			animation.clear();
			animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 0.5 }));

			expect(animation.duration).toBe(2000);
			expect(animation.keyframes).toHaveLength(1);
		});
	});
});
