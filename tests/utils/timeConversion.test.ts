import { describe, expect, it } from "vitest";

import type { TimeValue } from "@/types/TimeValue";
import { normalizeMillis, toMillis } from "@/utils/timeConversion";

const NUMERIC_CASES: [TimeValue, number][] = [
	[0, 0],
	[1, 1000],
	[2.5, 2500],
	[-5, -5000],
	[-0, 0]
];

const UNIT_CASES: [TimeValue, number][] = [
	["0s", 0],
	["30s", 30000],
	["250ms", 250],
	["0.125ms", 0.125],
	[".5ms", 0.5],
	["1m", 60000],
	["1.5m", 90000],
	["1h", 3600000],
	["1d", 86400000],
	["1w", 604800000],
	["1m 30s", 90000],
	["1m30s", 90000],
	["1s 250ms", 1250],
	["30s 1m", 90000],
	["1H 30M", 5400000],
	["1 m 30 s", 90000],
	[" 2s ", 2000],
	["-1m 30s", -90000],
	["+2s", 2000],
	["-0s", 0]
];

const NPT_CASES: [TimeValue, number][] = [
	["0", 0],
	["90", 90000],
	["2.5", 2500],
	["00:30", 30000],
	["01:30", 90000],
	["01:30.500", 90500],
	["00:01:30", 90000],
	["1:02:30", 3750000],
	["-01:30", -90000],
	["59:59", 3599000],
	["25:00:00", 90000000]
];

const ISO_CASES: [TimeValue, number][] = [
	["PT0S", 0],
	["PT30S", 30000],
	["PT1M30S", 90000],
	["PT1H", 3600000],
	["PT1H30M", 5400000],
	["PT1H2M30.500S", 3750500],
	["P1D", 86400000],
	["P2DT1H", 176400000],
	["P1W", 604800000],
	["-PT1M30S", -90000]
];

const INVALID_FORMATS: string[] = [
	"",
	" ",
	"-",
	"+",
	"hello",
	"1:30",
	"60:00",
	"00:60",
	"00:01:60",
	"1..5s",
	"1m -30s",
	"1m 2m",
	"1M 2m",
	"1 month",
	"1s invalid",
	"1m 30",
	"1e3s",
	"NaN",
	"Infinity",
	"0x10",
	"P",
	"PT",
	"P1DT",
	"P1Y",
	"P1M",
	"P1W2D",
	"PT1.5M",
	"PT1H2H"
];

describe("timeConversion", (): void => {
	describe("toMillis", (): void => {
		it.each(NUMERIC_CASES)("converts numeric seconds %s into %s milliseconds", (input, expected): void => {
			const result: number = toMillis(input);

			expect(result).toBe(expected);
		});

		it.each(UNIT_CASES)("converts unit duration %s into %s milliseconds", (input, expected): void => {
			const result: number = toMillis(input);

			expect(result).toBe(expected);
		});

		it.each(NPT_CASES)("converts normal play time %s into %s milliseconds", (input, expected): void => {
			const result: number = toMillis(input);

			expect(result).toBe(expected);
		});

		it.each(ISO_CASES)("converts ISO duration %s into %s milliseconds", (input, expected): void => {
			const result: number = toMillis(input);

			expect(result).toBe(expected);
		});

		it.each(INVALID_FORMATS)("rejects invalid time format %s", (input): void => {
			expect(() => toMillis(input)).toThrow(RangeError);
		});

		it.each([NaN, Infinity, -Infinity])("rejects non-finite numeric values", (input): void => {
			expect(() => toMillis(input)).toThrow(RangeError);
		});

		it("rejects numeric conversion overflow", (): void => {
			expect(() => toMillis(Number.MAX_VALUE)).toThrow(RangeError);
		});

		it("rejects textual conversion overflow", (): void => {
			const input: string = `${"9".repeat(400)}s`;

			expect(() => toMillis(input)).toThrow(RangeError);
		});

		it.each([null, undefined, true, {}, []])("rejects unsupported input types", (input): void => {
			expect(() => toMillis(input)).toThrow(TypeError);
		});
	});

	describe("normalizeMillis", (): void => {
		it.each([0, 1, 250, -250, 0.125])("preserves finite milliseconds %s", (input): void => {
			const result: number = normalizeMillis(input);

			expect(result).toBe(input);
		});

		it("normalizes negative zero", (): void => {
			const result: number = normalizeMillis(-0);

			expect(result).toBe(0);
		});

		it.each([NaN, Infinity, -Infinity])("rejects non-finite milliseconds", (input): void => {
			expect(() => normalizeMillis(input)).toThrow(RangeError);
		});

		it.each(["250", null, undefined, true, {}, []])("rejects non-numeric milliseconds", (input): void => {
			expect(() => normalizeMillis(input)).toThrow(TypeError);
		});
	});
});
