import { describe, expect, it, type Mock, type MockInstance, vi } from "vitest";

import { ElementAnimation } from "@/core/ElementAnimation";
import type { ElementKeyframe } from "@/interfaces/ElementKeyframe";
import type { NormalizedCSSValue } from "@/types/NormalizedCSSValue";
import { normalizeCSSProperties } from "@/utils/cssNormalization";

import { createFakeAnimation, createFakeElement } from "../helpers/createFakeElement";

const createAnimation = (): ElementAnimation => {
	const element: Element = new EventTarget() as unknown as Element;

	return new ElementAnimation(element);
};

interface NativeAnimationDouble {
	currentTime: number | null;
	startTime: number | null;
	playbackRate: number;
	effect: {
		updateTiming: Mock<AnimationEffect["updateTiming"]>;
	};
	persist: Mock<() => void>;
	play: Mock<() => void>;
	pause: Mock<() => void>;
	cancel: Mock<() => void>;
}

interface NativeAnimationTestContext {
	readonly animation: ElementAnimation;
	readonly nativeAnimations: NativeAnimationDouble[];
	readonly animate: Mock<(keyframes: Keyframe[], options: KeyframeAnimationOptions) => NativeAnimationDouble>;
}

const createNativeAnimation = (): NativeAnimationDouble => ({
	currentTime: null,
	startTime: null,
	playbackRate: 1,
	effect: {
		updateTiming: vi.fn()
	},
	persist: vi.fn(),
	play: vi.fn(),
	pause: vi.fn(),
	cancel: vi.fn()
});

