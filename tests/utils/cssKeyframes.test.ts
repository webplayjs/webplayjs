import { describe, expect, it } from "vitest";

import type { ElementAnimationEffect } from "@/interfaces/ElementAnimationEffect";
import type { ElementKeyframe } from "@/interfaces/ElementKeyframe";
import { compileCSSKeyframes } from "@/utils/cssKeyframes";
import { normalizeCSSProperties } from "@/utils/cssNormalization";

const createKeyframe = (time: number, properties: unknown, easing: string = "linear"): ElementKeyframe => ({
	time,
	properties: normalizeCSSProperties(properties),
	easing
});

describe("cssKeyframes", (): void => {
	describe("compileCSSKeyframes", (): void => {
		it("returns no effects for empty declarations", (): void => {
			const effects: readonly ElementAnimationEffect[] = compileCSSKeyframes([], 0);

			expect(effects).toEqual([]);
		});

		it("compiles a single property into a native animation effect", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { opacity: 0 }),
				createKeyframe(2000, { opacity: 1 }, "ease-in")
			];

			const effects: readonly ElementAnimationEffect[] = compileCSSKeyframes(keyframes, 2000);

			expect(effects).toEqual([
				{
					keyframes: [
						{ offset: 0, opacity: "0", easing: "ease-in" },
						{ offset: 1, opacity: "1", easing: "linear" }
					],
					options: {
						delay: 0,
						duration: 2000,
						easing: "linear",
						fill: "both"
					}
				}
			]);
		});

		it("groups compatible property keyframes", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { left: 0, opacity: 0 }),
				createKeyframe(2000, { left: 200, opacity: 1 })
			];

			const effects: readonly ElementAnimationEffect[] = compileCSSKeyframes(keyframes, 2000);

			expect(effects).toHaveLength(1);
			expect(effects[0]?.keyframes).toEqual([
				{ offset: 0, left: "0px", opacity: "0", easing: "linear" },
				{ offset: 1, left: "200px", opacity: "1", easing: "linear" }
			]);
		});

		it("preserves independent property easing functions", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { left: 0, opacity: 0 }),
				createKeyframe(2000, { opacity: 1 }, "step-end"),
				createKeyframe(4000, { left: 400 })
			];

			const effects: readonly ElementAnimationEffect[] = compileCSSKeyframes(keyframes, 4000);

			expect(effects).toHaveLength(1);
			expect(effects[0]?.keyframes).toEqual([
				{ offset: 0, left: "0px", easing: "linear" },
				{ offset: 0, opacity: "0", easing: "step-end" },
				{ offset: 0.5, opacity: "1", easing: "linear" },
				{ offset: 1, left: "400px", opacity: "1", easing: "linear" }
			]);
		});

		it("uses the last declaration of a property at the same position", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { opacity: 0 }),
				createKeyframe(2000, { opacity: 0.5 }, "ease-in"),
				createKeyframe(2000, { opacity: 1 }, "step-end")
			];

			const effects: readonly ElementAnimationEffect[] = compileCSSKeyframes(keyframes, 2000);

			expect(effects[0]?.keyframes).toEqual([
				{ offset: 0, opacity: "0", easing: "step-end" },
				{ offset: 1, opacity: "1", easing: "linear" }
			]);
		});

		it("preserves final property values until the animation ends", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { opacity: 0 }),
				createKeyframe(2000, { opacity: 1 })
			];

			const effects: readonly ElementAnimationEffect[] = compileCSSKeyframes(keyframes, 4000);

			expect(effects[0]?.keyframes).toEqual([
				{ offset: 0, opacity: "0", easing: "linear" },
				{ offset: 0.5, opacity: "1", easing: "linear" },
				{ offset: 1, opacity: "1", easing: "linear" }
			]);
		});

		it("supports implicit initial property values with linear easing", (): void => {
			const keyframes: ElementKeyframe[] = [createKeyframe(2000, { width: 500 })];

			const effects: readonly ElementAnimationEffect[] = compileCSSKeyframes(keyframes, 2000);

			expect(effects).toEqual([
				{
					keyframes: [{ offset: 1, width: "500px", easing: "linear" }],
					options: {
						delay: 0,
						duration: 2000,
						easing: "linear",
						fill: "both"
					}
				}
			]);
		});

		it("compiles an implicit initial value with non-linear easing separately", (): void => {
			const keyframes: ElementKeyframe[] = [createKeyframe(2000, { opacity: 0 }, "step-end")];

			const effects: readonly ElementAnimationEffect[] = compileCSSKeyframes(keyframes, 4000);

			expect(effects).toEqual([
				{
					keyframes: [{ offset: 1, opacity: "0" }],
					options: {
						delay: 0,
						duration: 2000,
						easing: "step-end",
						fill: "both"
					}
				}
			]);
		});

		it("groups compatible implicit initial effects", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(2000, { opacity: 0 }, "step-end"),
				createKeyframe(2000, { left: 100 }, "step-end"),
				createKeyframe(2000, { width: 500 }, "ease-in"),
				createKeyframe(3000, { height: 200 }, "ease-in")
			];

			const effects: readonly ElementAnimationEffect[] = compileCSSKeyframes(keyframes, 3000);

			expect(effects).toHaveLength(3);
			expect(effects[0]?.keyframes).toEqual([{ offset: 1, opacity: "0", left: "100px" }]);
			expect(effects[0]?.options.easing).toBe("step-end");
			expect(effects[1]?.keyframes).toEqual([{ offset: 1, width: "500px" }]);
			expect(effects[1]?.options.easing).toBe("ease-in");
			expect(effects[2]?.keyframes).toEqual([{ offset: 1, height: "200px" }]);
			expect(effects[2]?.options.duration).toBe(3000);
		});

		it("continues interpolation after a non-linear initial effect", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(2000, { opacity: 0 }, "step-end"),
				createKeyframe(4000, { opacity: 1 }, "ease-out")
			];

			const effects: readonly ElementAnimationEffect[] = compileCSSKeyframes(keyframes, 4000);

			expect(effects).toEqual([
				{
					keyframes: [{ offset: 1, opacity: "0" }],
					options: {
						delay: 0,
						duration: 2000,
						easing: "step-end",
						fill: "both"
					}
				},
				{
					keyframes: [
						{ offset: 0, opacity: "0", easing: "ease-out" },
						{ offset: 1, opacity: "1", easing: "linear" }
					],
					options: {
						delay: 2000,
						duration: 2000,
						easing: "linear",
						fill: "forwards"
					}
				}
			]);
		});

		it("groups properties sharing a delayed effect start", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(2000, { opacity: 0, width: 500 }, "step-end"),
				createKeyframe(4000, { opacity: 1 }, "ease-in"),
				createKeyframe(4000, { width: 100 })
			];

			const effects: readonly ElementAnimationEffect[] = compileCSSKeyframes(keyframes, 4000);

			expect(effects).toHaveLength(2);
			expect(effects[1]?.keyframes).toEqual([
				{ offset: 0, opacity: "0", easing: "ease-in" },
				{ offset: 0, width: "500px", easing: "linear" },
				{ offset: 1, opacity: "1", width: "100px", easing: "linear" }
			]);
		});

		it("supports zero-duration animations", (): void => {
			const keyframes: ElementKeyframe[] = [createKeyframe(0, { opacity: 0 })];

			const effects: readonly ElementAnimationEffect[] = compileCSSKeyframes(keyframes, 0);

			expect(effects).toEqual([
				{
					keyframes: [{ offset: 1, opacity: "0", easing: "linear" }],
					options: {
						delay: 0,
						duration: 0,
						easing: "linear",
						fill: "both"
					}
				}
			]);
		});

		it("excludes structured and textual transformations", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: "none" }),
				createKeyframe(2000, { transform: { rotate: 90 } })
			];

			const effects: readonly ElementAnimationEffect[] = compileCSSKeyframes(keyframes, 2000);

			expect(effects).toEqual([]);
		});

		it("normalizes the CSS offset property for native keyframes", (): void => {
			const keyframes: ElementKeyframe[] = [createKeyframe(1000, { offset: "none" })];

			const effects: readonly ElementAnimationEffect[] = compileCSSKeyframes(keyframes, 1000);

			expect(effects[0]?.keyframes).toEqual([{ offset: 1, cssOffset: "none", easing: "linear" }]);
		});

		it("ignores declarations conflicting with native keyframe metadata", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(1000, {
					easing: "unsupported",
					composite: "unsupported",
					computedOffset: "unsupported",
					opacity: 1
				})
			];

			const effects: readonly ElementAnimationEffect[] = compileCSSKeyframes(keyframes, 1000);

			expect(effects[0]?.keyframes).toEqual([{ offset: 1, opacity: "1", easing: "linear" }]);
		});
	});
});
