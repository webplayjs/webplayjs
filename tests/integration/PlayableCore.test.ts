import { describe, expect, it } from "vitest";

import { Playable } from "@/core/Playable";
import { Scheduler } from "@/core/Scheduler";
import { PlaybackState } from "@/enums/PlaybackState";
import type { TimeValue } from "@/types/TimeValue";

import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

interface PlayableCoreContext {
	readonly environment: FakeSchedulerEnvironment;
	readonly scheduler: Scheduler;
}

const createContext = (): PlayableCoreContext => {
	const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
	const scheduler: Scheduler = new Scheduler({
		environment,
		timeSource: environment.timeSource
	});

	return { environment, scheduler };
};

const createPlayable = (context: PlayableCoreContext, duration: TimeValue): Playable => {
	const playable: Playable = new Playable({
		scheduler: context.scheduler,
		timeSource: context.environment.timeSource
	});

	playable.at(duration);

	return playable;
};

const advanceFrame = (context: PlayableCoreContext, milliseconds: number): void => {
	context.environment.advanceTime(milliseconds);
	context.environment.runFrame();
	context.environment.flushMicrotasks();
};

const advanceBackground = (context: PlayableCoreContext, milliseconds: number): void => {
	context.environment.advanceTime(milliseconds);
	context.environment.runDueTimeouts();
	context.environment.flushMicrotasks();
};

