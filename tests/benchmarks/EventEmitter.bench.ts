import { describe, test } from "vitest";

import { EventEmitter } from "@/core/EventEmitter";
import type { Unsubscribe } from "@/types/Unsubscribe";

const LOAD_SIZES: readonly number[] = [100, 1000, 10000, 100000];

const BENCHMARK_TIMEOUT: number = 120000;
const BENCHMARK_ITERATIONS: number = 15;
const BENCHMARK_DURATION: number = 100;
const CLEAR_ITERATIONS: number = 100;
const SPARSE_LISTENER_COUNT: number = 10;

const noop = (): void => {};

const registerListeners = (
	emitter: EventEmitter<Record<string, []>>,
	event: string,
	count: number,
	once: boolean = false
): Unsubscribe[] => {
	const subscriptions: Unsubscribe[] = [];

	for (let index: number = 0; index < count; index++) {
		subscriptions.push(once ? emitter.once(event, noop) : emitter.on(event, noop));
	}

	return subscriptions;
};

const unsubscribeAll = (subscriptions: Unsubscribe[]): void => {
	for (const unsubscribe of subscriptions) {
		unsubscribe();
	}
};

describe("EventEmitter performance", (): void => {
	for (const size of LOAD_SIZES) {
		describe(`${size} subscriptions`, (): void => {
			test("steady-state emission", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const emitter: EventEmitter<Record<string, []>> = new EventEmitter<Record<string, []>>();

				registerListeners(emitter, "active", size);
				registerListeners(emitter, "sparse", SPARSE_LISTENER_COUNT);

				try {
					await bench.compare(
						bench("Persistent emission", (): void => {
							emitter.emit("active");
						}),
						bench("Sparse emission", (): void => {
							emitter.emit("sparse");
						}),
						bench("Empty emission", (): void => {
							emitter.emit("missing");
						}),
						{
							iterations: BENCHMARK_ITERATIONS,
							time: BENCHMARK_DURATION
						}
					);
				} finally {
					emitter.clear();
				}
			});

			test("bulk registration", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const emitter: EventEmitter<Record<string, []>> = new EventEmitter<Record<string, []>>();

				try {
					await bench.compare(
						bench(
							"Persistent registration",
							{
								beforeEach: (): void => {
									emitter.clear();
								}
							},
							(): void => {
								registerListeners(emitter, "active", size);
							}
						),
						bench(
							"One-shot registration",
							{
								beforeEach: (): void => {
									emitter.clear();
								}
							},
							(): void => {
								registerListeners(emitter, "active", size, true);
							}
						),
						{
							iterations: BENCHMARK_ITERATIONS,
							time: BENCHMARK_DURATION
						}
					);
				} finally {
					emitter.clear();
				}
			});

			test("subscription removal", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const emitter: EventEmitter<Record<string, []>> = new EventEmitter<Record<string, []>>();

				let subscriptions: Unsubscribe[] = [];

				try {
					await bench.compare(
						bench(
							"Bulk unsubscribe",
							{
								beforeEach: (): void => {
									emitter.clear();

									subscriptions = registerListeners(emitter, "active", size);
								}
							},
							(): void => {
								unsubscribeAll(subscriptions);
							}
						),
						bench(
							"One-shot emission",
							{
								beforeEach: (): void => {
									emitter.clear();

									registerListeners(emitter, "active", size, true);
								}
							},
							(): void => {
								emitter.emit("active");
							}
						),
						{
							iterations: BENCHMARK_ITERATIONS,
							time: BENCHMARK_DURATION
						}
					);
				} finally {
					emitter.clear();
					subscriptions = [];
				}
			});

			test("bulk clearing", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const emitter: EventEmitter<Record<string, []>> = new EventEmitter<Record<string, []>>();

				try {
					await bench.compare(
						bench(
							"Single event clearing",
							{
								beforeEach: (): void => {
									emitter.clear();

									registerListeners(emitter, "active", size);
								}
							},
							(): void => {
								emitter.clear();
							}
						),
						bench(
							"Multiple event clearing",
							{
								beforeEach: (): void => {
									emitter.clear();

									for (let index: number = 0; index < size; index++) {
										emitter.on(`event-${index}`, noop);
									}
								}
							},
							(): void => {
								emitter.clear();
							}
						),
						{
							iterations: CLEAR_ITERATIONS,
							time: 0,
							warmupTime: 0,
							warmupIterations: BENCHMARK_ITERATIONS
						}
					);
				} finally {
					emitter.clear();
				}
			});
		});
	}
});
