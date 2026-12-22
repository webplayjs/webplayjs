import { afterEach, describe, expect, it, type Mock, type MockInstance, vi } from "vitest";

import { Scheduler } from "@/core/Scheduler";
import type { SchedulerOptions } from "@/interfaces/SchedulerOptions";
import type { SchedulerCallback } from "@/types/SchedulerCallback";
import type { SchedulerErrorHandler } from "@/types/SchedulerErrorHandler";
import type { TimeSource } from "@/types/TimeSource";

import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

const createScheduler = (environment: FakeSchedulerEnvironment, options: SchedulerOptions = {}): Scheduler => {
	return new Scheduler({
		environment,
		timeSource: environment.timeSource,
		...options
	});
};

describe("Scheduler", () => {
	afterEach((): void => {
		vi.restoreAllMocks();
	});

	describe("constructor", () => {
		it("initializes without scheduling any work", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

			const scheduler: Scheduler = createScheduler(environment);

			expect(scheduler.size).toBe(0);
			expect(scheduler.isRunning).toBe(false);
			expect(environment.pendingFrameCount).toBe(0);
			expect(environment.pendingTimeoutCount).toBe(0);
			expect(environment.visibilityListenerCount).toBe(0);
		});

		it("supports construction without a browser environment", (): void => {
			expect(() => new Scheduler()).not.toThrow();
		});

		it("rejects an invalid time source", (): void => {
			expect(
				() =>
					new Scheduler({
						timeSource: null as unknown as TimeSource
					})
			).toThrow(TypeError);
		});

		it("rejects an invalid error handler", (): void => {
			expect(
				() =>
					new Scheduler({
						onError: null as unknown as SchedulerErrorHandler
					})
			).toThrow(TypeError);
		});

		it.each([0, -1, Infinity, -Infinity, Number.NaN])(
			"rejects an invalid background interval: %s",
			(backgroundInterval: number): void => {
				expect(() => new Scheduler({ backgroundInterval })).toThrow(RangeError);
			}
		);
	});

	describe("shared", () => {
		it("returns the same shared instance", (): void => {
			expect(Scheduler.shared).toBe(Scheduler.shared);
		});

		it("allows independent instances", (): void => {
			expect(new Scheduler()).not.toBe(Scheduler.shared);
			expect(new Scheduler()).not.toBe(new Scheduler());
		});
	});

	describe("subscribe", () => {
		it("activates automatically on the first registration", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			scheduler.subscribe(callback);

			expect(scheduler.size).toBe(1);
			expect(scheduler.isRunning).toBe(true);
			expect(callback).not.toHaveBeenCalled();
			expect(environment.pendingFrameCount).toBe(1);
			expect(environment.visibilityListenerCount).toBe(1);
		});

		it("executes continuous callbacks on every tick", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			const id: number = scheduler.subscribe(callback);

			environment.advanceTime(16);
			environment.runFrame();
			environment.advanceTime(17);
			environment.runFrame();

			expect(callback).toHaveBeenNthCalledWith(1, 16, 16, id);
			expect(callback).toHaveBeenNthCalledWith(2, 33, 17, id);
			expect(environment.pendingFrameCount).toBe(1);
		});

		it("waits for the first periodic deadline", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			const id: number = scheduler.subscribe(callback, 100);

			environment.advanceTime(99);
			environment.runFrame();

			expect(callback).not.toHaveBeenCalled();

			environment.advanceTime(1);
			environment.runFrame();

			expect(callback).toHaveBeenCalledExactlyOnceWith(100, 100, id);
		});

		it("coalesces missed intervals while preserving their phase", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			const id: number = scheduler.subscribe(callback, 100);

			environment.advanceTime(437);
			environment.runFrame();

			expect(callback).toHaveBeenCalledExactlyOnceWith(437, 437, id);

			environment.advanceTime(62);
			environment.runFrame();

			expect(callback).toHaveBeenCalledTimes(1);

			environment.advanceTime(1);
			environment.runFrame();

			expect(callback).toHaveBeenNthCalledWith(2, 500, 63, id);
		});

		it("supports fractional intervals", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			const id: number = scheduler.subscribe(callback, 0.25);

			environment.advanceTime(0.125);
			environment.runFrame();

			expect(callback).not.toHaveBeenCalled();

			environment.advanceTime(0.125);
			environment.runFrame();

			expect(callback).toHaveBeenCalledExactlyOnceWith(0.25, 0.25, id);
		});

		it("registers the same callback independently", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			const firstId: number = scheduler.subscribe(callback);
			const secondId: number = scheduler.subscribe(callback);

			environment.runFrame();

			expect(firstId).not.toBe(secondId);
			expect(callback).toHaveBeenNthCalledWith(1, 0, 0, firstId);
			expect(callback).toHaveBeenNthCalledWith(2, 0, 0, secondId);
		});

		it("rejects an invalid callback", (): void => {
			const scheduler: Scheduler = new Scheduler();

			expect(() => scheduler.subscribe(null as unknown as SchedulerCallback)).toThrow(TypeError);
		});

		it.each([-1, Infinity, -Infinity, Number.NaN])("rejects an invalid interval: %s", (interval: number): void => {
			const scheduler: Scheduler = new Scheduler();

			expect(() => scheduler.subscribe((): void => {}, interval)).toThrow(RangeError);
		});

		it.each([Infinity, -Infinity, Number.NaN])("rejects an invalid priority: %s", (priority: number): void => {
			const scheduler: Scheduler = new Scheduler();

			expect(() => scheduler.subscribe((): void => {}, 0, priority)).toThrow(RangeError);
		});
	});

	describe("schedule", () => {
		it("executes a zero-delay callback on the next tick only", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			const id: number = scheduler.schedule(callback);

			expect(callback).not.toHaveBeenCalled();

			environment.runFrame();
			environment.runFrame();

			expect(callback).toHaveBeenCalledExactlyOnceWith(0, 0, id);
			expect(scheduler.size).toBe(0);
			expect(scheduler.isRunning).toBe(false);
		});

		it("executes a delayed callback after its deadline", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			const id: number = scheduler.schedule(callback, 100);

			environment.advanceTime(50);
			environment.runFrame();

			expect(callback).not.toHaveBeenCalled();

			environment.advanceTime(150);
			environment.runFrame();

			expect(callback).toHaveBeenCalledExactlyOnceWith(200, 200, id);
		});

		it("executes all eligible one-shot callbacks", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			scheduler.schedule(callback, 100);
			scheduler.schedule(callback, 200);
			scheduler.schedule(callback, 300);

			environment.advanceTime(500);
			environment.runFrame();

			expect(callback).toHaveBeenCalledTimes(3);
			expect(scheduler.size).toBe(0);
		});

		it.each([-1, Infinity, -Infinity, Number.NaN])("rejects an invalid delay: %s", (delay: number): void => {
			const scheduler: Scheduler = new Scheduler();

			expect(() => scheduler.schedule((): void => {}, delay)).toThrow(RangeError);
		});
	});

	describe("execution order", () => {
		it("executes continuous callbacks before timed callbacks", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const order: string[] = [];

			scheduler.schedule(
				(): void => {
					order.push("timed");
				},
				0,
				100
			);
			scheduler.subscribe(
				(): void => {
					order.push("continuous");
				},
				0,
				-100
			);

			environment.runFrame();

			expect(order).toEqual(["continuous", "timed"]);
		});

		it("orders continuous callbacks by descending priority and ascending id", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const order: string[] = [];

			scheduler.subscribe(
				(): void => {
					order.push("A");
				},
				0,
				0
			);
			scheduler.subscribe(
				(): void => {
					order.push("B");
				},
				0,
				5.5
			);
			scheduler.subscribe(
				(): void => {
					order.push("C");
				},
				0,
				-1
			);
			scheduler.subscribe(
				(): void => {
					order.push("D");
				},
				0,
				5.5
			);

			environment.runFrame();

			expect(order).toEqual(["B", "D", "A", "C"]);
		});

		it("orders eligible timed callbacks by priority instead of deadline", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const order: string[] = [];

			scheduler.schedule(
				(): void => {
					order.push("A");
				},
				100,
				0
			);
			scheduler.schedule(
				(): void => {
					order.push("B");
				},
				50,
				10
			);
			scheduler.schedule(
				(): void => {
					order.push("C");
				},
				25,
				0
			);

			environment.advanceTime(100);
			environment.runFrame();

			expect(order).toEqual(["B", "A", "C"]);
		});

		it("provides the same timestamp to every callback in a tick", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const timestamps: number[] = [];

			scheduler.subscribe((timestamp): void => {
				timestamps.push(timestamp);
				environment.advanceTime(10);
			});

			scheduler.schedule((timestamp): void => {
				timestamps.push(timestamp);
			});

			environment.advanceTime(100);
			environment.runFrame();

			expect(timestamps).toEqual([100, 100]);
		});
	});

	describe("cancel", () => {
		it("cancels a continuous registration", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			const id: number = scheduler.subscribe(callback);
			scheduler.cancel(id);

			environment.runFrame();

			expect(callback).not.toHaveBeenCalled();
			expect(scheduler.size).toBe(0);
			expect(environment.visibilityListenerCount).toBe(0);
			expect(environment.pendingFrameCount).toBe(0);
		});

		it("cancels a timed registration", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			const id: number = scheduler.schedule(callback, 100);
			scheduler.cancel(id);

			environment.advanceTime(100);
			environment.runFrame();

			expect(callback).not.toHaveBeenCalled();
		});

		it("ignores unknown and previously cancelled identifiers", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);

			const id: number = scheduler.subscribe((): void => {});

			scheduler.cancel(id);
			scheduler.cancel(id);
			scheduler.cancel(999);

			expect(scheduler.size).toBe(0);
		});

		it("supports self-cancellation of periodic callbacks", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			scheduler.subscribe((timestamp, deltaTime, id): void => {
				callback(timestamp, deltaTime, id);
				scheduler.cancel(id);
			}, 100);

			environment.advanceTime(100);
			environment.runFrame();
			environment.advanceTime(100);
			environment.runFrame();

			expect(callback).toHaveBeenCalledTimes(1);
			expect(scheduler.size).toBe(0);
		});

		it("skips continuous and timed callbacks cancelled during execution", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const continuous: Mock = vi.fn();
			const timed: Mock = vi.fn();

			const continuousId: number = scheduler.subscribe(continuous);
			const timedId: number = scheduler.schedule(timed);

			scheduler.subscribe(
				(): void => {
					scheduler.cancel(continuousId);
					scheduler.cancel(timedId);
				},
				0,
				10
			);

			environment.runFrame();
			environment.runFrame();

			expect(continuous).not.toHaveBeenCalled();
			expect(timed).not.toHaveBeenCalled();
			expect(scheduler.size).toBe(1);
		});
	});

	describe("tick", () => {
		it("requests asynchronous execution", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			scheduler.subscribe(callback);
			scheduler.tick();

			expect(callback).not.toHaveBeenCalled();
			expect(environment.pendingMicrotaskCount).toBe(1);

			environment.flushMicrotasks();

			expect(callback).toHaveBeenCalledTimes(1);
		});

		it("coalesces multiple pending requests", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			scheduler.subscribe(callback);

			scheduler.tick();
			scheduler.tick();
			scheduler.tick();

			expect(environment.pendingMicrotaskCount).toBe(1);

			environment.flushMicrotasks();

			expect(callback).toHaveBeenCalledTimes(1);
		});

		it("ignores requests made during a tick", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			scheduler.subscribe((): void => {
				callback();
				scheduler.tick();
			});

			scheduler.tick();
			environment.flushMicrotasks();

			expect(callback).toHaveBeenCalledTimes(1);
			expect(environment.pendingMicrotaskCount).toBe(0);
		});

		it("does nothing when idle", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);

			scheduler.tick();

			expect(environment.pendingMicrotaskCount).toBe(0);
		});

		it("preserves the automatic driver after an external tick", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);

			scheduler.subscribe((): void => {});
			scheduler.tick();

			environment.flushMicrotasks();

			expect(environment.pendingFrameCount).toBe(1);
			expect(environment.pendingTimeoutCount).toBe(0);
		});

		it("consumes a pending external request when a native tick executes first", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			scheduler.subscribe(callback);
			scheduler.tick();

			environment.runFrame();
			environment.flushMicrotasks();

			expect(callback).toHaveBeenCalledTimes(1);
		});
		it("prevents reentrant native ticks during external execution", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			scheduler.subscribe((): void => {
				callback();
				environment.runFrame();
			});

			scheduler.tick();
			environment.flushMicrotasks();

			expect(callback).toHaveBeenCalledTimes(1);
			expect(environment.pendingFrameCount).toBe(1);
			expect(scheduler.isRunning).toBe(true);
		});
	});

	describe("visibility", () => {
		it("uses the default background interval when initially hidden", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			environment.setVisible(false);
			scheduler.subscribe(callback);

			expect(environment.pendingFrameCount).toBe(0);
			expect(environment.pendingTimeoutCount).toBe(1);

			environment.advanceTime(99);
			environment.runDueTimeouts();

			expect(callback).not.toHaveBeenCalled();

			environment.advanceTime(1);
			environment.runDueTimeouts();

			expect(callback).toHaveBeenCalledTimes(1);
			expect(environment.pendingTimeoutCount).toBe(1);
		});

		it("supports a custom background interval", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment, {
				backgroundInterval: 250
			});
			const callback: Mock = vi.fn();

			environment.setVisible(false);
			scheduler.subscribe(callback);

			environment.advanceTime(249);
			environment.runDueTimeouts();

			expect(callback).not.toHaveBeenCalled();

			environment.advanceTime(1);
			environment.runDueTimeouts();

			expect(callback).toHaveBeenCalledTimes(1);
		});

		it("switches drivers without maintaining simultaneous loops", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);

			scheduler.subscribe((): void => {});

			environment.setVisible(false);

			expect(environment.pendingFrameCount).toBe(0);
			expect(environment.pendingTimeoutCount).toBe(1);

			environment.setVisible(true);

			expect(environment.pendingFrameCount).toBe(1);
			expect(environment.pendingTimeoutCount).toBe(0);
			expect(environment.visibilityListenerCount).toBe(1);
		});

		it("preserves elapsed time across visibility changes", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			const id: number = scheduler.subscribe(callback);

			environment.advanceTime(16);
			environment.runFrame();

			environment.setVisible(false);
			environment.advanceTime(100);
			environment.runDueTimeouts();

			expect(callback).toHaveBeenNthCalledWith(1, 16, 16, id);
			expect(callback).toHaveBeenNthCalledWith(2, 116, 100, id);
		});
	});

	describe("registration during execution", () => {
		it("defers new continuous and timed entries until the next tick", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const continuous: Mock = vi.fn();
			const timed: Mock = vi.fn();

			scheduler.schedule((): void => {
				scheduler.subscribe(continuous);
				scheduler.schedule(timed);
			});

			environment.runFrame();

			expect(continuous).not.toHaveBeenCalled();
			expect(timed).not.toHaveBeenCalled();

			environment.runFrame();

			expect(continuous).toHaveBeenCalledTimes(1);
			expect(timed).toHaveBeenCalledTimes(1);
		});
	});

	describe("clear", () => {
		it("removes registrations and releases foreground resources", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);

			scheduler.subscribe((): void => {});
			scheduler.schedule((): void => {}, 100);

			scheduler.clear();

			expect(scheduler.size).toBe(0);
			expect(scheduler.isRunning).toBe(false);
			expect(environment.pendingFrameCount).toBe(0);
			expect(environment.visibilityListenerCount).toBe(0);
		});

		it("releases background resources", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);

			environment.setVisible(false);
			scheduler.subscribe((): void => {});

			scheduler.clear();

			expect(environment.pendingTimeoutCount).toBe(0);
			expect(environment.visibilityListenerCount).toBe(0);
		});

		it("preserves identifier uniqueness after reactivation", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);

			const firstId: number = scheduler.subscribe((): void => {});
			scheduler.clear();

			const secondId: number = scheduler.subscribe((): void => {});

			expect(secondId).toBeGreaterThan(firstId);
			expect(scheduler.isRunning).toBe(true);
			expect(environment.pendingFrameCount).toBe(1);
		});

		it("invalidates stale microtasks after reactivation", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const previous: Mock = vi.fn();
			const current: Mock = vi.fn();

			scheduler.subscribe(previous);
			scheduler.tick();
			scheduler.clear();

			scheduler.subscribe(current);
			environment.flushMicrotasks();

			expect(previous).not.toHaveBeenCalled();
			expect(current).not.toHaveBeenCalled();

			scheduler.tick();
			environment.flushMicrotasks();

			expect(current).toHaveBeenCalledTimes(1);
		});

		it("interrupts remaining executions without affecting new registrations", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const previous: Mock = vi.fn();
			const current: Mock = vi.fn();

			scheduler.subscribe((): void => {
				scheduler.clear();
				scheduler.subscribe(current);
			});

			scheduler.subscribe(previous);
			scheduler.schedule(previous);

			environment.runFrame();

			expect(previous).not.toHaveBeenCalled();
			expect(current).not.toHaveBeenCalled();

			environment.runFrame();

			expect(current).toHaveBeenCalledTimes(1);
		});

		it("has no effect when already idle", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);

			scheduler.clear();
			scheduler.clear();

			expect(scheduler.isRunning).toBe(false);
			expect(environment.visibilityListenerCount).toBe(0);
		});
	});

	describe("error handling", () => {
		it("isolates synchronous errors and keeps recurring entries active", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const onError: Mock = vi.fn();
			const scheduler: Scheduler = createScheduler(environment, { onError });
			const error: Error = new Error("Callback error.");
			const callback: Mock = vi.fn();

			const id: number = scheduler.subscribe((): void => {
				throw error;
			});

			scheduler.subscribe(callback);

			environment.runFrame();
			environment.runFrame();

			expect(onError).toHaveBeenCalledTimes(2);
			expect(onError).toHaveBeenCalledWith(error, id);
			expect(callback).toHaveBeenCalledTimes(2);
			expect(scheduler.size).toBe(2);
		});

		it("handles asynchronous callback rejections", async (): Promise<void> => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const onError: Mock = vi.fn();
			const scheduler: Scheduler = createScheduler(environment, { onError });
			const error: Error = new Error("Async callback error.");

			const id: number = scheduler.schedule((): Promise<void> => {
				return Promise.reject(error);
			});

			environment.runFrame();
			await Promise.resolve();

			expect(onError).toHaveBeenCalledExactlyOnceWith(error, id);
			expect(scheduler.size).toBe(0);
		});

		it("removes a one-shot callback even when it throws", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const onError: Mock = vi.fn();
			const scheduler: Scheduler = createScheduler(environment, { onError });

			scheduler.schedule((): void => {
				throw new Error("Callback error.");
			});

			environment.runFrame();

			expect(onError).toHaveBeenCalledTimes(1);
			expect(scheduler.size).toBe(0);
			expect(scheduler.isRunning).toBe(false);
		});

		it("allows overlapping asynchronous executions", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const pending: Promise<void> = new Promise<void>(() => {});
			const callback: Mock = vi.fn().mockReturnValue(pending);

			scheduler.subscribe(callback, 100);

			environment.advanceTime(100);
			environment.runFrame();
			environment.advanceTime(100);
			environment.runFrame();

			expect(callback).toHaveBeenCalledTimes(2);
		});
	});
	describe("default configuration", () => {
		it("uses the default monotonic time source", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = new Scheduler({ environment });
			const timestamps: number[] = [];
			const before: number = performance.now();

			scheduler.subscribe((timestamp): void => {
				timestamps.push(timestamp);
			});

			environment.runFrame();

			const after: number = performance.now();

			expect(timestamps).toHaveLength(1);
			expect(timestamps[0]).toBeGreaterThanOrEqual(before);
			expect(timestamps[0]).toBeLessThanOrEqual(after);
		});

		it("reports callback errors through the default error handler", (): void => {
			const consoleError: MockInstance<typeof console.error> = vi
				.spyOn(console, "error")
				.mockImplementation((): void => {});

			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const error: Error = new Error("Callback error.");

			const id: number = scheduler.schedule((): void => {
				throw error;
			});

			environment.runFrame();

			expect(consoleError).toHaveBeenCalledWith("Scheduler callback failed.", id, error);
		});
	});

	describe("error handler failures", () => {
		it("isolates synchronous error handler failures", (): void => {
			const consoleError: MockInstance<typeof console.error> = vi
				.spyOn(console, "error")
				.mockImplementation((): void => {});

			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const error: Error = new Error("Callback error.");
			const handlerError: Error = new Error("Handler error.");
			const callback: Mock = vi.fn();

			const scheduler: Scheduler = createScheduler(environment, {
				onError: (): void => {
					throw handlerError;
				}
			});

			const id: number = scheduler.subscribe((): void => {
				throw error;
			});

			scheduler.subscribe(callback);

			environment.runFrame();

			expect(consoleError).toHaveBeenCalledWith("Scheduler error handler failed.", handlerError, error, id);

			expect(callback).toHaveBeenCalledTimes(1);
			expect(scheduler.size).toBe(2);
		});

		it("isolates asynchronous error handler failures", async (): Promise<void> => {
			const consoleError: MockInstance<typeof console.error> = vi
				.spyOn(console, "error")
				.mockImplementation((): void => {});

			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const error: Error = new Error("Callback error.");
			const handlerError: Error = new Error("Handler error.");
			const onError: Mock = vi.fn().mockRejectedValue(handlerError);
			const scheduler: Scheduler = createScheduler(environment, { onError });

			const id: number = scheduler.schedule((): void => {
				throw error;
			});

			environment.runFrame();
			await Promise.resolve();

			expect(consoleError).toHaveBeenCalledWith("Scheduler error handler failed.", handlerError, error, id);

			expect(scheduler.size).toBe(0);
		});
	});

	describe("environment failures", () => {
		it("rolls back registration when activation fails", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const error: Error = new Error("Animation frame request failed.");

			vi.spyOn(environment, "requestAnimationFrame").mockImplementationOnce((): number => {
				throw error;
			});

			expect(() => scheduler.subscribe((): void => {})).toThrow(error);

			expect(scheduler.size).toBe(0);
			expect(scheduler.isRunning).toBe(false);
			expect(environment.pendingFrameCount).toBe(0);
			expect(environment.visibilityListenerCount).toBe(0);
		});

		it("supports reactivation after an activation failure", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			vi.spyOn(environment, "requestAnimationFrame").mockImplementationOnce((): number => {
				throw new Error("Animation frame request failed.");
			});

			expect(() => scheduler.subscribe(callback)).toThrow();

			scheduler.subscribe(callback);
			environment.runFrame();

			expect(callback).toHaveBeenCalledTimes(1);
			expect(scheduler.size).toBe(1);
			expect(scheduler.isRunning).toBe(true);
			expect(environment.visibilityListenerCount).toBe(1);
		});

		it("allows retrying after a microtask request fails", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();
			const error: Error = new Error("Microtask request failed.");

			vi.spyOn(environment, "queueMicrotask").mockImplementationOnce((): void => {
				throw error;
			});

			scheduler.subscribe(callback);

			expect((): void => scheduler.tick()).toThrow(error);
			expect(environment.pendingMicrotaskCount).toBe(0);

			scheduler.tick();
			environment.flushMicrotasks();

			expect(callback).toHaveBeenCalledTimes(1);
		});
	});

	describe("stale executions", () => {
		it("ignores an obsolete animation frame after reactivation", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const previous: Mock = vi.fn();
			const current: Mock = vi.fn();

			const requestFrame: MockInstance<FakeSchedulerEnvironment["requestAnimationFrame"]> = vi.spyOn(
				environment,
				"requestAnimationFrame"
			);

			scheduler.subscribe(previous);

			const staleCallback: (() => void) | undefined = requestFrame.mock.calls[0]?.[0];

			expect(staleCallback).toBeDefined();

			scheduler.clear();
			scheduler.subscribe(current);

			staleCallback?.();

			expect(previous).not.toHaveBeenCalled();
			expect(current).not.toHaveBeenCalled();
			expect(environment.pendingFrameCount).toBe(1);

			environment.runFrame();

			expect(current).toHaveBeenCalledTimes(1);
		});

		it("interrupts the timed batch when cleared during execution", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const previous: Mock = vi.fn();
			const current: Mock = vi.fn();

			scheduler.schedule((): void => {
				scheduler.clear();
				scheduler.schedule(current);
			});

			scheduler.schedule(previous);

			environment.runFrame();

			expect(previous).not.toHaveBeenCalled();
			expect(current).not.toHaveBeenCalled();

			environment.runFrame();

			expect(current).toHaveBeenCalledTimes(1);
			expect(scheduler.size).toBe(0);
		});
		it("ignores visibility notifications while inactive", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);

			const addListener: MockInstance<FakeSchedulerEnvironment["addVisibilityListener"]> = vi.spyOn(
				environment,
				"addVisibilityListener"
			);

			scheduler.subscribe((): void => {});

			const listener: (() => void) | undefined = addListener.mock.calls[0]?.[0];

			expect(listener).toBeDefined();

			scheduler.clear();

			listener?.();

			expect(scheduler.isRunning).toBe(false);
			expect(environment.pendingFrameCount).toBe(0);
			expect(environment.pendingTimeoutCount).toBe(0);
			expect(environment.visibilityListenerCount).toBe(0);
		});
	});
	describe("numerical precision", () => {
		it.each(["subscribe", "schedule"] as const)(
			"preserves a future deadline for a minimal positive %s delay",
			(method: "subscribe" | "schedule"): void => {
				const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
				const scheduler: Scheduler = createScheduler(environment);
				const callback: Mock = vi.fn();

				environment.advanceTime(1);

				scheduler[method](callback, Number.MIN_VALUE);

				environment.runFrame();

				expect(callback).not.toHaveBeenCalled();

				environment.advanceTime(Number.EPSILON);
				environment.runFrame();

				expect(callback).toHaveBeenCalledTimes(1);
			}
		);

		it("preserves forward progress when interval calculations overflow", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			scheduler.subscribe(callback, Number.MIN_VALUE);

			environment.advanceTime(1);
			environment.runFrame();

			expect(callback).toHaveBeenCalledTimes(1);

			environment.runFrame();

			expect(callback).toHaveBeenCalledTimes(1);

			environment.advanceTime(Number.EPSILON);
			environment.runFrame();

			expect(callback).toHaveBeenCalledTimes(2);
		});
		it("preserves forward progress when a deadline rounds to the current timestamp", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			scheduler.subscribe(callback, 0.01);

			environment.advanceTime(0.03);
			environment.runFrame();

			expect(callback).toHaveBeenCalledTimes(1);

			environment.runFrame();

			expect(callback).toHaveBeenCalledTimes(1);

			environment.advanceTime(0.01);
			environment.runFrame();

			expect(callback).toHaveBeenCalledTimes(2);
		});
	});
	describe("identifier limits", () => {
		it("rejects registrations after exhausting safe integer identifiers", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = createScheduler(environment);
			const callback: Mock = vi.fn();

			Object.defineProperty(scheduler, "nextId", {
				value: Number.MAX_SAFE_INTEGER,
				writable: true
			});

			const id: number = scheduler.subscribe(callback);

			expect(id).toBe(Number.MAX_SAFE_INTEGER);
			expect(() => scheduler.subscribe(callback)).toThrow(RangeError);
			expect(scheduler.size).toBe(1);

			scheduler.clear();

			expect(() => scheduler.subscribe(callback)).toThrow(RangeError);
			expect(scheduler.size).toBe(0);
		});
	});

	describe("currentTime", (): void => {
		it("returns the current monotonic source timestamp", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const scheduler: Scheduler = new Scheduler({
				environment,
				timeSource: environment.timeSource
			});

			environment.advanceTime(1250);

			expect(scheduler.currentTime).toBe(1250);
		});
	});
});
