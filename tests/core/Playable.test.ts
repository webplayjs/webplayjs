import { describe, expect, it } from "vitest";

import { Playable } from "@/core/Playable";
import { Scheduler } from "@/core/Scheduler";
import { PlaybackState } from "@/enums/PlaybackState";
import type { TimeValue } from "@/types/TimeValue";
import type { Unsubscribe } from "@/types/Unsubscribe";

import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

interface PlayableTestContext {
	playable: Playable;
	scheduler: Scheduler;
	environment: FakeSchedulerEnvironment;
}

const createContext = (duration: TimeValue = 5): PlayableTestContext => {
	const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

	const scheduler: Scheduler = new Scheduler({
		environment,
		timeSource: environment.timeSource
	});

	const playable: Playable = new Playable({
		duration,
		scheduler,
		timeSource: environment.timeSource
	});

	return {
		playable,
		scheduler,
		environment
	};
};

const advance = (environment: FakeSchedulerEnvironment, milliseconds: number): void => {
	environment.advanceTime(milliseconds);
	environment.runFrame();
	environment.flushMicrotasks();
};

describe("Playable", (): void => {
	describe("constructor", (): void => {
		it("starts stopped with an initial position of zero", (): void => {
			const playable: Playable = new Playable();

			expect(playable.state).toBe(PlaybackState.Stopped);
			expect(playable.currentTime).toBe(0);
			expect(playable.duration).toBe(0);
			expect(playable.totalDuration).toBe(0);
			expect(playable.isIndependent).toBe(false);
		});

		it("accepts a custom duration", (): void => {
			const { playable }: PlayableTestContext = createContext("1m 30s");

			expect(playable.duration).toBe(90);
			expect(playable.totalDuration).toBe(90);
		});

		it("rejects negative durations", (): void => {
			expect(() => createContext(-1)).toThrow(RangeError);
		});
	});

	describe("play", (): void => {
		it("starts playback", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 1000);

			expect(playable.state).toBe(PlaybackState.Playing);
			expect(playable.currentTime).toBe(1);
			expect(scheduler.size).toBe(1);
		});

		it("preserves elapsed time without requiring a scheduler tick", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.play();
			environment.advanceTime(1250);

			expect(playable.currentTime).toBe(1.25);
		});

		it("does not restart an active playback", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 1000);
			playable.play();

			expect(playable.currentTime).toBe(1);
			expect(scheduler.size).toBe(1);
		});

		it("resumes a paused playback", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 1000);
			playable.pause();

			environment.advanceTime(2000);

			playable.play();
			advance(environment, 500);

			expect(playable.state).toBe(PlaybackState.Playing);
			expect(playable.currentTime).toBe(1.5);
		});

		it("restarts a finished playable", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 5000);

			playable.play();
			advance(environment, 1000);

			expect(playable.state).toBe(PlaybackState.Playing);
			expect(playable.currentTime).toBe(1);
		});

		it("finishes an empty playable immediately", (): void => {
			const { playable, scheduler }: PlayableTestContext = createContext(0);

			playable.play();

			expect(playable.state).toBe(PlaybackState.Finished);
			expect(playable.currentTime).toBe(0);
			expect(scheduler.size).toBe(0);
		});

		it("supports independent playback", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.play({ independent: true });

			expect(playable.isIndependent).toBe(true);
		});

		it("resets independence on a subsequent default play call", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.play({ independent: true });
			advance(environment, 1000);
			playable.play();

			expect(playable.isIndependent).toBe(false);
			expect(playable.currentTime).toBe(1);
		});
	});

	describe("pause", (): void => {
		it("pauses playback and preserves its position", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 1000);
			playable.pause();
			environment.advanceTime(3000);

			expect(playable.state).toBe(PlaybackState.Paused);
			expect(playable.currentTime).toBe(1);
			expect(scheduler.size).toBe(0);
		});

		it("does not modify a stopped playable", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.pause();

			expect(playable.state).toBe(PlaybackState.Stopped);
		});

		it("does not modify a finished playable", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.finish();
			playable.pause();

			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("preserves playback independence", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.play({ independent: true });
			playable.pause();

			expect(playable.isIndependent).toBe(true);
		});

		it("does not cancel another playable registration", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			const other: Playable = new Playable({
				duration: 5,
				scheduler,
				timeSource: environment.timeSource
			});

			playable.play();
			other.play();
			playable.pause();

			advance(environment, 1000);

			expect(scheduler.size).toBe(1);
			expect(playable.currentTime).toBe(0);
			expect(other.currentTime).toBe(1);
		});
	});

	describe("finish", (): void => {
		it("finishes naturally at the duration boundary", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 5000);

			expect(playable.state).toBe(PlaybackState.Finished);
			expect(playable.currentTime).toBe(5);
			expect(scheduler.size).toBe(0);
		});

		it("clamps playback when a scheduler tick exceeds the duration", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 7500);

			expect(playable.state).toBe(PlaybackState.Finished);
			expect(playable.currentTime).toBe(5);
		});

		it("finishes a stopped playable immediately", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.finish();

			expect(playable.state).toBe(PlaybackState.Finished);
			expect(playable.currentTime).toBe(5);
		});

		it("is idempotent", (): void => {
			const { playable }: PlayableTestContext = createContext();

			let calls: number = 0;

			playable.on("finish", (): void => {
				calls++;
			});

			playable.finish();
			playable.finish();

			expect(calls).toBe(1);
		});

		it("finishes at an updated duration", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.finish();
			playable.duration = 10;
			playable.finish();

			expect(playable.state).toBe(PlaybackState.Finished);
			expect(playable.currentTime).toBe(10);
		});
	});

	describe("duration", (): void => {
		it("updates the duration without starting playback", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.duration = "10s";

			expect(playable.duration).toBe(10);
			expect(playable.totalDuration).toBe(10);
			expect(playable.state).toBe(PlaybackState.Stopped);
		});

		it("preserves playback when the duration increases", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 2000);

			playable.duration = 10;

			expect(playable.currentTime).toBe(2);
			expect(playable.duration).toBe(10);
			expect(playable.state).toBe(PlaybackState.Playing);
			expect(scheduler.size).toBe(1);
		});

		it("finishes when a reduced duration is below the current position", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 3000);

			playable.duration = 2;

			expect(playable.currentTime).toBe(2);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("clamps a paused position without resuming playback", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 3000);
			playable.pause();

			playable.duration = 2;

			expect(playable.currentTime).toBe(2);
			expect(playable.state).toBe(PlaybackState.Paused);
		});

		it("does not resume a finished playable when the duration increases", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.finish();
			playable.duration = 10;

			expect(playable.currentTime).toBe(5);
			expect(playable.duration).toBe(10);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("emits durationChange when the duration changes", (): void => {
			const { playable }: PlayableTestContext = createContext();

			const durations: [number, number][] = [];

			playable.on("durationChange", (duration, totalDuration): void => {
				durations.push([duration, totalDuration]);
			});

			playable.duration = 10;
			playable.duration = "10s";
			playable.duration = 15;

			expect(durations).toEqual([
				[10, 10],
				[15, 15]
			]);
		});

		it("rejects negative duration updates", (): void => {
			const { playable }: PlayableTestContext = createContext();

			expect(() => {
				playable.duration = -1;
			}).toThrow(RangeError);

			expect(playable.duration).toBe(5);
		});
	});

	describe("events", (): void => {
		it("emits playback lifecycle events", (): void => {
			const { playable }: PlayableTestContext = createContext();

			const events: string[] = [];

			playable.on("play", (): void => {
				events.push("play");
			});

			playable.on("pause", (): void => {
				events.push("pause");
			});

			playable.on("finish", (): void => {
				events.push("finish");
			});

			playable.play();
			playable.pause();
			playable.play();
			playable.finish();

			expect(events).toEqual(["play", "pause", "play", "finish"]);
		});

		it("supports one-time playback listeners", (): void => {
			const { playable }: PlayableTestContext = createContext();

			let calls: number = 0;

			playable.once("play", (): void => {
				calls++;
			});

			playable.play();
			playable.pause();
			playable.play();

			expect(calls).toBe(1);
		});

		it("supports unsubscribing from playback events", (): void => {
			const { playable }: PlayableTestContext = createContext();

			let calls: number = 0;

			const unsubscribe: Unsubscribe = playable.on("play", (): void => {
				calls++;
			});

			unsubscribe();
			playable.play();

			expect(calls).toBe(0);
		});

		it("allows playback to be paused by a play listener", (): void => {
			const { playable, scheduler }: PlayableTestContext = createContext();

			playable.once("play", (): void => {
				playable.pause();
			});

			playable.play();

			expect(playable.state).toBe(PlaybackState.Paused);
			expect(scheduler.size).toBe(0);
		});
	});

	describe("reverse", (): void => {
		it("starts reverse playback from the final position", (): void => {
			const { playable, scheduler }: PlayableTestContext = createContext();

			playable.reverse();

			expect(playable.state).toBe(PlaybackState.Playing);
			expect(playable.currentTime).toBe(5);
			expect(scheduler.size).toBe(1);
		});

		it("decreases the effective playback position", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.reverse();
			advance(environment, 1000);

			expect(playable.currentTime).toBe(4);
		});

		it("finishes naturally at the initial position", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.reverse();
			advance(environment, 5000);

			expect(playable.state).toBe(PlaybackState.Finished);
			expect(playable.currentTime).toBe(0);
			expect(scheduler.size).toBe(0);
		});

		it("restarts finished reverse playback from the final position", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.reverse();
			advance(environment, 5000);

			playable.reverse();

			expect(playable.state).toBe(PlaybackState.Playing);
			expect(playable.currentTime).toBe(5);
		});

		it("preserves the position when switching from forward playback", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 3000);

			playable.reverse();

			expect(playable.currentTime).toBe(3);
			expect(playable.state).toBe(PlaybackState.Playing);
			expect(scheduler.size).toBe(1);

			advance(environment, 1000);

			expect(playable.currentTime).toBe(2);
		});

		it("preserves the position when switching to forward playback", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.reverse();
			advance(environment, 2000);

			playable.play();

			expect(playable.currentTime).toBe(3);
			expect(playable.state).toBe(PlaybackState.Playing);
			expect(scheduler.size).toBe(1);

			advance(environment, 1000);

			expect(playable.currentTime).toBe(4);
		});

		it("does not restart an active reverse playback", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.reverse();
			advance(environment, 1000);

			playable.reverse();

			expect(playable.currentTime).toBe(4);
			expect(scheduler.size).toBe(1);
		});

		it("resumes paused reverse playback", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.reverse();
			advance(environment, 1000);
			playable.pause();

			environment.advanceTime(3000);

			playable.reverse();
			advance(environment, 500);

			expect(playable.currentTime).toBe(3.5);
			expect(playable.state).toBe(PlaybackState.Playing);
		});

		it("supports changing direction while paused", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 3000);
			playable.pause();

			playable.reverse();
			advance(environment, 1000);

			expect(playable.state).toBe(PlaybackState.Playing);
			expect(playable.currentTime).toBe(2);
		});

		it("does not emit a new play event when changing an active direction", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			let calls: number = 0;

			playable.on("play", (): void => {
				calls++;
			});

			playable.play();
			advance(environment, 2000);
			playable.reverse();
			playable.play();

			expect(calls).toBe(1);
		});

		it("finishes reverse playback immediately at the initial position", (): void => {
			const { playable, scheduler }: PlayableTestContext = createContext();

			playable.reverse();
			playable.finish();

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Finished);
			expect(scheduler.size).toBe(0);
		});

		it("supports independent reverse playback", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.reverse({ independent: true });

			expect(playable.isIndependent).toBe(true);
		});

		it("resets independence when reverse is called without options", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.reverse({ independent: true });
			playable.reverse();

			expect(playable.isIndependent).toBe(false);
		});

		it("preserves the effective position when duration increases", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.reverse();
			advance(environment, 1000);

			playable.duration = 10;

			expect(playable.currentTime).toBe(4);
			expect(playable.state).toBe(PlaybackState.Playing);

			advance(environment, 1000);

			expect(playable.currentTime).toBe(3);
		});

		it("clamps the effective position when duration decreases", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.reverse();
			advance(environment, 1000);

			playable.duration = 2;

			expect(playable.currentTime).toBe(2);
			expect(playable.state).toBe(PlaybackState.Playing);
		});

		it("preserves the initial position of a finished reverse playback", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.reverse();
			playable.finish();

			playable.duration = 10;

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("finishes an empty reverse playable immediately", (): void => {
			const { playable, scheduler }: PlayableTestContext = createContext(0);

			playable.reverse();

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Finished);
			expect(scheduler.size).toBe(0);
		});
	});
});
