import { describe, expect, expectTypeOf, it, type MockInstance, vi } from "vitest";

import { EventEmitter } from "@/core/EventEmitter";
import type { EventErrorHandler } from "@/types/EventErrorHandler";
import type { EventListener } from "@/types/EventListener";
import type { Unsubscribe } from "@/types/Unsubscribe";

interface TestEvents {
	play: [];
	pause: [];
	seek: [previousTime: number, currentTime: number];
}

describe("EventEmitter", (): void => {
	describe("constructor", (): void => {
		it("initializes without subscriptions", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();

			expect(emitter.size).toBe(0);
			expect(emitter.listenerCount("play")).toBe(0);
			expect(emitter.hasListeners("play")).toBe(false);
		});
	});

	describe("on", (): void => {
		it("registers a persistent subscription", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();

			const unsubscribe: Unsubscribe = emitter.on("play", listener);

			expect(unsubscribe).toBeTypeOf("function");
			expect(emitter.size).toBe(1);
			expect(emitter.listenerCount("play")).toBe(1);
			expect(emitter.hasListeners("play")).toBe(true);
		});

		it("registers duplicate listeners independently", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", listener);
			emitter.on("play", listener);

			expect(emitter.size).toBe(2);
			expect(emitter.listenerCount("play")).toBe(2);
		});

		it("maintains independent subscriptions across events", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", listener);
			emitter.on("play", listener);
			emitter.on("pause", listener);

			expect(emitter.size).toBe(3);
			expect(emitter.listenerCount("play")).toBe(2);
			expect(emitter.listenerCount("pause")).toBe(1);
			expect(emitter.listenerCount("seek")).toBe(0);
		});
	});

	describe("once", (): void => {
		it("registers a one-shot subscription", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();

			const unsubscribe: Unsubscribe = emitter.once("play", listener);

			expect(unsubscribe).toBeTypeOf("function");
			expect(emitter.size).toBe(1);
			expect(emitter.listenerCount("play")).toBe(1);
			expect(emitter.hasListeners("play")).toBe(true);
		});

		it("registers persistent and one-shot subscriptions independently", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", listener);
			emitter.once("play", listener);

			expect(emitter.size).toBe(2);
			expect(emitter.listenerCount("play")).toBe(2);
		});
	});

	describe("unsubscribe", (): void => {
		it("removes a persistent subscription", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();
			const unsubscribe: Unsubscribe = emitter.on("play", listener);

			unsubscribe();

			expect(emitter.size).toBe(0);
			expect(emitter.listenerCount("play")).toBe(0);
			expect(emitter.hasListeners("play")).toBe(false);
		});

		it("removes a one-shot subscription", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();
			const unsubscribe: Unsubscribe = emitter.once("play", listener);

			unsubscribe();

			expect(emitter.size).toBe(0);
			expect(emitter.hasListeners("play")).toBe(false);
		});

		it("removes only the associated subscription", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();
			const unsubscribe: Unsubscribe = emitter.on("play", listener);

			emitter.on("play", listener);
			emitter.on("pause", listener);

			unsubscribe();

			expect(emitter.size).toBe(2);
			expect(emitter.listenerCount("play")).toBe(1);
			expect(emitter.listenerCount("pause")).toBe(1);
		});

		it("is idempotent", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();
			const unsubscribe: Unsubscribe = emitter.on("play", listener);

			emitter.on("play", listener);

			unsubscribe();
			unsubscribe();
			unsubscribe();

			expect(emitter.size).toBe(1);
			expect(emitter.listenerCount("play")).toBe(1);
		});

		it("does not affect future subscriptions", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();
			const unsubscribe: Unsubscribe = emitter.on("play", listener);

			unsubscribe();
			emitter.on("play", listener);
			unsubscribe();

			expect(emitter.size).toBe(1);
			expect(emitter.listenerCount("play")).toBe(1);
		});

		it("does not interrupt a listener that unsubscribes itself", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const order: string[] = [];

			const unsubscribe: Unsubscribe = emitter.on("play", (): void => {
				order.push("A");

				unsubscribe();

				order.push("B");
			});

			emitter.emit("play");
			emitter.emit("play");

			expect(order).toEqual(["A", "B"]);
			expect(emitter.size).toBe(0);
		});
	});

	describe("emit", (): void => {
		it("does nothing when an event has no subscriptions", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();

			expect((): void => emitter.emit("play")).not.toThrow();
			expect(emitter.size).toBe(0);
		});

		it("passes event arguments to listeners", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<TestEvents["seek"]> = vi.fn<(...args: TestEvents["seek"]) => void>();

			emitter.on("seek", listener);
			emitter.emit("seek", 1000, 5000);

			expect(listener).toHaveBeenCalledTimes(1);
			expect(listener).toHaveBeenCalledWith(1000, 5000);
		});

		it("supports listeners that ignore event arguments", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("seek", listener);
			emitter.emit("seek", 1000, 5000);

			expect(listener).toHaveBeenCalledTimes(1);
		});

		it("executes only listeners associated with the emitted event", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const playListener: EventListener<[]> = vi.fn<() => void>();
			const pauseListener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", playListener);
			emitter.on("pause", pauseListener);

			emitter.emit("play");

			expect(playListener).toHaveBeenCalledTimes(1);
			expect(pauseListener).not.toHaveBeenCalled();
		});

		it("executes persistent and one-shot listeners in registration order", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const order: string[] = [];

			emitter.on("play", (): void => {
				order.push("A");
			});

			emitter.once("play", (): void => {
				order.push("B");
			});

			emitter.on("play", (): void => {
				order.push("C");
			});

			emitter.emit("play");
			emitter.emit("play");

			expect(order).toEqual(["A", "B", "C", "A", "C"]);
			expect(emitter.size).toBe(2);
		});

		it("removes one-shot subscriptions before invoking their listeners", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const counts: number[] = [];

			emitter.once("play", (): void => {
				counts.push(emitter.size);
				counts.push(emitter.listenerCount("play"));
			});

			emitter.emit("play");

			expect(counts).toEqual([0, 0]);
			expect(emitter.hasListeners("play")).toBe(false);
		});

		it("does not execute consumed one-shot listeners during nested emissions", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const order: string[] = [];

			emitter.once("play", (): void => {
				order.push("A");
				emitter.emit("play");
			});

			emitter.emit("play");

			expect(order).toEqual(["A"]);
			expect(emitter.size).toBe(0);
		});

		it("skips subscriptions cancelled during an emission", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", (): void => {
				unsubscribe();
			});

			const unsubscribe: Unsubscribe = emitter.on("play", listener);

			emitter.emit("play");

			expect(listener).not.toHaveBeenCalled();
			expect(emitter.size).toBe(1);
		});

		it("defers newly registered listeners until subsequent emissions", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.once("play", (): void => {
				emitter.on("play", listener);
			});

			emitter.emit("play");

			expect(listener).not.toHaveBeenCalled();
			expect(emitter.size).toBe(1);

			emitter.emit("play");

			expect(listener).toHaveBeenCalledTimes(1);
		});

		it("preserves unsubscribe idempotency after consuming a one-shot subscription", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();
			const unsubscribe: Unsubscribe = emitter.once("play", listener);

			emitter.emit("play");
			emitter.on("play", listener);

			unsubscribe();

			expect(emitter.size).toBe(1);
			expect(emitter.listenerCount("play")).toBe(1);
		});
	});

	describe("clear", (): void => {
		it("does nothing when there are no subscriptions", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();

			emitter.clear();

			expect(emitter.size).toBe(0);
		});

		it("removes all subscriptions across events", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", listener);
			emitter.once("play", listener);
			emitter.on("pause", listener);
			emitter.on("seek", listener);

			emitter.clear();

			expect(emitter.size).toBe(0);
			expect(emitter.listenerCount("play")).toBe(0);
			expect(emitter.listenerCount("pause")).toBe(0);
			expect(emitter.listenerCount("seek")).toBe(0);
			expect(emitter.hasListeners("play")).toBe(false);
			expect(emitter.hasListeners("pause")).toBe(false);
			expect(emitter.hasListeners("seek")).toBe(false);

			emitter.emit("play");
			emitter.emit("pause");
			emitter.emit("seek", 1000, 5000);

			expect(listener).not.toHaveBeenCalled();
		});

		it("is idempotent and allows subsequent subscriptions", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", listener);

			emitter.clear();
			emitter.clear();
			emitter.clear();

			emitter.on("play", listener);
			emitter.emit("play");

			expect(emitter.size).toBe(1);
			expect(listener).toHaveBeenCalledTimes(1);
		});

		it("prevents previous unsubscribe functions from affecting new subscriptions", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();
			const unsubscribe: Unsubscribe = emitter.on("play", listener);

			emitter.clear();

			emitter.on("play", listener);
			unsubscribe();
			emitter.emit("play");

			expect(emitter.size).toBe(1);
			expect(emitter.listenerCount("play")).toBe(1);
			expect(listener).toHaveBeenCalledTimes(1);
		});

		it("skips removed subscriptions when clearing during an emission", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const removedListener: EventListener<[]> = vi.fn<() => void>();
			const newListener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", (): void => {
				emitter.clear();
				emitter.on("play", newListener);
			});

			emitter.on("play", removedListener);

			emitter.emit("play");

			expect(removedListener).not.toHaveBeenCalled();
			expect(newListener).not.toHaveBeenCalled();
			expect(emitter.size).toBe(1);

			emitter.emit("play");

			expect(newListener).toHaveBeenCalledTimes(1);
		});
	});

	describe("reentrancy", (): void => {
		it("executes nested events immediately", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const order: string[] = [];

			emitter.on("play", (): void => {
				order.push("A");

				emitter.emit("pause");

				order.push("B");
			});

			emitter.on("play", (): void => {
				order.push("C");
			});

			emitter.on("pause", (): void => {
				order.push("D");
			});

			emitter.emit("play");

			expect(order).toEqual(["A", "D", "B", "C"]);
		});

		it("creates an independent subscription snapshot for nested emissions", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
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

			expect(order).toEqual(["A", "B", "C", "D", "B"]);
			expect(emitter.size).toBe(2);
		});

		it("applies cancellations from nested emissions to parent emissions", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", (): void => {
				emitter.emit("pause");
			});

			const unsubscribe: Unsubscribe = emitter.on("play", listener);

			emitter.on("pause", (): void => {
				unsubscribe();
			});

			emitter.emit("play");

			expect(listener).not.toHaveBeenCalled();
			expect(emitter.size).toBe(2);
			expect(emitter.listenerCount("play")).toBe(1);
		});

		it("applies clearing to all active emissions", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const playListener: EventListener<[]> = vi.fn<() => void>();
			const pauseListener: EventListener<[]> = vi.fn<() => void>();
			const newListener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", (): void => {
				emitter.emit("pause");
			});

			emitter.on("play", playListener);

			emitter.on("pause", (): void => {
				emitter.clear();
				emitter.on("play", newListener);
			});

			emitter.on("pause", pauseListener);

			emitter.emit("play");

			expect(playListener).not.toHaveBeenCalled();
			expect(pauseListener).not.toHaveBeenCalled();
			expect(newListener).not.toHaveBeenCalled();
			expect(emitter.size).toBe(1);

			emitter.emit("play");

			expect(newListener).toHaveBeenCalledTimes(1);
		});
	});

	describe("error handling", (): void => {
		it("does not wait for asynchronous listeners", async (): Promise<void> => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const order: string[] = [];

			emitter.on("play", async (): Promise<void> => {
				order.push("A");

				await Promise.resolve();

				order.push("C");
			});

			emitter.on("play", (): void => {
				order.push("B");
			});

			emitter.emit("play");

			expect(order).toEqual(["A", "B"]);

			await Promise.resolve();

			expect(order).toEqual(["A", "B", "C"]);
		});

		it("isolates synchronous listener errors", (): void => {
			const error: Error = new Error("Listener failed");
			const onError: EventErrorHandler<TestEvents> = vi.fn<EventErrorHandler<TestEvents>>();
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>({ onError });
			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", (): void => {
				throw error;
			});

			emitter.on("play", listener);

			expect((): void => emitter.emit("play")).not.toThrow();
			expect(onError).toHaveBeenCalledTimes(1);
			expect(onError).toHaveBeenCalledWith(error, "play");
			expect(listener).toHaveBeenCalledTimes(1);
			expect(emitter.size).toBe(2);
		});

		it("isolates asynchronous listener errors", async (): Promise<void> => {
			const error: Error = new Error("Async listener failed");
			const onError: EventErrorHandler<TestEvents> = vi.fn<EventErrorHandler<TestEvents>>();
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>({ onError });
			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", (): Promise<void> => Promise.reject(error));
			emitter.on("play", listener);

			emitter.emit("play");

			expect(listener).toHaveBeenCalledTimes(1);
			expect(onError).not.toHaveBeenCalled();

			await Promise.resolve();

			expect(onError).toHaveBeenCalledTimes(1);
			expect(onError).toHaveBeenCalledWith(error, "play");
			expect(emitter.size).toBe(2);
		});

		it("reports errors to the console by default", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const error: Error = new Error("Listener failed");
			const consoleError: MockInstance<typeof console.error> = vi
				.spyOn(console, "error")
				.mockImplementation((): void => {});

			try {
				emitter.on("play", (): void => {
					throw error;
				});

				emitter.emit("play");

				expect(consoleError).toHaveBeenCalledTimes(1);
				expect(consoleError).toHaveBeenCalledWith('Unhandled listener error for event "play"', error);
			} finally {
				consoleError.mockRestore();
			}
		});

		it("consumes one-shot subscriptions when listeners throw", (): void => {
			const error: Error = new Error("One-shot listener failed");
			const onError: EventErrorHandler<TestEvents> = vi.fn<EventErrorHandler<TestEvents>>();
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>({ onError });

			emitter.once("play", (): void => {
				throw error;
			});

			emitter.emit("play");
			emitter.emit("play");

			expect(onError).toHaveBeenCalledTimes(1);
			expect(onError).toHaveBeenCalledWith(error, "play");
			expect(emitter.size).toBe(0);
		});

		it("consumes one-shot subscriptions when listeners reject", async (): Promise<void> => {
			const error: Error = new Error("Async one-shot listener failed");
			const onError: EventErrorHandler<TestEvents> = vi.fn<EventErrorHandler<TestEvents>>();
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>({ onError });

			emitter.once("play", (): Promise<void> => Promise.reject(error));

			emitter.emit("play");
			emitter.emit("play");

			expect(emitter.size).toBe(0);

			await Promise.resolve();

			expect(onError).toHaveBeenCalledTimes(1);
			expect(onError).toHaveBeenCalledWith(error, "play");
		});

		it("isolates synchronous error handler failures", (): void => {
			const onError: EventErrorHandler<TestEvents> = vi.fn<EventErrorHandler<TestEvents>>((): void => {
				throw new Error("Error handler failed");
			});

			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>({ onError });
			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", (): void => {
				throw new Error("Listener failed");
			});

			emitter.on("play", listener);

			expect((): void => emitter.emit("play")).not.toThrow();
			expect(onError).toHaveBeenCalledTimes(1);
			expect(listener).toHaveBeenCalledTimes(1);
		});

		it("isolates asynchronous error handler failures", async (): Promise<void> => {
			const onError: EventErrorHandler<TestEvents> = vi.fn<EventErrorHandler<TestEvents>>((): Promise<void> =>
				Promise.reject(new Error("Async error handler failed"))
			);

			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>({ onError });
			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", (): void => {
				throw new Error("Listener failed");
			});

			emitter.on("play", listener);

			emitter.emit("play");

			await Promise.resolve();

			expect(onError).toHaveBeenCalledTimes(1);
			expect(listener).toHaveBeenCalledTimes(1);
			expect(emitter.size).toBe(2);
		});
	});

	describe("validation", (): void => {
		it("rejects invalid event names", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();

			const invalidEvents: (string | number | symbol | null | undefined)[] = [
				"",
				42,
				Symbol("play"),
				null,
				undefined
			];

			for (const event of invalidEvents) {
				expect(() => emitter.on(event as never, listener)).toThrow(TypeError);
				expect(() => emitter.once(event as never, listener)).toThrow(TypeError);
				expect((): void => emitter.emit<"play">(event as never)).toThrow(TypeError);
				expect(() => emitter.listenerCount(event as never)).toThrow(TypeError);
				expect(() => emitter.hasListeners(event as never)).toThrow(TypeError);
			}

			expect(emitter.size).toBe(0);
		});

		it("rejects invalid listeners", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const invalidListeners: (number | string | object | null | undefined)[] = [
				42,
				"listener",
				{},
				null,
				undefined
			];

			for (const listener of invalidListeners) {
				expect(() => emitter.on("play", listener as never)).toThrow(TypeError);
				expect(() => emitter.once("play", listener as never)).toThrow(TypeError);
			}

			expect(emitter.size).toBe(0);
			expect(emitter.hasListeners("play")).toBe(false);
		});

		it("rejects invalid error handlers", (): void => {
			const invalidHandlers: (number | string | object | null)[] = [42, "handler", {}, null];

			for (const onError of invalidHandlers) {
				expect(
					() =>
						new EventEmitter<TestEvents>({
							onError: onError as never
						})
				).toThrow(TypeError);
			}
		});

		it("accepts an explicitly undefined error handler", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>({
				onError: undefined
			});

			expect(emitter.size).toBe(0);
		});

		it("treats event names as case sensitive", (): void => {
			const emitter: EventEmitter<Record<string, []>> = new EventEmitter<Record<string, []>>();

			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", listener);
			emitter.emit("Play");
			emitter.emit("PLAY");

			expect(listener).not.toHaveBeenCalled();
			expect(emitter.listenerCount("Play")).toBe(0);
			expect(emitter.hasListeners("PLAY")).toBe(false);

			emitter.emit("play");

			expect(listener).toHaveBeenCalledTimes(1);
		});

		it("supports event names without reserved values", (): void => {
			const emitter: EventEmitter<Record<string, []>> = new EventEmitter<Record<string, []>>();

			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("error", listener);
			emitter.on("__proto__", listener);
			emitter.on("constructor", listener);

			emitter.emit("error");
			emitter.emit("__proto__");
			emitter.emit("constructor");

			expect(listener).toHaveBeenCalledTimes(3);
			expect(emitter.size).toBe(3);
		});

		it("prevents subscription identifier overflow", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();
			const listener: EventListener<[]> = vi.fn<() => void>();

			emitter.on("play", listener);

			Object.defineProperty(emitter, "nextSubscriptionId", {
				value: Number.MAX_SAFE_INTEGER,
				writable: true
			});

			emitter.on("play", listener);

			expect(() => emitter.on("play", listener)).toThrow(RangeError);
			expect(() => emitter.once("pause", listener)).toThrow(RangeError);
			expect(emitter.size).toBe(2);

			emitter.emit("play");

			expect(listener).toHaveBeenCalledTimes(2);

			emitter.clear();

			expect(() => emitter.on("play", listener)).toThrow(RangeError);
			expect(emitter.size).toBe(0);
		});
	});

	describe("type safety", (): void => {
		it("infers listener argument types from the event contract", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();

			emitter.on("seek", (previousTime, currentTime): void => {
				expectTypeOf(previousTime).toEqualTypeOf<number>();
				expectTypeOf(currentTime).toEqualTypeOf<number>();
			});

			emitter.emit("seek", 1000, 5000);
		});

		it("preserves event names in the public API", (): void => {
			type Emitter = EventEmitter<TestEvents>;
			type Names = "play" | "pause" | "seek";

			expectTypeOf<Parameters<Emitter["on"]>[0]>().toEqualTypeOf<Names>();
			expectTypeOf<Parameters<Emitter["once"]>[0]>().toEqualTypeOf<Names>();
			expectTypeOf<Parameters<Emitter["emit"]>[0]>().toEqualTypeOf<Names>();
			expectTypeOf<Parameters<Emitter["listenerCount"]>[0]>().toEqualTypeOf<Names>();
			expectTypeOf<Parameters<Emitter["hasListeners"]>[0]>().toEqualTypeOf<Names>();
		});

		it("preserves required event arguments", (): void => {
			const emitter: EventEmitter<TestEvents> = new EventEmitter<TestEvents>();

			expectTypeOf<Parameters<typeof emitter.emit<"play">>>().toEqualTypeOf<[event: "play"]>();

			expectTypeOf<Parameters<typeof emitter.emit<"seek">>>().toEqualTypeOf<
				[event: "seek", previousTime: number, currentTime: number]
			>();

			expect(emitter.emit("play")).toBeUndefined();
		});

		it("preserves subscription return types", (): void => {
			type Emitter = EventEmitter<TestEvents>;

			expectTypeOf<ReturnType<Emitter["on"]>>().toEqualTypeOf<Unsubscribe>();
			expectTypeOf<ReturnType<Emitter["once"]>>().toEqualTypeOf<Unsubscribe>();
			expectTypeOf<ReturnType<Emitter["emit"]>>().toEqualTypeOf<void>();
			expectTypeOf<ReturnType<Emitter["clear"]>>().toEqualTypeOf<void>();
			expectTypeOf<Unsubscribe>().toEqualTypeOf<() => void>();
		});

		it("supports listeners with fewer arguments than the event contract", (): void => {
			type Listener = EventListener<TestEvents["seek"]>;

			expectTypeOf<() => void>().toExtend<Listener>();
			expectTypeOf<(previousTime: number) => void>().toExtend<Listener>();
			expectTypeOf<(previousTime: number, currentTime: number) => void>().toExtend<Listener>();
		});

		it("rejects incompatible listener signatures", (): void => {
			type Listener = EventListener<TestEvents["seek"]>;

			expectTypeOf<(previousTime: string) => void>().not.toExtend<Listener>();

			expectTypeOf<(previousTime: number, currentTime: number, extra: number) => void>().not.toExtend<Listener>();
		});

		it("supports synchronous and asynchronous listeners", (): void => {
			type Listener = EventListener<TestEvents["play"]>;

			expectTypeOf<() => void>().toExtend<Listener>();
			expectTypeOf<() => Promise<void>>().toExtend<Listener>();
		});

		it("preserves introspection types", (): void => {
			type Emitter = EventEmitter<TestEvents>;

			expectTypeOf<Emitter["size"]>().toEqualTypeOf<number>();
			expectTypeOf<ReturnType<Emitter["listenerCount"]>>().toEqualTypeOf<number>();
			expectTypeOf<ReturnType<Emitter["hasListeners"]>>().toEqualTypeOf<boolean>();
		});
	});
});
