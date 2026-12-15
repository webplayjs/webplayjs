import { expect, test } from "@playwright/test";

import type { Clock } from "@/core/Clock";
import type { Scheduler } from "@/core/Scheduler";
import type { BrowserSchedulerEnvironment } from "@/environments/BrowserSchedulerEnvironment";

test.describe("TemporalCore", () => {
	test.beforeEach(async ({ page }): Promise<void> => {
		await page.goto("/tests/browser/fixtures/index.html");

		await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
	});

	test("preserves clock progression and paused state", async ({ page }): Promise<void> => {
		const samples: number[] = await page.evaluate(async (): Promise<number[]> => {
			const clock: Clock = new window.temporalCore.clockClass();
			const initialTime: number = clock.currentTime;

			clock.start();

			await new Promise<void>((resolve): void => {
				window.setTimeout(resolve, 30);
			});

			clock.pause();

			const pausedTime: number = clock.currentTime;

			await new Promise<void>((resolve): void => {
				window.setTimeout(resolve, 30);
			});

			const frozenTime: number = clock.currentTime;

			clock.start();

			await new Promise<void>((resolve): void => {
				window.setTimeout(resolve, 30);
			});

			clock.pause();

			const resumedTime: number = clock.currentTime;

			clock.stop();

			return [initialTime, pausedTime, frozenTime, resumedTime, clock.currentTime];
		});

		expect(samples[0]).toBe(0);
		expect(samples[1]).toBeGreaterThan(0);
		expect(samples[2]).toBe(samples[1]);
		expect(samples[3]).toBeGreaterThan(samples[2] ?? 0);
		expect(samples[4]).toBe(0);
	});

	test("executes continuous callbacks using native animation frames", async ({ page }): Promise<void> => {
		const visibility: string = await page.evaluate((): string => document.visibilityState);

		expect(visibility).toBe("visible");

		const samples: number[][] = await page.evaluate(async (): Promise<number[][]> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();
			const frames: number[][] = [];

			try {
				await new Promise<void>((resolve): void => {
					scheduler.subscribe((timestamp, deltaTime, id): void => {
						frames.push([timestamp, deltaTime, id]);

						if (frames.length === 3) {
							scheduler.cancel(id);
							resolve();
						}
					});
				});

				await new Promise<void>((resolve): void => {
					window.requestAnimationFrame((): void => {
						window.requestAnimationFrame((): void => {
							resolve();
						});
					});
				});

				return frames;
			} finally {
				scheduler.clear();
			}
		});

		expect(samples).toHaveLength(3);

		expect(samples[1]?.[0]).toBeGreaterThanOrEqual(samples[0]?.[0] ?? 0);
		expect(samples[2]?.[0]).toBeGreaterThanOrEqual(samples[1]?.[0] ?? 0);

		expect(samples[0]?.[1]).toBeGreaterThanOrEqual(0);
		expect(samples[1]?.[1]).toBeGreaterThanOrEqual(0);
		expect(samples[2]?.[1]).toBeGreaterThanOrEqual(0);

		expect(samples[0]?.[2]).toBe(samples[1]?.[2]);
		expect(samples[1]?.[2]).toBe(samples[2]?.[2]);
	});

	test("executes one-shot callbacks according to deadlines and priorities", async ({ page }): Promise<void> => {
		const result: { order: string[]; deltaTime: number; size: number } = await page.evaluate(
			async (): Promise<{
				order: string[];
				deltaTime: number;
				size: number;
			}> => {
				const scheduler: Scheduler = new window.temporalCore.schedulerClass();
				const order: string[] = [];

				let elapsedTime: number = 0;

				try {
					await new Promise<void>((resolve): void => {
						scheduler.schedule(
							(): void => {
								order.push("low");
								resolve();
							},
							0,
							-10
						);

						scheduler.schedule(
							(): void => {
								order.push("high");
							},
							0,
							10
						);
					});

					await new Promise<void>((resolve): void => {
						scheduler.schedule((...[, deltaTime]): void => {
							order.push("delayed");
							elapsedTime = deltaTime;
							resolve();
						}, 50);
					});

					return {
						order,
						deltaTime: elapsedTime,
						size: scheduler.size
					};
				} finally {
					scheduler.clear();
				}
			}
		);

		expect(result.order).toEqual(["high", "low", "delayed"]);
		expect(result.deltaTime).toBeGreaterThanOrEqual(50);
		expect(result.size).toBe(0);
	});

	test("coalesces external ticks using native microtasks", async ({ page }): Promise<void> => {
		const samples: number[] = await page.evaluate(async (): Promise<number[]> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();

			let executions: number = 0;

			try {
				scheduler.subscribe((): void => {
					executions++;

					scheduler.tick();
				});

				scheduler.tick();
				scheduler.tick();
				scheduler.tick();

				const synchronousExecutions: number = executions;

				await Promise.resolve();

				const asynchronousExecutions: number = executions;

				await Promise.resolve();

				return [synchronousExecutions, asynchronousExecutions, executions];
			} finally {
				scheduler.clear();
			}
		});

		expect(samples).toEqual([0, 1, 1]);
	});

	test("cancels native browser timeouts", async ({ page }): Promise<void> => {
		const executions: number = await page.evaluate(async (): Promise<number> => {
			const environment: BrowserSchedulerEnvironment = new window.temporalCore.environmentClass();

			let count: number = 0;

			const id: number = environment.setTimeout((): void => {
				count++;
			}, 10);

			environment.clearTimeout(id);

			await new Promise<void>((resolve): void => {
				environment.setTimeout(resolve, 50);
			});

			return count;
		});

		expect(executions).toBe(0);
	});

	test("invalidates pending microtasks after scheduler reactivation", async ({ page }): Promise<void> => {
		const samples: number[] = await page.evaluate(async (): Promise<number[]> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();

			let previousExecutions: number = 0;
			let currentExecutions: number = 0;

			try {
				scheduler.subscribe((): void => {
					previousExecutions++;
				});

				scheduler.tick();
				scheduler.clear();

				scheduler.subscribe((): void => {
					currentExecutions++;
				});

				await Promise.resolve();

				const staleExecutions: number = currentExecutions;

				scheduler.tick();

				await Promise.resolve();

				return [previousExecutions, staleExecutions, currentExecutions];
			} finally {
				scheduler.clear();
			}
		});

		expect(samples).toEqual([0, 0, 1]);
	});
});
