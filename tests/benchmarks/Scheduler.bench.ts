import { describe, test } from "vitest";

import { Scheduler } from "@/core/Scheduler";

import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

const LOAD_SIZES: readonly number[] = [100, 1000, 10000, 100000];

const PENDING_DELAY: number = 1000000000;
const PERIODIC_INTERVAL: number = 100;
const PRIORITY_COUNT: number = 17;

const BENCHMARK_TIMEOUT: number = 120000;
const BENCHMARK_ITERATIONS: number = 15;
const BENCHMARK_DURATION: number = 100;

const noop = (): void => {};

const createScheduler = (environment: FakeSchedulerEnvironment): Scheduler => {
	return new Scheduler({
		environment,
		timeSource: environment.timeSource
	});
};

const registerContinuous = (scheduler: Scheduler, count: number): number[] => {
	const ids: number[] = [];

	for (let index: number = 0; index < count; index++) {
		ids.push(scheduler.subscribe(noop, 0, index % PRIORITY_COUNT));
	}

	return ids;
};

const registerTimed = (scheduler: Scheduler, count: number, delay: number): number[] => {
	const ids: number[] = [];

	for (let index: number = 0; index < count; index++) {
		ids.push(scheduler.schedule(noop, delay, index % PRIORITY_COUNT));
	}

	return ids;
};

const cancelEntries = (scheduler: Scheduler, ids: number[]): void => {
	for (const id of ids) {
		scheduler.cancel(id);
	}
};

describe("Scheduler performance", () => {
	test("idle tick", async ({ bench }): Promise<void> => {
		const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
		const scheduler: Scheduler = createScheduler(environment);

		await bench("Idle tick", (): void => {
			scheduler.tick();
		}).run();
	});

	for (const size of LOAD_SIZES) {
		describe(`${size} registrations`, () => {
			test("steady-state execution", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const continuousEnvironment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

				const timedEnvironment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

				const continuousScheduler: Scheduler = createScheduler(continuousEnvironment);

				const timedScheduler: Scheduler = createScheduler(timedEnvironment);

				registerContinuous(continuousScheduler, size);
				registerTimed(timedScheduler, size, PENDING_DELAY);

				continuousEnvironment.runFrame();

				try {
					await bench.compare(
						bench("Continuous dispatch", (): void => {
							continuousEnvironment.runFrame();
						}),
						bench("Pending timed entries", (): void => {
							timedEnvironment.runFrame();
						}),
						{
							iterations: BENCHMARK_ITERATIONS,
							time: BENCHMARK_DURATION
						}
					);
				} finally {
					continuousScheduler.clear();
					timedScheduler.clear();
				}
			});

			test(
				"execution with collection changes",
				{ timeout: BENCHMARK_TIMEOUT },
				async ({ bench }): Promise<void> => {
					const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

					const scheduler: Scheduler = createScheduler(environment);

					try {
						await bench.compare(
							bench(
								"Deferred sorting and dispatch",
								{
									beforeEach: (): void => {
										scheduler.clear();
										registerContinuous(scheduler, size);
									}
								},
								(): void => {
									environment.runFrame();
								}
							),
							bench(
								"Due one-shot entries",
								{
									beforeEach: (): void => {
										scheduler.clear();
										registerTimed(scheduler, size, 0);
									}
								},
								(): void => {
									environment.runFrame();
								}
							),
							bench(
								"Due periodic entries",
								{
									beforeEach: (): void => {
										scheduler.clear();

										for (let index: number = 0; index < size; index++) {
											scheduler.subscribe(noop, PERIODIC_INTERVAL, index % PRIORITY_COUNT);
										}

										environment.advanceTime(PERIODIC_INTERVAL);
									}
								},
								(): void => {
									environment.runFrame();
								}
							),
							{
								iterations: BENCHMARK_ITERATIONS,
								time: BENCHMARK_DURATION
							}
						);
					} finally {
						scheduler.clear();
					}
				}
			);

			test("bulk registration", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

				const scheduler: Scheduler = createScheduler(environment);

				try {
					await bench.compare(
						bench(
							"Continuous registration",
							{
								beforeEach: (): void => {
									scheduler.clear();
								}
							},
							(): void => {
								registerContinuous(scheduler, size);
							}
						),
						bench(
							"Timed registration",
							{
								beforeEach: (): void => {
									scheduler.clear();
								}
							},
							(): void => {
								registerTimed(scheduler, size, PENDING_DELAY);
							}
						),
						{
							iterations: BENCHMARK_ITERATIONS,
							time: BENCHMARK_DURATION
						}
					);
				} finally {
					scheduler.clear();
				}
			});

			test("bulk cancellation", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

				const scheduler: Scheduler = createScheduler(environment);

				let ids: number[] = [];

				try {
					await bench.compare(
						bench(
							"Continuous cancellation",
							{
								beforeEach: (): void => {
									scheduler.clear();
									ids = registerContinuous(scheduler, size);
								}
							},
							(): void => {
								cancelEntries(scheduler, ids);
							}
						),
						bench(
							"Timed cancellation",
							{
								beforeEach: (): void => {
									scheduler.clear();
									ids = registerTimed(scheduler, size, PENDING_DELAY);
								}
							},
							(): void => {
								cancelEntries(scheduler, ids);
							}
						),
						{
							iterations: BENCHMARK_ITERATIONS,
							time: BENCHMARK_DURATION
						}
					);
				} finally {
					scheduler.clear();
				}
			});
		});
	}
});
