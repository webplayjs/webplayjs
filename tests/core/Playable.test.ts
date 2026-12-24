import { describe, expect, it } from "vitest";

import { Playable } from "@/core/Playable";
import { PlaybackCoordinator } from "@/core/PlaybackCoordinator";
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
		scheduler,
		timeSource: environment.timeSource
	});

	playable.at(duration);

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
			expect(playable.playbackDuration).toBe(0);
			expect(playable.isIndependent).toBe(false);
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
				scheduler,
				timeSource: environment.timeSource
			});

			other.at(5);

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
			playable.at(10);
			playable.finish();

			expect(playable.state).toBe(PlaybackState.Finished);
			expect(playable.currentTime).toBe(10);
		});
	});

	describe("duration", (): void => {
		it("updates the duration without starting playback", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.at("10s");

			expect(playable.duration).toBe(10);
			expect(playable.playbackDuration).toBe(10);
			expect(playable.state).toBe(PlaybackState.Stopped);
		});

		it("preserves playback when the duration increases", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 2000);

			playable.at(10);

			expect(playable.currentTime).toBe(2);
			expect(playable.duration).toBe(10);
			expect(playable.state).toBe(PlaybackState.Playing);
			expect(scheduler.size).toBe(1);
		});

		it("finishes on the next evaluation when the duration falls below the current position", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 3000);

			playable.at(2);
			playable.clearAt(5);

			expect(playable.currentTime).toBe(2);
			expect(playable.state).toBe(PlaybackState.Playing);

			advance(environment, 0);

			expect(playable.currentTime).toBe(2);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("clamps a paused position without resuming playback", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 3000);
			playable.pause();

			playable.at(2);
			playable.clearAt(5);

			expect(playable.currentTime).toBe(2);
			expect(playable.state).toBe(PlaybackState.Paused);
		});

		it("does not resume a finished playable when the duration increases", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.finish();
			playable.at(10);

			expect(playable.currentTime).toBe(5);
			expect(playable.duration).toBe(10);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("emits durationChange when the duration changes", (): void => {
			const { playable }: PlayableTestContext = createContext();

			const durations: [number, number][] = [];

			playable.on("durationChange", (duration, playbackDuration): void => {
				durations.push([duration, playbackDuration]);
			});

			playable.at(10);
			playable.at("10s");
			playable.at(15);

			expect(durations).toEqual([
				[10, 10],
				[15, 15]
			]);
		});

		it("rejects negative duration updates", (): void => {
			const { playable }: PlayableTestContext = createContext();

			expect(() => {
				playable.at(-1);
			}).toThrow(RangeError);

			expect(playable.duration).toBe(5);
		});

		it("accepts a custom duration", (): void => {
			const { playable }: PlayableTestContext = createContext("1m 30s");

			expect(playable.duration).toBe(90);
			expect(playable.playbackDuration).toBe(90);
		});

		it("rejects negative durations", (): void => {
			expect(() => createContext(-1)).toThrow(RangeError);
		});

		it("rejects timeline registrations that exceed the supported playback duration", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.loop({ iterations: 2 });
			playable.pause();

			expect(() => playable.atMillis(Number.MAX_VALUE)).toThrow(RangeError);

			playable.at(6);

			expect(playable.duration).toBe(6);
			expect(playable.playbackDuration).toBe(12);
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

			playable.at(10);

			expect(playable.currentTime).toBe(4);
			expect(playable.state).toBe(PlaybackState.Playing);

			advance(environment, 1000);

			expect(playable.currentTime).toBe(3);
		});

		it("clamps the effective position when duration decreases", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.reverse();
			advance(environment, 1000);

			playable.at(2);
			playable.clearAt(5);

			expect(playable.currentTime).toBe(2);
			expect(playable.state).toBe(PlaybackState.Playing);
		});

		it("preserves the initial position of a finished reverse playback", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.reverse();
			playable.finish();

			playable.at(10);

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

		it("reverses scheduled child playback without changing its configuration", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 8);

			parent.addChild(child);
			parent.at(2).play(child);

			parent.reverse();

			expect(child.currentTime).toBe(8);
			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.playbackDuration).toBe(8);

			advance(context.environment, 3000);

			expect(parent.currentTime).toBe(7);
			expect(child.currentTime).toBe(5);
			expect(child.playbackDuration).toBe(8);
		});

		it("executes scheduled child triggers in backward traversal order", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 8);
			const order: string[] = [];

			parent.addChild(child);
			parent.at(2).play(child);

			child.at(6, (): void => {
				order.push("six");
			});

			child.at(4, (): void => {
				order.push("four:first");
			});

			child.at(4, (): void => {
				order.push("four:second");
			});

			parent.reverse();
			advance(context.environment, 5000);

			expect(order).toEqual(["six", "four:first", "four:second"]);
			expect(child.currentTime).toBe(3);
		});

		it("traverses a scheduled reverse child in ascending timeline order", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 8);

			parent.addChild(child);
			parent.at(2).reverse(child);

			parent.reverse();
			advance(context.environment, 3000);

			expect(parent.currentTime).toBe(7);
			expect(child.currentTime).toBe(3);
			expect(child.playbackDuration).toBe(8);
		});

		it("traverses scheduled child iterations backwards", (): void => {
			const context: PlayableTestContext = createContext(9);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 3);

			let visits: number = 0;

			parent.addChild(child);
			parent.at(0).loop(child, {
				iterations: 3
			});

			child.at(1, (): void => {
				visits++;
			});

			parent.reverse();
			advance(context.environment, 7000);

			expect(parent.currentTime).toBe(2);
			expect(child.currentTime).toBe(2);
			expect(child.playbackDuration).toBe(9);
			expect(visits).toBe(2);
		});

		it("preserves forward progression for independent scheduled children", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 5);

			parent.addChild(child);
			parent.at(0).loop(child, {
				independent: true
			});

			parent.reverse();
			advance(context.environment, 2000);

			expect(parent.currentTime).toBe(8);
			expect(child.currentTime).toBe(2);
			expect(child.isIndependent).toBe(true);
		});

		it("restores local forward progression when playing a backward child directly", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 8);

			parent.addChild(child);
			parent.at(2).play(child);

			parent.reverse();
			advance(context.environment, 2000);

			expect(child.currentTime).toBe(6);

			child.play();
			advance(context.environment, 1000);

			expect(child.currentTime).toBe(7);
			expect(parent.currentTime).toBe(7);
		});

		it("reconstructs scheduled children when changing playback direction", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 8);

			parent.addChild(child);
			parent.at(2).play(child);

			parent.play();
			advance(context.environment, 5000);

			expect(child.currentTime).toBe(3);

			parent.reverse();
			advance(context.environment, 1000);

			expect(child.currentTime).toBe(2);

			parent.play();
			advance(context.environment, 1000);

			expect(child.currentTime).toBe(3);
		});

		it("preserves inherited backward progression when resuming reverse playback", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 8);

			parent.addChild(child);
			parent.at(2).play(child);

			parent.reverse();
			advance(context.environment, 2000);

			parent.pause();
			advance(context.environment, 1000);

			expect(child.currentTime).toBe(6);
			expect(child.state).toBe(PlaybackState.Paused);

			parent.reverse();
			advance(context.environment, 1000);

			expect(child.currentTime).toBe(5);
			expect(child.state).toBe(PlaybackState.Playing);
		});

		it("preserves backward child progression after seeking", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 8);

			parent.addChild(child);
			parent.at(2).play(child);

			parent.reverse();
			parent.seek(5);
			advance(context.environment, 1000);

			expect(parent.currentTime).toBe(4);
			expect(child.currentTime).toBe(2);
		});

		it("restores local progression when removing a backward child", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 8);

			parent.addChild(child);
			parent.at(2).play(child);

			parent.reverse();
			advance(context.environment, 2000);

			parent.removeChild(child);
			advance(context.environment, 1000);

			expect(child.parent).toBeNull();
			expect(child.currentTime).toBe(7);
			expect(child.state).toBe(PlaybackState.Playing);
		});

		it("reaches the initial accumulated position during backward child playback", (): void => {
			const context: PlayableTestContext = createContext(5);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 5);

			parent.addChild(child);
			parent.at(0).play(child);

			parent.reverse();
			advance(context.environment, 6000);

			expect(parent.state).toBe(PlaybackState.Finished);
			expect(parent.currentTime).toBe(0);
			expect(child.currentTime).toBe(0);
		});

		it("respects registration positions during backward child playback", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 8);
			const visits: number[] = [];

			parent.addChild(child);
			parent.at(2).play(child);
			parent.reverse();
			advance(context.environment, 2000);

			child.at(7, (): void => {
				visits.push(7);
			});

			child.at(6, (): void => {
				visits.push(6);
			});

			child.at(5, (): void => {
				visits.push(5);
			});

			advance(context.environment, 2000);

			expect(visits).toEqual([5]);
			expect(child.currentTime).toBe(4);
		});

		it("reconstructs scheduled child playback when crossing reverse boundaries", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 5);

			parent.addChild(child);
			parent.at(2).play(child);

			parent.reverse();

			expect(child.state).toBe(PlaybackState.Finished);
			expect(child.currentTime).toBe(5);

			advance(context.environment, 3000);

			expect(parent.currentTime).toBe(7);
			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(5);

			advance(context.environment, 1000);

			expect(child.currentTime).toBe(4);

			advance(context.environment, 4000);

			expect(parent.currentTime).toBe(2);
			expect(child.state).toBe(PlaybackState.Stopped);
			expect(child.currentTime).toBe(0);
		});

		it("reconstructs pause seek play and stop instructions during reverse playback", (): void => {
			const context: PlayableTestContext = createContext(15);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 10);

			parent.addChild(child);

			parent.at(2).play(child);
			parent.at(5).pause(child);
			parent.at(8).seek(child, 6);
			parent.at(10).play(child);
			parent.at(12).stop(child);

			parent.reverse();
			advance(context.environment, 3000);

			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(8);

			advance(context.environment, 1000);

			expect(child.currentTime).toBe(7);

			advance(context.environment, 1000);

			expect(child.state).toBe(PlaybackState.Paused);
			expect(child.currentTime).toBe(6);

			advance(context.environment, 2000);

			expect(child.state).toBe(PlaybackState.Paused);
			expect(child.currentTime).toBe(3);

			advance(context.environment, 3000);

			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(3);

			advance(context.environment, 1000);

			expect(child.currentTime).toBe(2);

			advance(context.environment, 2000);

			expect(child.state).toBe(PlaybackState.Stopped);
			expect(child.currentTime).toBe(0);
		});

		it("reconstructs multiple children sharing a reverse playback boundary", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const first: Playable = createChild(context, 5);
			const second: Playable = createChild(context, 3);

			parent.addChild(first);
			parent.addChild(second);

			parent.at(2).play(first);
			parent.at(4).play(second);

			parent.reverse();
			advance(context.environment, 3000);

			expect(parent.currentTime).toBe(7);
			expect(first.state).toBe(PlaybackState.Playing);
			expect(second.state).toBe(PlaybackState.Playing);

			expect(first.currentTime).toBe(5);
			expect(second.currentTime).toBe(3);
		});

		it("reconstructs reverse playback boundaries in nested scheduled children", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const middle: Playable = createChild(context, 10);
			const child: Playable = createChild(context, 3);

			parent.addChild(middle);
			middle.addChild(child);

			middle.at(2).play(child);
			parent.at(0).play(middle);

			parent.reverse();
			advance(context.environment, 5000);

			expect(middle.currentTime).toBe(5);
			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(3);

			advance(context.environment, 1000);

			expect(middle.currentTime).toBe(4);
			expect(child.currentTime).toBe(2);
		});

		it("reconstructs child playback before executing triggers at reverse boundaries", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 5);
			const states: PlaybackState[] = [];

			parent.addChild(child);
			parent.at(2).play(child);

			parent.at(7, (): void => {
				states.push(child.state);
			});

			parent.reverse();
			advance(context.environment, 3000);

			expect(states).toEqual([PlaybackState.Playing]);
			expect(child.currentTime).toBe(5);
		});

		it("updates reverse playback boundaries when scheduled instructions change", (): void => {
			const context: PlayableTestContext = createContext(12);
			const parent: Playable = context.playable;
			const first: Playable = createChild(context, 5);
			const second: Playable = createChild(context, 4);

			parent.addChild(first);
			parent.addChild(second);
			parent.at(2).play(first);

			parent.reverse();
			advance(context.environment, 1000);

			parent.at(4).play(second);
			advance(context.environment, 3000);

			expect(parent.currentTime).toBe(8);
			expect(second.state).toBe(PlaybackState.Playing);
			expect(second.currentTime).toBe(4);
		});

		it("invalidates reverse boundary traversal after a reentrant seek", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 5);
			const visits: number[] = [];

			parent.addChild(child);
			parent.at(2).play(child);

			parent.at(7, (): void => {
				visits.push(7);
			});

			parent.reverse();

			child.once("seek", (): void => {
				parent.seek(9);
			});

			advance(context.environment, 3000);

			expect(parent.currentTime).toBe(9);
			expect(child.state).toBe(PlaybackState.Finished);
			expect(visits).toEqual([]);
		});

		it("reconstructs reverse boundaries using the child scheduler time source", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

			const scheduler: Scheduler = new Scheduler({
				environment,
				timeSource: environment.timeSource
			});

			const child: Playable = new Playable({
				scheduler,
				timeSource: environment.timeSource
			});

			child.at(5);
			parent.addChild(child);
			parent.at(2).play(child);

			parent.reverse();

			advance(environment, 2000);
			advance(context.environment, 3000);

			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(5);

			advance(environment, 1000);

			expect(child.currentTime).toBe(4);
		});

		it("preserves child playback when visiting positions without reverse boundaries", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 5);
			const states: PlaybackState[] = [];
			const positions: number[] = [];

			parent.addChild(child);
			parent.at(2).play(child);

			parent.at(6, (): void => {
				states.push(child.state);
				positions.push(child.currentTime);
			});

			parent.at(1, (): void => {
				states.push(child.state);
				positions.push(child.currentTime);
			});

			parent.reverse();
			advance(context.environment, 9000);

			expect(states).toEqual([PlaybackState.Playing, PlaybackState.Stopped]);

			expect(positions).toEqual([4, 0]);
		});

		it("resumes locally playing descendants when reconstructing a reverse boundary", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 5);
			const grandchild: Playable = createChild(context, 20);

			let playCount: number = 0;

			parent.addChild(child);
			child.addChild(grandchild);

			parent.at(2).play(child);

			grandchild.on("play", (): void => {
				playCount++;
			});

			parent.reverse();
			grandchild.play();

			expect(child.state).toBe(PlaybackState.Finished);
			expect(grandchild.state).toBe(PlaybackState.Paused);
			expect(playCount).toBe(0);

			advance(context.environment, 3000);

			expect(child.state).toBe(PlaybackState.Playing);
			expect(grandchild.state).toBe(PlaybackState.Playing);
			expect(playCount).toBe(1);

			advance(context.environment, 1000);

			expect(child.currentTime).toBe(4);
			expect(grandchild.currentTime).toBe(1);
		});
	});

	describe("loop", (): void => {
		it("repeats indefinitely by default", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.loop();
			advance(environment, 12000);

			expect(playable.currentTime).toBe(2);
			expect(playable.duration).toBe(5);
			expect(playable.playbackDuration).toBe(Infinity);
			expect(playable.state).toBe(PlaybackState.Playing);
			expect(scheduler.size).toBe(0);
		});

		it("completes a finite loop at its final position", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.loop({ iterations: 3 });
			advance(environment, 16000);

			expect(playable.currentTime).toBe(5);
			expect(playable.playbackDuration).toBe(15);
			expect(playable.state).toBe(PlaybackState.Finished);
			expect(scheduler.size).toBe(0);
		});

		it("repeats playback in reverse", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.loop({ iterations: 3, mode: "reverse" });

			expect(playable.currentTime).toBe(5);

			advance(environment, 1000);

			expect(playable.currentTime).toBe(4);

			advance(environment, 4000);

			expect(playable.currentTime).toBe(5);

			advance(environment, 10000);

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("alternates playback direction in ping-pong mode", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.loop({ iterations: 3, mode: "pingPong" });

			advance(environment, 5000);

			expect(playable.currentTime).toBe(5);

			advance(environment, 2500);

			expect(playable.currentTime).toBe(2.5);

			advance(environment, 2500);

			expect(playable.currentTime).toBe(0);

			advance(environment, 5000);

			expect(playable.currentTime).toBe(5);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("finishes an even ping-pong sequence at the initial position", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.loop({ iterations: 2, mode: "pingPong" });
			advance(environment, 10000);

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("preserves iteration progress when resuming an equivalent loop", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.loop({ iterations: 3 });
			advance(environment, 7000);
			playable.pause();

			environment.advanceTime(10000);

			playable.loop({ iterations: 3 });

			expect(playable.currentTime).toBe(2);

			advance(environment, 8000);

			expect(playable.currentTime).toBe(5);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("does not restart an equivalent active loop", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.loop();
			advance(environment, 12000);

			playable.loop();

			expect(playable.currentTime).toBe(2);
			expect(scheduler.size).toBe(0);
		});

		it("switches from infinite looping to normal playback", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.loop();
			advance(environment, 12000);

			playable.play();

			expect(playable.currentTime).toBe(2);
			expect(playable.playbackDuration).toBe(5);
			expect(scheduler.size).toBe(1);

			advance(environment, 3000);

			expect(playable.state).toBe(PlaybackState.Finished);
			expect(playable.currentTime).toBe(5);
		});

		it("preserves the position when changing the loop configuration", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.loop({ iterations: 3 });
			advance(environment, 2000);

			playable.loop({ iterations: 4, mode: "reverse" });

			expect(playable.currentTime).toBe(2);
			expect(playable.playbackDuration).toBe(20);
			expect(scheduler.size).toBe(1);

			advance(environment, 1000);

			expect(playable.currentTime).toBe(1);
		});

		it("supports independent looping", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.loop({ independent: true });

			expect(playable.isIndependent).toBe(true);

			playable.loop();

			expect(playable.isIndependent).toBe(false);
		});

		it("finishes an infinite loop at the end of its current iteration", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.loop();
			advance(environment, 12000);

			playable.finish();

			expect(playable.currentTime).toBe(5);
			expect(playable.playbackDuration).toBe(Infinity);
			expect(playable.state).toBe(PlaybackState.Finished);
			expect(scheduler.size).toBe(0);
		});

		it("finishes an infinite reverse loop at zero", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.loop({ mode: "reverse" });
			advance(environment, 2000);

			playable.finish();

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("finishes an infinite ping-pong loop in its current direction", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.loop({ mode: "pingPong" });
			advance(environment, 7000);

			playable.finish();

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("preserves idempotence when finishing infinite playback", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			let calls: number = 0;

			playable.on("finish", (): void => {
				calls++;
			});

			playable.loop();
			advance(environment, 12000);

			playable.finish();
			playable.finish();

			expect(calls).toBe(1);
			expect(playable.currentTime).toBe(5);
		});

		it("restarts a finished loop", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.loop();
			advance(environment, 7000);
			playable.finish();

			playable.loop();

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Playing);
		});

		it("finishes an empty infinite loop immediately", (): void => {
			const { playable, scheduler }: PlayableTestContext = createContext(0);

			playable.loop();

			expect(playable.playbackDuration).toBe(0);
			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Finished);
			expect(scheduler.size).toBe(0);
		});

		it("rejects invalid iterations without affecting active playback", (): void => {
			const { playable, scheduler }: PlayableTestContext = createContext();

			playable.play();

			expect(() => {
				playable.loop({ iterations: 0 });
			}).toThrow(RangeError);

			expect(playable.state).toBe(PlaybackState.Playing);
			expect(playable.playbackDuration).toBe(5);
			expect(scheduler.size).toBe(1);
		});

		it("preserves the iteration and position when duration increases", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.loop({ iterations: 3 });
			advance(environment, 12000);

			playable.at(7);

			expect(playable.currentTime).toBe(2);
			expect(playable.playbackDuration).toBe(21);
			expect(playable.state).toBe(PlaybackState.Playing);

			advance(environment, 5000);

			expect(playable.currentTime).toBe(7);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("preserves a paused loop position when duration changes", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.loop({ iterations: 3 });
			advance(environment, 7000);
			playable.pause();

			playable.at(6);

			expect(playable.currentTime).toBe(2);
			expect(playable.playbackDuration).toBe(18);
			expect(playable.state).toBe(PlaybackState.Paused);

			playable.loop({ iterations: 3 });
			advance(environment, 1000);

			expect(playable.currentTime).toBe(3);
		});

		it("continues to the next iteration when a reduced duration reaches its boundary", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.loop();
			advance(environment, 4000);

			playable.at(2);
			playable.clearAt(5);

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Playing);
		});

		it("notifies changes to playback duration without changing the base duration", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			const durations: [number, number][] = [];

			playable.on("durationChange", (duration, playbackDuration): void => {
				durations.push([duration, playbackDuration]);
			});

			playable.loop({ iterations: 3 });
			advance(environment, 1000);

			playable.loop({ iterations: 3, mode: "reverse" });
			playable.play();

			expect(durations).toEqual([
				[5, 15],
				[5, 5]
			]);
		});

		it("avoids duplicate duration notifications during reentrant playback events", (): void => {
			const { playable }: PlayableTestContext = createContext();

			const durations: [number, number][] = [];

			playable.on("durationChange", (duration, playbackDuration): void => {
				durations.push([duration, playbackDuration]);
			});

			playable.once("play", (): void => {
				playable.at(10);
			});

			playable.loop({ iterations: 3 });

			expect(durations).toEqual([[10, 30]]);
		});

		it("reconstructs scheduled children when entering a new iteration without initial actions", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 5);

			parent.addChild(child);
			parent.at(2).play(child);

			parent.loop({ iterations: 3 });
			advance(context.environment, 7000);

			expect(child.state).toBe(PlaybackState.Finished);
			expect(child.currentTime).toBe(5);

			advance(context.environment, 3000);

			expect(parent.currentTime).toBe(0);
			expect(child.state).toBe(PlaybackState.Stopped);
			expect(child.currentTime).toBe(0);

			advance(context.environment, 3000);

			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(1);
		});

		it("preserves action ordering when restarting scheduled child playback", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 5);

			const states: PlaybackState[] = [];

			parent.addChild(child);

			parent.at(0, (): void => {
				states.push(child.state);
			});

			parent.at(0).play(child);

			parent.at(0, (): void => {
				states.push(child.state);
			});

			states.length = 0;

			parent.loop({ iterations: 2 });
			advance(context.environment, 10000);

			expect(states).toEqual([PlaybackState.Stopped, PlaybackState.Playing]);

			expect(child.currentTime).toBe(0);
		});

		it("reconstructs scheduled children at the beginning of reverse iterations", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 5);

			parent.addChild(child);
			parent.at(2).play(child);

			parent.loop({
				iterations: 2,
				mode: "reverse"
			});

			advance(context.environment, 10000);

			expect(parent.currentTime).toBe(10);
			expect(child.state).toBe(PlaybackState.Finished);
			expect(child.currentTime).toBe(5);

			advance(context.environment, 4000);

			expect(parent.currentTime).toBe(6);
			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(4);
		});

		it("changes dependent child playback direction across ping-pong iterations", (): void => {
			const context: PlayableTestContext = createContext(9);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 4);

			parent.addChild(child);
			parent.at(2).loop(child);

			parent.loop({
				iterations: 3,
				mode: "pingPong"
			});

			advance(context.environment, 9000);

			expect(parent.currentTime).toBe(9);
			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(3);

			advance(context.environment, 1000);

			expect(parent.currentTime).toBe(8);
			expect(child.currentTime).toBe(2);

			advance(context.environment, 6000);

			expect(parent.currentTime).toBe(2);
			expect(child.state).toBe(PlaybackState.Stopped);

			advance(context.environment, 5000);

			expect(parent.currentTime).toBe(3);
			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(1);
		});

		it("preserves independent playback belonging to the initial instruction across iterations", (): void => {
			const context: PlayableTestContext = createContext(5);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 7);

			parent.addChild(child);
			parent.at(0).loop(child, { independent: true });

			parent.loop({ iterations: 3 });
			advance(context.environment, 5000);

			expect(parent.currentTime).toBe(0);
			expect(child.isIndependent).toBe(true);
			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(5);

			advance(context.environment, 1000);

			expect(child.currentTime).toBe(6);
		});

		it("reconstructs nested children when traversing previous iterations", (): void => {
			const context: PlayableTestContext = createContext(20);
			const root: Playable = context.playable;
			const parent: Playable = createChild(context, 5);
			const child: Playable = createChild(context, 2);

			root.addChild(parent);
			parent.addChild(child);

			parent.at(1).play(child);
			root.at(2).loop(parent, { iterations: 3 });

			root.reverse();
			advance(context.environment, 7000);

			expect(parent.currentTime).toBe(1);
			expect(child.state).toBe(PlaybackState.Stopped);

			advance(context.environment, 1000);

			expect(parent.currentTime).toBe(5);
			expect(child.state).toBe(PlaybackState.Finished);
			expect(child.currentTime).toBe(2);
		});

		it("invalidates iteration visits when child reconstruction triggers a seek", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 5);

			let executions: number = 0;

			parent.addChild(child);
			parent.at(2).play(child);

			parent.at(0, (): void => {
				executions++;
			});

			executions = 0;

			parent.loop({ iterations: 2 });

			child.once("seek", (): void => {
				parent.seek(8);
			});

			advance(context.environment, 10000);

			expect(parent.currentTime).toBe(8);
			expect(parent.state).toBe(PlaybackState.Playing);
			expect(executions).toBe(0);
		});

		it("resumes locally playing descendants when reconstructing an iteration boundary", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 8);
			const grandchild: Playable = createChild(context, 20);

			let playCount: number = 0;

			parent.addChild(child);
			child.addChild(grandchild);

			parent.at(2).play(child);

			grandchild.on("play", (): void => {
				playCount++;
			});

			parent.loop({
				iterations: 2,
				mode: "reverse"
			});

			advance(context.environment, 8000);

			expect(child.state).toBe(PlaybackState.Stopped);

			grandchild.play();

			expect(grandchild.state).toBe(PlaybackState.Paused);
			expect(playCount).toBe(0);

			advance(context.environment, 2000);

			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(8);
			expect(grandchild.state).toBe(PlaybackState.Playing);
			expect(playCount).toBe(1);

			advance(context.environment, 1000);

			expect(grandchild.currentTime).toBe(1);
			expect(playCount).toBe(1);
		});
	});

	describe("seek", (): void => {
		it("seeks to a position while stopped", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.seek(2);

			expect(playable.currentTime).toBe(2);
			expect(playable.state).toBe(PlaybackState.Paused);
		});

		it("supports string time values", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.seek("2s");

			expect(playable.currentTime).toBe(2);
		});

		it("restores the stopped state when seeking to zero", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.seek(2);
			playable.seek(0);

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Stopped);
		});

		it("preserves the playing state", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.play();
			playable.seek(2);
			advance(environment, 1000);

			expect(playable.currentTime).toBe(3);
			expect(playable.state).toBe(PlaybackState.Playing);
		});

		it("preserves the paused state", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.play();
			playable.pause();
			playable.seek(2);
			advance(environment, 1000);

			expect(playable.currentTime).toBe(2);
			expect(playable.state).toBe(PlaybackState.Paused);
		});

		it("allows seeking after playback finishes", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.finish();
			playable.seek(2);

			expect(playable.currentTime).toBe(2);
			expect(playable.state).toBe(PlaybackState.Paused);
		});

		it("clamps negative positions to zero", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.seek(-2);

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Stopped);
		});

		it("clamps positions beyond the playback duration", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.seek(10);

			expect(playable.currentTime).toBe(5);
		});

		it("finishes active playback when seeking to its endpoint", (): void => {
			const { playable, scheduler }: PlayableTestContext = createContext();

			playable.play();
			playable.seek(5);

			expect(playable.currentTime).toBe(5);
			expect(playable.state).toBe(PlaybackState.Finished);
			expect(scheduler.size).toBe(0);
		});

		it("emits the requested and previous positions", (): void => {
			const { playable }: PlayableTestContext = createContext();
			const events: [number, number, boolean][] = [];

			playable.on("seek", (position, previousPosition, clamped): void => {
				events.push([position, previousPosition, clamped]);
			});

			playable.seek(2);
			playable.seek(10);
			playable.seek(-1);

			expect(events).toEqual([
				[2, 0, false],
				[5, 2, true],
				[0, 5, true]
			]);
		});

		it("rejects invalid time values without changing the position", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.seek(2);

			expect(() => playable.seek("invalid")).toThrow();
			expect(playable.currentTime).toBe(2);
		});

		it("restores preceding child playback when leaving an exact reverse seek boundary", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 10);

			parent.addChild(child);
			parent.at(2).play(child);
			parent.at(5).pause(child);

			parent.reverse();
			parent.seek(5);

			expect(child.state).toBe(PlaybackState.Paused);
			expect(child.currentTime).toBe(3);

			advance(context.environment, 1000);

			expect(parent.currentTime).toBe(4);
			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(2);
		});

		it("resumes finished children when leaving a natural completion boundary in reverse", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 5);

			let executions: number = 0;

			parent.addChild(child);
			parent.at(2).play(child);

			parent.at(7, (): void => {
				executions++;
			});

			parent.reverse();
			parent.seek(7);

			expect(child.state).toBe(PlaybackState.Finished);
			expect(child.currentTime).toBe(5);
			expect(executions).toBe(1);

			advance(context.environment, 1000);

			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(4);
			expect(executions).toBe(1);
		});

		it("preserves an exact reverse seek boundary while playback is paused", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 10);

			parent.addChild(child);
			parent.at(2).play(child);
			parent.at(5).pause(child);

			parent.reverse();
			parent.pause();
			parent.seek(5);

			advance(context.environment, 3000);

			expect(parent.currentTime).toBe(5);
			expect(child.state).toBe(PlaybackState.Paused);
			expect(child.currentTime).toBe(3);

			parent.reverse();

			expect(child.state).toBe(PlaybackState.Paused);

			advance(context.environment, 1000);

			expect(parent.currentTime).toBe(4);
			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(2);
		});

		it("restores preceding playback at nested reverse seek boundaries", (): void => {
			const context: PlayableTestContext = createContext(20);
			const root: Playable = context.playable;
			const parent: Playable = createChild(context, 10);
			const child: Playable = createChild(context, 10);

			root.addChild(parent);
			parent.addChild(child);

			parent.at(2).play(child);
			parent.at(5).pause(child);

			root.at(2).play(parent);

			root.reverse();
			root.seek(7);

			expect(parent.currentTime).toBe(5);
			expect(child.state).toBe(PlaybackState.Paused);
			expect(child.currentTime).toBe(3);

			advance(context.environment, 1000);

			expect(parent.currentTime).toBe(4);
			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(2);
		});

		it("enters the preceding iteration after an exact backward seek", (): void => {
			const context: PlayableTestContext = createContext(20);
			const root: Playable = context.playable;
			const parent: Playable = createChild(context, 5);
			const child: Playable = createChild(context, 2);

			root.addChild(parent);
			parent.addChild(child);

			parent.at(1).play(child);
			root.at(2).loop(parent, { iterations: 3 });

			root.reverse();
			root.seek(12);

			expect(parent.currentTime).toBe(0);
			expect(child.state).toBe(PlaybackState.Stopped);

			advance(context.environment, 1000);

			expect(parent.currentTime).toBe(4);
			expect(child.state).toBe(PlaybackState.Finished);
			expect(child.currentTime).toBe(2);
		});

		it("discards pending reverse boundaries when seeking to another position", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 10);

			parent.addChild(child);
			parent.at(2).play(child);
			parent.at(5).pause(child);

			parent.reverse();
			parent.seek(5);
			parent.seek(8);

			advance(context.environment, 1000);

			expect(parent.currentTime).toBe(7);
			expect(child.state).toBe(PlaybackState.Paused);
			expect(child.currentTime).toBe(3);
		});

		it("invalidates a pending reverse boundary when reconstruction triggers a seek", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 5);

			parent.addChild(child);
			parent.at(2).play(child);

			parent.reverse();
			parent.seek(7);

			child.once("seek", (): void => {
				parent.seek(8);
			});

			advance(context.environment, 1000);

			expect(parent.state).toBe(PlaybackState.Playing);
			expect(parent.currentTime).toBe(7);
			expect(child.state).toBe(PlaybackState.Finished);
			expect(child.currentTime).toBe(5);
		});

		it("halts a pending reverse boundary when reconstruction pauses playback", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 5);

			parent.addChild(child);
			parent.at(2).play(child);

			parent.reverse();
			parent.seek(7);

			child.once("seek", (): void => {
				parent.pause();
			});

			advance(context.environment, 1000);

			expect(parent.state).toBe(PlaybackState.Paused);
			expect(parent.currentTime).toBe(7);
			expect(child.state).toBe(PlaybackState.Paused);
			expect(child.currentTime).toBe(5);
		});

		it("does not schedule a reverse boundary before the first child instruction", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 5);

			parent.addChild(child);
			parent.at(2).play(child);

			parent.reverse();
			parent.seek(1);

			advance(context.environment, 500);

			expect(parent.currentTime).toBe(0.5);
			expect(child.state).toBe(PlaybackState.Stopped);
			expect(child.currentTime).toBe(0);

			advance(context.environment, 500);

			expect(parent.state).toBe(PlaybackState.Finished);
			expect(child.state).toBe(PlaybackState.Stopped);
		});
	});

	describe("reverse seeking", (): void => {
		it("preserves timeline coordinates during reverse playback", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.reverse();
			playable.seek(2);

			expect(playable.currentTime).toBe(2);

			advance(environment, 1000);

			expect(playable.currentTime).toBe(1);
			expect(playable.state).toBe(PlaybackState.Playing);
		});

		it("continues reverse playback after seeking to the duration", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.reverse();
			playable.seek(5);
			advance(environment, 1000);

			expect(playable.currentTime).toBe(4);
		});

		it("finishes reverse playback when seeking to zero", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.reverse();
			playable.seek(0);

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Finished);
		});
	});

	describe("seekMillis", (): void => {
		it("supports millisecond positions", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.seekMillis(2500);

			expect(playable.currentTime).toBe(2.5);
		});

		it("preserves fractional millisecond precision", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.seekMillis(1250.5);

			expect(playable.currentTime).toBe(1.2505);
		});

		it("rejects non-finite positions", (): void => {
			const { playable }: PlayableTestContext = createContext();

			expect(() => playable.seekMillis(NaN)).toThrow(RangeError);
			expect(() => playable.seekMillis(Infinity)).toThrow(RangeError);
			expect(() => playable.seekMillis(-Infinity)).toThrow(RangeError);
		});
	});

	describe("stop", (): void => {
		it("stops active playback and resets the timeline", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 2000);
			playable.stop();
			advance(environment, 1000);

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Stopped);
			expect(scheduler.size).toBe(0);
		});

		it("stops paused playback", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 2000);
			playable.pause();
			playable.stop();

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Stopped);
		});

		it("restores the initial position after playback finishes", (): void => {
			const { playable }: PlayableTestContext = createContext();

			playable.finish();
			playable.stop();

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Stopped);
		});

		it("restores the initial position during reverse playback", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.reverse();
			advance(environment, 1000);
			playable.stop();

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Stopped);
		});

		it("stops an infinite loop", (): void => {
			const { playable, scheduler, environment }: PlayableTestContext = createContext();

			playable.loop();
			advance(environment, 12000);
			playable.stop();

			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Stopped);
			expect(scheduler.size).toBe(0);
		});

		it("emits only the stop event", (): void => {
			const { playable }: PlayableTestContext = createContext();
			const events: string[] = [];

			playable.on("pause", (): void => {
				events.push("pause");
			});

			playable.on("seek", (): void => {
				events.push("seek");
			});

			playable.on("finish", (): void => {
				events.push("finish");
			});

			playable.on("stop", (): void => {
				events.push("stop");
			});

			playable.play();
			playable.stop();

			expect(events).toEqual(["stop"]);
		});

		it("exposes the stopped state before emitting the event", (): void => {
			const { playable, scheduler }: PlayableTestContext = createContext();

			playable.on("stop", (): void => {
				expect(playable.state).toBe(PlaybackState.Stopped);
				expect(playable.currentTime).toBe(0);
				expect(scheduler.size).toBe(0);
			});

			playable.play();
			playable.stop();
		});

		it("does not emit events when already stopped", (): void => {
			const { playable }: PlayableTestContext = createContext();
			const events: string[] = [];

			playable.on("stop", (): void => {
				events.push("stop");
			});

			playable.stop();
			playable.play();
			playable.stop();
			playable.stop();

			expect(events).toEqual(["stop"]);
		});

		it("allows playback to restart after stopping", (): void => {
			const { playable, environment }: PlayableTestContext = createContext();

			playable.play();
			advance(environment, 2000);
			playable.stop();
			playable.play();
			advance(environment, 1000);

			expect(playable.currentTime).toBe(1);
			expect(playable.state).toBe(PlaybackState.Playing);
		});
	});

	describe("parent", (): void => {
		it("has no parent by default", (): void => {
			const { playable }: PlayableTestContext = createContext();

			expect(playable.parent).toBeNull();
		});
	});

	describe("children", (): void => {
		it("has no children by default", (): void => {
			const { playable }: PlayableTestContext = createContext();

			expect(playable.children).toEqual([]);
		});

		it("preserves the registration order", (): void => {
			const parent: Playable = createContext().playable;
			const first: Playable = createContext().playable;
			const second: Playable = createContext().playable;

			parent.addChild(first);
			parent.addChild(second);

			expect(parent.children).toEqual([first, second]);
		});

		it("returns a snapshot of the registered children", (): void => {
			const parent: Playable = createContext().playable;
			const child: Playable = createContext().playable;

			parent.addChild(child);

			const children: readonly Playable[] = parent.children;

			parent.removeChild(child);

			expect(children).toEqual([child]);
			expect(parent.children).toEqual([]);
		});
	});

	describe("addChild", (): void => {
		it("establishes a bidirectional relationship", (): void => {
			const parent: Playable = createContext().playable;
			const child: Playable = createContext().playable;

			parent.addChild(child);

			expect(parent.children).toEqual([child]);
			expect(child.parent).toBe(parent);
		});

		it("does not register the same child twice", (): void => {
			const parent: Playable = createContext().playable;
			const child: Playable = createContext().playable;

			parent.addChild(child);
			parent.addChild(child);

			expect(parent.children).toEqual([child]);
			expect(child.parent).toBe(parent);
		});

		it("supports nested hierarchies", (): void => {
			const root: Playable = createContext().playable;
			const parent: Playable = createContext().playable;
			const child: Playable = createContext().playable;

			root.addChild(parent);
			parent.addChild(child);

			expect(root.parent).toBeNull();
			expect(root.children).toEqual([parent]);
			expect(parent.parent).toBe(root);
			expect(parent.children).toEqual([child]);
			expect(child.parent).toBe(parent);
		});

		it("rejects invalid children", (): void => {
			const parent: Playable = createContext().playable;
			const invalidChild: unknown = {};

			expect(() => parent.addChild(invalidChild as Playable)).toThrow(TypeError);
			expect(parent.children).toEqual([]);
		});

		it("rejects children belonging to another parent", (): void => {
			const first: Playable = createContext().playable;
			const second: Playable = createContext().playable;
			const child: Playable = createContext().playable;

			first.addChild(child);

			expect(() => second.addChild(child)).toThrow("Playable already has a parent.");
			expect(first.children).toEqual([child]);
			expect(second.children).toEqual([]);
			expect(child.parent).toBe(first);
		});

		it("rejects self-referencing relationships", (): void => {
			const { playable }: PlayableTestContext = createContext();

			expect(() => playable.addChild(playable)).toThrow(Error);
			expect(playable.parent).toBeNull();
			expect(playable.children).toEqual([]);
		});

		it("rejects circular hierarchies", (): void => {
			const root: Playable = createContext().playable;
			const parent: Playable = createContext().playable;
			const child: Playable = createContext().playable;

			root.addChild(parent);
			parent.addChild(child);

			expect(() => child.addChild(root)).toThrow(Error);
			expect(root.parent).toBeNull();
			expect(root.children).toEqual([parent]);
			expect(parent.children).toEqual([child]);
			expect(child.parent).toBe(parent);
			expect(child.children).toEqual([]);
		});
	});

	describe("removeChild", (): void => {
		it("removes the bidirectional relationship", (): void => {
			const parent: Playable = createContext().playable;
			const child: Playable = createContext().playable;

			parent.addChild(child);
			parent.removeChild(child);

			expect(parent.children).toEqual([]);
			expect(child.parent).toBeNull();
		});

		it("does not affect children belonging to another parent", (): void => {
			const first: Playable = createContext().playable;
			const second: Playable = createContext().playable;
			const child: Playable = createContext().playable;

			first.addChild(child);
			second.removeChild(child);

			expect(first.children).toEqual([child]);
			expect(second.children).toEqual([]);
			expect(child.parent).toBe(first);
		});

		it("supports repeated removal", (): void => {
			const parent: Playable = createContext().playable;
			const child: Playable = createContext().playable;

			parent.addChild(child);
			parent.removeChild(child);
			parent.removeChild(child);

			expect(parent.children).toEqual([]);
			expect(child.parent).toBeNull();
		});

		it("allows a removed child to join another parent", (): void => {
			const first: Playable = createContext().playable;
			const second: Playable = createContext().playable;
			const child: Playable = createContext().playable;

			first.addChild(child);
			first.removeChild(child);
			second.addChild(child);

			expect(first.children).toEqual([]);
			expect(second.children).toEqual([child]);
			expect(child.parent).toBe(second);
		});

		it("preserves the descendants of a removed child", (): void => {
			const root: Playable = createContext().playable;
			const parent: Playable = createContext().playable;
			const child: Playable = createContext().playable;

			root.addChild(parent);
			parent.addChild(child);
			root.removeChild(parent);

			expect(root.children).toEqual([]);
			expect(parent.parent).toBeNull();
			expect(parent.children).toEqual([child]);
			expect(child.parent).toBe(parent);
		});
	});

	const createChild = (context: PlayableTestContext, duration: TimeValue = 5): Playable => {
		const child: Playable = new Playable({
			scheduler: context.scheduler,
			timeSource: context.environment.timeSource
		});

		child.at(duration);

		return child;
	};

	describe("hierarchical playback", (): void => {
		it("does not start children without a local playback request", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);

			parent.addChild(child);
			parent.play();

			expect(child.state).toBe(PlaybackState.Stopped);
			expect(context.scheduler.size).toBe(1);
		});

		it("suspends dependent playback while its parent is stopped", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);
			const events: string[] = [];

			parent.addChild(child);

			child.on("play", (): void => {
				events.push("play");
			});

			child.play();
			advance(context.environment, 2000);

			expect(child.state).toBe(PlaybackState.Paused);
			expect(child.currentTime).toBe(0);
			expect(context.scheduler.size).toBe(0);
			expect(events).toEqual([]);

			parent.play();
			advance(context.environment, 1000);

			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(1);
			expect(events).toEqual(["play"]);
			expect(context.scheduler.size).toBe(1);
			expect(PlaybackCoordinator.forScheduler(context.scheduler).size).toBe(2);
		});

		it("suspends and resumes dependent playback", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);

			parent.addChild(child);
			parent.play();
			child.play();

			advance(context.environment, 1000);

			parent.pause();

			advance(context.environment, 2000);

			expect(child.state).toBe(PlaybackState.Paused);
			expect(child.currentTime).toBe(1);
			expect(context.scheduler.size).toBe(0);

			parent.play();

			advance(context.environment, 1000);

			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(2);
			expect(context.scheduler.size).toBe(1);
			expect(PlaybackCoordinator.forScheduler(context.scheduler).size).toBe(2);
		});

		it("preserves an explicit pause during an inherited pause", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);
			const events: string[] = [];

			child.on("pause", (): void => {
				events.push("pause");
			});

			parent.addChild(child);
			parent.play();
			child.play();
			parent.pause();
			child.pause();
			parent.play();

			expect(child.state).toBe(PlaybackState.Paused);
			expect(context.scheduler.size).toBe(1);
			expect(events).toEqual(["pause"]);
		});

		it("reconciles playback when attaching and detaching a child", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);

			parent.play();
			parent.pause();

			child.play();

			advance(context.environment, 1000);

			parent.addChild(child);

			expect(child.state).toBe(PlaybackState.Paused);
			expect(child.currentTime).toBe(1);
			expect(context.scheduler.size).toBe(0);

			parent.removeChild(child);

			advance(context.environment, 1000);

			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(2);
			expect(child.parent).toBeNull();
		});

		it("preserves independent playback during an inherited pause", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);
			const grandchild: Playable = createChild(context);

			parent.addChild(child);
			child.addChild(grandchild);

			parent.play();
			child.play({ independent: true });
			grandchild.play();

			parent.pause();
			advance(context.environment, 1000);

			expect(parent.state).toBe(PlaybackState.Paused);
			expect(child.state).toBe(PlaybackState.Playing);
			expect(grandchild.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(1);
			expect(grandchild.currentTime).toBe(1);
			expect(context.scheduler.size).toBe(1);
			expect(PlaybackCoordinator.forScheduler(context.scheduler).size).toBe(2);
		});

		it("reconciles playback when independence changes", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);

			parent.addChild(child);
			child.play({ independent: true });

			expect(child.state).toBe(PlaybackState.Playing);

			child.play();

			expect(child.state).toBe(PlaybackState.Paused);
			expect(context.scheduler.size).toBe(0);

			child.play({ independent: true });

			expect(child.state).toBe(PlaybackState.Playing);
			expect(context.scheduler.size).toBe(1);
		});

		it("preserves playback intent when seeking during an inherited pause", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);

			parent.addChild(child);
			child.reverse();
			child.seek(3);

			expect(child.state).toBe(PlaybackState.Paused);
			expect(child.currentTime).toBe(3);

			parent.play();
			advance(context.environment, 1000);

			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(2);
		});

		it("stops dependent descendants without affecting independent branches", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const dependent: Playable = createChild(context);
			const independent: Playable = createChild(context);
			const grandchild: Playable = createChild(context);
			const events: string[] = [];

			parent.addChild(dependent);
			dependent.addChild(independent);
			independent.addChild(grandchild);

			dependent.on("pause", (): void => {
				events.push("pause");
			});

			dependent.on("seek", (): void => {
				events.push("seek");
			});

			dependent.on("stop", (): void => {
				events.push("stop");
			});

			parent.play();
			dependent.play();
			independent.play({ independent: true });
			grandchild.play();

			advance(context.environment, 1000);

			parent.stop();

			expect(parent.state).toBe(PlaybackState.Stopped);
			expect(dependent.state).toBe(PlaybackState.Stopped);
			expect(dependent.currentTime).toBe(0);
			expect(independent.state).toBe(PlaybackState.Playing);
			expect(grandchild.state).toBe(PlaybackState.Playing);
			expect(context.scheduler.size).toBe(1);
			expect(PlaybackCoordinator.forScheduler(context.scheduler).size).toBe(2);
			expect(events).toEqual(["stop"]);
		});

		it("cancels pending playback when stopping an already stopped parent", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);

			parent.addChild(child);
			child.play();

			parent.stop();
			parent.play();

			expect(child.state).toBe(PlaybackState.Stopped);
			expect(context.scheduler.size).toBe(1);
		});

		it("prevents dependent playback from advancing after parent completion", (): void => {
			const context: PlayableTestContext = createContext(2);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);

			parent.addChild(child);
			parent.play();
			child.loop();

			advance(context.environment, 2000);

			expect(parent.state).toBe(PlaybackState.Finished);
			expect(child.state).not.toBe(PlaybackState.Playing);
			expect(context.scheduler.size).toBe(0);
		});

		it("does not resume a finished child", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);

			parent.addChild(child);
			child.play();
			child.finish();
			parent.play();

			expect(child.state).toBe(PlaybackState.Finished);
			expect(child.currentTime).toBe(5);
			expect(context.scheduler.size).toBe(1);
		});

		it("reconciles descendant states before notifying a parent transition", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);
			let observedState: PlaybackState | null = null;

			parent.addChild(child);
			parent.play();
			child.play();

			parent.on("pause", (): void => {
				observedState = child.state;
			});

			parent.pause();

			expect(observedState).toBe(PlaybackState.Paused);
		});

		it("finishes zero-duration playback when its inherited restriction is removed", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context, 0);

			parent.addChild(child);
			child.play();

			expect(child.state).toBe(PlaybackState.Paused);

			parent.play();

			expect(child.state).toBe(PlaybackState.Finished);
			expect(context.scheduler.size).toBe(1);
		});
		describe("playback scope", (): void => {
			it("suspends all descendants regardless of independence", (): void => {
				const context: PlayableTestContext = createContext(10);
				const root: Playable = context.playable;
				const child: Playable = createChild(context);
				const grandchild: Playable = createChild(context);

				root.addChild(child);
				child.addChild(grandchild);

				root.play();
				child.play({ independent: true });
				grandchild.play({ independent: true });

				root.pause({ all: true });

				expect(root.state).toBe(PlaybackState.Paused);
				expect(child.state).toBe(PlaybackState.Paused);
				expect(grandchild.state).toBe(PlaybackState.Paused);
				expect(context.scheduler.size).toBe(0);
			});

			it("resumes independent descendants after releasing a forced pause", (): void => {
				const context: PlayableTestContext = createContext(10);
				const root: Playable = context.playable;
				const child: Playable = createChild(context);

				root.addChild(child);

				root.play();
				child.play({ independent: true });

				advance(context.environment, 1000);

				root.pause({ all: true });

				advance(context.environment, 2000);

				expect(child.currentTime).toBe(1);

				root.play();

				advance(context.environment, 1000);

				expect(child.state).toBe(PlaybackState.Playing);
				expect(child.currentTime).toBe(2);
				expect(child.isIndependent).toBe(true);
			});

			it("preserves forced pauses originating from other ancestors", (): void => {
				const context: PlayableTestContext = createContext(10);
				const root: Playable = context.playable;
				const child: Playable = createChild(context);
				const grandchild: Playable = createChild(context);

				root.addChild(child);
				child.addChild(grandchild);

				root.play();
				child.play({ independent: true });
				grandchild.play({ independent: true });

				root.pause({ all: true });
				child.pause({ all: true });

				root.play();

				expect(root.state).toBe(PlaybackState.Playing);
				expect(child.state).toBe(PlaybackState.Paused);
				expect(grandchild.state).toBe(PlaybackState.Paused);

				child.play({ independent: true });

				expect(child.state).toBe(PlaybackState.Playing);
				expect(grandchild.state).toBe(PlaybackState.Playing);
				expect(context.scheduler.size).toBe(1);
				expect(PlaybackCoordinator.forScheduler(context.scheduler).size).toBe(3);
			});

			it("propagates forced pauses through stopped descendants", (): void => {
				const context: PlayableTestContext = createContext(10);
				const root: Playable = context.playable;
				const child: Playable = createChild(context);
				const grandchild: Playable = createChild(context);

				root.addChild(child);
				child.addChild(grandchild);

				grandchild.play({ independent: true });

				root.pause({ all: true });

				expect(root.state).toBe(PlaybackState.Stopped);
				expect(child.state).toBe(PlaybackState.Stopped);
				expect(grandchild.state).toBe(PlaybackState.Paused);
				expect(context.scheduler.size).toBe(0);

				root.play();

				expect(child.state).toBe(PlaybackState.Stopped);
				expect(grandchild.state).toBe(PlaybackState.Playing);
			});

			it("prevents independent playback from bypassing a forced pause", (): void => {
				const context: PlayableTestContext = createContext(10);
				const root: Playable = context.playable;
				const child: Playable = createChild(context);

				root.addChild(child);

				root.pause({ all: true });
				child.play({ independent: true });

				expect(child.state).toBe(PlaybackState.Paused);
				expect(context.scheduler.size).toBe(0);

				root.play();

				expect(child.state).toBe(PlaybackState.Playing);
			});

			it("preserves explicit local pauses when releasing a forced pause", (): void => {
				const context: PlayableTestContext = createContext(10);
				const root: Playable = context.playable;
				const child: Playable = createChild(context);

				root.addChild(child);

				root.play();
				child.play({ independent: true });

				root.pause({ all: true });
				child.pause();

				root.play();

				expect(child.state).toBe(PlaybackState.Paused);
				expect(context.scheduler.size).toBe(1);
			});

			it("applies inherited forced pauses when attaching a child", (): void => {
				const context: PlayableTestContext = createContext(10);
				const root: Playable = context.playable;
				const child: Playable = createChild(context);

				root.pause({ all: true });
				child.play({ independent: true });

				root.addChild(child);

				expect(child.state).toBe(PlaybackState.Paused);
				expect(context.scheduler.size).toBe(0);

				root.removeChild(child);

				expect(child.state).toBe(PlaybackState.Playing);
				expect(context.scheduler.size).toBe(1);
			});

			it("preserves a detached branch's own forced pause", (): void => {
				const context: PlayableTestContext = createContext(10);
				const root: Playable = context.playable;
				const child: Playable = createChild(context);
				const grandchild: Playable = createChild(context);

				root.addChild(child);
				child.addChild(grandchild);

				grandchild.play({ independent: true });

				root.pause({ all: true });
				child.pause({ all: true });

				root.removeChild(child);

				expect(grandchild.state).toBe(PlaybackState.Paused);

				child.play();

				expect(grandchild.state).toBe(PlaybackState.Playing);
			});

			it("stops all descendants regardless of independence", (): void => {
				const context: PlayableTestContext = createContext(10);
				const root: Playable = context.playable;
				const child: Playable = createChild(context);
				const grandchild: Playable = createChild(context);

				root.addChild(child);
				child.addChild(grandchild);

				root.play();
				child.play({ independent: true });
				grandchild.play({ independent: true });

				advance(context.environment, 1000);

				root.stop({ all: true });

				expect(root.state).toBe(PlaybackState.Stopped);
				expect(child.state).toBe(PlaybackState.Stopped);
				expect(grandchild.state).toBe(PlaybackState.Stopped);
				expect(child.currentTime).toBe(0);
				expect(grandchild.currentTime).toBe(0);
				expect(context.scheduler.size).toBe(0);
			});

			it("clears forced pauses when stopping the entire branch", (): void => {
				const context: PlayableTestContext = createContext(10);
				const root: Playable = context.playable;
				const child: Playable = createChild(context);

				root.addChild(child);

				root.play();
				child.play({ independent: true });

				root.pause({ all: true });
				root.stop({ all: true });

				child.play({ independent: true });

				expect(root.state).toBe(PlaybackState.Stopped);
				expect(child.state).toBe(PlaybackState.Playing);
			});

			it("preserves external restrictions when stopping a nested branch", (): void => {
				const context: PlayableTestContext = createContext(10);
				const root: Playable = context.playable;
				const child: Playable = createChild(context);
				const grandchild: Playable = createChild(context);

				root.addChild(child);
				child.addChild(grandchild);

				root.pause({ all: true });
				child.pause({ all: true });

				child.stop({ all: true });
				grandchild.play({ independent: true });

				expect(grandchild.state).toBe(PlaybackState.Paused);

				root.play();

				expect(grandchild.state).toBe(PlaybackState.Playing);
			});

			it("does not release a forced pause during a dependent stop", (): void => {
				const context: PlayableTestContext = createContext(10);
				const root: Playable = context.playable;
				const child: Playable = createChild(context);

				root.addChild(child);

				root.play();
				child.play({ independent: true });

				root.pause({ all: true });
				root.stop();

				expect(root.state).toBe(PlaybackState.Stopped);
				expect(child.state).toBe(PlaybackState.Paused);

				root.play();

				expect(child.state).toBe(PlaybackState.Playing);
			});
		});
	});

	describe("clear", (): void => {
		it("restores the default playback configuration", (): void => {
			const context: PlayableTestContext = createContext();
			const playable: Playable = context.playable;

			playable.loop({
				mode: "reverse",
				independent: true
			});

			advance(context.environment, 2000);

			playable.clear();

			expect(playable.state).toBe(PlaybackState.Stopped);
			expect(playable.currentTime).toBe(0);
			expect(playable.duration).toBe(0);
			expect(playable.playbackDuration).toBe(0);
			expect(playable.isIndependent).toBe(false);
			expect(context.scheduler.size).toBe(0);
		});

		it("does not affect unrelated scheduler subscriptions", (): void => {
			const context: PlayableTestContext = createContext();
			const playable: Playable = context.playable;
			const unrelated: Playable = createChild(context);

			playable.play();
			unrelated.play();

			playable.clear();

			advance(context.environment, 1000);

			expect(unrelated.state).toBe(PlaybackState.Playing);
			expect(unrelated.currentTime).toBe(1);
			expect(context.scheduler.size).toBe(1);
		});

		it("removes persistent and one-shot event listeners", (): void => {
			const { playable }: PlayableTestContext = createContext();
			const events: string[] = [];

			playable.play();

			playable.on("play", (): void => {
				events.push("persistent");
			});

			playable.once("play", (): void => {
				events.push("once");
			});

			playable.clear();
			playable.at(5);
			playable.play();

			expect(events).toEqual([]);
		});

		it("does not emit artificial playback events", (): void => {
			const { playable }: PlayableTestContext = createContext();
			const events: string[] = [];

			playable.play();

			playable.on("pause", (): void => {
				events.push("pause");
			});

			playable.on("stop", (): void => {
				events.push("stop");
			});

			playable.on("seek", (): void => {
				events.push("seek");
			});

			playable.on("durationChange", (): void => {
				events.push("durationChange");
			});

			playable.clear();

			expect(events).toEqual([]);
		});

		it("clears and detaches all descendants by default", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);
			const grandchild: Playable = createChild(context);

			parent.addChild(child);
			child.addChild(grandchild);

			parent.play();
			child.play();
			grandchild.loop({ independent: true });

			parent.clear();

			expect(parent.children).toEqual([]);
			expect(child.children).toEqual([]);
			expect(child.parent).toBeNull();
			expect(grandchild.parent).toBeNull();

			expect(parent.state).toBe(PlaybackState.Stopped);
			expect(child.state).toBe(PlaybackState.Stopped);
			expect(grandchild.state).toBe(PlaybackState.Stopped);

			expect(parent.duration).toBe(0);
			expect(child.duration).toBe(0);
			expect(grandchild.duration).toBe(0);

			expect(context.scheduler.size).toBe(0);
		});

		it("preserves the relationship with its own parent", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);
			const grandchild: Playable = createChild(context);

			parent.addChild(child);
			child.addChild(grandchild);

			parent.play();
			child.play();
			grandchild.play();

			child.clear();

			expect(parent.children).toEqual([child]);
			expect(child.parent).toBe(parent);
			expect(child.children).toEqual([]);
			expect(grandchild.parent).toBeNull();

			expect(parent.state).toBe(PlaybackState.Playing);
			expect(child.state).toBe(PlaybackState.Stopped);
			expect(grandchild.state).toBe(PlaybackState.Stopped);
			expect(context.scheduler.size).toBe(1);
		});

		it("detaches children without clearing their own hierarchy", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);
			const grandchild: Playable = createChild(context);

			parent.addChild(child);
			child.addChild(grandchild);

			parent.play();
			child.play();
			grandchild.play();

			advance(context.environment, 1000);

			parent.clear({ cascade: false });

			expect(parent.children).toEqual([]);
			expect(child.parent).toBeNull();

			expect(child.children).toEqual([grandchild]);
			expect(grandchild.parent).toBe(child);

			expect(child.state).toBe(PlaybackState.Playing);
			expect(grandchild.state).toBe(PlaybackState.Playing);

			expect(child.currentTime).toBe(1);
			expect(grandchild.currentTime).toBe(1);
			expect(child.duration).toBe(5);
			expect(context.scheduler.size).toBe(1);
			expect(PlaybackCoordinator.forScheduler(context.scheduler).size).toBe(2);
		});

		it("releases inherited restrictions from preserved children", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);

			parent.addChild(child);

			parent.play();
			child.play({ independent: true });

			advance(context.environment, 1000);

			parent.pause({ all: true });

			expect(child.state).toBe(PlaybackState.Paused);

			parent.clear({ cascade: false });

			advance(context.environment, 1000);

			expect(child.parent).toBeNull();
			expect(child.state).toBe(PlaybackState.Playing);
			expect(child.currentTime).toBe(2);
			expect(child.isIndependent).toBe(true);
		});

		it("preserves restrictions imposed by its own parent", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);

			parent.addChild(child);

			parent.pause({ all: true });
			child.clear();

			child.at(5);
			child.play({ independent: true });

			expect(child.parent).toBe(parent);
			expect(child.state).toBe(PlaybackState.Paused);

			parent.play();

			expect(child.state).toBe(PlaybackState.Playing);
		});

		it("clears locally originated forced pauses", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);

			parent.pause({ all: true });
			parent.clear();

			parent.addChild(child);
			child.play({ independent: true });

			expect(parent.state).toBe(PlaybackState.Stopped);
			expect(child.state).toBe(PlaybackState.Playing);
		});

		it("allows the playable to be reused", (): void => {
			const context: PlayableTestContext = createContext();
			const playable: Playable = context.playable;
			const events: string[] = [];

			playable.loop({ mode: "reverse" });
			playable.clear();

			playable.on("play", (): void => {
				events.push("play");
			});

			playable.at(5);
			playable.play();

			advance(context.environment, 1000);

			expect(playable.state).toBe(PlaybackState.Playing);
			expect(playable.currentTime).toBe(1);
			expect(playable.playbackDuration).toBe(5);
			expect(events).toEqual(["play"]);
			expect(context.scheduler.size).toBe(1);
		});

		it("is idempotent", (): void => {
			const context: PlayableTestContext = createContext();
			const playable: Playable = context.playable;

			playable.play();
			playable.clear();
			playable.clear();

			expect(playable.state).toBe(PlaybackState.Stopped);
			expect(playable.currentTime).toBe(0);
			expect(playable.duration).toBe(0);
			expect(playable.children).toEqual([]);
			expect(playable.parent).toBeNull();
			expect(context.scheduler.size).toBe(0);
		});
	});

	describe("reentrant playback events", (): void => {
		it("preserves the order of reentrant lifecycle notifications", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);
			const events: string[] = [];

			parent.addChild(child);

			parent.on("play", (): void => {
				events.push("parent:play");
				parent.pause();
			});

			parent.on("pause", (): void => {
				events.push("parent:pause");
			});

			child.on("play", (): void => {
				events.push("child:play");
			});

			child.on("pause", (): void => {
				events.push("child:pause");
			});

			child.play();
			parent.play();

			expect(events).toEqual(["parent:play", "child:play", "parent:pause", "child:pause"]);

			expect(parent.state).toBe(PlaybackState.Paused);
			expect(child.state).toBe(PlaybackState.Paused);
			expect(context.scheduler.size).toBe(0);
		});

		it("applies reentrant playback operations immediately", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);
			const states: PlaybackState[] = [];

			parent.addChild(child);

			parent.on("play", (): void => {
				parent.pause();

				states.push(parent.state, child.state);
			});

			child.play();
			parent.play();

			expect(states).toEqual([PlaybackState.Paused, PlaybackState.Paused]);
		});

		it("preserves the order of reentrant seek and duration notifications", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);
			const events: string[] = [];

			parent.addChild(child);

			parent.on("play", (): void => {
				events.push("parent:play");

				child.seek(2);
				child.at(7);
			});

			child.on("play", (): void => {
				events.push("child:play");
			});

			child.on("seek", (): void => {
				events.push("child:seek");
			});

			child.on("durationChange", (): void => {
				events.push("child:durationChange");
			});

			child.play();
			parent.play();

			expect(events).toEqual(["parent:play", "child:play", "child:seek", "child:durationChange"]);

			expect(child.currentTime).toBe(2);
			expect(child.duration).toBe(7);
		});

		it("preserves reentrant completion notifications", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);
			const events: string[] = [];

			parent.addChild(child);

			parent.on("play", (): void => {
				events.push("parent:play");
				child.finish();
			});

			child.on("play", (): void => {
				events.push("child:play");
			});

			child.on("finish", (): void => {
				events.push("child:finish");
			});

			child.play();
			parent.play();

			expect(events).toEqual(["parent:play", "child:play", "child:finish"]);

			expect(parent.state).toBe(PlaybackState.Playing);
			expect(child.state).toBe(PlaybackState.Finished);
			expect(context.scheduler.size).toBe(1);
		});

		it("preserves one-shot listeners during reentrant playback", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);
			const events: string[] = [];

			parent.addChild(child);

			parent.once("play", (): void => {
				parent.pause();
			});

			child.once("play", (): void => {
				events.push("once");
			});

			child.on("play", (): void => {
				events.push("persistent");
			});

			child.play();
			parent.play();
			parent.play();

			expect(events).toEqual(["once", "persistent", "persistent"]);
		});

		it("invalidates pending notifications when a playable is cleared", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);
			const events: string[] = [];

			parent.addChild(child);

			child.on("play", (): void => {
				events.push("previous");
			});

			parent.on("play", (): void => {
				child.clear();
				child.at(5);

				child.on("play", (): void => {
					events.push("new");
				});

				child.play();
			});

			child.play();
			parent.play();

			expect(events).toEqual(["new"]);
			expect(child.state).toBe(PlaybackState.Playing);
			expect(context.scheduler.size).toBe(1);
			expect(PlaybackCoordinator.forScheduler(context.scheduler).size).toBe(2);
		});

		it("preserves notification ordering across independent roots", (): void => {
			const context: PlayableTestContext = createContext(10);
			const parent: Playable = context.playable;
			const child: Playable = createChild(context);
			const unrelated: Playable = createChild(context);
			const events: string[] = [];

			parent.addChild(child);

			parent.on("play", (): void => {
				events.push("parent:play");
				unrelated.play();
			});

			child.on("play", (): void => {
				events.push("child:play");
			});

			unrelated.on("play", (): void => {
				events.push("unrelated:play");
			});

			child.play();
			parent.play();

			expect(events).toEqual(["parent:play", "child:play", "unrelated:play"]);
		});
	});
});
