import { describe, expect, it } from "vitest";

import { Clock } from "@/core/Clock";
import { Scheduler } from "@/core/Scheduler";

import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

const createScheduler = (environment: FakeSchedulerEnvironment): Scheduler => {
	return new Scheduler({
		environment,
		timeSource: environment.timeSource
	});
};

describe("TemporalCore", () => {
	describe("synchronization", () => {
		it("keeps multiple clocks synchronized using a shared time source", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const firstClock: Clock = new Clock(environment.timeSource);
			const secondClock: Clock = new Clock(environment.timeSource);
			const samples: number[][] = [];

			scheduler.subscribe((timestamp): void => {
				samples.push([timestamp, firstClock.currentTime, secondClock.currentTime]);
			});

			firstClock.start();
			secondClock.start();

			environment.advanceTime(16.25);
			environment.runFrame();

			environment.advanceTime(33.75);
			environment.runFrame();

			expect(samples).toEqual([
				[16.25, 16.25, 16.25],
				[50, 50, 50]
			]);
		});

		it("preserves independent clock origins", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const firstClock: Clock = new Clock(environment.timeSource);
			const secondClock: Clock = new Clock(environment.timeSource);
			const samples: number[][] = [];

			firstClock.start();

			environment.advanceTime(500);

			secondClock.start();

			scheduler.subscribe((): void => {
				samples.push([firstClock.currentTime, secondClock.currentTime]);
			});

			environment.advanceTime(1000);
			environment.runFrame();

			environment.advanceTime(500);
			environment.runFrame();

			expect(samples).toEqual([
				[1500, 1000],
				[2000, 1500]
			]);
		});
	});

	describe("playback control", () => {
		it("pauses and resumes clocks independently", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const firstClock: Clock = new Clock(environment.timeSource);
			const secondClock: Clock = new Clock(environment.timeSource);
			const samples: number[][] = [];

			firstClock.start();
			secondClock.start();

			scheduler.subscribe((): void => {
				samples.push([firstClock.currentTime, secondClock.currentTime]);
			});

			environment.advanceTime(1000);
			environment.runFrame();

			firstClock.pause();

			environment.advanceTime(2000);
			environment.runFrame();

			firstClock.start();

			environment.advanceTime(500);
			environment.runFrame();

			expect(samples).toEqual([
				[1000, 1000],
				[1000, 3000],
				[1500, 3500]
			]);

			expect(scheduler.isRunning).toBe(true);
		});

		it("seeks and resets clocks without affecting scheduler timestamps", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const clock: Clock = new Clock(environment.timeSource);
			const samples: number[][] = [];

			clock.start();

			scheduler.subscribe((timestamp, deltaTime): void => {
				samples.push([timestamp, deltaTime, clock.currentTime]);
			});

			environment.advanceTime(1000);
			environment.runFrame();

			clock.seek(5000);

			environment.advanceTime(500);
			environment.runFrame();

			clock.reset();

			environment.advanceTime(250);
			environment.runFrame();

			expect(samples).toEqual([
				[1000, 1000, 1000],
				[1500, 500, 5500],
				[1750, 250, 250]
			]);

			expect(clock.isRunning).toBe(true);
			expect(scheduler.isRunning).toBe(true);
		});
	});

	describe("temporal accuracy", () => {
		it("preserves elapsed time across dropped frames", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const clock: Clock = new Clock(environment.timeSource);
			const samples: number[][] = [];

			clock.start();

			scheduler.subscribe((timestamp, deltaTime): void => {
				samples.push([timestamp, deltaTime, clock.currentTime]);
			});

			environment.advanceTime(16.25);
			environment.runFrame();

			environment.advanceTime(983.75);

			expect(clock.currentTime).toBe(1000);
			expect(samples).toHaveLength(1);

			environment.runFrame();

			environment.advanceTime(16.5);
			environment.runFrame();

			expect(samples).toEqual([
				[16.25, 16.25, 16.25],
				[1000, 983.75, 1000],
				[1016.5, 16.5, 1016.5]
			]);
		});

		it("preserves clock continuity across visibility changes", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const clock: Clock = new Clock(environment.timeSource);
			const samples: number[][] = [];

			clock.start();

			scheduler.subscribe((timestamp, deltaTime): void => {
				samples.push([timestamp, deltaTime, clock.currentTime]);
			});

			environment.advanceTime(16);
			environment.runFrame();

			environment.setVisible(false);

			environment.advanceTime(100);
			environment.runDueTimeouts();

			environment.advanceTime(300);
			environment.runDueTimeouts();

			environment.setVisible(true);

			environment.advanceTime(16);
			environment.runFrame();

			expect(samples).toEqual([
				[16, 16, 16],
				[116, 100, 116],
				[416, 300, 416],
				[432, 16, 432]
			]);

			expect(environment.pendingFrameCount).toBe(1);
			expect(environment.pendingTimeoutCount).toBe(0);
		});

		it("reads the current clock position during external ticks", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const clock: Clock = new Clock(environment.timeSource);
			const samples: number[][] = [];

			clock.start();

			scheduler.subscribe((timestamp, deltaTime): void => {
				samples.push([timestamp, deltaTime, clock.currentTime]);
			});

			environment.advanceTime(10);

			scheduler.tick();

			environment.advanceTime(5);

			expect(samples).toHaveLength(0);

			environment.flushMicrotasks();

			expect(samples).toEqual([[15, 15, 15]]);

			expect(environment.pendingFrameCount).toBe(1);

			environment.advanceTime(5);
			environment.runFrame();

			expect(samples).toEqual([
				[15, 15, 15],
				[20, 5, 20]
			]);
		});
	});

	describe("isolation", () => {
		it("isolates independent schedulers sharing the same environment", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const firstScheduler: Scheduler = createScheduler(environment);
			const secondScheduler: Scheduler = createScheduler(environment);
			const firstClock: Clock = new Clock(environment.timeSource);
			const secondClock: Clock = new Clock(environment.timeSource);
			const firstSamples: number[] = [];
			const secondSamples: number[] = [];

			firstClock.start();
			secondClock.start();

			firstScheduler.subscribe((): void => {
				firstSamples.push(firstClock.currentTime);
			});

			secondScheduler.subscribe((): void => {
				secondSamples.push(secondClock.currentTime);
			});

			environment.advanceTime(100);
			environment.runFrame();

			firstScheduler.clear();

			expect(environment.pendingFrameCount).toBe(1);
			expect(environment.visibilityListenerCount).toBe(1);

			environment.advanceTime(100);
			environment.runFrame();

			expect(firstSamples).toEqual([100]);
			expect(secondSamples).toEqual([100, 200]);

			expect(firstScheduler.isRunning).toBe(false);
			expect(secondScheduler.isRunning).toBe(true);

			expect(firstClock.currentTime).toBe(200);
			expect(secondClock.currentTime).toBe(200);
		});
	});

	describe("resource management", () => {
		it("releases scheduler resources without interrupting clock progression", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const clock: Clock = new Clock(environment.timeSource);
			const samples: number[] = [];

			clock.start();

			const id: number = scheduler.subscribe((): void => {
				samples.push(clock.currentTime);
			});

			environment.advanceTime(100);
			environment.runFrame();

			scheduler.cancel(id);

			expect(scheduler.size).toBe(0);
			expect(scheduler.isRunning).toBe(false);

			expect(environment.pendingFrameCount).toBe(0);
			expect(environment.pendingTimeoutCount).toBe(0);
			expect(environment.pendingMicrotaskCount).toBe(0);
			expect(environment.visibilityListenerCount).toBe(0);

			environment.advanceTime(900);

			expect(clock.currentTime).toBe(1000);
			expect(clock.isRunning).toBe(true);

			scheduler.subscribe((): void => {
				samples.push(clock.currentTime);
			});

			environment.advanceTime(500);
			environment.runFrame();

			expect(samples).toEqual([100, 1500]);

			scheduler.clear();

			expect(environment.pendingFrameCount).toBe(0);
			expect(environment.visibilityListenerCount).toBe(0);
		});
	});
});
