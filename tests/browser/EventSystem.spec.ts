import { expect, test } from "@playwright/test";

import type { Clock } from "@/core/Clock";
import type { EventEmitter } from "@/core/EventEmitter";
import type { Scheduler } from "@/core/Scheduler";

interface BrowserEvents {
	play: [];
	progress: [currentTime: number, deltaTime: number];
	finish: [];
}

interface AsyncEmissionResult {
	immediate: string[];
	completed: string[];
}

interface ErrorHandlingResult {
	errors: string[];
	order: string[];
	unhandledRejections: number;
}

interface TemporalIntegrationResult {
	samples: [number, number][];
	completionCount: number;
	currentTime: number;
	clockRunning: boolean;
	schedulerRunning: boolean;
	schedulerSize: number;
	emitterSize: number;
}

test.describe("EventSystem", (): void => {
	test.beforeEach(async ({ page }): Promise<void> => {
		await page.goto("/tests/browser/fixtures/index.html");
		await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
	});

	test("executes reentrant emissions immediately in registration order", async ({ page }): Promise<void> => {
		const result: string[] = await page.evaluate((): string[] => {
			const emitter: EventEmitter<BrowserEvents> = new window.temporalCore.eventEmitterClass<BrowserEvents>();

			const order: string[] = [];

			emitter.once("play", (): void => {
				order.push("A");

				emitter.on("play", (): void => {
					order.push("C");
				});

				emitter.emit("play");

				order.push("D");
			});

			emitter.on("play", (): void => {
				order.push("B");
			});

			emitter.emit("play");

			emitter.clear();

			return order;
		});

		expect(result).toEqual(["A", "B", "C", "D", "B"]);
	});

	test("dispatches asynchronous listeners without blocking execution", async ({ page }): Promise<void> => {
		const result: AsyncEmissionResult = await page.evaluate(async (): Promise<AsyncEmissionResult> => {
			const emitter: EventEmitter<BrowserEvents> = new window.temporalCore.eventEmitterClass<BrowserEvents>();

			const order: string[] = [];

			emitter.on("play", async (): Promise<void> => {
				order.push("A");

				await Promise.resolve();

				order.push("D");
			});

			emitter.on("play", (): void => {
				order.push("B");
			});

			emitter.emit("play");

			order.push("C");

			const immediate: string[] = [...order];

			await Promise.resolve();

			emitter.clear();

			return {
				immediate,
				completed: order
			};
		});

		expect(result.immediate).toEqual(["A", "B", "C"]);
		expect(result.completed).toEqual(["A", "B", "C", "D"]);
	});

	test("isolates listener and error handler failures", async ({ page }): Promise<void> => {
		const result: ErrorHandlingResult = await page.evaluate(async (): Promise<ErrorHandlingResult> => {
			const errors: string[] = [];
			const order: string[] = [];

			let unhandledRejections: number = 0;

			const handleUnhandledRejection = (): void => {
				unhandledRejections++;
			};

			const emitter: EventEmitter<BrowserEvents> = new window.temporalCore.eventEmitterClass<BrowserEvents>({
				onError: (error, event): Promise<void> => {
					const message: string = error instanceof Error ? error.message : "Unknown error";

					errors.push(`${event}: ${message}`);

					return Promise.reject(new Error("Error handler failed"));
				}
			});

			window.addEventListener("unhandledrejection", handleUnhandledRejection);

			try {
				emitter.on("play", (): void => {
					order.push("A");

					throw new Error("Synchronous failure");
				});

				emitter.on("play", (): Promise<void> => {
					order.push("B");

					return Promise.reject(new Error("Asynchronous failure"));
				});

				emitter.on("play", (): void => {
					order.push("C");
				});

				emitter.emit("play");

				order.push("D");

				await new Promise<void>((resolve): void => {
					window.setTimeout(resolve, 0);
				});

				return {
					errors,
					order,
					unhandledRejections
				};
			} finally {
				window.removeEventListener("unhandledrejection", handleUnhandledRejection);

				emitter.clear();
			}
		});

		expect(result.order).toEqual(["A", "B", "C", "D"]);

		expect(result.errors).toEqual(["play: Synchronous failure", "play: Asynchronous failure"]);

		expect(result.unhandledRejections).toBe(0);
	});

	test("coordinates temporal execution through native browser scheduling", async ({ page }): Promise<void> => {
		const result: TemporalIntegrationResult = await page.evaluate(async (): Promise<TemporalIntegrationResult> => {
			const clock: Clock = new window.temporalCore.clockClass();
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();

			const emitter: EventEmitter<BrowserEvents> = new window.temporalCore.eventEmitterClass<BrowserEvents>();

			const samples: [number, number][] = [];

			let completionCount: number = 0;

			emitter.on("progress", (currentTime, deltaTime): void => {
				samples.push([currentTime, deltaTime]);
			});

			try {
				clock.start();

				await new Promise<void>((resolve): void => {
					const id: number = scheduler.subscribe((...[, deltaTime]): void => {
						emitter.emit("progress", clock.currentTime, deltaTime);

						if (samples.length === 3) {
							emitter.emit("finish");
						}
					});

					emitter.once("finish", (): void => {
						completionCount++;

						clock.pause();
						scheduler.cancel(id);

						resolve();
					});
				});

				return {
					samples,
					completionCount,
					currentTime: clock.currentTime,
					clockRunning: clock.isRunning,
					schedulerRunning: scheduler.isRunning,
					schedulerSize: scheduler.size,
					emitterSize: emitter.size
				};
			} finally {
				clock.stop();
				scheduler.clear();
				emitter.clear();
			}
		});

		expect(result.samples).toHaveLength(3);
		expect(result.completionCount).toBe(1);
		expect(result.clockRunning).toBe(false);
		expect(result.schedulerRunning).toBe(false);
		expect(result.schedulerSize).toBe(0);
		expect(result.emitterSize).toBe(1);

		let previousTime: number = 0;

		for (const [currentTime, deltaTime] of result.samples) {
			expect(currentTime).toBeGreaterThanOrEqual(previousTime);
			expect(deltaTime).toBeGreaterThanOrEqual(0);

			previousTime = currentTime;
		}

		expect(result.currentTime).toBeGreaterThanOrEqual(previousTime);
		expect(result.currentTime).toBeGreaterThan(0);
	});
});
