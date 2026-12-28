import { describe, expect, it } from "vitest";

import type { ElementAnimationEffect } from "@/interfaces/ElementAnimationEffect";
import type { ElementKeyframe } from "@/interfaces/ElementKeyframe";
import { normalizeCSSProperties } from "@/utils/cssNormalization";
import { compileStableTransformBlock, compileTransformKeyframes } from "@/utils/transformKeyframes";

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

		it("supports a component without an explicit initial transformation", (): void => {
			const keyframes: ElementKeyframe[] = [createKeyframe(2000, { transform: { rotate: 90 } })];

			const effects: readonly ElementAnimationEffect[] = compileStableTransformBlock(keyframes, 2000);

			expect(effects).toEqual([
				{
					keyframes: [{ offset: 1, transform: "rotate(90deg)", easing: "linear" }],
					options: {
						delay: 0,
						duration: 2000,
						easing: "linear",
						fill: "both",
						composite: "replace"
					}
				}
			]);
		});

		it("rejects explicit reordering within stable blocks", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: { translateX: 100, rotate: 45 } }),
				createKeyframe(2000, { transform: { rotate: 45, translateX: 200 } })
			];

			expect(() => compileStableTransformBlock(keyframes, 2000)).toThrow(RangeError);
		});
	});

	describe("compileTransformKeyframes", (): void => {
		it("returns no effects without transformation declarations", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { opacity: 0 }),
				createKeyframe(2000, { opacity: 1 })
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 2000);

			expect(effects).toEqual([]);
		});

		it("compiles consecutive textual transformations into one effect", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: "none" }),
				createKeyframe(2000, { transform: "rotate(90deg)" }, "ease-in"),
				createKeyframe(4000, { transform: "scale(2)" })
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 4000);

			expect(effects).toEqual([
				{
					keyframes: [
						{ offset: 0, transform: "none", easing: "ease-in" },
						{ offset: 0.5, transform: "rotate(90deg)", easing: "linear" },
						{ offset: 1, transform: "scale(2)", easing: "linear" }
					],
					options: {
						delay: 0,
						duration: 4000,
						easing: "linear",
						fill: "both"
					}
				}
			]);
		});

		it("supports an implicit initial textual transformation", (): void => {
			const keyframes: ElementKeyframe[] = [createKeyframe(2000, { transform: "rotate(90deg)" }, "step-end")];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 2000);

			expect(effects).toEqual([
				{
					keyframes: [{ offset: 1, transform: "rotate(90deg)" }],
					options: {
						delay: 0,
						duration: 2000,
						easing: "step-end",
						fill: "both"
					}
				}
			]);
		});

		it("uses the last textual transformation at the same position", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: "none" }),
				createKeyframe(2000, { transform: "scale(2)" }),
				createKeyframe(2000, { transform: "rotate(90deg)" }, "step-end")
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 2000);

			expect(effects[0]?.keyframes).toEqual([
				{ offset: 0, transform: "none", easing: "step-end" },
				{ offset: 1, transform: "rotate(90deg)", easing: "linear" }
			]);
		});

		it("compiles independent structured transformations from the initial position", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: { translateX: 0 } }),
				createKeyframe(0, { transform: { rotate: 0 } }),
				createKeyframe(2000, { transform: { rotate: 90 } }),
				createKeyframe(4000, { transform: { translateX: 200 } })
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 4000);

			expect(effects).toHaveLength(2);
			expect(effects[0]?.keyframes[0]?.transform).toBe("translateX(0px)");
			expect(effects[1]?.keyframes[0]?.transform).toBe("rotate(0deg)");
			expect(effects[0]?.options.composite).toBe("replace");
			expect(effects[1]?.options.composite).toBe("add");
		});

		it("interpolates structured components from the underlying transformation", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(2000, { transform: { translateX: 100 } }),
				createKeyframe(4000, { transform: { translateX: 200 } })
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 4000);

			expect(effects).toEqual([
				{
					keyframes: [
						{ offset: 0.5, transform: "translateX(100px)", easing: "linear" },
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

		it("connects structured and textual transformation blocks", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: { translateX: 0, rotate: 0 } }),
				createKeyframe(2000, { transform: { translateX: 100, rotate: 45 } }),
				createKeyframe(4000, { transform: "scale(2)" }),
				createKeyframe(6000, { transform: { translateX: 200 } }),
				createKeyframe(8000, { transform: { translateX: 400, rotate: 90 } })
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 8000);

			expect(effects).toHaveLength(5);

			expect(effects[0]?.options.duration).toBe(2000);
			expect(effects[1]?.options.duration).toBe(2000);

			expect(effects[2]?.keyframes).toEqual([
				{
					offset: 0,
					transform: "translateX(100px) rotate(45deg)",
					easing: "linear"
				},
				{
					offset: 0.5,
					transform: "scale(2)",
					easing: "linear"
				},
				{
					offset: 1,
					transform: "translateX(200px)",
					easing: "linear"
				}
			]);

			expect(effects[2]?.options).toEqual({
				delay: 2000,
				duration: 4000,
				easing: "linear",
				fill: "forwards"
			});

			expect(effects[3]?.options.delay).toBe(6000);
			expect(effects[3]?.options.duration).toBe(2000);
			expect(effects[3]?.options.composite).toBe("replace");

			expect(effects[4]?.options.delay).toBe(6000);
			expect(effects[4]?.options.duration).toBe(2000);
			expect(effects[4]?.options.composite).toBe("add");
		});

		it("resets structured components after a textual declaration at the same position", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: { translateX: 100, scale: 2 } }),
				createKeyframe(2000, { transform: { rotate: 45 } }),
				createKeyframe(2000, { transform: "scale(3)" }),
				createKeyframe(2000, { transform: { translateX: 200 } }),
				createKeyframe(4000, { transform: { translateX: 400 } })
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 4000);

			expect(effects).toHaveLength(4);

			expect(effects[2]?.keyframes).toEqual([
				{
					offset: 0,
					transform: "translateX(100px) scale(2)",
					easing: "linear"
				},
				{
					offset: 1,
					transform: "translateX(200px)",
					easing: "linear"
				}
			]);

			expect(effects[3]?.keyframes).toEqual([
				{ offset: 0, transform: "translateX(200px)", easing: "linear" },
				{ offset: 1, transform: "translateX(400px)", easing: "linear" }
			]);
		});

		it("discards structured declarations replaced by a textual value at the same position", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, { transform: { translateX: 100 } }),
				createKeyframe(0, { transform: "scale(2)" })
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 0);

			expect(effects).toHaveLength(1);
			expect(effects[0]?.keyframes).toEqual([{ offset: 1, transform: "scale(2)", easing: "linear" }]);
		});

		it("interpolates independent components without explicit initial declarations", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(2000, { transform: { translateX: 100 } }),
				createKeyframe(4000, { transform: { rotate: 90 } })
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 4000);

			expect(effects).toHaveLength(2);

			expect(effects[0]?.keyframes).toEqual([
				{ offset: 0.5, transform: "translateX(100px)", easing: "linear" },
				{ offset: 1, transform: "translateX(100px)", easing: "linear" }
			]);

			expect(effects[1]?.keyframes).toEqual([
				{ offset: 0, transform: "none", easing: "linear" },
				{ offset: 1, transform: "rotate(90deg)", easing: "linear" }
			]);

			expect(effects[0]?.options.delay).toBe(0);
			expect(effects[1]?.options.delay).toBe(0);
			expect(effects[0]?.options.composite).toBe("replace");
			expect(effects[1]?.options.composite).toBe("add");
		});

		it("preserves independent easing from implicit initial transformations", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(2000, { transform: { translateX: 100 } }, "step-end"),
				createKeyframe(4000, { transform: { translateX: 200 } }),
				createKeyframe(4000, { transform: { rotate: 90 } }, "ease-in")
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 4000);

			expect(effects).toHaveLength(3);

			expect(effects[0]?.keyframes).toEqual([{ offset: 1, transform: "translateX(100px)" }]);

			expect(effects[0]?.options).toEqual({
				delay: 0,
				duration: 2000,
				easing: "step-end",
				fill: "both",
				composite: "replace"
			});

			expect(effects[1]?.keyframes).toEqual([
				{ offset: 0, transform: "translateX(100px)", easing: "linear" },
				{ offset: 1, transform: "translateX(200px)", easing: "linear" }
			]);

			expect(effects[1]?.options.delay).toBe(2000);
			expect(effects[1]?.options.composite).toBe("replace");

			expect(effects[2]?.keyframes).toEqual([
				{ offset: 0, transform: "none", easing: "ease-in" },
				{ offset: 1, transform: "rotate(90deg)", easing: "linear" }
			]);

			expect(effects[2]?.options.delay).toBe(0);
			expect(effects[2]?.options.composite).toBe("add");
		});

		it("reorders explicitly declared components while preserving omitted positions", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, {
					transform: { translateX: 100, scale: 2, rotate: 45 }
				}),
				createKeyframe(4000, {
					transform: { rotate: 90, translateX: 200 }
				})
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 4000);

			expect(effects).toHaveLength(7);

			expect(effects[3]?.keyframes).toEqual([
				{
					offset: 0,
					transform: "translateX(100px) scale(2) rotate(45deg)",
					easing: "linear"
				},
				{
					offset: 1,
					transform: "rotate(90deg) scale(2) translateX(200px)",
					easing: "linear"
				}
			]);

			expect(effects[3]?.options.duration).toBe(4000);
			expect(effects[4]?.keyframes[0]?.transform).toBe("rotate(90deg)");
			expect(effects[5]?.keyframes[0]?.transform).toBe("scale(2)");
			expect(effects[6]?.keyframes[0]?.transform).toBe("translateX(200px)");
			expect(effects[4]?.options.delay).toBe(4000);
			expect(effects[4]?.options.composite).toBe("replace");
		});

		it("appends new components after reordering existing components", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, {
					transform: { translateX: 100, scale: 2, rotate: 45 }
				}),
				createKeyframe(2000, {
					transform: { rotate: 90, translateX: 200, skewX: 10 }
				})
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 2000);

			expect(effects).toHaveLength(8);
			expect(effects[3]?.keyframes[1]?.transform).toBe("rotate(90deg) scale(2) translateX(200px) skewX(10deg)");
		});

		it("resolves the final component order at the initial position", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, {
					transform: { translateX: 100, rotate: 45 }
				}),
				createKeyframe(0, {
					transform: { rotate: 90, translateX: 200 }
				})
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 0);

			expect(effects).toHaveLength(2);
			expect(effects[0]?.keyframes[0]?.transform).toBe("rotate(90deg)");
			expect(effects[1]?.keyframes[0]?.transform).toBe("translateX(200px)");
			expect(effects[0]?.options.composite).toBe("replace");
			expect(effects[1]?.options.composite).toBe("add");
		});

		it("continues independent component interpolation after reordering", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, {
					transform: { translateX: 0, scale: 1, rotate: 0 }
				}),
				createKeyframe(2000, {
					transform: { translateX: 100, rotate: 45 }
				}),
				createKeyframe(
					4000,
					{
						transform: { rotate: 90, translateX: 200 }
					},
					"ease-in"
				),
				createKeyframe(6000, {
					transform: { scale: 2 }
				})
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 6000);

			expect(effects).toHaveLength(7);

			expect(effects[3]?.keyframes).toEqual([
				{
					offset: 0,
					transform: "translateX(100px) scale(1) rotate(45deg)",
					easing: "ease-in"
				},
				{
					offset: 1,
					transform: "rotate(90deg) scale(1) translateX(200px)",
					easing: "linear"
				}
			]);

			expect(effects[3]?.options.delay).toBe(2000);
			expect(effects[3]?.options.duration).toBe(2000);

			expect(effects[5]?.keyframes).toEqual([
				{ offset: 0, transform: "scale(1)", easing: "linear" },
				{ offset: 1, transform: "scale(2)", easing: "linear" }
			]);

			expect(effects[5]?.options.delay).toBe(4000);
			expect(effects[5]?.options.duration).toBe(2000);
			expect(effects[5]?.options.composite).toBe("add");
		});

		it("avoids unnecessary reordering when the original order is restored at the same position", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, {
					transform: { translateX: 0, rotate: 0 }
				}),
				createKeyframe(2000, {
					transform: { rotate: 45, translateX: 100 }
				}),
				createKeyframe(2000, {
					transform: { translateX: 200, rotate: 90 }
				})
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 2000);

			expect(effects).toHaveLength(2);
			expect(effects[0]?.keyframes[1]?.transform).toBe("translateX(200px)");
			expect(effects[1]?.keyframes[1]?.transform).toBe("rotate(90deg)");
		});

		it("preserves the last easing declared for each component at the same position", (): void => {
			const keyframes: ElementKeyframe[] = [
				createKeyframe(0, {
					transform: { translateX: 0, rotate: 0 }
				}),
				createKeyframe(
					2000,
					{
						transform: { rotate: 45 }
					},
					"ease-in"
				),
				createKeyframe(
					2000,
					{
						transform: { translateX: 100 }
					},
					"step-end"
				),
				createKeyframe(
					2000,
					{
						transform: { rotate: 90 }
					},
					"ease-out"
				)
			];

			const effects: readonly ElementAnimationEffect[] = compileTransformKeyframes(keyframes, 2000);

			expect(effects).toHaveLength(2);
			expect(effects[0]?.keyframes).toEqual([
				{ offset: 0, transform: "translateX(0px)", easing: "step-end" },
				{ offset: 1, transform: "translateX(100px)", easing: "linear" }
			]);
			expect(effects[1]?.keyframes).toEqual([
				{ offset: 0, transform: "rotate(0deg)", easing: "ease-out" },
				{ offset: 1, transform: "rotate(90deg)", easing: "linear" }
			]);
		});
	});
});
