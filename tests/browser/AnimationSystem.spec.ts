import { expect, test } from "@playwright/test";

import type { ElementAnimation } from "@/core/ElementAnimation";
import type { ElementRegistry } from "@/core/ElementRegistry";
import type { Playable } from "@/core/Playable";
import type { Scheduler } from "@/core/Scheduler";
import type { PlaybackState } from "@/enums/PlaybackState";

interface CSSSample {
	left: number;
	opacity: number;
}

interface TransformSample {
	x: number;
	y: number;
	scale: number;
	rotation: number;
}

test.describe("AnimationSystem", (): void => {
	test.beforeEach(async ({ page }): Promise<void> => {
		await page.goto("/tests/browser/fixtures/index.html");
		await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
	});

	test("registers unique elements across overlapping selectors and direct references", async ({
		page
	}): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate((): Record<string, boolean> => {
			const first: HTMLDivElement = document.createElement("div");
			const second: HTMLDivElement = document.createElement("div");

			first.className = "animation-target";
			second.className = "animation-target";

			document.body.append(first, second);

			const registry: ElementRegistry = new window.temporalCore.elementRegistryClass();

			try {
				const selection: readonly ElementAnimation[] = registry.register(".animation-target");
				const direct: readonly ElementAnimation[] = registry.register(first);
				const repeated: readonly ElementAnimation[] = registry.register(".animation-target");

				return {
					uniqueElements: registry.size === 2,
					multipleElements: selection.length === 2,
					reusedDirectReference: direct[0] === selection[0],
					reusedSelection: repeated[0] === selection[0] && repeated[1] === selection[1],
					preservedOrder: registry.elements[0] === first && registry.elements[1] === second
				};
			} finally {
				registry.clear();
				first.remove();
				second.remove();
			}
		});

		expect(result).toEqual({
			uniqueElements: true,
			multipleElements: true,
			reusedDirectReference: true,
			reusedSelection: true,
			preservedOrder: true
		});
	});

	test("interpolates CSS properties independently and preserves their final values", async ({
		page
	}): Promise<void> => {
		const result: CSSSample[] = await page.evaluate((): CSSSample[] => {
			const element: HTMLDivElement = document.createElement("div");

			element.style.position = "relative";

			document.body.append(element);

			const animation: ElementAnimation = new window.temporalCore.elementAnimationClass(element);
			const normalize: typeof window.temporalCore.normalizeCSSProperties =
				window.temporalCore.normalizeCSSProperties;

			try {
				animation.addKeyframe(0, normalize({ left: 0, opacity: 0 }));
				animation.addKeyframe(2000, normalize({ left: 200 }));
				animation.addKeyframe(2000, normalize({ opacity: 1 }), "step-end");
				animation.addKeyframe(4000, normalize({ left: 400 }));

				return [0, 1000, 2000, 3000, 4000].map((time): CSSSample => {
					animation.pauseAt(time);

					const style: CSSStyleDeclaration = getComputedStyle(element);

					return {
						left: Number.parseFloat(style.left),
						opacity: Number.parseFloat(style.opacity)
					};
				});
			} finally {
				animation.clear();
				element.remove();
			}
		});

		expect(result).toEqual([
			{ left: 0, opacity: 0 },
			{ left: 100, opacity: 0 },
			{ left: 200, opacity: 1 },
			{ left: 300, opacity: 1 },
			{ left: 400, opacity: 1 }
		]);
	});

	test("preserves responsive initial values and independent initial easing", async ({ page }): Promise<void> => {
		const result: {
			initial: number[][];
			resized: number[][];
			backward: number[][];
			restoredWidth: number;
			inlineWidth: string;
			restoredOpacity: number;
		} = await page.evaluate(() => {
			const container: HTMLDivElement = document.createElement("div");
			const element: HTMLDivElement = document.createElement("div");

			container.style.width = "1000px";
			element.style.width = "50%";

			container.append(element);
			document.body.append(container);

			const animation: ElementAnimation = new window.temporalCore.elementAnimationClass(element);
			const normalize: typeof window.temporalCore.normalizeCSSProperties =
				window.temporalCore.normalizeCSSProperties;

			const sample = (time: number): number[] => {
				animation.pauseAt(time);

				const style: CSSStyleDeclaration = getComputedStyle(element);

				return [Number.parseFloat(style.width), Number.parseFloat(style.opacity)];
			};

			try {
				animation.addKeyframe(2000, normalize({ width: 600 }));
				animation.addKeyframe(2000, normalize({ opacity: 0 }), "step-end");
				animation.addKeyframe(4000, normalize({ width: 400, opacity: 1 }));

				const times: number[] = [0, 1000, 2000, 3000, 4000];

				const initial: number[][] = times.map(sample);

				container.style.width = "800px";

				const resized: number[][] = times.map(sample);
				const backward: number[][] = [...times].reverse().map(sample);

				animation.release();

				const style: CSSStyleDeclaration = getComputedStyle(element);

				return {
					initial,
					resized,
					backward,
					restoredWidth: Number.parseFloat(style.width),
					inlineWidth: element.style.width,
					restoredOpacity: Number.parseFloat(style.opacity)
				};
			} finally {
				animation.clear();
				container.remove();
			}
		});

		expect(result).toEqual({
			initial: [
				[500, 1],
				[550, 1],
				[600, 0],
				[500, 0.5],
				[400, 1]
			],
			resized: [
				[400, 1],
				[500, 1],
				[600, 0],
				[500, 0.5],
				[400, 1]
			],
			backward: [
				[400, 1],
				[500, 0.5],
				[600, 0],
				[500, 1],
				[400, 1]
			],
			restoredWidth: 400,
			inlineWidth: "50%",
			restoredOpacity: 1
		});
	});

	test("preserves equivalent implicit and explicit initial transformations", async ({ page }): Promise<void> => {
		const result: {
			forward: number[][];
			backward: number[][];
		} = await page.evaluate(() => {
			const explicitElement: HTMLDivElement = document.createElement("div");
			const implicitElement: HTMLDivElement = document.createElement("div");

			document.body.append(explicitElement, implicitElement);

			const explicit: ElementAnimation = new window.temporalCore.elementAnimationClass(explicitElement);
			const implicit: ElementAnimation = new window.temporalCore.elementAnimationClass(implicitElement);
			const normalize: typeof window.temporalCore.normalizeCSSProperties =
				window.temporalCore.normalizeCSSProperties;

			const sample = (time: number): number[] => {
				explicit.pauseAt(time);
				implicit.pauseAt(time);

				const explicitTransform: string = getComputedStyle(explicitElement).transform;
				const implicitTransform: string = getComputedStyle(implicitElement).transform;

				const first: DOMMatrixReadOnly = new DOMMatrixReadOnly(
					explicitTransform === "none" ? undefined : explicitTransform
				);
				const second: DOMMatrixReadOnly = new DOMMatrixReadOnly(
					implicitTransform === "none" ? undefined : implicitTransform
				);

				return [
					first.e,
					second.e,
					(Math.atan2(first.b, first.a) * 180) / Math.PI,
					(Math.atan2(second.b, second.a) * 180) / Math.PI
				];
			};

			try {
				explicit.addKeyframe(
					0,
					normalize({
						transform: { translateX: 0, rotate: 0 }
					})
				);

				for (const animation of [explicit, implicit]) {
					animation.addKeyframe(
						2000,
						normalize({
							transform: { translateX: 100 }
						})
					);

					animation.addKeyframe(
						4000,
						normalize({
							transform: { rotate: 90 }
						})
					);
				}

				const times: number[] = [0, 1000, 2000, 3000, 4000];

				return {
					forward: times.map(sample),
					backward: [...times].reverse().map(sample)
				};
			} finally {
				explicit.clear();
				implicit.clear();
				explicitElement.remove();
				implicitElement.remove();
			}
		});

		const expected: number[][] = [
			[0, 0, 0, 0],
			[50, 50, 22.5, 22.5],
			[100, 100, 45, 45],
			[100, 100, 67.5, 67.5],
			[100, 100, 90, 90]
		];

		expect(result.forward).toHaveLength(expected.length);

		for (const [index, sample] of result.forward.entries()) {
			for (const [component, value] of sample.entries()) {
				expect(value).toBeCloseTo(expected[index]?.[component] ?? NaN, 3);
			}
		}

		expect(result.backward).toEqual([...result.forward].reverse());
	});

	test("respects explicit transformation reordering", async ({ page }): Promise<void> => {
		const result: TransformSample[] = await page.evaluate((): TransformSample[] => {
			const element: HTMLDivElement = document.createElement("div");

			document.body.append(element);

			const animation: ElementAnimation = new window.temporalCore.elementAnimationClass(element);
			const normalize: typeof window.temporalCore.normalizeCSSProperties =
				window.temporalCore.normalizeCSSProperties;

			try {
				animation.addKeyframe(
					0,
					normalize({
						transform: { translateX: 100, rotate: 45 }
					})
				);

				animation.addKeyframe(
					2000,
					normalize({
						transform: { rotate: 45, translateX: 100 }
					})
				);

				animation.addKeyframe(
					4000,
					normalize({
						transform: { translateX: 200 }
					})
				);

				return [0, 1000, 2000, 3000, 4000].map((time): TransformSample => {
					animation.pauseAt(time);

					const matrix: DOMMatrixReadOnly = new DOMMatrixReadOnly(getComputedStyle(element).transform);

					return {
						x: matrix.e,
						y: matrix.f,
						scale: Math.hypot(matrix.a, matrix.b),
						rotation: (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI
					};
				});
			} finally {
				animation.clear();
				element.remove();
			}
		});

		const expected: TransformSample[] = [
			{ x: 100, y: 0, scale: 1, rotation: 45 },
			{ x: 85.355, y: 35.355, scale: 1, rotation: 45 },
			{ x: 70.711, y: 70.711, scale: 1, rotation: 45 },
			{ x: 106.066, y: 106.066, scale: 1, rotation: 45 },
			{ x: 141.421, y: 141.421, scale: 1, rotation: 45 }
		];

		expect(result).toHaveLength(expected.length);

		for (const [index, sample] of result.entries()) {
			expect(sample.x).toBeCloseTo(expected[index]?.x ?? NaN, 2);
			expect(sample.y).toBeCloseTo(expected[index]?.y ?? NaN, 2);
			expect(sample.scale).toBeCloseTo(1, 3);
			expect(sample.rotation).toBeCloseTo(45, 3);
		}
	});

	test("interpolates between structured and textual transformations in both directions", async ({
		page
	}): Promise<void> => {
		const result: {
			forward: TransformSample[];
			backward: TransformSample[];
		} = await page.evaluate(() => {
			const element: HTMLDivElement = document.createElement("div");

			document.body.append(element);

			const animation: ElementAnimation = new window.temporalCore.elementAnimationClass(element);
			const normalize: typeof window.temporalCore.normalizeCSSProperties =
				window.temporalCore.normalizeCSSProperties;

			const sample = (time: number): TransformSample => {
				animation.pauseAt(time);

				const transform: string = getComputedStyle(element).transform;

				const matrix: DOMMatrixReadOnly = new DOMMatrixReadOnly(transform === "none" ? undefined : transform);

				return {
					x: matrix.e,
					y: matrix.f,
					scale: Math.hypot(matrix.a, matrix.b),
					rotation: (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI
				};
			};

			try {
				animation.addKeyframe(
					0,
					normalize({
						transform: { translateX: 0, rotate: 0 }
					})
				);

				animation.addKeyframe(
					2000,
					normalize({
						transform: { translateX: 100, rotate: 45 }
					})
				);

				animation.addKeyframe(
					4000,
					normalize({
						transform: "scale(2)"
					})
				);

				animation.addKeyframe(
					6000,
					normalize({
						transform: { translateX: 200 }
					})
				);

				animation.addKeyframe(
					8000,
					normalize({
						transform: { translateX: 400, rotate: 90 }
					})
				);

				const times: number[] = [0, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000];

				return {
					forward: times.map(sample),
					backward: [...times].reverse().map(sample)
				};
			} finally {
				animation.clear();
				element.remove();
			}
		});

		const expected: TransformSample[] = [
			{ x: 0, y: 0, scale: 1, rotation: 0 },
			{ x: 50, y: 0, scale: 1, rotation: 22.5 },
			{ x: 100, y: 0, scale: 1, rotation: 45 },
			{ x: 50, y: 0, scale: 1.5, rotation: 22.5 },
			{ x: 0, y: 0, scale: 2, rotation: 0 },
			{ x: 100, y: 0, scale: 1.5, rotation: 0 },
			{ x: 200, y: 0, scale: 1, rotation: 0 },
			{ x: 300, y: 0, scale: 1, rotation: 45 },
			{ x: 400, y: 0, scale: 1, rotation: 90 }
		];

		expect(result.forward).toHaveLength(expected.length);

		for (const [index, sample] of result.forward.entries()) {
			expect(sample.x).toBeCloseTo(expected[index]?.x ?? NaN, 3);
			expect(sample.y).toBeCloseTo(expected[index]?.y ?? NaN, 3);
			expect(sample.scale).toBeCloseTo(expected[index]?.scale ?? NaN, 3);
			expect(sample.rotation).toBeCloseTo(expected[index]?.rotation ?? NaN, 3);
		}

		expect(result.backward).toEqual([...result.forward].reverse());
	});

	test("advances native playback without manual frame synchronization", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const element: HTMLDivElement = document.createElement("div");

			document.body.append(element);

			const animation: ElementAnimation = new window.temporalCore.elementAnimationClass(element);
			const normalize: typeof window.temporalCore.normalizeCSSProperties =
				window.temporalCore.normalizeCSSProperties;

			try {
				animation.addKeyframe(0, normalize({ opacity: 0 }));
				animation.addKeyframe(60000, normalize({ opacity: 1 }));

				const timestamp: number = performance.now() - 1000;

				animation.playAt(0, timestamp);

				await window.temporalCore.waitForFrames();

				const nativeAnimations: Animation[] = element.getAnimations();

				const firstPosition: number = Number(nativeAnimations[0]?.currentTime);

				const compensated: boolean = firstPosition >= 1000;
				const visibleProgression: boolean = Number.parseFloat(getComputedStyle(element).opacity) > 0;

				await window.temporalCore.waitForFrames();

				const secondPosition: number = Number(nativeAnimations[0]?.currentTime);
				const progressed: boolean = secondPosition > firstPosition;

				animation.pauseAt(20000);

				const pausedOpacity: number = Number.parseFloat(getComputedStyle(element).opacity);

				await window.temporalCore.waitForFrames();

				const preservedPosition: boolean = Number(nativeAnimations[0]?.currentTime) === 20000;
				const preservedOpacity: boolean =
					Number.parseFloat(getComputedStyle(element).opacity) === pausedOpacity;

				animation.playAt(30000, performance.now(), true);

				await window.temporalCore.waitForFrames();

				const reversedPosition: number = 60000 - Number(nativeAnimations[0]?.currentTime);

				return {
					created: nativeAnimations.length === 1,
					compensated,
					visibleProgression,
					progressed,
					preservedPosition,
					preservedOpacity,
					reversed:
						nativeAnimations[0]?.playbackRate === 1 &&
						nativeAnimations[0]?.effect?.getTiming().direction === "reverse" &&
						reversedPosition < 30000 &&
						reversedPosition > 0,
					reused: element.getAnimations()[0] === nativeAnimations[0]
				};
			} finally {
				animation.clear();
				element.remove();
			}
		});

		expect(result).toEqual({
			created: true,
			compensated: true,
			visibleProgression: true,
			progressed: true,
			preservedPosition: true,
			preservedOpacity: true,
			reversed: true,
			reused: true
		});
	});

	test("preserves completed native effects for subsequent playback positioning", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const element: HTMLDivElement = document.createElement("div");

			element.style.opacity = "0";

			document.body.append(element);

			const animation: ElementAnimation = new window.temporalCore.elementAnimationClass(element);
			const normalize: typeof window.temporalCore.normalizeCSSProperties =
				window.temporalCore.normalizeCSSProperties;

			try {
				animation.addKeyframe(600, normalize({ opacity: 1 }), "step-end");
				animation.addKeyframe(1200, normalize({ opacity: 0.25 }));

				animation.playAt(0, performance.now());

				const nativeAnimations: Animation[] = element.getAnimations();

				for (const nativeAnimation of nativeAnimations) {
					nativeAnimation.finish();
				}

				await window.temporalCore.waitForFrames();

				const retained: boolean = element.getAnimations().length === 2;
				const persisted: boolean = nativeAnimations.every(
					(nativeAnimation): boolean => nativeAnimation.replaceState === "persisted"
				);

				const finishedValue: boolean = Number.parseFloat(getComputedStyle(element).opacity) === 0.25;

				animation.pauseAt(300);

				const initialSegment: boolean = Number.parseFloat(getComputedStyle(element).opacity) === 0;

				animation.pauseAt(900);

				const laterSegment: boolean = Number.parseFloat(getComputedStyle(element).opacity) === 0.625;

				animation.release();

				return {
					created: nativeAnimations.length === 2,
					retained,
					persisted,
					finishedValue,
					initialSegment,
					laterSegment,
					released: element.getAnimations().length === 0,
					restored: Number.parseFloat(getComputedStyle(element).opacity) === 0
				};
			} finally {
				animation.clear();
				element.remove();
			}
		});

		expect(result).toEqual({
			created: true,
			retained: true,
			persisted: true,
			finishedValue: true,
			initialSegment: true,
			laterSegment: true,
			released: true,
			restored: true
		});
	});

	test("rebuilds modified animations and restores properties after removing their keyframes", async ({
		page
	}): Promise<void> => {
		const result: {
			values: number[];
			rebuilt: boolean;
			released: boolean;
			duration: number;
		} = await page.evaluate(() => {
			const element: HTMLDivElement = document.createElement("div");

			element.style.opacity = "0.2";

			document.body.append(element);

			const animation: ElementAnimation = new window.temporalCore.elementAnimationClass(element);
			const normalize: typeof window.temporalCore.normalizeCSSProperties =
				window.temporalCore.normalizeCSSProperties;

			const sample = (time: number): number => {
				animation.pauseAt(time);

				return Number.parseFloat(getComputedStyle(element).opacity);
			};

			try {
				animation.addKeyframe(2000, normalize({ opacity: 1 }));

				const original: number = sample(1000);
				const initialAnimations: Animation[] = element.getAnimations();

				animation.addKeyframe(1000, normalize({ opacity: 0.4 }));

				const modified: number = sample(500);
				const rebuilt: boolean =
					element.getAnimations().length === 1 && element.getAnimations()[0] !== initialAnimations[0];

				animation.clearAt(1000);

				const reconstructed: number = sample(1000);

				animation.clearAt(2000);

				const restored: number = sample(0);

				return {
					values: [original, modified, reconstructed, restored],
					rebuilt,
					released: element.getAnimations().length === 0,
					duration: animation.duration
				};
			} finally {
				animation.clear();
				element.remove();
			}
		});

		expect(result.values[0]).toBeCloseTo(0.6, 3);
		expect(result.values[1]).toBeCloseTo(0.3, 3);
		expect(result.values[2]).toBeCloseTo(0.6, 3);
		expect(result.values[3]).toBeCloseTo(0.2, 3);

		expect(result.rebuilt).toBe(true);
		expect(result.released).toBe(true);
		expect(result.duration).toBe(0);
	});

	test("applies zero-duration declarations and releases their visual effects", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate((): Record<string, boolean> => {
			const element: HTMLDivElement = document.createElement("div");

			document.body.append(element);

			const animation: ElementAnimation = new window.temporalCore.elementAnimationClass(element);
			const normalize: typeof window.temporalCore.normalizeCSSProperties =
				window.temporalCore.normalizeCSSProperties;

			try {
				animation.addKeyframe(0, normalize({ opacity: 0 }));

				animation.pauseAt(0);

				const applied: boolean = Number.parseFloat(getComputedStyle(element).opacity) === 0;
				const zeroDuration: boolean = animation.duration === 0;

				animation.release();

				const restored: boolean = Number.parseFloat(getComputedStyle(element).opacity) === 1;
				const released: boolean = element.getAnimations().length === 0;

				animation.pauseAt(0);

				const reconstructed: boolean = Number.parseFloat(getComputedStyle(element).opacity) === 0;

				animation.clear();

				return {
					applied,
					zeroDuration,
					restored,
					released,
					reconstructed,
					cleared: animation.keyframes.length === 0 && element.getAnimations().length === 0
				};
			} finally {
				animation.clear();
				element.remove();
			}
		});

		expect(result).toEqual({
			applied: true,
			zeroDuration: true,
			restored: true,
			released: true,
			reconstructed: true,
			cleared: true
		});
	});

	test("applies initial visual declarations and defers future keyframe preparation", async ({
		page
	}): Promise<void> => {
		const result: {
			initial: number;
			deferred: boolean;
			firstPosition: number;
			secondPosition: number;
		} = await page.evaluate(() => {
			const element: HTMLDivElement = document.createElement("div");

			document.body.append(element);

			const playable: Playable = new window.temporalCore.playableClass();

			try {
				playable.element(element).at(0, { opacity: 0 });

				const initial: number = Number.parseFloat(getComputedStyle(element).opacity);
				const initialAnimation: Animation | undefined = element.getAnimations()[0];

				playable.element(element).at(2, { opacity: 1 }).at(4, { opacity: 0 });

				const deferred: boolean =
					initialAnimation !== undefined && element.getAnimations()[0] === initialAnimation;

				playable.seek(1);

				const firstPosition: number = Number.parseFloat(getComputedStyle(element).opacity);

				playable.seek(3);

				const secondPosition: number = Number.parseFloat(getComputedStyle(element).opacity);

				return {
					initial,
					deferred,
					firstPosition,
					secondPosition
				};
			} finally {
				playable.clear();
				element.remove();
			}
		});

		expect(result).toEqual({
			initial: 0,
			deferred: true,
			firstPosition: 0.5,
			secondPosition: 0.5
		});
	});

	test("reconstructs visual declarations at the current playable position", async ({ page }): Promise<void> => {
		const result: number[] = await page.evaluate((): number[] => {
			const element: HTMLDivElement = document.createElement("div");

			document.body.append(element);

			const playable: Playable = new window.temporalCore.playableClass();

			const sample = (): number => Number.parseFloat(getComputedStyle(element).opacity);

			try {
				playable.at(2).element(element, { opacity: 0 });

				playable.seek(1);

				const initial: number = sample();

				playable.at(1).element(element, { opacity: 0.25 });

				const modified: number = sample();

				playable.at(0).element(element, { opacity: 0.5 });

				const preservedPosition: number = sample();

				playable.stop();

				const stopped: number = sample();

				playable.finish();

				const finished: number = sample();

				return [initial, modified, preservedPosition, stopped, finished];
			} finally {
				playable.clear();
				element.remove();
			}
		});

		expect(result).toEqual([0.5, 0.25, 0.25, 0.5, 0]);
	});

	test("restores underlying styles when clearing visual declarations", async ({ page }): Promise<void> => {
		const result: number[] = await page.evaluate((): number[] => {
			const element: HTMLDivElement = document.createElement("div");

			document.body.append(element);

			const playable: Playable = new window.temporalCore.playableClass();

			const sample = (): number => Number.parseFloat(getComputedStyle(element).opacity);

			try {
				playable.element(element).at(0, { opacity: 0 }).at(2, { opacity: 1 }).at(4, { opacity: 0 });

				playable.seek(2);

				const original: number = sample();

				playable.clearAt(2);

				const reconstructed: number = sample();

				playable.clearAt(4);
				playable.clearAt(0);

				const restored: number = sample();

				return [original, reconstructed, restored, playable.duration, element.getAnimations().length];
			} finally {
				playable.clear();
				element.remove();
			}
		});

		expect(result).toEqual([1, 0, 1, 0, 0]);
	});

	test("synchronizes continuous native playback with playable controls", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const element: HTMLDivElement = document.createElement("div");

			document.body.append(element);

			const playable: Playable = new window.temporalCore.playableClass();

			const sample = (): number => Number.parseFloat(getComputedStyle(element).opacity);

			try {
				playable.element(element).at(0, { opacity: 0 }).at(60, { opacity: 1 });

				playable.play();

				await window.temporalCore.waitForFrames();

				const progressed: boolean = sample() > 0;

				playable.pause();

				const pausedValue: number = sample();

				await window.temporalCore.waitForFrames();

				const preserved: boolean = sample() === pausedValue;

				playable.seek(30);

				const positioned: boolean = sample() === 0.5;

				playable.play();

				await window.temporalCore.waitForFrames();

				const resumed: boolean = sample() > 0.5;

				playable.seek(15);

				await window.temporalCore.waitForFrames();

				const soughtValue: number = sample();

				const soughtWhilePlaying: boolean = soughtValue > 0.25 && soughtValue < 0.3;

				playable.reverse();

				await window.temporalCore.waitForFrames();

				const reversed: boolean = sample() < soughtValue;

				playable.stop();

				const stopped: boolean = sample() === 0;

				return {
					progressed,
					preserved,
					positioned,
					resumed,
					soughtWhilePlaying,
					reversed,
					stopped
				};
			} finally {
				playable.clear();
				element.remove();
			}
		});

		expect(result).toEqual({
			progressed: true,
			preserved: true,
			positioned: true,
			resumed: true,
			soughtWhilePlaying: true,
			reversed: true,
			stopped: true
		});
	});

	test("starts reverse playback from the final visual position", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const element: HTMLDivElement = document.createElement("div");

			document.body.append(element);

			const playable: Playable = new window.temporalCore.playableClass();

			const sample = (): number => Number.parseFloat(getComputedStyle(element).opacity);

			try {
				playable.element(element).at(0, { opacity: 0 }).at(60, { opacity: 1 });

				playable.reverse();

				await window.temporalCore.waitForFrames();

				const initial: number = sample();

				await window.temporalCore.waitForFrames();

				const backward: number = sample();

				playable.finish();

				return {
					startedFromEnd: initial > 0.9,
					progressedBackward: backward < initial,
					finishedAtStart: sample() === 0
				};
			} finally {
				playable.clear();
				element.remove();
			}
		});

		expect(result).toEqual({
			startedFromEnd: true,
			progressedBackward: true,
			finishedAtStart: true
		});
	});

	test("restarts completed native animations at playable iteration boundaries", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();
			const playable: Playable = new window.temporalCore.playableClass({ scheduler });

			const element: HTMLDivElement = document.createElement("div");

			document.body.append(element);

			try {
				playable.element(element).at(0, { opacity: 0 }).at(5, { opacity: 1 });

				playable.at(10);

				playable.loop();
				playable.seek(9.8);

				const animation: Animation | undefined = element.getAnimations().at(0);

				if (animation === undefined) {
					throw new Error("Expected a native animation.");
				}

				const preservedFinalValue: boolean = Number(getComputedStyle(element).opacity) === 1;

				for (let attempt: number = 0; attempt < 60; attempt++) {
					if (Number(animation.currentTime) < 5000) {
						break;
					}

					await window.temporalCore.waitForFrames();
				}

				return {
					preservedFinalValue,
					restarted: Number(animation.currentTime) < 5000,
					interpolating: Number(getComputedStyle(element).opacity) < 1,
					reused: element.getAnimations().at(0) === animation,
					playing: playable.state === window.temporalCore.playbackState.Playing
				};
			} finally {
				playable.clear();
				scheduler.clear();
				element.remove();
			}
		});

		expect(result).toEqual({
			preservedFinalValue: true,
			restarted: true,
			interpolating: true,
			reused: true,
			playing: true
		});
	});

	test("alternates native animation direction at ping-pong iteration boundaries", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();
			const playable: Playable = new window.temporalCore.playableClass({ scheduler });

			const element: HTMLDivElement = document.createElement("div");

			document.body.append(element);

			try {
				playable.element(element).at(0, { opacity: 0 }).at(10, { opacity: 1 });

				playable.loop({ iterations: 2, mode: "pingPong" });
				playable.seek(9.8);

				const animation: Animation | undefined = element.getAnimations().at(0);

				if (animation === undefined) {
					throw new Error("Expected a native animation.");
				}

				const initiallyForward: boolean =
					animation.playbackRate === 1 && animation.effect?.getTiming().direction === "normal";

				for (let attempt: number = 0; attempt < 60; attempt++) {
					if (animation.effect?.getTiming().direction === "reverse") {
						break;
					}

					await window.temporalCore.waitForFrames();
				}

				const previousPosition: number = 10000 - Number(animation.currentTime);

				await window.temporalCore.waitForFrames();

				const reversedPosition: number = 10000 - Number(animation.currentTime);

				return {
					initiallyForward,
					reversed: animation.playbackRate === 1 && animation.effect?.getTiming().direction === "reverse",
					decreasing: reversedPosition < previousPosition,
					synchronized: Math.abs(reversedPosition / 1000 - playable.currentTime) < 0.25,
					reused: element.getAnimations().at(0) === animation,
					playing: playable.state === window.temporalCore.playbackState.Playing
				};
			} finally {
				playable.clear();
				scheduler.clear();
				element.remove();
			}
		});

		expect(result).toEqual({
			initiallyForward: true,
			reversed: true,
			decreasing: true,
			synchronized: true,
			reused: true,
			playing: true
		});
	});

	test("restores underlying visual styles without removing the playback script", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate((): Record<string, boolean> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();
			const playable: Playable = new window.temporalCore.playableClass({ scheduler });

			const element: HTMLDivElement = document.createElement("div");

			element.style.opacity = "0.4";

			document.body.append(element);

			try {
				playable.element(element).at(0, { opacity: 0 }).at(60, { opacity: 1 });

				const initialized: boolean = Number(getComputedStyle(element).opacity) === 0;

				playable.seek(30);

				const interpolated: boolean = Number(getComputedStyle(element).opacity) === 0.5;

				playable.restore();

				const restored: boolean = Number(getComputedStyle(element).opacity) === 0.4;
				const released: boolean = element.getAnimations().length === 0;
				const preservedDuration: boolean = playable.duration === 60;

				const stopped: boolean =
					playable.state === window.temporalCore.playbackState.Stopped &&
					playable.currentTime === 0 &&
					!scheduler.isRunning;

				playable.play();
				playable.pause();

				const reusable: boolean =
					element.getAnimations().length > 0 && Number(getComputedStyle(element).opacity) < 0.1;

				playable.stop();

				return {
					initialized,
					interpolated,
					restored,
					released,
					preservedDuration,
					stopped,
					reusable,
					stoppedVisualState: Number(getComputedStyle(element).opacity) === 0,
					preservedInlineStyle: element.style.opacity === "0.4"
				};
			} finally {
				playable.clear();
				scheduler.clear();
				element.remove();
			}
		});

		expect(result).toEqual({
			initialized: true,
			interpolated: true,
			restored: true,
			released: true,
			preservedDuration: true,
			stopped: true,
			reusable: true,
			stoppedVisualState: true,
			preservedInlineStyle: true
		});
	});

	test("preserves composed visual styles and responsive values after cleanup", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate((): Record<string, boolean> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();
			const playable: Playable = new window.temporalCore.playableClass({ scheduler });

			const container: HTMLDivElement = document.createElement("div");
			const element: HTMLDivElement = document.createElement("div");

			container.style.width = "1000px";
			element.style.width = "50%";

			container.append(element);
			document.body.append(container);

			try {
				playable
					.element(element)
					.at(0, {
						opacity: 0,
						transform: {
							translateX: 0,
							rotate: 0,
							scale: 1
						}
					})
					.at(2, {
						opacity: 0.8,
						width: 600,
						transform: {
							translateX: 200
						}
					})
					.at(4, {
						opacity: 1,
						transform: {
							rotate: 90,
							scale: 3
						}
					});

				playable.seek(1);

				const beforeOpacity: string = getComputedStyle(element).opacity;
				const beforeTransform: string = getComputedStyle(element).transform;
				const beforeWidth: string = getComputedStyle(element).width;

				playable.clear();

				const opacityPreserved: boolean = getComputedStyle(element).opacity === beforeOpacity;
				const transformPreserved: boolean = getComputedStyle(element).transform === beforeTransform;
				const widthPreserved: boolean =
					beforeWidth === "550px" && getComputedStyle(element).width === beforeWidth;

				container.style.width = "800px";

				const responsivePreserved: boolean = getComputedStyle(element).width === "500px";

				return {
					opacityPreserved,
					transformPreserved,
					widthPreserved,
					responsivePreserved,
					animationsReleased: element.getAnimations().length === 0,
					durationCleared: playable.duration === 0,
					stateReset: playable.state === window.temporalCore.playbackState.Stopped,
					schedulerStopped: !scheduler.isRunning
				};
			} finally {
				playable.clear();
				scheduler.clear();
				container.remove();
			}
		});

		expect(result).toEqual({
			opacityPreserved: true,
			transformPreserved: true,
			widthPreserved: true,
			responsivePreserved: true,
			animationsReleased: true,
			durationCleared: true,
			stateReset: true,
			schedulerStopped: true
		});
	});

	test("reconstructs native child animations across hierarchical playback controls", async ({
		page
	}): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();

			const parent: Playable = new window.temporalCore.playableClass({ scheduler });
			const child: Playable = new window.temporalCore.playableClass({ scheduler });
			const element: HTMLDivElement = document.createElement("div");

			element.style.opacity = "0.4";

			document.body.append(element);

			try {
				child.element(element).at(0, { opacity: 0 }).at(60, { opacity: 1 });

				parent.addChild(child);
				parent.at(10).play(child);

				parent.seek(30);

				const reconstructed: boolean =
					child.currentTime === 20 && Math.abs(Number(getComputedStyle(element).opacity) - 1 / 3) < 0.001;

				parent.reverse();

				await window.temporalCore.waitForFrames();

				const animation: Animation | undefined = element.getAnimations().at(0);

				const reversed: boolean =
					animation?.effect?.getTiming().direction === "reverse" && child.currentTime < 20;

				parent.pause();

				const pausedTime: number = child.currentTime;
				const pausedOpacity: string = getComputedStyle(element).opacity;

				await window.temporalCore.waitForFrames();

				const preservedPause: boolean =
					child.currentTime === pausedTime && getComputedStyle(element).opacity === pausedOpacity;

				parent.seek(5);

				const beforeStart: boolean =
					child.state === window.temporalCore.playbackState.Stopped &&
					Number(getComputedStyle(element).opacity) === 0;

				parent.seek(40);

				const reconstructedAgain: boolean =
					child.currentTime === 30 && Number(getComputedStyle(element).opacity) === 0.5;

				parent.restore();

				return {
					reconstructed,
					reversed,
					preservedPause,
					beforeStart,
					reconstructedAgain,
					restored: Number(getComputedStyle(element).opacity) === 0.4,
					released: element.getAnimations().length === 0,
					hierarchyPreserved: child.parent === parent,
					schedulerStopped: !scheduler.isRunning
				};
			} finally {
				parent.clear();
				scheduler.clear();
				element.remove();
			}
		});

		expect(result).toEqual({
			reconstructed: true,
			reversed: true,
			preservedPause: true,
			beforeStart: true,
			reconstructedAgain: true,
			restored: true,
			released: true,
			hierarchyPreserved: true,
			schedulerStopped: true
		});
	});

	test("preserves independently playing native child effects after parent completion", async ({
		page
	}): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();

			const parent: Playable = new window.temporalCore.playableClass({ scheduler });
			const child: Playable = new window.temporalCore.playableClass({ scheduler });
			const element: HTMLDivElement = document.createElement("div");

			document.body.append(element);

			try {
				child.element(element).at(0, { opacity: 0 }).at(60, { opacity: 1 });

				parent.addChild(child);

				parent.at(0).loop(child, { independent: true });
				parent.at(10);

				parent.play();

				await window.temporalCore.waitForFrames();

				const animation: Animation | undefined = element.getAnimations().at(0);

				if (animation === undefined) {
					throw new Error("Expected a native animation.");
				}

				parent.finish();

				const previousTime: number = Number(animation.currentTime);

				await window.temporalCore.waitForFrames();

				const independentProgression: boolean =
					parent.state === window.temporalCore.playbackState.Finished &&
					child.state === window.temporalCore.playbackState.Playing &&
					Number(animation.currentTime) > previousTime;

				const reused: boolean = element.getAnimations().at(0) === animation;

				parent.restore();

				return {
					independentProgression,
					reused,
					restored: child.state === window.temporalCore.playbackState.Stopped,
					released: element.getAnimations().length === 0,
					preservedDuration: child.duration === 60,
					schedulerStopped: !scheduler.isRunning
				};
			} finally {
				parent.clear();
				scheduler.clear();
				element.remove();
			}
		});

		expect(result).toEqual({
			independentProgression: true,
			reused: true,
			restored: true,
			released: true,
			preservedDuration: true,
			schedulerStopped: true
		});
	});

	test("preserves element and temporal contexts across fluent declarations", async ({ page }): Promise<void> => {
		const result: {
			duration: number;
			samples: number[][];
		} = await page.evaluate(
			(): {
				duration: number;
				samples: number[][];
			} => {
				const playable: Playable = new window.temporalCore.playableClass();

				const first: HTMLDivElement = document.createElement("div");
				const second: HTMLDivElement = document.createElement("div");

				first.style.opacity = "1";
				second.style.opacity = "1";

				document.body.append(first, second);

				try {
					playable
						.element(first)
						.at(0, { opacity: 0 })
						.at(2, { opacity: 1 })
						.element(second, { opacity: 0 })
						.atMillis(4000, { opacity: 1 })
						.at(6)
						.atEnd()
						.element(first, { opacity: 0 });

					playable.at(8);

					const samples: number[][] = [];

					for (const time of [1, 2, 3, 4, 6, 7]) {
						playable.seek(time);

						samples.push([
							Number(getComputedStyle(first).opacity),
							Number(getComputedStyle(second).opacity)
						]);
					}

					return {
						duration: playable.duration,
						samples
					};
				} finally {
					playable.clear();

					first.remove();
					second.remove();
				}
			}
		);

		expect(result).toEqual({
			duration: 8,
			samples: [
				[0.5, 0.5],
				[1, 0],
				[0.75, 0.5],
				[0.5, 1],
				[0, 1],
				[0, 1]
			]
		});
	});

	test("sequences child animations using calculated timeline end references", async ({ page }): Promise<void> => {
		const result: {
			duration: number;
			samples: number[][];
		} = await page.evaluate(
			(): {
				duration: number;
				samples: number[][];
			} => {
				const scheduler: Scheduler = new window.temporalCore.schedulerClass();

				const parent: Playable = new window.temporalCore.playableClass({ scheduler });
				const first: Playable = new window.temporalCore.playableClass({ scheduler });
				const second: Playable = new window.temporalCore.playableClass({ scheduler });

				const firstElement: HTMLDivElement = document.createElement("div");
				const secondElement: HTMLDivElement = document.createElement("div");

				document.body.append(firstElement, secondElement);

				try {
					first.element(firstElement).at(0, { opacity: 0 }).at(2, { opacity: 1 });

					second.element(secondElement).at(0, { opacity: 0 }).at(3, { opacity: 1 });

					parent.addChild(first);
					parent.addChild(second);

					parent.at(0).play(first);
					parent.atEnd().play(second);

					const samples: number[][] = [];

					for (const time of [1, 2, 3.5, 5, 1]) {
						parent.seek(time);

						samples.push([
							Number(getComputedStyle(firstElement).opacity),
							Number(getComputedStyle(secondElement).opacity)
						]);
					}

					return {
						duration: parent.duration,
						samples
					};
				} finally {
					parent.clear();
					scheduler.clear();

					firstElement.remove();
					secondElement.remove();
				}
			}
		);

		expect(result).toEqual({
			duration: 5,
			samples: [
				[0.5, 0],
				[1, 0],
				[1, 0.5],
				[1, 1],
				[0.5, 0]
			]
		});
	});

	test("synchronizes native animations with scheduled self playback controls", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();
			const playable: Playable = new window.temporalCore.playableClass({ scheduler });

			const element: HTMLDivElement = document.createElement("div");

			element.style.opacity = "1";

			document.body.append(element);

			const states: typeof PlaybackState = window.temporalCore.playbackState;

			let executions: number = 0;

			try {
				playable.on("play", (): void => {
					executions++;
				});

				const paused: Promise<void> = new Promise<void>((resolve): void => {
					playable.once("pause", (): void => {
						resolve();
					});
				});

				playable.element(element).at(0, { opacity: 0 }).at(2, { opacity: 1 }).at(0.5).pause().at(0).play();

				const started: boolean = playable.state === states.Playing;

				await paused;
				await window.temporalCore.waitForFrames();

				const pausedAtPosition: boolean = playable.state === states.Paused && playable.currentTime === 0.5;

				const visualPosition: boolean = Number(getComputedStyle(element).opacity) === 0.25;

				playable.stop();

				await window.temporalCore.waitForFrames();

				const stopped: boolean = playable.state === states.Stopped && playable.currentTime === 0;

				const initialVisualState: boolean = Number(getComputedStyle(element).opacity) === 0;

				const stoppedWithoutRestart: boolean = executions === 1;

				playable.restore();

				return {
					started,
					pausedAtPosition,
					visualPosition,
					stopped,
					initialVisualState,
					stoppedWithoutRestart,
					restored: Number(getComputedStyle(element).opacity) === 1,
					effectsReleased: element.getAnimations().length === 0,
					schedulerStopped: !scheduler.isRunning
				};
			} finally {
				playable.clear();
				scheduler.clear();

				element.remove();
			}
		});

		expect(result).toEqual({
			started: true,
			pausedAtPosition: true,
			visualPosition: true,
			stopped: true,
			initialVisualState: true,
			stoppedWithoutRestart: true,
			restored: true,
			effectsReleased: true,
			schedulerStopped: true
		});
	});

	test("preserves rendered opacity beyond the last keyframe during reverse playback", async ({
		page
	}): Promise<void> => {
		await page.evaluate(async (): Promise<void> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();
			const playable: Playable = new window.temporalCore.playableClass({ scheduler });

			const stage: HTMLDivElement = document.createElement("div");
			const reference: HTMLDivElement = document.createElement("div");
			const target: HTMLDivElement = document.createElement("div");

			stage.id = "reverse-regression-stage";
			reference.id = "reverse-regression-reference";

			stage.style.cssText = `
				position: fixed;
				top: 20px;
				left: 20px;
				width: 80px;
				height: 80px;
				background: #111111;
			`;

			reference.style.cssText = `
				position: fixed;
				top: 20px;
				left: 120px;
				width: 80px;
				height: 80px;
				background: #00ffff;
			`;

			target.style.cssText = `
				width: 100%;
				height: 100%;
				background: #00ffff;
				opacity: 0;
			`;

			stage.append(target);
			document.body.append(stage, reference);

			playable.element(target).at(0, { opacity: 0 }).at(4, { opacity: 0 }).at(6, { opacity: 1 });

			playable.at(10);

			stage.addEventListener("reverse-playback", (): void => {
				playable.reverse();
			});

			stage.addEventListener("cleanup", (): void => {
				playable.clear();
				scheduler.clear();

				stage.remove();
				reference.remove();
			});

			playable.play();
			playable.finish();

			await window.temporalCore.waitForFrames();
		});

		try {
			const expected: Buffer = await page
				.locator("#reverse-regression-reference")
				.screenshot({ animations: "allow", scale: "css" });

			const finished: Buffer = await page
				.locator("#reverse-regression-stage")
				.screenshot({ animations: "allow", scale: "css" });

			expect(finished.equals(expected)).toBe(true);

			await page.evaluate(async (): Promise<void> => {
				document.getElementById("reverse-regression-stage")?.dispatchEvent(new Event("reverse-playback"));

				await window.temporalCore.waitForFrames();
			});

			const reversed: Buffer = await page
				.locator("#reverse-regression-stage")
				.screenshot({ animations: "allow", scale: "css" });

			expect(reversed.equals(expected)).toBe(true);
		} finally {
			await page.evaluate((): void => {
				document.getElementById("reverse-regression-stage")?.dispatchEvent(new Event("cleanup"));
			});
		}
	});
});
