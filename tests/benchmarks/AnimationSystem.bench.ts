import { afterEach, beforeEach, describe, test, vi } from "vitest";

import { Playable } from "@/core/Playable";
import { Scheduler } from "@/core/Scheduler";

import { createFakeElement } from "../helpers/createFakeElement";
import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

const LOAD_SIZES: readonly number[] = [100, 1000, 10000];

const FIRST_KEYFRAME_TIME: number = 1;
const SECOND_KEYFRAME_TIME: number = 2;
const PLAYBACK_DURATION: number = 4;
const STEADY_STATE_DURATION: number = 1000000;

const FRAME_INTERVAL: number = 16;
const ITERATION_DURATION: number = 4000;

const BENCHMARK_TIMEOUT: number = 120000;
const BENCHMARK_ITERATIONS: number = 15;
const BENCHMARK_DURATION: number = 100;

const BENCHMARK_OPTIONS: { iterations: number; time: number } = {
	iterations: BENCHMARK_ITERATIONS,
	time: BENCHMARK_DURATION
};

interface AnimationBenchmarkFixture {
	readonly environment: FakeSchedulerEnvironment;
	readonly scheduler: Scheduler;
	readonly playable: Playable;
	readonly elements: readonly Element[];
}

const createFixture = (size: number): AnimationBenchmarkFixture => {
	const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

	const scheduler: Scheduler = new Scheduler({
		environment,
		timeSource: environment.timeSource
	});

	const playable: Playable = new Playable({
		scheduler,
		timeSource: environment.timeSource
	});

	const elements: Element[] = Array.from({ length: size }, (): Element => createFakeElement());

	return {
		environment,
		scheduler,
		playable,
		elements
	};
};

const registerKeyframes = (
	fixture: AnimationBenchmarkFixture,
	structured: boolean = false,
	duration: number = PLAYBACK_DURATION
): void => {
	for (const element of fixture.elements) {
		if (structured) {
			fixture.playable
				.element(element)
				.at(FIRST_KEYFRAME_TIME, {
					opacity: 0.3,
					transform: {
						translateX: 30,
						rotate: 15
					}
				})
				.at(SECOND_KEYFRAME_TIME, {
					opacity: 0.6,
					transform: {
						translateX: 60,
						scale: 1.5
					}
				})
				.at(duration, {
					opacity: 1,
					transform: {
						rotate: 90,
						scale: 2
					}
				});
		} else {
			fixture.playable
				.element(element)
				.at(FIRST_KEYFRAME_TIME, { opacity: 0.3 })
				.at(SECOND_KEYFRAME_TIME, { opacity: 0.6 })
				.at(duration, { opacity: 1 });
		}
	}
};

const createRegisteredFixture = (
	size: number,
	structured: boolean = false,
	duration: number = PLAYBACK_DURATION
): AnimationBenchmarkFixture => {
	const fixture: AnimationBenchmarkFixture = createFixture(size);

	registerKeyframes(fixture, structured, duration);

	return fixture;
};

const advance = (fixture: AnimationBenchmarkFixture, milliseconds: number): void => {
	fixture.environment.advanceTime(milliseconds);
	fixture.environment.runFrame();
	fixture.environment.flushMicrotasks();
};

const clearFixtures = (...fixtures: AnimationBenchmarkFixture[]): void => {
	for (const fixture of fixtures) {
		fixture.playable.clear();
		fixture.scheduler.clear();
	}
};

