import { describe, expect, it } from "vitest";

import { ElementSelection } from "@/core/ElementSelection";
import type { ElementAnimationOptions } from "@/interfaces/ElementAnimationOptions";
import type { ElementKeyframe } from "@/interfaces/ElementKeyframe";
import type { CSSProperties } from "@/types/CSSProperties";

interface ElementSelectionTestContext {
	readonly selection: ElementSelection;
	readonly keyframes: ElementKeyframe[];
}

const createContext = (options: ElementAnimationOptions = {}): ElementSelectionTestContext => {
	const keyframes: ElementKeyframe[] = [];

	const selection: ElementSelection = new ElementSelection((keyframe: ElementKeyframe): void => {
		keyframes.push(keyframe);
	}, options);

	return {
		selection,
		keyframes
	};
};

describe("ElementSelection", (): void => {
	describe("constructor", (): void => {
		it("uses linear easing by default", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			selection.at(1, { opacity: 0 });

			expect(keyframes[0]?.easing).toBe("linear");
		});

		it("uses the configured selection easing", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext({
				easing: "ease-in-out"
			});

			selection.at(1, { opacity: 0 });
			selection.at(2, { opacity: 1 });

			expect(keyframes.map((keyframe) => keyframe.easing)).toEqual(["ease-in-out", "ease-in-out"]);
		});

		it("preserves its configuration independently of the original options", (): void => {
			const options: ElementAnimationOptions = {
				easing: "ease-in"
			};

			const { selection, keyframes }: ElementSelectionTestContext = createContext(options);

			options.easing = "ease-out";

			selection.at(1, { opacity: 0 });

			expect(keyframes[0]?.easing).toBe("ease-in");
		});
	});

	describe("at", (): void => {
		it("registers absolute temporal positions in seconds", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			selection.at(2.5, { opacity: 0 });

			expect(keyframes).toEqual([
				{
					time: 2500,
					properties: new Map([["opacity", "0"]]),
					easing: "linear"
				}
			]);
		});

		it("accepts textual temporal positions", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			selection.at("1m 30s", { opacity: 1 });

			expect(keyframes[0]?.time).toBe(90000);
		});

		it("accepts the initial temporal position", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			selection.at(0, { opacity: 0 });

			expect(keyframes[0]?.time).toBe(0);
		});

		it("supports chained declarations at absolute positions", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			const result: ElementSelection = selection
				.at(0, { opacity: 0 })
				.at(5, { opacity: 1 })
				.at(2, { opacity: 0.5 });

			expect(result).toBe(selection);
			expect(keyframes.map((keyframe) => keyframe.time)).toEqual([0, 5000, 2000]);
		});

		it("supports multiple declarations at the same temporal position", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			selection.at(2, { opacity: 0 }).at(2, { left: 100 });

			expect(keyframes).toEqual([
				{
					time: 2000,
					properties: new Map([["opacity", "0"]]),
					easing: "linear"
				},
				{
					time: 2000,
					properties: new Map([["left", "100px"]]),
					easing: "linear"
				}
			]);
		});

		it("overrides easing for a single keyframe", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext({
				easing: "ease-in"
			});

			selection.at(1, { opacity: 0 }).at(2, { opacity: 1 }, { easing: "step-end" }).at(3, { opacity: 0 });

			expect(keyframes.map((keyframe) => keyframe.easing)).toEqual(["ease-in", "step-end", "ease-in"]);
		});

		it("rejects negative temporal positions", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			expect(() => selection.at(-1, { opacity: 1 })).toThrow(RangeError);
			expect(keyframes).toHaveLength(0);
		});

		it("rejects invalid textual temporal positions", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			expect(() => selection.at("invalid", { opacity: 1 })).toThrow();
			expect(keyframes).toHaveLength(0);
		});
	});

	describe("atMillis", (): void => {
		it("registers temporal positions in milliseconds", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			selection.atMillis(250, { opacity: 0.5 });

			expect(keyframes).toEqual([
				{
					time: 250,
					properties: new Map([["opacity", "0.5"]]),
					easing: "linear"
				}
			]);
		});

		it("supports chained second and millisecond declarations", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			const result: ElementSelection = selection
				.atMillis(500, { opacity: 0 })
				.at(2, { opacity: 1 })
				.atMillis(2500, { opacity: 0 });

			expect(result).toBe(selection);
			expect(keyframes.map((keyframe) => keyframe.time)).toEqual([500, 2000, 2500]);
		});

		it("normalizes CSS properties before registration", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			selection.atMillis(1000, {
				left: 100,
				opacity: 0.5,
				"background-color": "red",
				transform: {
					translateX: 50,
					rotate: 90
				}
			});

			expect(keyframes[0]?.properties).toEqual(
				new Map<string, string | ReadonlyMap<string, string>>([
					["left", "100px"],
					["opacity", "0.5"],
					["backgroundColor", "red"],
					[
						"transform",
						new Map([
							["translateX", "50px"],
							["rotate", "90deg"]
						])
					]
				])
			);
		});

		it("preserves declarations independently of subsequent property mutations", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			const properties: CSSProperties = {
				left: 100,
				opacity: 0.5
			};

			selection.atMillis(1000, properties);

			properties.left = 200;
			properties.opacity = 1;

			expect(keyframes[0]?.properties).toEqual(
				new Map([
					["left", "100px"],
					["opacity", "0.5"]
				])
			);
		});

		it("does not register empty declarations", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			const result: ElementSelection = selection.atMillis(5000, {});

			expect(result).toBe(selection);
			expect(keyframes).toHaveLength(0);
		});

		it("does not register empty structured transformations", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			selection.atMillis(5000, { transform: {} });

			expect(keyframes).toHaveLength(0);
		});

		it("rejects invalid numeric CSS values without registering a keyframe", (): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			expect(() => selection.atMillis(1000, { left: Infinity })).toThrow(RangeError);
			expect(keyframes).toHaveLength(0);
		});

		it.each([-1, NaN, Infinity, -Infinity])("rejects invalid temporal positions: %s", (time: number): void => {
			const { selection, keyframes }: ElementSelectionTestContext = createContext();

			expect(() => selection.atMillis(time, { opacity: 0 })).toThrow(RangeError);
			expect(keyframes).toHaveLength(0);
		});
	});
});
