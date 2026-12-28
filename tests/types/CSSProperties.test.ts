import { describe, expectTypeOf, it } from "vitest";

import type { CSSTransform } from "@/interfaces/CSSTransform";
import type { CSSProperties } from "@/types/CSSProperties";

describe("CSSProperties", (): void => {
	describe("property names", (): void => {
		it("supports native CSS property names", (): void => {
			expectTypeOf<CSSProperties["position"]>().toEqualTypeOf<string | undefined>();
			expectTypeOf<CSSProperties["backgroundColor"]>().toEqualTypeOf<string | undefined>();
		});

		it("supports kebab-case property names", (): void => {
			expectTypeOf<CSSProperties["background-color"]>().toEqualTypeOf<string | undefined>();
			expectTypeOf<CSSProperties["font-size"]>().toEqualTypeOf<string | number | undefined>();
		});

		it("supports custom CSS properties", (): void => {
			expectTypeOf<CSSProperties["--custom-color"]>().toEqualTypeOf<string | undefined>();
		});

		it("excludes CSS declaration methods and metadata", (): void => {
			expectTypeOf<
				Extract<keyof CSSProperties, "cssText" | "length" | "parentRule" | "getPropertyValue" | "setProperty">
			>().toBeNever();
		});
	});

	describe("property values", (): void => {
		it("supports numeric length values", (): void => {
			expectTypeOf<CSSProperties["left"]>().toEqualTypeOf<string | number | undefined>();
			expectTypeOf<CSSProperties["width"]>().toEqualTypeOf<string | number | undefined>();
		});

		it("supports unitless numeric values", (): void => {
			expectTypeOf<CSSProperties["opacity"]>().toEqualTypeOf<string | number | undefined>();
			expectTypeOf<CSSProperties["zIndex"]>().toEqualTypeOf<string | number | undefined>();
		});

		it("restricts unsupported numeric properties to strings", (): void => {
			expectTypeOf<CSSProperties["position"]>().toEqualTypeOf<string | undefined>();
			expectTypeOf<CSSProperties["display"]>().toEqualTypeOf<string | undefined>();
			expectTypeOf<CSSProperties["color"]>().toEqualTypeOf<string | undefined>();
		});
	});

	describe("transform", (): void => {
		it("supports CSS strings and structured transformations", (): void => {
			expectTypeOf<CSSProperties["transform"]>().toEqualTypeOf<string | CSSTransform | undefined>();
		});

		it("supports numeric and textual transformation values", (): void => {
			expectTypeOf<CSSTransform["translateX"]>().toEqualTypeOf<string | number | undefined>();
			expectTypeOf<CSSTransform["rotate"]>().toEqualTypeOf<string | number | undefined>();
			expectTypeOf<CSSTransform["scale"]>().toEqualTypeOf<string | number | undefined>();
		});
	});
});
