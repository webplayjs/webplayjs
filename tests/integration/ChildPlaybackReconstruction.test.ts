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

	it("reconstructs scheduled children when explicitly finishing playback", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);
		const events: string[] = [];

		parent.addChild(child);

		child.at(2, (): void => {
			events.push("childTrigger");
		});

		child.at(10);

		parent.at(2).play(child);
		parent.at(5).pause(child);

		parent.at(20, (): void => {
			events.push("parentTrigger");
		});

		parent.on("finish", (): void => {
			events.push("finish");
		});

		child.on("seek", (): void => {
			events.push("childSeek");
		});

		parent.finish();

		expect(parent.state).toBe(PlaybackState.Finished);
		expect(parent.currentTime).toBe(20);
		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(3);
		expect(events).toEqual(["finish", "childSeek"]);
		expect(context.scheduler.size).toBe(0);
	});

	it("preserves actual child playback on natural completion", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);
		let finishCount: number = 0;

		parent.addChild(child);

		child.at(10);

		parent.at(2).play(child);
		parent.at(15);

		parent.on("finish", (): void => {
			finishCount++;
		});

		parent.play();
		advance(context, 4000);

		child.pause();

		expect(child.currentTime).toBe(2);

		advance(context, 11000);

		expect(parent.state).toBe(PlaybackState.Finished);
		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(2);
		expect(finishCount).toBe(1);

		parent.finish();

		expect(parent.state).toBe(PlaybackState.Finished);
		expect(child.state).toBe(PlaybackState.Finished);
		expect(child.currentTime).toBe(10);
		expect(finishCount).toBe(1);
	});

	it("preserves active independent playback when explicitly finishing the parent", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);

		parent.at(0).loop(child, {
			independent: true
		});

		parent.at(5);

		parent.play();
		advance(context, 2000);

		parent.finish();

		expect(parent.state).toBe(PlaybackState.Finished);
		expect(parent.currentTime).toBe(5);
		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(2);
		expect(child.isIndependent).toBe(true);

		advance(context, 1000);

		expect(child.currentTime).toBe(3);
	});

	it("reconstructs dependent infinite playback at the parent's terminal position", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(4);

		parent.at(1).loop(child);
		parent.at(10);

		parent.finish();

		expect(parent.state).toBe(PlaybackState.Finished);
		expect(parent.currentTime).toBe(10);
		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(1);
		expect(child.playbackDuration).toBe(Infinity);
		expect(child.isIndependent).toBe(false);
		expect(context.scheduler.size).toBe(0);
	});

	it("reconstructs nested playback through a scheduled finish instruction", (): void => {
		const context: ReconstructionContext = createContext();
		const root: Playable = createPlayable(context);
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);
		let triggerCount: number = 0;

		root.addChild(parent);
		parent.addChild(child);

		child.at(5, (): void => {
			triggerCount++;
		});

		parent.at(2).play(child);
		parent.at(10);

		root.at(0).play(parent);
		root.at(6).finish(parent);
		root.at(20);

		root.play();
		advance(context, 8000);

		expect(root.state).toBe(PlaybackState.Playing);
		expect(root.currentTime).toBe(8);
		expect(parent.state).toBe(PlaybackState.Finished);
		expect(parent.currentTime).toBe(10);
		expect(child.state).toBe(PlaybackState.Finished);
		expect(child.currentTime).toBe(5);
		expect(triggerCount).toBe(0);
	});

	it("starts independent playback programmed at the terminal position", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);

		parent.at(2).loop(child, {
			independent: true
		});

		parent.at(5);

		parent.finish();

		expect(parent.state).toBe(PlaybackState.Finished);
		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(0);
		expect(child.isIndependent).toBe(true);

		advance(context, 3000);

		expect(child.currentTime).toBe(3);
	});

	it("restores scheduled dependent children to their initial state on stop", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);
		const events: string[] = [];

		let triggerCount: number = 0;

		parent.addChild(child);

		child.at(0, (): void => {
			triggerCount++;
		});

		child.at(10);
		parent.at(2).play(child);
		parent.at(20);

		parent.on("stop", (): void => {
			events.push("parentStop");
		});

		child.on("stop", (): void => {
			events.push("childStop");
		});

		child.on("seek", (): void => {
			events.push("childSeek");
		});

		parent.play();
		advance(context, 5000);

		expect(child.currentTime).toBe(3);

		parent.stop();

		expect(parent.state).toBe(PlaybackState.Stopped);
		expect(parent.currentTime).toBe(0);
		expect(child.state).toBe(PlaybackState.Stopped);
		expect(child.currentTime).toBe(0);
		expect(triggerCount).toBe(2);
		expect(events).toEqual(["parentStop", "childStop"]);
		expect(context.scheduler.size).toBe(0);
	});

	it("restores child instructions programmed at the initial position", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);

		parent.at(0).seek(child, 4);
		parent.at(0).play(child);
		parent.at(20);

		parent.play();
		advance(context, 2000);

		expect(child.currentTime).toBe(6);

		parent.stop();

		expect(parent.state).toBe(PlaybackState.Stopped);
		expect(parent.currentTime).toBe(0);
		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(4);
		expect(context.scheduler.size).toBe(0);
	});

	it("preserves initial independent playback while restoring later independent segments", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const background: Playable = createPlayable(context);
		const slider: Playable = createPlayable(context);

		parent.addChild(background);
		parent.addChild(slider);

		background.at(10);
		slider.at(10);

		parent.at(0).loop(background, {
			independent: true
		});

		parent.at(2).play(slider);

		parent.at(5).loop(slider, {
			independent: true
		});

		parent.at(20);

		parent.play();
		advance(context, 7000);

		expect(background.currentTime).toBe(7);
		expect(slider.currentTime).toBe(5);
		expect(slider.isIndependent).toBe(true);

		parent.stop();

		expect(parent.state).toBe(PlaybackState.Stopped);

		expect(background.state).toBe(PlaybackState.Playing);
		expect(background.currentTime).toBe(7);
		expect(background.isIndependent).toBe(true);

		expect(slider.state).toBe(PlaybackState.Stopped);
		expect(slider.currentTime).toBe(0);
		expect(slider.isIndependent).toBe(false);

		advance(context, 1000);

		expect(background.currentTime).toBe(8);
	});

	it("stops every descendant without reconstructing initial instructions when all is enabled", (): void => {
		const context: ReconstructionContext = createContext();
		const root: Playable = createPlayable(context);
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		root.addChild(parent);
		parent.addChild(child);

		child.at(10);

		parent.at(0).loop(child, {
			independent: true
		});

		parent.at(10);

		root.at(0).loop(parent, {
			independent: true
		});

		root.at(20);

		root.play();
		advance(context, 3000);

		root.stop({
			all: true
		});

		expect(root.state).toBe(PlaybackState.Stopped);
		expect(root.currentTime).toBe(0);
		expect(parent.state).toBe(PlaybackState.Stopped);
		expect(parent.currentTime).toBe(0);
		expect(child.state).toBe(PlaybackState.Stopped);
		expect(child.currentTime).toBe(0);
		expect(context.scheduler.size).toBe(0);

		root.seek(0);

		expect(parent.state).toBe(PlaybackState.Playing);
		expect(child.state).toBe(PlaybackState.Playing);
	});

	it("stops unscheduled dependent descendants of reconstructed children", (): void => {
		const context: ReconstructionContext = createContext();
		const root: Playable = createPlayable(context);
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		root.addChild(parent);
		parent.addChild(child);

		parent.at(10);
		child.at(10);

		root.at(2).play(parent);
		root.at(20);

		root.play();
		advance(context, 3000);

		child.play();
		advance(context, 2000);

		expect(child.currentTime).toBe(2);

		root.stop();

		expect(root.state).toBe(PlaybackState.Stopped);
		expect(parent.state).toBe(PlaybackState.Stopped);
		expect(child.state).toBe(PlaybackState.Stopped);
		expect(parent.currentTime).toBe(0);
		expect(child.currentTime).toBe(0);
		expect(context.scheduler.size).toBe(0);
	});

	it("reconciles local playback when restoring an initial independent segment", (): void => {
		const context: ReconstructionContext = createContext();
		const root: Playable = createPlayable(context);
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		root.addChild(parent);
		parent.addChild(child);

		parent.at(10);
		child.at(10);

		root.at(0).loop(parent, {
			independent: true
		});

		root.at(20);

		child.play();

		expect(child.state).toBe(PlaybackState.Paused);

		root.stop();

		expect(root.state).toBe(PlaybackState.Stopped);
		expect(parent.state).toBe(PlaybackState.Playing);
		expect(parent.isIndependent).toBe(true);
		expect(child.state).toBe(PlaybackState.Playing);

		advance(context, 2000);

		expect(parent.currentTime).toBe(2);
		expect(child.currentTime).toBe(2);
	});

	it("does not emit duplicate stop events for reconstructed stopped children", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		let stopCount: number = 0;

		parent.addChild(child);

		child.at(10);
		parent.at(2).play(child);
		parent.at(20);

		child.on("stop", (): void => {
			stopCount++;
		});

		parent.play();
		advance(context, 5000);

		parent.stop();
		parent.stop();

		expect(child.state).toBe(PlaybackState.Stopped);
		expect(child.currentTime).toBe(0);
		expect(stopCount).toBe(1);
		expect(context.scheduler.size).toBe(0);
	});

	it("restores dependent children when restarting completed playback", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(5);

		parent.at(2).play(child);
		parent.at(10);

		parent.play();
		advance(context, 10000);

		expect(parent.state).toBe(PlaybackState.Finished);
		expect(child.state).toBe(PlaybackState.Finished);
		expect(child.currentTime).toBe(5);

		parent.play();

		expect(parent.state).toBe(PlaybackState.Playing);
		expect(parent.currentTime).toBe(0);
		expect(child.state).toBe(PlaybackState.Stopped);
		expect(child.currentTime).toBe(0);

		advance(context, 3000);

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(1);
	});

	it("does not execute reconstructed initial child instructions when restarting", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		let parentTriggerCount: number = 0;
		let childTriggerCount: number = 0;

		parent.addChild(child);

		child.at(4, (): void => {
			childTriggerCount++;
		});

		child.at(10);

		parent.at(0, (): void => {
			parentTriggerCount++;
		});

		parent.at(0).play(child);
		parent.at(0).seek(child, 4);
		parent.at(12);

		parent.play();

		expect(child.currentTime).toBe(4);
		expect(parentTriggerCount).toBe(1);
		expect(childTriggerCount).toBe(1);

		advance(context, 12000);

		expect(parent.state).toBe(PlaybackState.Finished);

		parent.play();

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(4);
		expect(parentTriggerCount).toBe(2);
		expect(childTriggerCount).toBe(1);
	});

	it("preserves manually paused independent playback across restarts", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);

		parent.at(0).loop(child, {
			independent: true
		});

		parent.at(20);

		parent.play();
		advance(context, 2000);

		child.pause();

		parent.stop();
		parent.play();

		expect(child.isIndependent).toBe(true);
		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(2);

		advance(context, 1000);

		parent.finish();
		parent.play();

		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(2);
	});

	it("restores initial independent playback after a forced stop", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);

		parent.at(0).loop(child, {
			independent: true
		});

		parent.at(20);

		parent.play();
		advance(context, 3000);

		parent.stop({
			all: true
		});

		expect(child.state).toBe(PlaybackState.Stopped);
		expect(child.currentTime).toBe(0);

		parent.play();

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.isIndependent).toBe(true);
		expect(child.currentTime).toBe(0);

		advance(context, 2000);

		expect(child.currentTime).toBe(2);
	});

	it("preserves reconstructed initial positions when starting after seeking to zero", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		let triggerCount: number = 0;

		parent.addChild(child);

		child.at(4, (): void => {
			triggerCount++;
		});

		child.at(10);

		parent.at(0).play(child);
		parent.at(0).seek(child, 4);
		parent.at(20);

		parent.seek(0);

		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(4);
		expect(triggerCount).toBe(0);

		parent.play();

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(4);
		expect(triggerCount).toBe(0);

		advance(context, 1000);

		expect(child.currentTime).toBe(5);
	});

	it("reconstructs updated initial instructions when restarting stopped playback", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);

		parent.at(0).play(child);
		parent.at(20);

		parent.play();
		advance(context, 3000);

		parent.stop();

		parent.clearAt(0);
		parent.at(0).seek(child, 3);

		parent.play();

		expect(parent.state).toBe(PlaybackState.Playing);
		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(3);
	});

	it("reconstructs scheduled children at the reverse playback starting position", (): void => {
		const context: ReconstructionContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(5);

		parent.at(2).loop(child);
		parent.at(8);

		parent.reverse();

		expect(parent.state).toBe(PlaybackState.Playing);
		expect(parent.currentTime).toBe(8);
		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(1);
	});

	it("reconstructs nested playback when restarting through a scheduled instruction", (): void => {
		const context: ReconstructionContext = createContext();
		const root: Playable = createPlayable(context);
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		let triggerCount: number = 0;

		root.addChild(parent);
		parent.addChild(child);

		child.at(1, (): void => {
			triggerCount++;
		});

		child.at(2);

		parent.at(1).play(child);
		parent.at(4);

		root.at(0).play(parent);
		root.at(6).play(parent);
		root.at(12);

		root.play();
		advance(context, 8000);

		expect(root.currentTime).toBe(8);
		expect(parent.state).toBe(PlaybackState.Playing);
		expect(parent.currentTime).toBe(2);
		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(1);
		expect(triggerCount).toBe(2);
	});
});
