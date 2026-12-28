import { describe, expect, it } from "vitest";

import type { ElementAnimationEffect } from "@/interfaces/ElementAnimationEffect";
import type { ElementKeyframe } from "@/interfaces/ElementKeyframe";
import { normalizeCSSProperties } from "@/utils/cssNormalization";
import { compileStableTransformBlock } from "@/utils/transformKeyframes";

const createKeyframe = (time: number, properties: unknown, easing: string = "linear"): ElementKeyframe => ({
	time,
	properties: normalizeCSSProperties(properties),
	easing
});

describe("transformKeyframes", (): void => {
	describe("compileStableTransformBlock", (): void => {
		it("returns no effects for empty declarations", (): void => {
			const effects: readonly ElementAnimationEffect[] = compileStableTransformBlock([], 0);

			expect(effects).toEqual([]);
		});

		it("ignores ordinary CSS declarations", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { opacity: 0 }),
				createKeyframe(2000, { opacity: 1 })
			];

			const effects: readonly ElementAnimationEffect[] = compileStableTransformBlock(keyframes, 2000);

			expect(effects).toEqual([]);
		});

		it("compiles a single transformation component", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: { translateX: 0 } }),
				createKeyframe(4000, { transform: { translateX: 200 } })
			];

			const effects: readonly ElementAnimationEffect[] = compileStableTransformBlock(keyframes, 4000);

			expect(effects).toEqual([
				{
					keyframes: [
						{ offset: 0, transform: "translateX(0px)", easing: "linear" },
						{ offset: 1, transform: "translateX(200px)", easing: "linear" }
					],
					options: {
						delay: 0,
						duration: 4000,
						easing: "linear",
						fill: "both",
						composite: "replace"
					}
				}
			]);
		});

		it("compiles independent transformation component effects", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: { translateX: 0, rotate: 0 } }),
				createKeyframe(2000, { transform: { rotate: 90 } }, "ease-in"),
				createKeyframe(4000, { transform: { translateX: 200 } })
			];

			const effects: readonly ElementAnimationEffect[] = compileStableTransformBlock(keyframes, 4000);

			expect(effects).toHaveLength(2);
			expect(effects[0]?.keyframes).toEqual([
				{ offset: 0, transform: "translateX(0px)", easing: "linear" },
				{ offset: 1, transform: "translateX(200px)", easing: "linear" }
			]);
			expect(effects[1]?.keyframes).toEqual([
				{ offset: 0, transform: "rotate(0deg)", easing: "ease-in" },
				{ offset: 0.5, transform: "rotate(90deg)", easing: "linear" },
				{ offset: 1, transform: "rotate(90deg)", easing: "linear" }
			]);
			expect(effects[0]?.options.composite).toBe("replace");
			expect(effects[1]?.options.composite).toBe("add");
		});

		it("preserves the initial transformation component order", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: { rotate: 0, translateX: 100 } }),
				createKeyframe(2000, { transform: { translateX: 200 } })
			];

			const effects: readonly ElementAnimationEffect[] = compileStableTransformBlock(keyframes, 2000);

			expect(effects[0]?.keyframes[0]?.transform).toBe("rotate(0deg)");
			expect(effects[1]?.keyframes[0]?.transform).toBe("translateX(100px)");
			expect(effects[0]?.options.composite).toBe("replace");
			expect(effects[1]?.options.composite).toBe("add");
		});

		it("preserves the order of explicitly updated existing components", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: { translateX: 0, scale: 1, rotate: 0 } }),
				createKeyframe(2000, { transform: { translateX: 200, rotate: 90 } })
			];

			const effects: readonly ElementAnimationEffect[] = compileStableTransformBlock(keyframes, 2000);

			expect(effects.map((effect): string | number | null | undefined => effect.keyframes[0]?.transform)).toEqual(
				["translateX(0px)", "scale(1)", "rotate(0deg)"]
			);
		});

		it("appends newly declared transformation components", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: { translateX: 0, rotate: 0 } }),
				createKeyframe(2000, { transform: { scale: 2, rotate: 45 } }, "ease-in"),
				createKeyframe(4000, { transform: { translateX: 200 } })
			];

			const effects: readonly ElementAnimationEffect[] = compileStableTransformBlock(keyframes, 4000);

			expect(effects).toHaveLength(3);
			expect(effects[0]?.keyframes[0]?.transform).toBe("translateX(0px)");
			expect(effects[1]?.keyframes[0]?.transform).toBe("rotate(0deg)");
			expect(effects[2]?.keyframes).toEqual([
				{ offset: 0, transform: "none", easing: "ease-in" },
				{ offset: 0.5, transform: "scale(2)", easing: "linear" },
				{ offset: 1, transform: "scale(2)", easing: "linear" }
			]);
			expect(effects[2]?.options.composite).toBe("add");
		});

		it("uses the last component declaration at the same temporal position", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: { rotate: 0 } }),
				createKeyframe(2000, { transform: { rotate: 45 } }, "ease-in"),
				createKeyframe(2000, { transform: { rotate: 90 } }, "step-end")
			];

			const effects: readonly ElementAnimationEffect[] = compileStableTransformBlock(keyframes, 2000);

			expect(effects[0]?.keyframes).toEqual([
				{ offset: 0, transform: "rotate(0deg)", easing: "step-end" },
				{ offset: 1, transform: "rotate(90deg)", easing: "linear" }
			]);
		});

		it("supports initial transformations without playback duration", (): void => {
			const keyframes: ElementKeyframe[] = [createKeyframe(0, { transform: { scale: 2, rotate: 45 } })];

			const effects: readonly ElementAnimationEffect[] = compileStableTransformBlock(keyframes, 0);

			expect(effects).toHaveLength(2);
			expect(effects[0]?.keyframes).toEqual([{ offset: 1, transform: "scale(2)", easing: "linear" }]);
			expect(effects[1]?.keyframes).toEqual([{ offset: 1, transform: "rotate(45deg)", easing: "linear" }]);
			expect(effects[0]?.options.duration).toBe(0);
			expect(effects[1]?.options.duration).toBe(0);
		});

		it("preserves textual transformation component values", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: { translateX: "50%", rotate: "0.5turn" } })
			];

			const effects: readonly ElementAnimationEffect[] = compileStableTransformBlock(keyframes, 0);

			expect(effects[0]?.keyframes[0]?.transform).toBe("translateX(50%)");
			expect(effects[1]?.keyframes[0]?.transform).toBe("rotate(0.5turn)");
		});

		it("rejects textual transformations within stable blocks", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: { rotate: 0 } }),
				createKeyframe(2000, { transform: "scale(2)" })
			];

			expect(() => compileStableTransformBlock(keyframes, 2000)).toThrow(TypeError);
		});

		it("rejects blocks without an explicit initial transformation", (): void => {
			const keyframes: ElementKeyframe[] = [createKeyframe(2000, { transform: { rotate: 90 } })];

			expect(() => compileStableTransformBlock(keyframes, 2000)).toThrow(RangeError);
		});

		it("rejects explicit reordering within stable blocks", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: { translateX: 100, rotate: 45 } }),
				createKeyframe(2000, { transform: { rotate: 45, translateX: 200 } })
			];

			expect(() => compileStableTransformBlock(keyframes, 2000)).toThrow(RangeError);
		});
	});
});
