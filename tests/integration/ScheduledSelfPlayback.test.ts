import { describe, expect, it } from "vitest";

import { Playable } from "@/core/Playable";
import { PlaybackCoordinator } from "@/core/PlaybackCoordinator";
import { Scheduler } from "@/core/Scheduler";
import { PlaybackState } from "@/enums/PlaybackState";

import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

interface ScheduledPlaybackContext {
	readonly environment: FakeSchedulerEnvironment;
	readonly scheduler: Scheduler;
	readonly playable: Playable;
	readonly coordinator: PlaybackCoordinator;
}

const createContext = (): ScheduledPlaybackContext => {
	const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

	const scheduler: Scheduler = new Scheduler({
		environment,
		timeSource: environment.timeSource
	});

	const playable: Playable = new Playable({
		scheduler,
		timeSource: environment.timeSource
	});

	return {
		environment,
		scheduler,
		playable,
		coordinator: PlaybackCoordinator.forScheduler(scheduler)
	};
};

const advance = (context: ScheduledPlaybackContext, milliseconds: number): void => {
	context.environment.advanceTime(milliseconds);
	context.environment.runFrame();
	context.environment.flushMicrotasks();
};

describe("Scheduled self playback", (): void => {
	it("starts playback when registering an initial play instruction", (): void => {
		const context: ScheduledPlaybackContext = createContext();
		const { playable }: ScheduledPlaybackContext = context;

		let executions: number = 0;

		playable.at(10);

		playable.on("play", (): void => {
			executions++;
		});

		playable.at(0).play();

		expect(playable.state).toBe(PlaybackState.Playing);

		advance(context, 1250);

		expect(playable.currentTime).toBe(1.25);
		expect(executions).toBe(1);

		playable.stop();

		expect(playable.state).toBe(PlaybackState.Stopped);
		expect(playable.currentTime).toBe(0);
		expect(executions).toBe(1);

		playable.play();

		expect(playable.state).toBe(PlaybackState.Playing);
		expect(executions).toBe(2);

		playable.restore();

		expect(playable.state).toBe(PlaybackState.Stopped);
		expect(playable.currentTime).toBe(0);
		expect(executions).toBe(2);
	});

	it("does not execute initial instructions registered after the initial position", (): void => {
		const context: ScheduledPlaybackContext = createContext();
		const { playable }: ScheduledPlaybackContext = context;

		playable.at(10);
		playable.play();

		advance(context, 2000);

		playable.pause();
		playable.at(0).play();

		expect(playable.state).toBe(PlaybackState.Paused);
		expect(playable.currentTime).toBe(2);

		playable.seek(0);

		expect(playable.state).toBe(PlaybackState.Playing);
		expect(playable.currentTime).toBe(0);
	});

	it("pauses at the programmed position and completes its actions", (): void => {
		const context: ScheduledPlaybackContext = createContext();
		const { playable }: ScheduledPlaybackContext = context;

		const order: string[] = [];

		playable
			.at(5)
			.call((): void => {
				order.push("before");
			})
			.pause()
			.call((): void => {
				order.push("after");
			});

		playable.at(6, (): void => {
			order.push("next");
		});

		playable.at(10);
		playable.play();

		advance(context, 6000);

		expect(playable.state).toBe(PlaybackState.Paused);
		expect(playable.currentTime).toBe(5);
		expect(order).toEqual(["before", "after"]);
		expect(context.coordinator.size).toBe(0);

		playable.play();

		advance(context, 2000);

		expect(playable.currentTime).toBe(7);
		expect(order).toEqual(["before", "after", "next"]);
	});

	it("stops playback at a programmed position", (): void => {
		const context: ScheduledPlaybackContext = createContext();
		const { playable }: ScheduledPlaybackContext = context;

		let executed: boolean = false;

		playable.at(4).stop();

		playable.at(6, (): void => {
			executed = true;
		});

		playable.at(10);
		playable.play();

		advance(context, 7000);

		expect(playable.state).toBe(PlaybackState.Stopped);
		expect(playable.currentTime).toBe(0);
		expect(context.coordinator.size).toBe(0);
		expect(executed).toBe(false);
	});

	it("finishes playback without executing skipped actions", (): void => {
		const context: ScheduledPlaybackContext = createContext();
		const { playable }: ScheduledPlaybackContext = context;

		let executed: boolean = false;

		playable.at(2).finish();

		playable.at(8, (): void => {
			executed = true;
		});

		playable.at(10);
		playable.play();

		advance(context, 3000);

		expect(playable.state).toBe(PlaybackState.Finished);
		expect(playable.currentTime).toBe(10);
		expect(context.coordinator.size).toBe(0);
		expect(executed).toBe(false);
	});

	it("supports repeated playback between programmed seek positions", (): void => {
		const context: ScheduledPlaybackContext = createContext();
		const { playable }: ScheduledPlaybackContext = context;

		let visits: number = 0;

		playable.at(5, (): void => {
			visits++;
		});

		playable.at(10).seek(5);

		playable.play();

		advance(context, 11000);

		expect(playable.state).toBe(PlaybackState.Playing);
		expect(playable.currentTime).toBe(6);
		expect(visits).toBe(2);

		advance(context, 5000);

		expect(playable.state).toBe(PlaybackState.Playing);
		expect(playable.currentTime).toBe(6);
		expect(visits).toBe(3);
	});

	it("supports changing playback direction at programmed positions", (): void => {
		const context: ScheduledPlaybackContext = createContext();
		const { playable }: ScheduledPlaybackContext = context;

		playable.at(5).play();
		playable.at(10).reverse();

		playable.play();

		advance(context, 11000);

		expect(playable.state).toBe(PlaybackState.Playing);
		expect(playable.currentTime).toBe(9);

		advance(context, 5000);

		expect(playable.state).toBe(PlaybackState.Playing);
		expect(playable.currentTime).toBe(6);

		advance(context, 5000);

		expect(playable.state).toBe(PlaybackState.Playing);
		expect(playable.currentTime).toBe(9);
	});

	it("supports changing the loop configuration during playback", (): void => {
		const context: ScheduledPlaybackContext = createContext();
		const { playable }: ScheduledPlaybackContext = context;

		playable.at(5).loop({
			iterations: 2,
			mode: "pingPong"
		});

		playable.at(10);
		playable.play();

		advance(context, 6000);

		expect(playable.state).toBe(PlaybackState.Playing);
		expect(playable.currentTime).toBe(6);
		expect(playable.playbackDuration).toBe(20);

		advance(context, 10000);

		expect(playable.currentTime).toBe(4);

		advance(context, 4000);

		expect(playable.state).toBe(PlaybackState.Finished);
		expect(playable.currentTime).toBe(0);
	});

	it("does not recursively execute a seek to its own position", (): void => {
		const context: ScheduledPlaybackContext = createContext();
		const { playable }: ScheduledPlaybackContext = context;

		let executions: number = 0;

		playable.on("seek", (): void => {
			executions++;
		});

		playable.at(5).seek(5);
		playable.at(10);

		playable.play();

		advance(context, 6000);

		expect(executions).toBe(1);
		expect(playable.state).toBe(PlaybackState.Playing);
		expect(playable.currentTime).toBe(6);
	});

	it("does not replay skipped self instructions when seeking", (): void => {
		const context: ScheduledPlaybackContext = createContext();
		const { playable }: ScheduledPlaybackContext = context;

		playable.at(3).pause();
		playable.at(10);

		playable.play();
		playable.seek(6);

		advance(context, 1000);

		expect(playable.state).toBe(PlaybackState.Playing);
		expect(playable.currentTime).toBe(7);
	});

	it("does not execute terminal self instructions during explicit completion", (): void => {
		const context: ScheduledPlaybackContext = createContext();
		const { playable }: ScheduledPlaybackContext = context;

		playable.at(10).reverse();

		playable.play();
		playable.finish();

		expect(playable.state).toBe(PlaybackState.Finished);
		expect(playable.currentTime).toBe(10);
		expect(context.coordinator.size).toBe(0);
	});
});
