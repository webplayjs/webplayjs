import { describe, expect, it } from "vitest";

import { Clock } from "@/core/Clock";

describe("Clock", (): void => {
	describe("constructor", (): void => {
		it("starts at zero", (): void => {
			const clock: Clock = new Clock();

			expect(clock.currentTime).toBe(0);
		});
	});

	describe("advance", (): void => {
		it("advances the current time", (): void => {
			const clock: Clock = new Clock();

			clock.advance(1000);
			clock.advance(500);

			expect(clock.currentTime).toBe(1500);
		});
	});

	describe("seek", (): void => {
		it("sets the current time", (): void => {
			const clock: Clock = new Clock();

			clock.seek(5000);

			expect(clock.currentTime).toBe(5000);
		});

		it("supports seeking backwards", (): void => {
			const clock: Clock = new Clock();
			clock.seek(5000);

			clock.seek(2000);

			expect(clock.currentTime).toBe(2000);
		});

		it("rejects negative time values", (): void => {
			const clock: Clock = new Clock();

			expect((): void => clock.seek(-1)).toThrow(RangeError);
		});

		it("rejects NaN", (): void => {
			const clock: Clock = new Clock();

			expect((): void => clock.seek(NaN)).toThrow(RangeError);
		});

		it("rejects infinite time values", (): void => {
			const clock: Clock = new Clock();

			expect((): void => clock.seek(Infinity)).toThrow(RangeError);
		});
	});

	describe("reset", (): void => {
		it("resets the current time", (): void => {
			const clock: Clock = new Clock();
			clock.advance(5000);

			clock.reset();

			expect(clock.currentTime).toBe(0);
		});
	});
});