const createNativeContext = (): NativeAnimationTestContext => {
	const nativeAnimations: NativeAnimationDouble[] = [];

	const animate: Mock<(keyframes: Keyframe[], options: KeyframeAnimationOptions) => NativeAnimationDouble> = vi.fn(
		(): NativeAnimationDouble => {
			const animation: NativeAnimationDouble = createNativeAnimation();

			nativeAnimations.push(animation);

			return animation;
		}
	);

	const element: Element = Object.assign(new EventTarget(), { animate }) as unknown as Element;

	return {
		animation: new ElementAnimation(element),
		nativeAnimations,
		animate
	};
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

		it("releases native effects and removes their declarations", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			context.animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));
			context.animation.prepare();

			context.animation.clear();

			expect(context.nativeAnimations[0]?.cancel).toHaveBeenCalledOnce();
			expect(context.animation.duration).toBe(0);
			expect(context.animation.keyframes).toEqual([]);
			expect(context.animation.prepare()).toBe(false);
		});

		it("commits native effects at the requested position before releasing them", (): void => {
			const element: Element = createFakeElement();
			const nativeAnimation: Animation = createFakeAnimation();

			vi.spyOn(element, "animate").mockReturnValue(nativeAnimation);

			const operations: string[] = [];

			vi.spyOn(nativeAnimation, "commitStyles").mockImplementation((): void => {
				expect(nativeAnimation.currentTime).toBe(1000);

				operations.push("commit");
			});

			vi.spyOn(nativeAnimation, "cancel").mockImplementation((): void => {
				operations.push("cancel");
			});

			const animation: ElementAnimation = new ElementAnimation(element);

			animation.addKeyframe(2000, new Map([["opacity", "1"]]));
			animation.prepare();

			animation.clear(1000);

			expect(operations).toEqual(["commit", "cancel"]);
			expect(animation.duration).toBe(0);
			expect(animation.keyframes).toEqual([]);
		});

		it("commits the logical position after reverse playback", (): void => {
			const element: Element = createFakeElement();
			const nativeAnimation: Animation = createFakeAnimation();

			vi.spyOn(element, "animate").mockReturnValue(nativeAnimation);

			const commit: MockInstance<Animation["commitStyles"]> = vi
				.spyOn(nativeAnimation, "commitStyles")
				.mockImplementation((): void => {
					expect(nativeAnimation.currentTime).toBe(1250);
					expect(nativeAnimation.effect?.getTiming().direction).toBe("normal");
				});

			const animation: ElementAnimation = new ElementAnimation(element);

			animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));
			animation.playAt(1500, 3000, true);
			animation.clear(1250);

			expect(commit).toHaveBeenCalledOnce();
			expect(animation.duration).toBe(0);
		});

		it("releases native effects when committing their styles fails", (): void => {
			const element: Element = createFakeElement();
			const nativeAnimation: Animation = createFakeAnimation();

			vi.spyOn(element, "animate").mockReturnValue(nativeAnimation);

			const error: Error = new Error("Unable to commit styles.");

			vi.spyOn(nativeAnimation, "commitStyles").mockImplementation((): void => {
				throw error;
			});

			const cancel: MockInstance<Animation["cancel"]> = vi.spyOn(nativeAnimation, "cancel");

			const warning: MockInstance<typeof console.warn> = vi
				.spyOn(console, "warn")
				.mockImplementation((): void => {});

			try {
				const animation: ElementAnimation = new ElementAnimation(element);

				animation.addKeyframe(2000, new Map([["opacity", "1"]]));
				animation.prepare();

				animation.clear(1000);

				expect(cancel).toHaveBeenCalledTimes(1);
				expect(warning).toHaveBeenCalledWith("Unable to preserve native animation styles.", error);
				expect(animation.duration).toBe(0);
				expect(animation.keyframes).toEqual([]);
			} finally {
				warning.mockRestore();
			}
		});

		it("rejects invalid preservation positions without removing declarations", (): void => {
			const element: Element = createFakeElement();
			const animation: ElementAnimation = new ElementAnimation(element);

			animation.addKeyframe(2000, new Map([["opacity", "1"]]));

			expect(() => animation.clear(-1)).toThrow(RangeError);
			expect(animation.duration).toBe(2000);
			expect(animation.keyframes).toHaveLength(1);
		});
	});

	describe("prepare", (): void => {
		it("does not create native animations without declarations", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			const prepared: boolean = context.animation.prepare();

			expect(prepared).toBe(false);
			expect(context.animate).not.toHaveBeenCalled();
		});

		it("defers native animation creation until preparation", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			context.animation.addKeyframe(0, normalizeCSSProperties({ opacity: 0 }));
			context.animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));

			expect(context.animate).not.toHaveBeenCalled();
		});

		it("creates native animation effects from compiled keyframes", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			context.animation.addKeyframe(0, normalizeCSSProperties({ opacity: 0 }));
			context.animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));

			const prepared: boolean = context.animation.prepare(500);

			expect(prepared).toBe(true);
			expect(context.animate).toHaveBeenCalledOnce();
			expect(context.animate).toHaveBeenCalledWith(
				[
					{ offset: 0, opacity: "0", easing: "linear" },
					{ offset: 1, opacity: "1", easing: "linear" }
				],
				{
					delay: 0,
					duration: 2000,
					easing: "linear",
					fill: "both"
				}
			);
			expect(context.nativeAnimations[0]?.currentTime).toBe(500);
			expect(context.nativeAnimations[0]?.persist).toHaveBeenCalledOnce();
			expect(context.nativeAnimations[0]?.pause).toHaveBeenCalledOnce();
		});

		it("prepares both ordinary CSS and transformation effects", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			context.animation.addKeyframe(
				0,
				normalizeCSSProperties({
					opacity: 0,
					transform: { translateX: 0, rotate: 0 }
				})
			);

			context.animation.addKeyframe(
				2000,
				normalizeCSSProperties({
					opacity: 1,
					transform: { translateX: 100, rotate: 90 }
				})
			);

			context.animation.prepare(750);

			expect(context.animate).toHaveBeenCalledTimes(3);

			for (const animation of context.nativeAnimations) {
				expect(animation.currentTime).toBe(750);
				expect(animation.persist).toHaveBeenCalledOnce();
				expect(animation.pause).toHaveBeenCalledOnce();
			}
		});

		it("supports zero-duration native animation effects", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			context.animation.addKeyframe(0, normalizeCSSProperties({ opacity: 0 }));

			context.animation.prepare();

			expect(context.animate).toHaveBeenCalledWith([{ offset: 1, opacity: "0", easing: "linear" }], {
				delay: 0,
				duration: 0,
				easing: "linear",
				fill: "both"
			});
			expect(context.nativeAnimations[0]?.currentTime).toBe(0);
		});

		it("reuses valid native animation effects", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			context.animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));
			context.animation.prepare(500);

			const prepared: boolean = context.animation.prepare(1000);

			expect(prepared).toBe(false);
			expect(context.animate).toHaveBeenCalledOnce();
			expect(context.nativeAnimations[0]?.currentTime).toBe(500);
			expect(context.nativeAnimations[0]?.cancel).not.toHaveBeenCalled();
		});

		it("rebuilds native effects after adding a keyframe", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			context.animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));
			context.animation.prepare();

			context.animation.addKeyframe(4000, normalizeCSSProperties({ opacity: 0 }));
			const prepared: boolean = context.animation.prepare(1000);

			expect(prepared).toBe(true);
			expect(context.animate).toHaveBeenCalledTimes(2);
			expect(context.nativeAnimations[0]?.cancel).toHaveBeenCalledOnce();
			expect(context.nativeAnimations[1]?.currentTime).toBe(1000);
		});

		it("rebuilds native effects after removing a keyframe", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			context.animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));
			context.animation.addKeyframe(4000, normalizeCSSProperties({ opacity: 0 }));
			context.animation.prepare();

			context.animation.clearAt(4000);
			const prepared: boolean = context.animation.prepare();

			expect(prepared).toBe(true);
			expect(context.animate).toHaveBeenCalledTimes(2);
			expect(context.nativeAnimations[0]?.cancel).toHaveBeenCalledOnce();
			expect(context.animation.duration).toBe(2000);
		});

		it("does not rebuild after ineffective declaration changes", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			context.animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));
			context.animation.prepare();

			context.animation.addKeyframe(4000, normalizeCSSProperties({}));
			context.animation.clearAt(1000);
			const prepared: boolean = context.animation.prepare();

			expect(prepared).toBe(false);
			expect(context.animate).toHaveBeenCalledOnce();
		});

		it("releases obsolete effects after removing the last keyframe", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			context.animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));
			context.animation.prepare();

			context.animation.clearAt(2000);
			const prepared: boolean = context.animation.prepare();

			expect(prepared).toBe(true);
			expect(context.animate).toHaveBeenCalledOnce();
			expect(context.nativeAnimations[0]?.cancel).toHaveBeenCalledOnce();
			expect(context.animation.prepare()).toBe(false);
		});

		it("preserves previous effects when native animation creation fails", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();
			const replacement: NativeAnimationDouble = createNativeAnimation();
			const error: Error = new Error("Animation creation failed.");

			context.animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));
			context.animation.prepare();

			context.animation.addKeyframe(4000, normalizeCSSProperties({ opacity: 0, transform: { rotate: 90 } }));

			context.animate.mockReturnValueOnce(replacement);
			context.animate.mockImplementationOnce((): NativeAnimationDouble => {
				throw error;
			});

			expect(() => context.animation.prepare()).toThrow(error);
			expect(replacement.cancel).toHaveBeenCalledOnce();
			expect(context.nativeAnimations[0]?.cancel).not.toHaveBeenCalled();

			expect(context.animation.prepare()).toBe(true);
			expect(context.nativeAnimations[0]?.cancel).toHaveBeenCalledOnce();
		});

		it("cancels a newly created effect when its preparation fails", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();
			const nativeAnimation: NativeAnimationDouble = createNativeAnimation();
			const error: Error = new Error("Animation persistence failed.");

			context.animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));

			nativeAnimation.persist.mockImplementationOnce((): void => {
				throw error;
			});

			context.animate.mockReturnValueOnce(nativeAnimation);

			expect(() => context.animation.prepare()).toThrow(error);
			expect(nativeAnimation.cancel).toHaveBeenCalledOnce();
		});

		it("rejects invalid preparation positions", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			expect(() => context.animation.prepare(-1)).toThrow(RangeError);
			expect(() => context.animation.prepare(NaN)).toThrow(RangeError);
			expect(context.animate).not.toHaveBeenCalled();
		});
	});

	describe("release", (): void => {
		it("releases native effects without removing declarations", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			context.animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));
			context.animation.prepare();

			context.animation.release();

			expect(context.nativeAnimations[0]?.cancel).toHaveBeenCalledOnce();
			expect(context.animation.duration).toBe(2000);
			expect(context.animation.keyframes).toHaveLength(1);
		});

		it("reconstructs released effects when preparation is requested again", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			context.animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));
			context.animation.prepare();
			context.animation.release();

			const prepared: boolean = context.animation.prepare(1000);

			expect(prepared).toBe(true);
			expect(context.animate).toHaveBeenCalledTimes(2);
			expect(context.nativeAnimations[1]?.currentTime).toBe(1000);
		});

		it("supports repeated releasing without cancelling effects again", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			context.animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));
			context.animation.prepare();

			context.animation.release();
			context.animation.release();

			expect(context.nativeAnimations[0]?.cancel).toHaveBeenCalledOnce();
		});

		it("does not request preparation after releasing empty animations", (): void => {
			const context: NativeAnimationTestContext = createNativeContext();

			context.animation.release();

			expect(context.animation.prepare()).toBe(false);
			expect(context.animate).not.toHaveBeenCalled();
		});
	});

	describe("playAt", (): void => {
		it("prepares and starts native playback", (): void => {
			const { animation, nativeAnimations }: NativeAnimationTestContext = createNativeContext();

			animation.addKeyframe(2000, new Map([["opacity", "0"]]));

			animation.playAt(500, 1000);

			expect(nativeAnimations).toHaveLength(1);
			expect(nativeAnimations[0]?.currentTime).toBe(500);
			expect(nativeAnimations[0]?.playbackRate).toBe(1);
			expect(nativeAnimations[0]?.startTime).toBe(500);
			expect(nativeAnimations[0]?.play).not.toHaveBeenCalled();
		});

		it("starts native playback in reverse", (): void => {
			const { animation, nativeAnimations }: NativeAnimationTestContext = createNativeContext();

			animation.addKeyframe(2000, new Map([["opacity", "0"]]));

			animation.playAt(1500, 3000, true);

			expect(nativeAnimations[0]?.currentTime).toBe(500);
			expect(nativeAnimations[0]?.playbackRate).toBe(1);
			expect(nativeAnimations[0]?.startTime).toBe(2500);
			expect(nativeAnimations[0]?.effect.updateTiming).toHaveBeenCalledWith({
				direction: "reverse",
				delay: 0,
				endDelay: 0,
				fill: "both"
			});
			expect(nativeAnimations[0]?.play).not.toHaveBeenCalled();
		});

		it("positions zero-duration effects in reverse without clamping native time", (): void => {
			const { animation, nativeAnimations }: NativeAnimationTestContext = createNativeContext();

			animation.addKeyframe(0, normalizeCSSProperties({ opacity: 1 }));
			animation.playAt(500, 1000, true);

			expect(nativeAnimations[0]?.currentTime).toBe(-500);
			expect(nativeAnimations[0]?.startTime).toBe(1500);
			expect(nativeAnimations[0]?.effect.updateTiming).toHaveBeenCalledOnce();

			animation.pauseAt(0);

			expect(nativeAnimations[0]?.currentTime).toBe(0);
			expect(nativeAnimations[0]?.effect.updateTiming).toHaveBeenLastCalledWith({
				direction: "normal",
				delay: 0,
				endDelay: 0,
				fill: "both"
			});
		});

		it("preserves the logical start timestamp for delayed playback", (): void => {
			const { animation, nativeAnimations }: NativeAnimationTestContext = createNativeContext();

			animation.addKeyframe(2000, new Map([["opacity", "0"]]));

			animation.playAt(0, 1000);

			expect(nativeAnimations[0]?.startTime).toBe(1000);
		});

		it("reuses prepared native animations", (): void => {
			const { animation, nativeAnimations, animate }: NativeAnimationTestContext = createNativeContext();

			animation.addKeyframe(2000, new Map([["opacity", "0"]]));

			animation.playAt(0, 1000);
			animation.playAt(1000, 2000);

			expect(animate).toHaveBeenCalledTimes(1);
			expect(nativeAnimations[0]?.play).not.toHaveBeenCalled();
			expect(nativeAnimations[0]?.currentTime).toBe(1000);
			expect(nativeAnimations[0]?.startTime).toBe(1000);
		});

		it("changes playback direction without rebuilding native animations", (): void => {
			const { animation, nativeAnimations, animate }: NativeAnimationTestContext = createNativeContext();

			animation.addKeyframe(2000, new Map([["opacity", "0"]]));

			animation.playAt(0, 1000);
			animation.playAt(1000, 2000, true);
			animation.playAt(500, 2500);

			expect(animate).toHaveBeenCalledTimes(1);
			expect(nativeAnimations[0]?.play).not.toHaveBeenCalled();
			expect(nativeAnimations[0]?.playbackRate).toBe(1);
			expect(nativeAnimations[0]?.currentTime).toBe(500);
			expect(nativeAnimations[0]?.startTime).toBe(2000);
			expect(nativeAnimations[0]?.effect.updateTiming).toHaveBeenCalledTimes(2);
			expect(nativeAnimations[0]?.effect.updateTiming).toHaveBeenLastCalledWith({
				direction: "normal",
				delay: 0,
				endDelay: 0,
				fill: "both"
			});
		});

		it("reflects short and delayed effects while preserving their shared logical timestamp", (): void => {
			const { animation, nativeAnimations }: NativeAnimationTestContext = createNativeContext();

			animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }), "ease-in");
			animation.addKeyframe(5000, normalizeCSSProperties({ opacity: 0 }));

			animation.playAt(7000, 10000, true);

			expect(nativeAnimations).toHaveLength(2);
			expect(nativeAnimations[0]?.currentTime).toBe(-5000);
			expect(nativeAnimations[0]?.startTime).toBe(15000);
			expect(nativeAnimations[0]?.effect.updateTiming).toHaveBeenCalledWith({
				direction: "reverse",
				delay: 0,
				endDelay: 0,
				fill: "both"
			});
			expect(nativeAnimations[1]?.currentTime).toBe(-2000);
			expect(nativeAnimations[1]?.startTime).toBe(12000);
			expect(nativeAnimations[1]?.effect.updateTiming).toHaveBeenCalledWith({
				direction: "reverse",
				delay: 0,
				endDelay: 2000,
				fill: "backwards"
			});

			animation.playAt(3000, 14000, true);

			expect(nativeAnimations[0]?.currentTime).toBe(-1000);
			expect(nativeAnimations[0]?.startTime).toBe(15000);
			expect(nativeAnimations[1]?.currentTime).toBe(2000);
			expect(nativeAnimations[1]?.startTime).toBe(12000);
			expect(nativeAnimations[0]?.effect.updateTiming).toHaveBeenCalledOnce();
			expect(nativeAnimations[1]?.effect.updateTiming).toHaveBeenCalledOnce();

			animation.playAt(3000, 14000);

			expect(nativeAnimations[0]?.currentTime).toBe(3000);
			expect(nativeAnimations[1]?.currentTime).toBe(3000);
			expect(nativeAnimations[0]?.startTime).toBe(11000);
			expect(nativeAnimations[1]?.startTime).toBe(11000);
			expect(nativeAnimations[1]?.effect.updateTiming).toHaveBeenLastCalledWith({
				direction: "normal",
				delay: 2000,
				endDelay: 0,
				fill: "forwards"
			});
		});

		it("applies reverse timing again after rebuilding native effects", (): void => {
			const { animation, nativeAnimations }: NativeAnimationTestContext = createNativeContext();

			animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));
			animation.playAt(1500, 3000, true);

			animation.addKeyframe(4000, normalizeCSSProperties({ opacity: 0 }));
			animation.playAt(3500, 5000, true);

			expect(nativeAnimations[0]?.cancel).toHaveBeenCalledOnce();
			expect(nativeAnimations[1]?.currentTime).toBe(500);
			expect(nativeAnimations[1]?.startTime).toBe(4500);
			expect(nativeAnimations[1]?.effect.updateTiming).toHaveBeenCalledWith({
				direction: "reverse",
				delay: 0,
				endDelay: 0,
				fill: "both"
			});
		});

		it("tolerates a detached native effect during a direction change", (): void => {
			const element: Element = createFakeElement();
			const nativeAnimation: Animation = createFakeAnimation();

			vi.spyOn(element, "animate").mockReturnValue(nativeAnimation);

			const animation: ElementAnimation = new ElementAnimation(element);

			animation.addKeyframe(2000, normalizeCSSProperties({ opacity: 1 }));
			animation.prepare();
			nativeAnimation.effect = null;

			animation.playAt(500, 1000, true);

			expect(nativeAnimation.currentTime).toBe(1500);
			expect(nativeAnimation.startTime).toBe(-500);
		});

		it("synchronizes all native animations using the same timestamp", (): void => {
			const { animation, nativeAnimations }: NativeAnimationTestContext = createNativeContext();

			animation.addKeyframe(
				2000,
				new Map<string, NormalizedCSSValue>([
					["opacity", "0"],
					["transform", new Map([["translateX", "100px"]])]
				])
			);

			animation.playAt(500, 2000);

			expect(nativeAnimations).toHaveLength(2);

			for (const nativeAnimation of nativeAnimations) {
				expect(nativeAnimation.currentTime).toBe(500);
				expect(nativeAnimation.startTime).toBe(1500);
				expect(nativeAnimation.playbackRate).toBe(1);
				expect(nativeAnimation.play).not.toHaveBeenCalled();
			}
		});

		it("has no effect when no keyframes are registered", (): void => {
			const { animation, animate }: NativeAnimationTestContext = createNativeContext();

			animation.playAt(0, 1000);

			expect(animate).not.toHaveBeenCalled();
		});

		it("rejects invalid playback positions", (): void => {
			const { animation }: NativeAnimationTestContext = createNativeContext();

			expect(() => animation.playAt(-1, 1000)).toThrow(RangeError);
			expect(() => animation.playAt(Infinity, 1000)).toThrow(RangeError);
		});

		it.each([NaN, Infinity, -Infinity])("rejects invalid timestamps: %s", (timestamp: number): void => {
			const { animation, animate }: NativeAnimationTestContext = createNativeContext();

			animation.addKeyframe(2000, new Map([["opacity", "0"]]));

			expect(() => animation.playAt(0, timestamp)).toThrow(RangeError);
			expect(animate).not.toHaveBeenCalled();
		});
	});

	describe("pauseAt", (): void => {
		it("prepares native animations directly at the requested position", (): void => {
			const { animation, nativeAnimations }: NativeAnimationTestContext = createNativeContext();

			animation.addKeyframe(2000, new Map([["opacity", "0"]]));

			animation.pauseAt(750);

			expect(nativeAnimations).toHaveLength(1);
			expect(nativeAnimations[0]?.currentTime).toBe(750);
			expect(nativeAnimations[0]?.pause).toHaveBeenCalledTimes(1);
			expect(nativeAnimations[0]?.play).not.toHaveBeenCalled();
		});

		it("pauses active native playback at the requested position", (): void => {
			const { animation, nativeAnimations, animate }: NativeAnimationTestContext = createNativeContext();

			animation.addKeyframe(2000, new Map([["opacity", "0"]]));

			animation.playAt(0, 1000);
			animation.pauseAt(625);

			expect(animate).toHaveBeenCalledTimes(1);
			expect(nativeAnimations[0]?.currentTime).toBe(625);
			expect(nativeAnimations[0]?.pause).toHaveBeenCalledTimes(2);
		});

		it("repositions paused native animations without rebuilding them", (): void => {
			const { animation, nativeAnimations, animate }: NativeAnimationTestContext = createNativeContext();

			animation.addKeyframe(2000, new Map([["opacity", "0"]]));

			animation.pauseAt(500);
			animation.pauseAt(1500);

			expect(animate).toHaveBeenCalledTimes(1);
			expect(nativeAnimations[0]?.currentTime).toBe(1500);
			expect(nativeAnimations[0]?.play).not.toHaveBeenCalled();
		});

		it("pauses reverse playback at the requested position", (): void => {
			const { animation, nativeAnimations }: NativeAnimationTestContext = createNativeContext();

			animation.addKeyframe(2000, new Map([["opacity", "0"]]));

			animation.playAt(2000, 1000, true);
			animation.pauseAt(1250);

			expect(nativeAnimations[0]?.currentTime).toBe(1250);
			expect(nativeAnimations[0]?.playbackRate).toBe(1);
			expect(nativeAnimations[0]?.effect.updateTiming).toHaveBeenLastCalledWith({
				direction: "normal",
				delay: 0,
				endDelay: 0,
				fill: "both"
			});
			expect(nativeAnimations[0]?.pause).toHaveBeenCalledTimes(2);
		});

		it("has no effect when no keyframes are registered", (): void => {
			const { animation, animate }: NativeAnimationTestContext = createNativeContext();

			animation.pauseAt(0);

			expect(animate).not.toHaveBeenCalled();
		});

		it("rejects invalid playback positions", (): void => {
			const { animation }: NativeAnimationTestContext = createNativeContext();

			expect(() => animation.pauseAt(-1)).toThrow(RangeError);
			expect(() => animation.pauseAt(NaN)).toThrow(RangeError);
		});
	});
});
