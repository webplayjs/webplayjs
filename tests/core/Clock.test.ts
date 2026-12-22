import { describe, expect, it } from "vitest";

import { Clock } from "@/core/Clock";

describe("Clock", () => {
	describe("constructor", () => {
		it("initializes with zero time and a paused state", (): void => {
			const clock: Clock = new Clock();

			expect(clock.currentTime).toBe(0);
			expect(clock.isRunning).toBe(false);
		});

		it("uses the default temporal source", (): void => {
			const clock: Clock = new Clock();
			const before: number = performance.now();

			clock.start();
			const currentTime: number = clock.currentTime;
			const after: number = performance.now();

			expect(currentTime).toBeGreaterThanOrEqual(0);
			expect(currentTime).toBeLessThanOrEqual(after - before);
		});
	});

	describe("currentTime", () => {
		it("returns elapsed time while running", (): void => {
			let time: number = 1000;
			const clock: Clock = new Clock((): number => time);

			clock.start();
			time = 3500;

			expect(clock.currentTime).toBe(2500);
		});

		it("preserves fractional milliseconds", (): void => {
			let time: number = 1000.25;
			const clock: Clock = new Clock((): number => time);

			clock.start();
			time = 1016.75;

			expect(clock.currentTime).toBe(16.5);
		});

		it("does not advance while paused", (): void => {
			let time: number = 1000;
			const clock: Clock = new Clock((): number => time);

			time = 5000;

			expect(clock.currentTime).toBe(0);
		});
	});

	describe("isRunning", () => {
		it("returns true after starting", (): void => {
			const clock: Clock = new Clock((): number => 0);

			clock.start();

			expect(clock.isRunning).toBe(true);
		});

		it("returns false after pausing", (): void => {
			const clock: Clock = new Clock((): number => 0);

			clock.start();
			clock.pause();

			expect(clock.isRunning).toBe(false);
		});
	});

	describe("start", () => {
		it("preserves the temporal reference when already running", (): void => {
			let time: number = 1000;
			const clock: Clock = new Clock((): number => time);

			clock.start();
			time = 2000;
			clock.start();
			time = 3000;

			expect(clock.currentTime).toBe(2000);
		});

		it("resumes from the paused position", (): void => {
			let time: number = 0;
			const clock: Clock = new Clock((): number => time);

			clock.start();
			time = 3000;
			clock.pause();

			time = 8000;
			clock.start();
			time = 10000;

			expect(clock.currentTime).toBe(5000);
			expect(clock.isRunning).toBe(true);
		});

		it("excludes elapsed time across multiple pauses", (): void => {
			let time: number = 0;
			const clock: Clock = new Clock((): number => time);

			clock.start();
			time = 1000;
			clock.pause();

			time = 5000;
			clock.start();
			time = 7000;
			clock.pause();

			time = 10000;
			clock.start();
			time = 11500;

			expect(clock.currentTime).toBe(4500);
		});

		it("starts playback from an explicit source timestamp", (): void => {
			const clock: Clock = new Clock((): number => 2300);

			clock.start(2000);

			expect(clock.currentTime).toBe(300);
			expect(clock.isRunning).toBe(true);
		});
	});

	describe("pause", () => {
		it("freezes the current time", (): void => {
			let time: number = 0;
			const clock: Clock = new Clock((): number => time);

			clock.start();
			time = 2500;
			clock.pause();
			time = 5000;

			expect(clock.currentTime).toBe(2500);
			expect(clock.isRunning).toBe(false);
		});

		it("preserves the position when already paused", (): void => {
			let time: number = 0;
			const clock: Clock = new Clock((): number => time);

			clock.start();
			time = 1000;
			clock.pause();

			time = 5000;
			clock.pause();

			expect(clock.currentTime).toBe(1000);
		});

		it("pauses playback at an explicit source timestamp", (): void => {
			const clock: Clock = new Clock((): number => 2300);

			clock.start(2000);
			clock.pause(2200);

			expect(clock.currentTime).toBe(200);
			expect(clock.isRunning).toBe(false);
		});
	});

	describe("seek", () => {
		it("sets the position while paused", (): void => {
			const clock: Clock = new Clock((): number => 0);

			clock.seek(2500.25);

			expect(clock.currentTime).toBe(2500.25);
			expect(clock.isRunning).toBe(false);
		});

		it("sets the position while running", (): void => {
			let time: number = 0;
			const clock: Clock = new Clock((): number => time);

			clock.start();
			time = 1000;
			clock.seek(5000.25);

			expect(clock.currentTime).toBe(5000.25);
			expect(clock.isRunning).toBe(true);

			time = 2000;

			expect(clock.currentTime).toBe(6000.25);
		});

		it("seeks backwards while running", (): void => {
			let time: number = 0;
			const clock: Clock = new Clock((): number => time);

			clock.start();
			time = 5000;
			clock.seek(1000);

			expect(clock.currentTime).toBe(1000);

			time = 6000;

			expect(clock.currentTime).toBe(2000);
		});

		it("starts from a previously assigned position", (): void => {
			let time: number = 1000;
			const clock: Clock = new Clock((): number => time);

			clock.seek(5000);
			clock.start();
			time = 2000;

			expect(clock.currentTime).toBe(6000);
		});

		it.each([-1, Number.NaN, Infinity, -Infinity])("rejects an invalid position: %s", (time: number): void => {
			const clock: Clock = new Clock((): number => 0);

			expect((): void => clock.seek(time)).toThrow(RangeError);
		});

		it("preserves the position after an invalid seek", (): void => {
			const clock: Clock = new Clock((): number => 0);

			clock.seek(1500);

			expect((): void => clock.seek(-100)).toThrow(RangeError);
			expect(clock.currentTime).toBe(1500);
			expect(clock.isRunning).toBe(false);
		});

		it("seeks using an explicit source timestamp", (): void => {
			const clock: Clock = new Clock((): number => 2300);

			clock.start(2000);
			clock.seek(750, 2200);

			expect(clock.currentTime).toBe(850);
			expect(clock.isRunning).toBe(true);
		});
	});

	describe("reset", () => {
		it("resets the position while paused", (): void => {
			const clock: Clock = new Clock((): number => 0);

			clock.seek(5000);
			clock.reset();

			expect(clock.currentTime).toBe(0);
			expect(clock.isRunning).toBe(false);
		});

		it("resets the position while preserving the running state", (): void => {
			let time: number = 0;
			const clock: Clock = new Clock((): number => time);

			clock.start();
			time = 5000;
			clock.reset();

			expect(clock.currentTime).toBe(0);
			expect(clock.isRunning).toBe(true);

			time = 6000;

			expect(clock.currentTime).toBe(1000);
		});
	});

	describe("stop", () => {
		it("resets the position and pauses the clock", (): void => {
			let time: number = 0;
			const clock: Clock = new Clock((): number => time);

			clock.start();
			time = 5000;
			clock.stop();
			time = 10000;

			expect(clock.currentTime).toBe(0);
			expect(clock.isRunning).toBe(false);
		});

		it("resets an already paused clock", (): void => {
			const clock: Clock = new Clock((): number => 0);

			clock.seek(5000);
			clock.stop();

			expect(clock.currentTime).toBe(0);
			expect(clock.isRunning).toBe(false);
		});

		it("preserves the stopped state across consecutive calls", (): void => {
			const clock: Clock = new Clock((): number => 0);

			clock.stop();
			clock.stop();

			expect(clock.currentTime).toBe(0);
			expect(clock.isRunning).toBe(false);
		});

		it("resets running playback at an explicit source timestamp", (): void => {
			const clock: Clock = new Clock((): number => 2300);

			clock.start(2000);
			clock.reset(2250);

			expect(clock.currentTime).toBe(50);
			expect(clock.isRunning).toBe(true);
		});
	});

	describe("getTimeAt", (): void => {
		it("resolves elapsed time using an explicit source timestamp", (): void => {
			const clock: Clock = new Clock((): number => 2300);

			clock.start(2000);

			expect(clock.getTimeAt(2200)).toBe(200);
			expect(clock.currentTime).toBe(300);
		});

		it("preserves the position of a paused clock", (): void => {
			const clock: Clock = new Clock((): number => 2300);

			clock.seek(500);

			expect(clock.getTimeAt(2200)).toBe(500);
		});
	});
});
