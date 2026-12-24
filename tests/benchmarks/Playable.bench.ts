import { describe, test } from "vitest";

import { Playable } from "@/core/Playable";
import { Scheduler } from "@/core/Scheduler";
import { PlaybackState } from "@/enums/PlaybackState";

import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

const LOAD_SIZES: readonly number[] = [100, 1000, 10000];

const TREE_BRANCHING_FACTOR: number = 8;
const PLAYBACK_DURATION: number = 60;
const FRAME_INTERVAL: number = 16;

const MILLIS_PER_SECOND: number = 1000;
const ACTION_INTERVAL: number = 1;
const CHILD_START_TIME: number = 1;
const SEEK_POSITION: number = 30;
const PING_PONG_ITERATIONS: number = 2;

const BENCHMARK_TIMEOUT: number = 120000;
const BENCHMARK_ITERATIONS: number = 15;
const BENCHMARK_DURATION: number = 100;

const BENCHMARK_OPTIONS: { iterations: number; time: number } = {
	iterations: BENCHMARK_ITERATIONS,
	time: BENCHMARK_DURATION
};

interface PlayableEdge {
	readonly parent: Playable;
	readonly child: Playable;
}

interface PlayableBenchmarkFixture {
	readonly environment: FakeSchedulerEnvironment;
	readonly scheduler: Scheduler;
	readonly root: Playable;
	readonly edges: PlayableEdge[];
}

const noop = (): void => {};

const createFixture = (size: number, branchingFactor: number): PlayableBenchmarkFixture => {
	const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

	const scheduler: Scheduler = new Scheduler({
		environment,
		timeSource: environment.timeSource
	});

	const root: Playable = new Playable({
		scheduler,
		timeSource: environment.timeSource
	});

	root.at(PLAYBACK_DURATION);

	const nodes: Playable[] = [root];
	const edges: PlayableEdge[] = [];

	for (let index: number = 0; index < size; index++) {
		const parent: Playable | undefined = nodes[Math.floor(index / branchingFactor)];

		if (parent === undefined) {
			throw new Error("Invalid benchmark hierarchy.");
		}

		const child: Playable = new Playable({
			scheduler,
			timeSource: environment.timeSource
		});

		child.at(PLAYBACK_DURATION);

		nodes.push(child);
		edges.push({ parent, child });
	}

	return { environment, scheduler, root, edges };
};

const attachHierarchy = (fixture: PlayableBenchmarkFixture): void => {
	for (const edge of fixture.edges) {
		edge.parent.addChild(edge.child);
	}
};

const detachHierarchy = (fixture: PlayableBenchmarkFixture): void => {
	for (const edge of fixture.edges) {
		edge.parent.removeChild(edge.child);
	}
};

const startHierarchy = (fixture: PlayableBenchmarkFixture, independent: boolean = false): void => {
	fixture.root.loop();

	for (const edge of fixture.edges) {
		edge.child.loop({ independent });
	}
};

const createPlayingFixture = (
	size: number,
	branchingFactor: number,
	independent: boolean = false
): PlayableBenchmarkFixture => {
	const fixture: PlayableBenchmarkFixture = createFixture(size, branchingFactor);

	attachHierarchy(fixture);
	startHierarchy(fixture, independent);

	return fixture;
};

const restoreDurations = (fixture: PlayableBenchmarkFixture): void => {
	fixture.root.clearAt(PLAYBACK_DURATION, { markersOnly: true });
	fixture.root.at(PLAYBACK_DURATION);

	for (const edge of fixture.edges) {
		edge.child.clearAt(PLAYBACK_DURATION, { markersOnly: true });
		edge.child.at(PLAYBACK_DURATION);
	}
};

const registerPauseListeners = (fixture: PlayableBenchmarkFixture): void => {
	fixture.root.on("pause", noop);

	for (const edge of fixture.edges) {
		edge.child.on("pause", noop);
	}
};

