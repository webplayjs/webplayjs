import { describe, expect, it } from "vitest";

import type { CSSProperties } from "@/types/CSSProperties";
import type { NormalizedCSSValue } from "@/types/NormalizedCSSValue";
import { normalizeCSSProperties } from "@/utils/cssNormalization";

describe("cssNormalization", (): void => {
	describe("normalizeCSSProperties", (): void => {
		it("normalizes numeric length values", (): void => {
			const properties: CSSProperties = {
				left: 100,
				width: 200,
				fontSize: 24,
				marginTop: -10
			};

			const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties(properties);

			expect(normalized).toEqual(
				new Map([
					["left", "100px"],
					["width", "200px"],
					["fontSize", "24px"],
					["marginTop", "-10px"]
				])
			);
		});

		it("normalizes unitless numeric values", (): void => {
			const properties: CSSProperties = {
				opacity: 0.5,
				zIndex: 10,
				fontWeight: 600,
				lineHeight: 1.5
			};

			const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties(properties);

			expect(normalized).toEqual(
				new Map([
					["opacity", "0.5"],
					["zIndex", "10"],
					["fontWeight", "600"],
					["lineHeight", "1.5"]
				])
			);
		});

		it("preserves textual CSS values", (): void => {
			const properties: CSSProperties = {
				width: "50%",
				left: "calc(100% - 20px)",
				height: "10rem",
				opacity: "0.5",
				position: "absolute"
			};

			const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties(properties);

			expect(normalized).toEqual(new Map(Object.entries(properties)));
		});

		it("normalizes kebab-case property names", (): void => {
			const properties: CSSProperties = {
				"font-size": 24,
				"background-color": "red",
				"margin-top": 10
			};

			const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties(properties);

			expect(normalized).toEqual(
				new Map([
					["fontSize", "24px"],
					["backgroundColor", "red"],
					["marginTop", "10px"]
				])
			);
		});

		it("normalizes vendor-prefixed property names", (): void => {
			const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties({
				"-webkit-transform": "none"
			});

			expect(normalized.get("webkitTransform")).toBe("none");
		});

		it("normalizes the float property alias", (): void => {
			const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties({
				float: "left"
			});

			expect(normalized.get("cssFloat")).toBe("left");
		});

		it("preserves custom CSS property names and values", (): void => {
			const properties: CSSProperties = {
				"--primaryColor": "red",
				"--custom-spacing": "10px"
			};

			const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties(properties);

			expect(normalized).toEqual(new Map(Object.entries(properties)));
		});

		it("preserves unknown textual CSS declarations", (): void => {
			const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties({
				experimentalProperty: "experimental-value",
				display: "unsupported-value"
			});

			expect(normalized.get("experimentalProperty")).toBe("experimental-value");
			expect(normalized.get("display")).toBe("unsupported-value");
		});

		it("uses the last declaration when property aliases overlap", (): void => {
			const properties: CSSProperties = {
				fontSize: 16,
				"font-size": 24
			};

			const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties(properties);

			expect(normalized.size).toBe(1);
			expect(normalized.get("fontSize")).toBe("24px");
		});

		it("ignores undefined declarations", (): void => {
			const properties: CSSProperties = {
				left: undefined,
				opacity: 1
			};

			const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties(properties);

			expect(normalized).toEqual(new Map([["opacity", "1"]]));
		});

		it("supports empty declarations", (): void => {
			const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties({});

			expect(normalized.size).toBe(0);
		});

		it("rejects numeric values for unsupported properties", (): void => {
			expect(() => normalizeCSSProperties({ position: 100 })).toThrow(TypeError);
		});

		it("rejects invalid declaration value types", (): void => {
			expect(() => normalizeCSSProperties({ opacity: null })).toThrow(TypeError);
			expect(() => normalizeCSSProperties({ opacity: true })).toThrow(TypeError);
			expect(() => normalizeCSSProperties({ opacity: {} })).toThrow(TypeError);
		});

		it("rejects non-finite numeric values", (): void => {
			expect(() => normalizeCSSProperties({ left: NaN })).toThrow(RangeError);
			expect(() => normalizeCSSProperties({ left: Infinity })).toThrow(RangeError);
			expect(() => normalizeCSSProperties({ left: -Infinity })).toThrow(RangeError);
		});

		it("rejects invalid CSS declaration objects", (): void => {
			expect(() => normalizeCSSProperties(null)).toThrow(TypeError);
			expect(() => normalizeCSSProperties([])).toThrow(TypeError);
			expect(() => normalizeCSSProperties("opacity: 1")).toThrow(TypeError);
			expect(() => normalizeCSSProperties(undefined)).toThrow(TypeError);
		});

		describe("transform", (): void => {
			it("preserves textual transformations without parsing them", (): void => {
				const properties: CSSProperties = {
					transform: "translateX(100px) rotate(45deg)"
				};

				const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties(properties);

				expect(normalized.get("transform")).toBe("translateX(100px) rotate(45deg)");
			});

			it("normalizes numeric transformation components", (): void => {
				const properties: CSSProperties = {
					transform: {
						translateX: 100,
						rotate: 45,
						scale: 2,
						skewY: 15,
						perspective: 500
					}
				};

				const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties(properties);

				expect(normalized.get("transform")).toEqual(
					new Map([
						["translateX", "100px"],
						["rotate", "45deg"],
						["scale", "2"],
						["skewY", "15deg"],
						["perspective", "500px"]
					])
				);
			});

			it("preserves textual transformation components", (): void => {
				const properties: CSSProperties = {
					transform: {
						translateX: "50%",
						rotate: "0.5turn",
						scale: "1.5"
					}
				};

				const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties(properties);

				expect(normalized.get("transform")).toEqual(
					new Map([
						["translateX", "50%"],
						["rotate", "0.5turn"],
						["scale", "1.5"]
					])
				);
			});

			it("preserves transformation component insertion order", (): void => {
				const properties: CSSProperties = {
					transform: {
						rotate: 90,
						scale: 2,
						translateX: 100
					}
				};

				const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties(properties);
				const transform: NormalizedCSSValue | undefined = normalized.get("transform");

				if (transform === undefined || typeof transform === "string") {
					throw new Error("Expected a structured transformation.");
				}

				expect([...transform.keys()]).toEqual(["rotate", "scale", "translateX"]);
			});

			it("ignores undefined transformation components", (): void => {
				const properties: CSSProperties = {
					transform: {
						rotate: undefined,
						scale: 2
					}
				};

				const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties(properties);

				expect(normalized.get("transform")).toEqual(new Map([["scale", "2"]]));
			});

			it("ignores empty structured transformations", (): void => {
				const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties({
					transform: {}
				});

				expect(normalized.has("transform")).toBe(false);
			});

			it("rejects invalid structured transformation objects", (): void => {
				expect(() => normalizeCSSProperties({ transform: null })).toThrow(TypeError);
				expect(() => normalizeCSSProperties({ transform: [] })).toThrow(TypeError);
				expect(() => normalizeCSSProperties({ transform: 100 })).toThrow(TypeError);
			});

			it("rejects unknown structured transformation components", (): void => {
				expect(() => normalizeCSSProperties({ transform: { unknown: 100 } })).toThrow(TypeError);
			});

			it("rejects invalid transformation component values", (): void => {
				expect(() => normalizeCSSProperties({ transform: { rotate: true } })).toThrow(TypeError);
				expect(() => normalizeCSSProperties({ transform: { scale: null } })).toThrow(TypeError);
			});

			it("rejects non-finite transformation values", (): void => {
				expect(() => normalizeCSSProperties({ transform: { rotate: NaN } })).toThrow(RangeError);
				expect(() => normalizeCSSProperties({ transform: { scale: Infinity } })).toThrow(RangeError);
			});
		});
	});
});
