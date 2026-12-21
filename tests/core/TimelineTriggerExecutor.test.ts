import { describe, expect, it, type MockInstance, vi } from "vitest";

import { Playable } from "@/core/Playable";
import { Timeline } from "@/core/Timeline";
import { TimelineTriggerExecutor } from "@/core/TimelineTriggerExecutor";
import { TimelineActionType } from "@/enums/TimelineActionType";
import type { TimelineEntry } from "@/interfaces/TimelineEntry";
import type { TimelineCallback } from "@/types/TimelineCallback";

const registerTrigger = (timeline: Timeline, callback: TimelineCallback, once: boolean = false): number =>
	timeline.register(1500, {
		type: TimelineActionType.Trigger,
		callback,
		once
	});

describe("TimelineTriggerExecutor", (): void => {
	describe("constructor", (): void => {
		it("starts without an active execution", (): void => {
			const timeline: Timeline = new Timeline();
			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline);

			expect(executor.isExecuting).toBe(false);
		});
	});

	describe("execute", (): void => {
		it("provides the programmed time and owning playable", (): void => {
			const timeline: Timeline = new Timeline();
			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline);
			const playable: Playable = new Playable();
			const argumentsReceived: [number, Playable][] = [];

			const id: number = registerTrigger(timeline, (time, owner): void => {
				argumentsReceived.push([time, owner]);
			});

			executor.execute(id, playable);

			expect(argumentsReceived).toEqual([[1.5, playable]]);
		});

		it("ignores unknown identifiers", (): void => {
			const timeline: Timeline = new Timeline();
			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline);
			const playable: Playable = new Playable();

			expect(() => executor.execute(1, playable)).not.toThrow();
			expect(executor.isExecuting).toBe(false);
		});

		it("ignores temporal markers", (): void => {
			const timeline: Timeline = new Timeline();
			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline);
			const playable: Playable = new Playable();

			const id: number = timeline.register(1500, {
				type: TimelineActionType.Marker
			});

			expect(() => executor.execute(id, playable)).not.toThrow();
			expect(timeline.size).toBe(1);
		});

		it("executes persistent triggers repeatedly", (): void => {
			const timeline: Timeline = new Timeline();
			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline);
			const playable: Playable = new Playable();

			let count: number = 0;

			const id: number = registerTrigger(timeline, (): void => {
				count++;
			});

			executor.execute(id, playable);
			executor.execute(id, playable);

			expect(count).toBe(2);
		});

		it("executes one-shot triggers only once", (): void => {
			const timeline: Timeline = new Timeline();
			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline);
			const playable: Playable = new Playable();

			let count: number = 0;

			const id: number = registerTrigger(
				timeline,
				(): void => {
					count++;
				},
				true
			);

			executor.execute(id, playable);
			executor.execute(id, playable);

			expect(count).toBe(1);
			expect(timeline.size).toBe(1);
			expect(timeline.duration).toBe(1500);
		});

		it("consumes one-shot registrations independently", (): void => {
			const timeline: Timeline = new Timeline();
			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline);
			const playable: Playable = new Playable();

			let count: number = 0;

			const callback: TimelineCallback = (): void => {
				count++;
			};

			const firstId: number = registerTrigger(timeline, callback, true);
			const secondId: number = registerTrigger(timeline, callback, true);

			executor.execute(firstId, playable);
			executor.execute(secondId, playable);
			executor.execute(firstId, playable);
			executor.execute(secondId, playable);

			expect(count).toBe(2);
		});

		it("consumes one-shot triggers before invoking the callback", (): void => {
			const timeline: Timeline = new Timeline();
			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline);
			const playable: Playable = new Playable();

			let count: number = 0;

			const id: number = registerTrigger(
				timeline,
				(): void => {
					count++;
					executor.execute(id, playable);
				},
				true
			);

			executor.execute(id, playable);

			expect(count).toBe(1);
			expect(executor.isExecuting).toBe(false);
		});

		it("ignores entries removed before execution", (): void => {
			const timeline: Timeline = new Timeline();
			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline);
			const playable: Playable = new Playable();

			let count: number = 0;

			const id: number = registerTrigger(timeline, (): void => {
				count++;
			});

			timeline.remove(id);
			executor.execute(id, playable);

			expect(count).toBe(0);
		});

		it("executes new one-shot registrations after clearing the timeline", (): void => {
			const timeline: Timeline = new Timeline();
			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline);
			const playable: Playable = new Playable();

			let count: number = 0;

			const callback: TimelineCallback = (): void => {
				count++;
			};

			const firstId: number = registerTrigger(timeline, callback, true);

			executor.execute(firstId, playable);
			timeline.clear();

			const secondId: number = registerTrigger(timeline, callback, true);

			executor.execute(secondId, playable);

			expect(count).toBe(2);
		});

		it("reports an active synchronous execution", (): void => {
			const timeline: Timeline = new Timeline();
			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline);
			const playable: Playable = new Playable();

			let executing: boolean = false;

			const id: number = registerTrigger(timeline, (): void => {
				executing = executor.isExecuting;
			});

			executor.execute(id, playable);

			expect(executing).toBe(true);
			expect(executor.isExecuting).toBe(false);
		});

		it("does not wait for asynchronous callbacks", async (): Promise<void> => {
			const timeline: Timeline = new Timeline();
			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline);
			const playable: Playable = new Playable();
			const order: string[] = [];

			const firstId: number = registerTrigger(timeline, async (): Promise<void> => {
				order.push("start");

				await Promise.resolve();

				order.push("end");
			});

			const secondId: number = registerTrigger(timeline, (): void => {
				order.push("next");
			});

			executor.execute(firstId, playable);
			executor.execute(secondId, playable);

			expect(order).toEqual(["start", "next"]);
			expect(executor.isExecuting).toBe(false);

			await Promise.resolve();

			expect(order).toEqual(["start", "next", "end"]);
		});

		it("prevents synchronous recursive execution of a persistent registration", (): void => {
			const timeline: Timeline = new Timeline();
			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline);
			const playable: Playable = new Playable();

			let count: number = 0;

			const id: number = registerTrigger(timeline, (): void => {
				count++;
				executor.execute(id, playable);
			});

			executor.execute(id, playable);
			executor.execute(id, playable);

			expect(count).toBe(2);
		});
	});

	describe("error isolation", (): void => {
		it("reports synchronous callback errors", (): void => {
			const timeline: Timeline = new Timeline();
			const playable: Playable = new Playable();
			const failure: Error = new Error("Callback failure");
			const errors: [unknown, TimelineEntry][] = [];

			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline, (error, entry): void => {
				errors.push([error, entry]);
			});

			const id: number = registerTrigger(timeline, (): void => {
				throw failure;
			});

			executor.execute(id, playable);

			expect(errors).toEqual([[failure, timeline.getEntry(id)]]);
			expect(executor.isExecuting).toBe(false);
		});

		it("reports asynchronous callback errors", async (): Promise<void> => {
			const timeline: Timeline = new Timeline();
			const playable: Playable = new Playable();
			const failure: Error = new Error("Asynchronous failure");
			const errors: unknown[] = [];

			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline, (error): void => {
				errors.push(error);
			});

			const id: number = registerTrigger(timeline, (): Promise<void> => Promise.reject(failure));

			executor.execute(id, playable);

			await Promise.resolve();

			expect(errors).toEqual([failure]);
		});

		it("does not retry a failed one-shot trigger", (): void => {
			const timeline: Timeline = new Timeline();
			const playable: Playable = new Playable();
			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline, (): void => {});

			let count: number = 0;

			const id: number = registerTrigger(
				timeline,
				(): void => {
					count++;
					throw new Error("Callback failure");
				},
				true
			);

			executor.execute(id, playable);
			executor.execute(id, playable);

			expect(count).toBe(1);
		});

		it("isolates errors produced by the error handler", (): void => {
			const timeline: Timeline = new Timeline();
			const playable: Playable = new Playable();

			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline, (): void => {
				throw new Error("Handler failure");
			});

			const id: number = registerTrigger(timeline, (): void => {
				throw new Error("Callback failure");
			});

			expect(() => executor.execute(id, playable)).not.toThrow();
			expect(executor.isExecuting).toBe(false);
		});

		it("isolates asynchronous error handler rejections", async (): Promise<void> => {
			const timeline: Timeline = new Timeline();
			const playable: Playable = new Playable();

			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline, (): Promise<void> =>
				Promise.reject(new Error("Handler failure"))
			);

			const id: number = registerTrigger(timeline, (): void => {
				throw new Error("Callback failure");
			});

			executor.execute(id, playable);

			await Promise.resolve();

			expect(executor.isExecuting).toBe(false);
		});

		it("reports errors through the default error handler", (): void => {
			const timeline: Timeline = new Timeline();
			const playable: Playable = new Playable();
			const executor: TimelineTriggerExecutor = new TimelineTriggerExecutor(timeline);
			const failure: Error = new Error("Callback failure");

			const errorSpy: MockInstance<typeof console.error> = vi
				.spyOn(console, "error")
				.mockImplementation((): void => {});

			const id: number = registerTrigger(timeline, (): void => {
				throw failure;
			});

			try {
				executor.execute(id, playable);

				expect(errorSpy).toHaveBeenCalledWith("Unhandled timeline callback error at 1.5s.", failure);
			} finally {
				errorSpy.mockRestore();
			}
		});
	});
});
