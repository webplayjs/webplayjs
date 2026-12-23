import { describe, expect, it } from "vitest";

import { Playable } from "@/core/Playable";
import { Scheduler } from "@/core/Scheduler";
import { PlaybackState } from "@/enums/PlaybackState";

import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

interface ReconstructionContext {
	readonly environment: FakeSchedulerEnvironment;
	readonly scheduler: Scheduler;
}

const createContext = (): ReconstructionContext => {
	const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

	const scheduler: Scheduler = new Scheduler({
		environment,
		timeSource: environment.timeSource
	});

	return {
		environment,
		scheduler
	};
};

const createPlayable = (context: ReconstructionContext): Playable =>
	new Playable({
		scheduler: context.scheduler,
		timeSource: context.environment.timeSource
	});

const advance = (context: ReconstructionContext, milliseconds: number): void => {
	context.environment.advanceTime(milliseconds);
	context.environment.runFrame();
	context.environment.flushMicrotasks();
};

describe("Child playback reconstruction", (): void => {
	it("reconstructs dependent playback while the parent is paused", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);
		parent.at(2).play(child);
		parent.at(15);

		parent.seek(6);

		expect(parent.state).toBe(PlaybackState.Paused);
		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(4);

		parent.play();
		advance(context, 1000);

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(5);

		parent.seek(1);

		expect(child.state).toBe(PlaybackState.Stopped);
		expect(child.currentTime).toBe(0);

		advance(context, 2000);

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(1);
	});

	it("reconstructs programmed playback instructions at the destination", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);

		parent.at(2).play(child);
		parent.at(5).pause(child);
		parent.at(8).seek(child, 6);
		parent.at(9).play(child);
		parent.at(12).stop(child);
		parent.at(14).finish(child);
		parent.at(20);

		parent.play();
		parent.seek(6);

		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(3);

		parent.seek(8);

		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(6);

		parent.seek(10);

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(7);

		parent.seek(12);

		expect(child.state).toBe(PlaybackState.Stopped);
		expect(child.currentTime).toBe(0);

		parent.seek(15);

		expect(child.state).toBe(PlaybackState.Finished);
		expect(child.currentTime).toBe(10);
	});

	it("reconstructs children before executing destination triggers", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);
		const positions: number[] = [];
		const triggers: number[] = [];

		parent.addChild(child);

		child.at(2, (): void => {
			triggers.push(2);
		});

		child.at(4, (): void => {
			triggers.push(4);
		});

		child.at(5, (): void => {
			triggers.push(5);
		});

		child.at(10);
		parent.at(2).play(child);

		parent.at(6, (): void => {
			positions.push(child.currentTime);
		});

		parent.on("seek", (): void => {
			positions.push(child.currentTime);
		});

		parent.play();
		parent.seek(6);

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(4);
		expect(positions).toEqual([4, 4]);
		expect(triggers).toEqual([]);

		advance(context, 1000);

		expect(child.currentTime).toBe(5);
		expect(triggers).toEqual([5]);
	});

	it("reconstructs repeated playback without emitting synthetic lifecycle events", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);
		const events: string[] = [];

		parent.addChild(child);

		child.at(4);

		parent.at(1).loop(child, {
			iterations: 3,
			mode: "pingPong"
		});

		parent.at(20);

		child.on("play", (): void => {
			events.push("play");
		});

		child.on("pause", (): void => {
			events.push("pause");
		});

		child.on("seek", (): void => {
			events.push("seek");
		});

		child.on("durationChange", (): void => {
			events.push("durationChange");
		});

		parent.seek(7);

		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(2);
		expect(child.playbackDuration).toBe(12);
		expect(events).toEqual(["seek", "durationChange"]);

		parent.play();
		advance(context, 1000);

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(1);
	});

	it("reconstructs nested tracks while preserving unscheduled local playback", (): void => {
		const context: ReconstructionContext = createContext();
		const root: Playable = createPlayable(context);
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);
		const local: Playable = createPlayable(context);

		root.addChild(parent);
		parent.addChild(child);
		parent.addChild(local);

		child.at(6);
		local.at(10);

		parent.at(1).play(child);
		parent.at(10);

		root.at(2).play(parent);
		root.at(20);

		root.play();
		root.seek(6);

		expect(parent.currentTime).toBe(4);
		expect(child.currentTime).toBe(3);
		expect(local.state).toBe(PlaybackState.Stopped);

		local.play();
		advance(context, 1000);

		expect(local.currentTime).toBe(1);

		root.seek(1);

		expect(parent.state).toBe(PlaybackState.Stopped);
		expect(child.state).toBe(PlaybackState.Stopped);
		expect(local.state).toBe(PlaybackState.Paused);
		expect(local.currentTime).toBe(1);

		root.seek(6);

		expect(parent.state).toBe(PlaybackState.Playing);
		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(3);
		expect(local.state).toBe(PlaybackState.Playing);
		expect(local.currentTime).toBe(1);
	});

	it("reconstructs child playback using its own scheduler timestamp", (): void => {
		const parentContext: ReconstructionContext = createContext();
		const childContext: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(parentContext);
		const child: Playable = createPlayable(childContext);

		parentContext.environment.advanceTime(10000);
		childContext.environment.advanceTime(1000);

		parent.addChild(child);

		child.at(10);
		parent.at(2).play(child);
		parent.at(15);

		parent.play();
		parent.seek(6);

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(4);

		advance(childContext, 1000);

		expect(child.currentTime).toBe(5);
	});

	it("preserves independent playback until seeking to a dependent position", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);

		parent.at(2).play(child);
		parent.at(5).loop(child, {
			independent: true
		});

		parent.at(20);

		parent.play();
		advance(context, 6000);

		expect(child.isIndependent).toBe(true);
		expect(child.currentTime).toBe(4);

		parent.seek(12);

		expect(child.isIndependent).toBe(true);
		expect(child.currentTime).toBe(4);

		parent.seek(3);

		expect(child.isIndependent).toBe(false);
		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(1);
	});

	it("starts independent playback when seeking into an independent segment", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);

		parent.at(2).play(child);
		parent.at(5).loop(child, {
			independent: true
		});

		parent.at(20);

		parent.seek(8);

		expect(parent.state).toBe(PlaybackState.Paused);
		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.isIndependent).toBe(true);
		expect(child.currentTime).toBe(3);

		advance(context, 2000);

		expect(parent.currentTime).toBe(8);
		expect(child.currentTime).toBe(5);

		parent.seek(12);

		expect(child.currentTime).toBe(5);
		expect(child.state).toBe(PlaybackState.Playing);

		child.pause();
		parent.seek(14);

		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(5);
	});

	it("preserves independent playback programmed at the initial position", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);

		parent.at(0).loop(child, {
			independent: true
		});

		parent.at(20);

		parent.seek(0);
		advance(context, 3000);

		expect(parent.state).toBe(PlaybackState.Stopped);
		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(3);

		parent.seek(0);
		parent.seek(10);

		expect(child.currentTime).toBe(3);
		expect(child.isIndependent).toBe(true);
	});

	it("reconstructs different instructions within independent playback", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);

		parent.at(2).play(child, {
			independent: true
		});

		parent.at(5).pause(child);
		parent.at(6).seek(child, 4);

		parent.at(8).play(child, {
			independent: true
		});

		parent.at(20);

		parent.play();
		parent.seek(3);
		advance(context, 1000);

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(1);

		parent.seek(7);

		expect(child.isIndependent).toBe(true);
		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(4);

		parent.seek(9);

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(4);

		advance(context, 1000);

		expect(child.currentTime).toBe(5);
	});

	it("reconstructs playback when seeking between different independent segments", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);

		parent.at(2).play(child, {
			independent: true
		});

		parent.at(5).play(child);

		parent.at(8).loop(child, {
			independent: true
		});

		parent.at(20);

		parent.play();
		parent.seek(3);
		advance(context, 1000);

		expect(child.currentTime).toBe(1);
		expect(child.playbackDuration).toBe(10);

		parent.seek(10);

		expect(child.isIndependent).toBe(true);
		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(3);
		expect(child.playbackDuration).toBe(Infinity);

		parent.seek(3);

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(0);
		expect(child.playbackDuration).toBe(10);
	});

	it("preserves independent playback after recompiling its child track", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);

		parent.at(2).loop(child, {
			independent: true
		});

		parent.at(20);

		parent.play();
		advance(context, 6000);

		expect(child.currentTime).toBe(4);

		child.at(12);

		parent.seek(10);

		expect(child.duration).toBe(12);
		expect(child.currentTime).toBe(4);
		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.isIndependent).toBe(true);
	});

	it("does not preserve instruction identity when moving a child to another parent", (): void => {
		const context: ReconstructionContext = createContext();
		const firstParent: Playable = createPlayable(context);
		const secondParent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		firstParent.addChild(child);

		child.at(10);

		firstParent.at(2).play(child, {
			independent: true
		});

		firstParent.at(20);

		firstParent.play();
		advance(context, 5000);

		expect(child.currentTime).toBe(3);
		expect(child.isIndependent).toBe(true);

		firstParent.removeChild(child);
		secondParent.addChild(child);

		secondParent.at(2).play(child, {
			independent: true
		});

		secondParent.at(20);

		secondParent.seek(4);

		expect(child.parent).toBe(secondParent);
		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.isIndependent).toBe(true);
		expect(child.currentTime).toBe(0);
	});
});