const runFrame = (fixture: PlayableBenchmarkFixture): void => {
	fixture.environment.advanceTime(FRAME_INTERVAL);
	fixture.environment.runFrame();
};

const advanceTimeline = (fixture: PlayableBenchmarkFixture, milliseconds: number): void => {
	fixture.environment.advanceTime(milliseconds);
	fixture.environment.runFrame();
	fixture.environment.flushMicrotasks();
};

const createScheduledFixture = (size: number): PlayableBenchmarkFixture => {
	const fixture: PlayableBenchmarkFixture = createFixture(size, size);

	attachHierarchy(fixture);

	for (const edge of fixture.edges) {
		edge.parent.at(CHILD_START_TIME).play(edge.child);
	}

	return fixture;
};

const prepareForwardPlayback = (fixture: PlayableBenchmarkFixture): void => {
	fixture.root.stop();
	fixture.root.play();
};

const clearFixtures = (...fixtures: PlayableBenchmarkFixture[]): void => {
	for (const fixture of fixtures) {
		fixture.root.clear();
		fixture.scheduler.clear();
	}
};

describe("Playable performance", () => {
	for (const size of LOAD_SIZES) {
		describe(`${size} descendants`, () => {
			test("hierarchy registration", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const flat: PlayableBenchmarkFixture = createFixture(size, size);
				const nested: PlayableBenchmarkFixture = createFixture(size, TREE_BRANCHING_FACTOR);

				try {
					await bench.compare(
						bench(
							"Flat hierarchy registration",
							{
								beforeEach: (): void => {
									detachHierarchy(flat);
								}
							},
							(): void => {
								attachHierarchy(flat);
							}
						),
						bench(
							"Nested hierarchy registration",
							{
								beforeEach: (): void => {
									detachHierarchy(nested);
								}
							},
							(): void => {
								attachHierarchy(nested);
							}
						),
						bench(
							"Flat hierarchy removal",
							{
								beforeEach: (): void => {
									attachHierarchy(flat);
								}
							},
							(): void => {
								detachHierarchy(flat);
							}
						),
						BENCHMARK_OPTIONS
					);
				} finally {
					clearFixtures(flat, nested);
				}
			});

			test("steady-state playback", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const flat: PlayableBenchmarkFixture = createPlayingFixture(size, size);
				const nested: PlayableBenchmarkFixture = createPlayingFixture(size, TREE_BRANCHING_FACTOR);

				runFrame(flat);
				runFrame(nested);

				try {
					await bench.compare(
						bench("Flat hierarchy frame", (): void => {
							runFrame(flat);
						}),
						bench("Nested hierarchy frame", (): void => {
							runFrame(nested);
						}),
						BENCHMARK_OPTIONS
					);
				} finally {
					clearFixtures(flat, nested);
				}
			});

			test("hierarchical pause", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const flat: PlayableBenchmarkFixture = createPlayingFixture(size, size);

				const nested: PlayableBenchmarkFixture = createPlayingFixture(size, TREE_BRANCHING_FACTOR);

				const independent: PlayableBenchmarkFixture = createPlayingFixture(size, TREE_BRANCHING_FACTOR, true);

				try {
					await bench.compare(
						bench(
							"Flat dependent pause",
							{
								beforeEach: (): void => {
									flat.root.loop();
								}
							},
							(): void => {
								flat.root.pause();
							}
						),
						bench(
							"Nested dependent pause",
							{
								beforeEach: (): void => {
									nested.root.loop();
								}
							},
							(): void => {
								nested.root.pause();
							}
						),
						bench(
							"Nested forced pause",
							{
								beforeEach: (): void => {
									independent.root.loop();
								}
							},
							(): void => {
								independent.root.pause({ all: true });
							}
						),
						BENCHMARK_OPTIONS
					);
				} finally {
					clearFixtures(flat, nested, independent);
				}
			});

			test("hierarchical resume", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const flat: PlayableBenchmarkFixture = createPlayingFixture(size, size);

				const nested: PlayableBenchmarkFixture = createPlayingFixture(size, TREE_BRANCHING_FACTOR);

				const independent: PlayableBenchmarkFixture = createPlayingFixture(size, TREE_BRANCHING_FACTOR, true);

				try {
					await bench.compare(
						bench(
							"Flat dependent resume",
							{
								beforeEach: (): void => {
									flat.root.pause();
								}
							},
							(): void => {
								flat.root.loop();
							}
						),
						bench(
							"Nested dependent resume",
							{
								beforeEach: (): void => {
									nested.root.pause();
								}
							},
							(): void => {
								nested.root.loop();
							}
						),
						bench(
							"Nested forced resume",
							{
								beforeEach: (): void => {
									independent.root.pause({ all: true });
								}
							},
							(): void => {
								independent.root.loop();
							}
						),
						BENCHMARK_OPTIONS
					);
				} finally {
					clearFixtures(flat, nested, independent);
				}
			});

			test("playback notifications", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const withoutListeners: PlayableBenchmarkFixture = createPlayingFixture(size, size);
				const withListeners: PlayableBenchmarkFixture = createPlayingFixture(size, size);

				registerPauseListeners(withListeners);

				try {
					await bench.compare(
						bench(
							"Pause without listeners",
							{
								beforeEach: (): void => {
									withoutListeners.root.loop();
								}
							},
							(): void => {
								withoutListeners.root.pause();
							}
						),
						bench(
							"Pause with one listener per playable",
							{
								beforeEach: (): void => {
									withListeners.root.loop();
								}
							},
							(): void => {
								withListeners.root.pause();
							}
						),
						BENCHMARK_OPTIONS
					);
				} finally {
					clearFixtures(withoutListeners, withListeners);
				}
			});

			test("hierarchical stop and cleanup", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const dependent: PlayableBenchmarkFixture = createPlayingFixture(size, TREE_BRANCHING_FACTOR);

				const independent: PlayableBenchmarkFixture = createPlayingFixture(size, TREE_BRANCHING_FACTOR, true);

				const cleanup: PlayableBenchmarkFixture = createFixture(size, TREE_BRANCHING_FACTOR);

				try {
					await bench.compare(
						bench(
							"Nested dependent stop",
							{
								beforeEach: (): void => {
									startHierarchy(dependent);
								}
							},
							(): void => {
								dependent.root.stop();
							}
						),
						bench(
							"Nested forced stop",
							{
								beforeEach: (): void => {
									startHierarchy(independent, true);
								}
							},
							(): void => {
								independent.root.stop({ all: true });
							}
						),
						bench(
							"Recursive cleanup",
							{
								beforeEach: (): void => {
									restoreDurations(cleanup);
									attachHierarchy(cleanup);
									registerPauseListeners(cleanup);
									startHierarchy(cleanup);
								}
							},
							(): void => {
								cleanup.root.clear();
							}
						),
						BENCHMARK_OPTIONS
					);
				} finally {
					clearFixtures(dependent, independent, cleanup);
				}
			});
		});
	}
});

