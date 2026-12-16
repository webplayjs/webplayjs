import { describe, expect, it } from "vitest";

import { Clock } from "@/core/Clock";
import { EventEmitter } from "@/core/EventEmitter";
import { Scheduler } from "@/core/Scheduler";
import type { Unsubscribe } from "@/types/Unsubscribe";

import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

interface IntegrationEvents {
	progress: [currentTime: number, deltaTime: number];
	finish: [];
}

describe("EventSystem", (): void => {
	it("delivers temporal updates through events", (): void => {
		const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
		const scheduler: Scheduler = new Scheduler({
			environment,
			timeSource: environment.timeSource
		});
		const clock: Clock = new Clock(environment.timeSource);
		const emitter: EventEmitter<IntegrationEvents> = new EventEmitter<IntegrationEvents>();
		const samples: number[][] = [];

		emitter.on("progress", (currentTime, deltaTime): void => {
			samples.push([currentTime, deltaTime]);
		});

		clock.start();

		scheduler.subscribe((...[, deltaTime]): void => {
			emitter.emit("progress", clock.currentTime, deltaTime);
		});

		environment.advanceTime(16);
		environment.runFrame();

		environment.advanceTime(34);
		environment.runFrame();

		environment.advanceTime(950);
		environment.runFrame();

		expect(samples).toEqual([
			[16, 16],
			[50, 34],
			[1000, 950]
		]);

		scheduler.clear();
		emitter.clear();
	});

	it("coordinates scheduled completion through one-shot events", (): void => {
		const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
		const scheduler: Scheduler = new Scheduler({
			environment,
			timeSource: environment.timeSource
		});
		const clock: Clock = new Clock(environment.timeSource);
		const emitter: EventEmitter<IntegrationEvents> = new EventEmitter<IntegrationEvents>();
		const samples: number[] = [];
		const completionTimes: number[] = [];

		clock.start();

		const id: number = scheduler.subscribe((): void => {
			samples.push(clock.currentTime);
		});

		emitter.once("finish", (): void => {
			completionTimes.push(clock.currentTime);

			clock.pause();
			scheduler.cancel(id);
		});

		scheduler.schedule((): void => {
			emitter.emit("finish");
		}, 100);

		environment.advanceTime(50);
		environment.runFrame();

		environment.advanceTime(50);
		environment.runFrame();

		environment.advanceTime(100);
		environment.runFrame();

		expect(samples).toEqual([50, 100]);
		expect(completionTimes).toEqual([100]);
		expect(clock.currentTime).toBe(100);
		expect(clock.isRunning).toBe(false);
		expect(scheduler.isRunning).toBe(false);
		expect(emitter.size).toBe(0);
		expect(environment.pendingFrameCount).toBe(0);
		expect(environment.pendingTimeoutCount).toBe(0);
		expect(environment.visibilityListenerCount).toBe(0);
	});

	it("isolates event listener errors from scheduler execution", (): void => {
		const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
		const schedulerErrors: unknown[] = [];
		const listenerErrors: unknown[] = [];
		const samples: number[] = [];

		const scheduler: Scheduler = new Scheduler({
			environment,
			timeSource: environment.timeSource,
			onError: (error): void => {
				schedulerErrors.push(error);
			}
		});

		const clock: Clock = new Clock(environment.timeSource);
		const emitter: EventEmitter<IntegrationEvents> = new EventEmitter<IntegrationEvents>({
			onError: (error): void => {
				listenerErrors.push(error);
			}
		});

		const error: Error = new Error("Listener failed");

		emitter.on("progress", (): void => {
			throw error;
		});

		emitter.on("progress", (currentTime): void => {
			samples.push(currentTime);
		});

		clock.start();

		scheduler.subscribe((...[, deltaTime]): void => {
			emitter.emit("progress", clock.currentTime, deltaTime);
		});

		environment.advanceTime(100);
		environment.runFrame();

		environment.advanceTime(100);
		environment.runFrame();

		expect(samples).toEqual([100, 200]);
		expect(listenerErrors).toEqual([error, error]);
		expect(schedulerErrors).toEqual([]);
		expect(scheduler.isRunning).toBe(true);
		expect(clock.currentTime).toBe(200);

		scheduler.clear();
		emitter.clear();
	});

	it("continues temporal execution without waiting for asynchronous listeners", async (): Promise<void> => {
		const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
		const scheduler: Scheduler = new Scheduler({
			environment,
			timeSource: environment.timeSource
		});
		const clock: Clock = new Clock(environment.timeSource);
		const emitter: EventEmitter<IntegrationEvents> = new EventEmitter<IntegrationEvents>();
		const started: number[] = [];
		const completed: number[] = [];

		emitter.on("progress", async (currentTime): Promise<void> => {
			started.push(currentTime);

			await Promise.resolve();

			completed.push(currentTime);
		});

		clock.start();

		scheduler.subscribe((...[, deltaTime]): void => {
			emitter.emit("progress", clock.currentTime, deltaTime);
		});

		environment.advanceTime(100);
		environment.runFrame();

		environment.advanceTime(100);
		environment.runFrame();

		expect(started).toEqual([100, 200]);
		expect(completed).toEqual([]);
		expect(clock.currentTime).toBe(200);
		expect(scheduler.isRunning).toBe(true);

		await Promise.resolve();

		expect(completed).toEqual([100, 200]);

		scheduler.clear();
		emitter.clear();
	});

	it("preserves independent component lifecycles", (): void => {
		const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
		const scheduler: Scheduler = new Scheduler({
			environment,
			timeSource: environment.timeSource
		});
		const clock: Clock = new Clock(environment.timeSource);
		const emitter: EventEmitter<IntegrationEvents> = new EventEmitter<IntegrationEvents>();
		const samples: number[] = [];

		const unsubscribe: Unsubscribe = emitter.on("progress", (currentTime): void => {
			samples.push(currentTime);
		});

		clock.start();

		scheduler.subscribe((...[, deltaTime]): void => {
			emitter.emit("progress", clock.currentTime, deltaTime);
		});

		environment.advanceTime(100);
		environment.runFrame();

		emitter.clear();

		environment.advanceTime(100);
		environment.runFrame();

		expect(samples).toEqual([100]);
		expect(emitter.size).toBe(0);
		expect(scheduler.isRunning).toBe(true);
		expect(clock.currentTime).toBe(200);

		emitter.on("progress", (currentTime): void => {
			samples.push(currentTime);
		});

		unsubscribe();

		environment.advanceTime(100);
		environment.runFrame();

		scheduler.clear();

		expect(samples).toEqual([100, 300]);
		expect(emitter.size).toBe(1);
		expect(scheduler.isRunning).toBe(false);
		expect(environment.pendingFrameCount).toBe(0);
		expect(environment.visibilityListenerCount).toBe(0);

		environment.advanceTime(100);

		expect(clock.currentTime).toBe(400);
		expect(clock.isRunning).toBe(true);

		emitter.emit("progress", clock.currentTime, 100);

		expect(samples).toEqual([100, 300, 400]);

		emitter.clear();
	});
});