describe("PlayableCore", (): void => {
	it("coordinates sequential playback and independent loops", (): void => {
		const context: PlayableCoreContext = createContext();
		const website: Playable = createPlayable(context, 20);
		const intro: Playable = createPlayable(context, 2);
		const products: Playable = createPlayable(context, 4);
		const decoration: Playable = createPlayable(context, 3);
		const events: string[] = [];

		website.addChild(intro);
		website.addChild(products);
		website.addChild(decoration);

		intro.once("finish", (): void => {
			events.push("intro:finish");
			products.loop();
		});

		products.on("play", (): void => {
			events.push("products:play");
		});

		website.play();
		intro.play();
		decoration.loop({ independent: true });

		advanceFrame(context, 2000);

		expect(intro.state).toBe(PlaybackState.Finished);
		expect(products.state).toBe(PlaybackState.Playing);
		expect(products.currentTime).toBe(0);

		advanceFrame(context, 3000);

		expect(website.currentTime).toBe(5);
		expect(products.currentTime).toBe(3);
		expect(decoration.currentTime).toBe(2);

		website.pause();

		advanceFrame(context, 1000);

		expect(website.currentTime).toBe(5);
		expect(products.currentTime).toBe(3);
		expect(decoration.currentTime).toBe(0);
		expect(decoration.state).toBe(PlaybackState.Playing);

		website.pause({ all: true });

		advanceFrame(context, 2000);

		expect(decoration.currentTime).toBe(0);
		expect(context.scheduler.size).toBe(0);

		website.play();

		advanceFrame(context, 1000);

		expect(website.currentTime).toBe(6);
		expect(products.currentTime).toBe(0);
		expect(decoration.currentTime).toBe(1);
		expect(intro.state).toBe(PlaybackState.Finished);

		expect(events).toEqual(["intro:finish", "products:play", "products:play"]);

		website.clear();

		expect(context.scheduler.size).toBe(0);
		expect(context.environment.pendingFrameCount).toBe(0);

		expect(website.children).toEqual([]);
		expect(intro.state).toBe(PlaybackState.Stopped);
		expect(products.state).toBe(PlaybackState.Stopped);
		expect(decoration.state).toBe(PlaybackState.Stopped);
	});

	it("preserves hierarchical playback across visibility changes", (): void => {
		const context: PlayableCoreContext = createContext();
		const parent: Playable = createPlayable(context, 10);
		const child: Playable = createPlayable(context, 2);

		parent.addChild(child);

		parent.play();
		child.loop({ mode: "pingPong" });

		context.environment.setVisible(false);

		advanceBackground(context, 2500);

		expect(parent.currentTime).toBe(2.5);
		expect(child.currentTime).toBe(1.5);
		expect(child.state).toBe(PlaybackState.Playing);

		expect(context.environment.pendingFrameCount).toBe(0);
		expect(context.environment.pendingTimeoutCount).toBeGreaterThan(0);

		parent.pause();

		advanceBackground(context, 2000);

		expect(parent.currentTime).toBe(2.5);
		expect(child.currentTime).toBe(1.5);
		expect(context.scheduler.size).toBe(0);
		expect(context.environment.pendingTimeoutCount).toBe(0);

		context.environment.setVisible(true);

		parent.play();

		advanceFrame(context, 500);

		expect(parent.currentTime).toBe(3);
		expect(child.currentTime).toBe(1);
		expect(child.state).toBe(PlaybackState.Playing);

		parent.clear();

		expect(context.scheduler.size).toBe(0);
		expect(context.environment.pendingFrameCount).toBe(0);
		expect(context.environment.pendingTimeoutCount).toBe(0);
	});

	it("reconciles playback before executing due timed callbacks", (): void => {
		const context: PlayableCoreContext = createContext();
		const parent: Playable = createPlayable(context, 2);
		const child: Playable = createPlayable(context, 5);
		const states: PlaybackState[] = [];

		parent.addChild(child);

		context.scheduler.schedule((): void => {
			states.push(parent.state, child.state);
		}, 2000);

		parent.play();
		child.loop();

		advanceFrame(context, 2000);

		expect(states).toEqual([PlaybackState.Finished, PlaybackState.Paused]);

		expect(parent.currentTime).toBe(2);
		expect(context.scheduler.size).toBe(0);
	});

	it("clears a hierarchy during natural completion without affecting other registrations", (): void => {
		const context: PlayableCoreContext = createContext();
		const parent: Playable = createPlayable(context, 2);
		const child: Playable = createPlayable(context, 5);
		const unrelated: Playable = createPlayable(context, 10);
		const events: string[] = [];

		parent.addChild(child);

		parent.on("finish", (): void => {
			events.push("parent:finish");
			parent.clear();
		});

		child.on("pause", (): void => {
			events.push("child:pause");
		});

		context.scheduler.schedule((): void => {
			events.push("scheduled");
		}, 2000);

		unrelated.play();
		parent.play();
		child.loop();

		advanceFrame(context, 2000);

		expect(events).toEqual(["parent:finish", "scheduled"]);

		expect(parent.state).toBe(PlaybackState.Stopped);
		expect(parent.duration).toBe(0);
		expect(parent.children).toEqual([]);
		expect(child.state).toBe(PlaybackState.Stopped);
		expect(child.parent).toBeNull();

		expect(unrelated.state).toBe(PlaybackState.Playing);
		expect(unrelated.currentTime).toBe(2);
		expect(context.scheduler.size).toBe(1);

		advanceFrame(context, 1000);

		expect(unrelated.currentTime).toBe(3);

		unrelated.clear();

		expect(context.scheduler.size).toBe(0);
		expect(context.environment.pendingFrameCount).toBe(0);
	});

	it("coordinates playback completion through coalesced external ticks", (): void => {
		const context: PlayableCoreContext = createContext();
		const first: Playable = createPlayable(context, 2);
		const second: Playable = createPlayable(context, 5);
		const events: string[] = [];

		first.once("finish", (): void => {
			events.push("first:finish");
			second.play();
		});

		second.on("play", (): void => {
			events.push("second:play");
		});

		first.play();

		context.environment.advanceTime(2000);

		context.scheduler.tick();
		context.scheduler.tick();
		context.scheduler.tick();

		expect(first.state).toBe(PlaybackState.Playing);
		expect(second.state).toBe(PlaybackState.Stopped);
		expect(context.environment.pendingMicrotaskCount).toBe(1);

		context.environment.flushMicrotasks();

		expect(first.state).toBe(PlaybackState.Finished);
		expect(second.state).toBe(PlaybackState.Playing);
		expect(second.currentTime).toBe(0);
		expect(context.scheduler.size).toBe(1);

		expect(events).toEqual(["first:finish", "second:play"]);

		advanceFrame(context, 1000);

		expect(second.currentTime).toBe(1);

		second.clear();

		expect(context.scheduler.size).toBe(0);
		expect(context.environment.pendingMicrotaskCount).toBe(0);
		expect(context.environment.pendingFrameCount).toBe(0);
	});
});