describe("Timeline performance", () => {
	for (const size of LOAD_SIZES) {
		describe(`${size} scheduled actions`, () => {
			test("trigger dispatch", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const distributed: PlayableBenchmarkFixture = createFixture(0, TREE_BRANCHING_FACTOR);
				const grouped: PlayableBenchmarkFixture = createFixture(0, TREE_BRANCHING_FACTOR);

				const durationMillis: number = PLAYBACK_DURATION * MILLIS_PER_SECOND;

				let executions: number = 0;

				const callback = (): void => {
					executions++;
				};

				const reset = (fixture: PlayableBenchmarkFixture): void => {
					fixture.root.stop();
					executions = 0;
				};

				const execute = (
					fixture: PlayableBenchmarkFixture,
					elapsedTime: number,
					expectedExecutions: number
				): void => {
					advanceTimeline(fixture, elapsedTime);

					if (executions !== expectedExecutions) {
						throw new Error("Unexpected number of trigger executions.");
					}
				};

				for (let index: number = 0; index < size; index++) {
					distributed.root.atMillis((index + 1) * ACTION_INTERVAL, callback);
					grouped.root.atMillis(ACTION_INTERVAL, callback);
				}

				try {
					await bench.compare(
						bench(
							"Distributed trigger dispatch",
							{
								beforeEach: (): void => {
									reset(distributed);
									distributed.root.play();
								}
							},
							(): void => {
								execute(distributed, durationMillis, size);
							}
						),
						bench(
							"Grouped trigger dispatch",
							{
								beforeEach: (): void => {
									reset(grouped);
									grouped.root.play();
								}
							},
							(): void => {
								execute(grouped, durationMillis, size);
							}
						),
						bench(
							"Reverse trigger dispatch",
							{
								beforeEach: (): void => {
									reset(distributed);
									distributed.root.reverse();
								}
							},
							(): void => {
								execute(distributed, durationMillis, size);
							}
						),
						bench(
							"Ping-pong trigger dispatch",
							{
								beforeEach: (): void => {
									reset(distributed);

									distributed.root.loop({
										iterations: PING_PONG_ITERATIONS,
										mode: "pingPong"
									});
								}
							},
							(): void => {
								execute(
									distributed,
									durationMillis * PING_PONG_ITERATIONS,
									size * PING_PONG_ITERATIONS
								);
							}
						),
						BENCHMARK_OPTIONS
					);
				} finally {
					clearFixtures(distributed, grouped);
				}
			});

			test("scheduled child execution", { timeout: BENCHMARK_TIMEOUT }, async ({ bench }): Promise<void> => {
				const fixture: PlayableBenchmarkFixture = createScheduledFixture(size);

				const startMillis: number = CHILD_START_TIME * MILLIS_PER_SECOND;
				const reverseMillis: number = PLAYBACK_DURATION * MILLIS_PER_SECOND;

				try {
					prepareForwardPlayback(fixture);
					advanceTimeline(fixture, startMillis);

					if (!fixture.edges.every((edge): boolean => edge.child.state === PlaybackState.Playing)) {
						throw new Error("Scheduled children did not start.");
					}

					fixture.root.seek(SEEK_POSITION);

					if (
						!fixture.edges.every(
							(edge): boolean =>
								edge.child.state === PlaybackState.Playing &&
								edge.child.currentTime === SEEK_POSITION - CHILD_START_TIME
						)
					) {
						throw new Error("Scheduled children were not reconstructed.");
					}

					fixture.root.stop();
					fixture.root.reverse();

					advanceTimeline(fixture, reverseMillis);

					if (!fixture.edges.every((edge): boolean => edge.child.state === PlaybackState.Stopped)) {
						throw new Error("Reverse child boundaries were not reconstructed.");
					}

					await bench.compare(
						bench(
							"Scheduled child execution",
							{
								beforeEach: (): void => {
									prepareForwardPlayback(fixture);
								}
							},
							(): void => {
								advanceTimeline(fixture, startMillis);
							}
						),
						bench(
							"Child state reconstruction",
							{
								beforeEach: (): void => {
									prepareForwardPlayback(fixture);
								}
							},
							(): void => {
								fixture.root.seek(SEEK_POSITION);
							}
						),
						bench(
							"Reverse child boundary",
							{
								beforeEach: (): void => {
									fixture.root.stop();
									fixture.root.reverse();
								}
							},
							(): void => {
								advanceTimeline(fixture, reverseMillis);
							}
						),
						BENCHMARK_OPTIONS
					);
				} finally {
					clearFixtures(fixture);
				}
			});
		});
	}
});