describe("Animation system performance", (): void => {
	beforeEach((): void => {
		vi.stubGlobal("Element", EventTarget);
	});

	afterEach((): void => {
		vi.unstubAllGlobals();
	});

	for (const size of LOAD_SIZES) {
		describe(`${size} elements`, (): void => {
			test("keyframe registration", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const simple: AnimationBenchmarkFixture = createFixture(size);
				const structured: AnimationBenchmarkFixture = createFixture(size);

				try {
					await bench.compare(
						bench(
							"CSS keyframe registration",
							{
								beforeEach: (): void => {
									simple.playable.clear();
								}
							},
							(): void => {
								registerKeyframes(simple);
							}
						),
						bench(
							"Structured transform registration",
							{
								beforeEach: (): void => {
									structured.playable.clear();
								}
							},
							(): void => {
								registerKeyframes(structured, true);
							}
						),
						BENCHMARK_OPTIONS
					);
				} finally {
					clearFixtures(simple, structured);
				}
			});

			test("native animation preparation", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const simple: AnimationBenchmarkFixture = createRegisteredFixture(size);
				const structured: AnimationBenchmarkFixture = createRegisteredFixture(size, true);

				try {
					await bench.compare(
						bench(
							"CSS animation preparation",
							{
								beforeEach: (): void => {
									simple.playable.restore();
								}
							},
							(): void => {
								simple.playable.play();
							}
						),
						bench(
							"Structured transform preparation",
							{
								beforeEach: (): void => {
									structured.playable.restore();
								}
							},
							(): void => {
								structured.playable.play();
							}
						),
						BENCHMARK_OPTIONS
					);
				} finally {
					clearFixtures(simple, structured);
				}
			});

			test("steady-state playback", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const empty: AnimationBenchmarkFixture = createFixture(0);

				const animated: AnimationBenchmarkFixture = createRegisteredFixture(size, true, STEADY_STATE_DURATION);

				empty.playable.at(STEADY_STATE_DURATION);

				empty.playable.play();
				animated.playable.play();

				try {
					await bench.compare(
						bench("Playback without animations", (): void => {
							advance(empty, FRAME_INTERVAL);
						}),
						bench("Playback with animations", (): void => {
							advance(animated, FRAME_INTERVAL);
						}),
						BENCHMARK_OPTIONS
					);
				} finally {
					clearFixtures(empty, animated);
				}
			});

			test("temporal positioning", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const simple: AnimationBenchmarkFixture = createRegisteredFixture(size);
				const structured: AnimationBenchmarkFixture = createRegisteredFixture(size, true);
				const looping: AnimationBenchmarkFixture = createRegisteredFixture(size, true);

				simple.playable.seek(FIRST_KEYFRAME_TIME);
				structured.playable.seek(FIRST_KEYFRAME_TIME);
				looping.playable.loop({ mode: "pingPong" });

				try {
					await bench.compare(
						bench(
							"CSS animation seek",
							{
								beforeEach: (): void => {
									simple.playable.seek(FIRST_KEYFRAME_TIME);
								}
							},
							(): void => {
								simple.playable.seek(SECOND_KEYFRAME_TIME);
							}
						),
						bench(
							"Structured transform seek",
							{
								beforeEach: (): void => {
									structured.playable.seek(FIRST_KEYFRAME_TIME);
								}
							},
							(): void => {
								structured.playable.seek(SECOND_KEYFRAME_TIME);
							}
						),
						bench("Ping-pong iteration boundary", (): void => {
							advance(looping, ITERATION_DURATION);
						}),
						BENCHMARK_OPTIONS
					);
				} finally {
					clearFixtures(simple, structured, looping);
				}
			});

			test("visual cleanup", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const restoration: AnimationBenchmarkFixture = createRegisteredFixture(size, true);
				const cleanup: AnimationBenchmarkFixture = createFixture(size);

				try {
					await bench.compare(
						bench(
							"Visual restoration",
							{
								beforeEach: (): void => {
									restoration.playable.play();
								}
							},
							(): void => {
								restoration.playable.restore();
							}
						),
						bench(
							"Visual state preserving cleanup",
							{
								beforeEach: (): void => {
									registerKeyframes(cleanup, true);

									cleanup.playable.play();
								}
							},
							(): void => {
								cleanup.playable.clear();
							}
						),
						BENCHMARK_OPTIONS
					);
				} finally {
					clearFixtures(restoration, cleanup);
				}
			});
		});
	}
});
