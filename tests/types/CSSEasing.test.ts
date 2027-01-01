import { describe, expectTypeOf, it } from "vitest";

import type { ElementAnimationOptions } from "@/interfaces/ElementAnimationOptions";
import type { CSSEasing } from "@/types/CSSEasing";

describe("CSSEasing", (): void => {
	it("accepts predefined CSS easing keywords", (): void => {
		expectTypeOf<"linear">().toExtend<CSSEasing>();
		expectTypeOf<"ease-in-out">().toExtend<CSSEasing>();
		expectTypeOf<"step-end">().toExtend<CSSEasing>();
	});

	it("accepts custom CSS easing functions", (): void => {
		expectTypeOf<"cubic-bezier(0.4, 0, 0.2, 1)">().toExtend<CSSEasing>();
		expectTypeOf<"steps(5, end)">().toExtend<CSSEasing>();
		expectTypeOf<"linear(0, 0.5, 1)">().toExtend<CSSEasing>();
	});

	it("accepts dynamically defined easing values", (): void => {
		expectTypeOf<string>().toExtend<CSSEasing>();
	});

	it("rejects numeric easing values", (): void => {
		expectTypeOf<number>().not.toExtend<CSSEasing>();
	});

	it("is exposed through element animation options", (): void => {
		expectTypeOf<ElementAnimationOptions["easing"]>().toEqualTypeOf<CSSEasing | undefined>();
	});
});
