import { describe, expect, it } from "vitest";

import { Playable } from "@/core/Playable";
import { PlaybackCoordinator } from "@/core/PlaybackCoordinator";
import { Scheduler } from "@/core/Scheduler";

import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

interface CoordinatorTestContext {
	environment: FakeSchedulerEnvironment;
	scheduler: Scheduler;
	coordinator: PlaybackCoordinator;
}

const createContext = (): CoordinatorTestContext => {
	const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

	const scheduler: Scheduler = new Scheduler({
		environment,
		timeSource: environment.timeSource
	});

	const coordinator: PlaybackCoordinator = PlaybackCoordinator.forScheduler(scheduler);

	return {
		environment,
		scheduler,
		coordinator
	};
};

describe("PlaybackCoordinator", (): void => {
	describe("forScheduler", (): void => {
		it("returns the same coordinator for the same scheduler", (): void => {
			const context: CoordinatorTestContext = createContext();

			expect(PlaybackCoordinator.forScheduler(context.scheduler)).toBe(context.coordinator);
		});

		it("creates independent coordinators for different schedulers", (): void => {
			const first: CoordinatorTestContext = createContext();
			const second: CoordinatorTestContext = createContext();

			expect(first.coordinator).not.toBe(second.coordinator);
		});
	});

	describe("schedule", (): void => {
		it("uses a single scheduler registration for multiple playables", (): void => {
			const { scheduler, coordinator }: CoordinatorTestContext = createContext();
			const first: Playable = new Playable({ scheduler });
			const second: Playable = new Playable({ scheduler });

			coordinator.schedule(first, 1000, (): void => {});
			coordinator.schedule(second, 2000, (): void => {});

			expect(coordinator.size).toBe(2);
			expect(scheduler.size).toBe(1);
		});

		it("executes pending deadlines in chronological order", (): void => {
			const { environment, scheduler, coordinator }: CoordinatorTestContext = createContext();
			const first: Playable = new Playable({ scheduler });
			const second: Playable = new Playable({ scheduler });
			const calls: number[][] = [];

			coordinator.schedule(first, 2000, (deadline, timestamp): void => {
				calls.push([deadline, timestamp]);
			});

			coordinator.schedule(second, 1000, (deadline, timestamp): void => {
				calls.push([deadline, timestamp]);
			});

			environment.advanceTime(2500);
			environment.runFrame();

			expect(calls).toEqual([
				[1000, 2500],
				[2000, 2500]
			]);

			expect(coordinator.size).toBe(0);
			expect(scheduler.size).toBe(0);
		});

		it("preserves FIFO ordering across equal deadlines", (): void => {
			const { environment, scheduler, coordinator }: CoordinatorTestContext = createContext();
			const first: Playable = new Playable({ scheduler });
			const second: Playable = new Playable({ scheduler });
			const calls: string[] = [];

			coordinator.schedule(first, 1000, (): void => {
				calls.push("first");
			});

			coordinator.schedule(second, 1000, (): void => {
				calls.push("second");
			});

			environment.advanceTime(1000);
			environment.runFrame();

			expect(calls).toEqual(["first", "second"]);
		});

		it("replaces an existing playable deadline", (): void => {
			const { environment, scheduler, coordinator }: CoordinatorTestContext = createContext();
			const playable: Playable = new Playable({ scheduler });
			const calls: number[] = [];

			coordinator.schedule(playable, 1000, (deadline): void => {
				calls.push(deadline);
			});

			coordinator.schedule(playable, 3000, (deadline): void => {
				calls.push(deadline);
			});

			environment.advanceTime(1000);
			environment.runFrame();

			expect(calls).toEqual([]);
			expect(coordinator.size).toBe(1);

			environment.advanceTime(2000);
			environment.runFrame();

			expect(calls).toEqual([3000]);
		});

		it("preserves future deadlines after executing due evaluations", (): void => {
			const { environment, scheduler, coordinator }: CoordinatorTestContext = createContext();
			const first: Playable = new Playable({ scheduler });
			const second: Playable = new Playable({ scheduler });
			const calls: number[] = [];

			coordinator.schedule(first, 1000, (deadline): void => {
				calls.push(deadline);
			});

			coordinator.schedule(second, 2000, (deadline): void => {
				calls.push(deadline);
			});

			environment.advanceTime(1000);
			environment.runFrame();

			expect(calls).toEqual([1000]);
			expect(coordinator.size).toBe(1);
			expect(scheduler.size).toBe(1);

			environment.advanceTime(1000);
			environment.runFrame();

			expect(calls).toEqual([1000, 2000]);
		});

		it("rejects non-finite deadlines", (): void => {
			const { scheduler, coordinator }: CoordinatorTestContext = createContext();
			const playable: Playable = new Playable({ scheduler });

			expect(() => coordinator.schedule(playable, Infinity, (): void => {})).toThrow(RangeError);
			expect(coordinator.size).toBe(0);
		});

		it("rejects registrations exceeding the identifier limit", (): void => {
			const { scheduler, coordinator }: CoordinatorTestContext = createContext();
			const playable: Playable = new Playable({ scheduler });

			Reflect.set(coordinator, "nextId", Number.MAX_SAFE_INTEGER + 1);

			expect(() => coordinator.schedule(playable, 1000, (): void => {})).toThrow(RangeError);
			expect(coordinator.size).toBe(0);
		});
	});

	describe("cancel", (): void => {
		it("cancels a pending evaluation", (): void => {
			const { environment, scheduler, coordinator }: CoordinatorTestContext = createContext();
			const playable: Playable = new Playable({ scheduler });
			const calls: number[] = [];

			coordinator.schedule(playable, 1000, (deadline): void => {
				calls.push(deadline);
			});

			coordinator.cancel(playable);

			environment.advanceTime(1000);
			environment.runFrame();

			expect(calls).toEqual([]);
			expect(coordinator.size).toBe(0);
			expect(scheduler.size).toBe(0);
		});

		it("ignores cancellation of unscheduled playables", (): void => {
			const { scheduler, coordinator }: CoordinatorTestContext = createContext();
			const playable: Playable = new Playable({ scheduler });

			coordinator.cancel(playable);

			expect(coordinator.size).toBe(0);
		});

		it("reschedules the next deadline after cancelling the earliest evaluation", (): void => {
			const { environment, scheduler, coordinator }: CoordinatorTestContext = createContext();
			const first: Playable = new Playable({ scheduler });
			const second: Playable = new Playable({ scheduler });
			const calls: number[] = [];

			coordinator.schedule(first, 1000, (deadline): void => {
				calls.push(deadline);
			});

			coordinator.schedule(second, 2000, (deadline): void => {
				calls.push(deadline);
			});

			coordinator.cancel(first);

			environment.advanceTime(2000);
			environment.runFrame();

			expect(calls).toEqual([2000]);
			expect(coordinator.size).toBe(0);
		});

		it("cancels evaluations during active processing", (): void => {
			const { environment, scheduler, coordinator }: CoordinatorTestContext = createContext();
			const first: Playable = new Playable({ scheduler });
			const second: Playable = new Playable({ scheduler });
			const calls: string[] = [];

			coordinator.schedule(first, 1000, (): void => {
				calls.push("first");
				coordinator.cancel(second);
			});

			coordinator.schedule(second, 1000, (): void => {
				calls.push("second");
			});

			environment.advanceTime(1000);
			environment.runFrame();

			expect(calls).toEqual(["first"]);
		});
	});

	describe("reentrant evaluation", (): void => {
		it("executes newly scheduled due evaluations within the same tick", (): void => {
			const { environment, scheduler, coordinator }: CoordinatorTestContext = createContext();
			const first: Playable = new Playable({ scheduler });
			const second: Playable = new Playable({ scheduler });
			const calls: number[] = [];

			coordinator.schedule(first, 1000, (deadline): void => {
				calls.push(deadline);

				coordinator.schedule(second, 1500, (nextDeadline): void => {
					calls.push(nextDeadline);
				});
			});

			environment.advanceTime(2000);
			environment.runFrame();

			expect(calls).toEqual([1000, 1500]);
		});

		it("defers repeated evaluations at the same deadline", (): void => {
			const { environment, scheduler, coordinator }: CoordinatorTestContext = createContext();
			const playable: Playable = new Playable({ scheduler });
			const calls: string[] = [];

			coordinator.schedule(playable, 1000, (): void => {
				calls.push("first");

				coordinator.schedule(playable, 1000, (): void => {
					calls.push("second");
				});
			});

			environment.advanceTime(1000);
			environment.runFrame();

			expect(calls).toEqual(["first"]);
			expect(coordinator.size).toBe(1);

			environment.runFrame();

			expect(calls).toEqual(["first", "second"]);
		});

		it("defers evaluations preceding the currently processed deadline", (): void => {
			const { environment, scheduler, coordinator }: CoordinatorTestContext = createContext();
			const first: Playable = new Playable({ scheduler });
			const second: Playable = new Playable({ scheduler });
			const calls: number[] = [];

			coordinator.schedule(first, 2000, (deadline): void => {
				calls.push(deadline);

				coordinator.schedule(second, 1000, (nextDeadline): void => {
					calls.push(nextDeadline);
				});
			});

			environment.advanceTime(2000);
			environment.runFrame();

			expect(calls).toEqual([2000]);

			environment.runFrame();

			expect(calls).toEqual([2000, 1000]);
		});

		it("allows cancellation of deferred evaluations", (): void => {
			const { environment, scheduler, coordinator }: CoordinatorTestContext = createContext();
			const playable: Playable = new Playable({ scheduler });
			const calls: string[] = [];

			coordinator.schedule(playable, 1000, (): void => {
				calls.push("first");

				coordinator.schedule(playable, 1000, (): void => {
					calls.push("second");
				});

				coordinator.cancel(playable);
			});

			environment.advanceTime(1000);
			environment.runFrame();
			environment.runFrame();

			expect(calls).toEqual(["first"]);
			expect(coordinator.size).toBe(0);
		});
	});

	describe("error isolation", (): void => {
		it("continues evaluating pending deadlines after a failure", (): void => {
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
			const errors: unknown[] = [];
			const calls: string[] = [];

			const scheduler: Scheduler = new Scheduler({
				environment,
				timeSource: environment.timeSource,
				onError: (error): void => {
					errors.push(error);
				}
			});

			const coordinator: PlaybackCoordinator = PlaybackCoordinator.forScheduler(scheduler);
			const first: Playable = new Playable({ scheduler });
			const second: Playable = new Playable({ scheduler });

			coordinator.schedule(first, 1000, (): void => {
				throw new Error("Evaluation failed.");
			});

			coordinator.schedule(second, 1000, (): void => {
				calls.push("second");
			});

			environment.advanceTime(1000);
			environment.runFrame();

			expect(calls).toEqual(["second"]);
			expect(errors).toHaveLength(1);
			expect(errors[0]).toBeInstanceOf(AggregateError);
			expect(coordinator.size).toBe(0);
		});
	});
});
