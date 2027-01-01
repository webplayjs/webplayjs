import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Playable } from "@/core/Playable";
import { Scheduler } from "@/core/Scheduler";
import { PlaybackState } from "@/enums/PlaybackState";

import { createFakeAnimation, createFakeElement } from "../helpers/createFakeElement";
import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

interface AnimationSystemContext {
	scheduler: Scheduler;
	environment: FakeSchedulerEnvironment;
}

const createContext = (): AnimationSystemContext => {
	const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

	const scheduler: Scheduler = new Scheduler({
		environment,
		timeSource: environment.timeSource
	});

	return {
		scheduler,
		environment
	};
};

const createPlayable = (context: AnimationSystemContext): Playable =>
	new Playable({
		scheduler: context.scheduler,
		timeSource: context.environment.timeSource
	});

const advance = (context: AnimationSystemContext, milliseconds: number): void => {
	context.environment.advanceTime(milliseconds);
	context.environment.runFrame();
	context.environment.flushMicrotasks();
};

describe("AnimationSystem", (): void => {
	beforeEach((): void => {
		vi.stubGlobal("Element", EventTarget);
	});

	afterEach((): void => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	it("synchronizes native animations with scheduled child playback instructions", (): void => {
		const context: AnimationSystemContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		const element: Element = createFakeElement();
		const animation: Animation = createFakeAnimation();

		vi.spyOn(element, "animate").mockReturnValue(animation);

		child.at(10).element(element, { opacity: 1 });

		parent.addChild(child);

		parent.at(2).play(child);
		parent.at(5).pause(child);
		parent.at(8).play(child);

		expect(parent.duration).toBe(15);

		parent.play();

		advance(context, 6000);

		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(3);
		expect(animation.currentTime).toBe(3000);

		const before: number = performance.now();

		advance(context, 4000);

		const after: number = performance.now();

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(5);
		expect(animation.playbackRate).toBe(1);
		expect(Number(animation.startTime)).toBeGreaterThanOrEqual(before - 5000);
		expect(Number(animation.startTime)).toBeLessThanOrEqual(after - 5000);

		advance(context, 5000);

		expect(parent.state).toBe(PlaybackState.Finished);
		expect(child.state).toBe(PlaybackState.Finished);
		expect(animation.currentTime).toBe(10000);
		expect(context.scheduler.size).toBe(0);

		parent.clear();
	});

	it("reconstructs child animation state during seeking and inherited reverse playback", (): void => {
		const context: AnimationSystemContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		const element: Element = createFakeElement();
		const animation: Animation = createFakeAnimation();

		vi.spyOn(element, "animate").mockReturnValue(animation);

		child.element(element).at(10, { opacity: 1 });

		parent.addChild(child);
		parent.at(2).play(child);

		parent.seek(6);

		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(4);
		expect(animation.currentTime).toBe(4000);

		parent.reverse();

		expect(child.state).toBe(PlaybackState.Playing);
		expect(animation.playbackRate).toBe(1);
		expect(animation.effect?.getTiming().direction).toBe("reverse");

		advance(context, 1000);

		parent.pause();

		expect(parent.currentTime).toBe(5);
		expect(child.currentTime).toBe(3);
		expect(animation.currentTime).toBe(3000);
		expect(animation.effect?.getTiming().direction).toBe("normal");

		parent.seek(1);

		expect(child.state).toBe(PlaybackState.Stopped);
		expect(animation.currentTime).toBe(0);

		parent.seek(8);

		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(6);
		expect(animation.currentTime).toBe(6000);

		parent.clear();

		expect(context.scheduler.size).toBe(0);
	});

	it("preserves independent native playback until restoration and supports subsequent reuse", (): void => {
		const context: AnimationSystemContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		const element: Element = createFakeElement();
		const animation: Animation = createFakeAnimation();

		vi.spyOn(element, "animate").mockReturnValue(animation);

		child.element(element).at(2, { opacity: 1 });

		parent.addChild(child);

		parent.at(2).loop(child, { independent: true });
		parent.at(5);

		parent.play();

		advance(context, 7000);

		expect(parent.state).toBe(PlaybackState.Finished);
		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(1);
		expect(child.isIndependent).toBe(true);
		expect(context.scheduler.size).toBe(1);

		parent.restore();

		expect(parent.state).toBe(PlaybackState.Stopped);
		expect(child.state).toBe(PlaybackState.Stopped);
		expect(parent.duration).toBe(5);
		expect(child.duration).toBe(2);
		expect(parent.children).toEqual([child]);
		expect(context.scheduler.size).toBe(0);

		parent.play();

		advance(context, 2500);

		expect(parent.state).toBe(PlaybackState.Playing);
		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(0.5);
		expect(child.isIndependent).toBe(true);

		parent.clear();

		expect(context.scheduler.size).toBe(0);
		expect(parent.children).toEqual([]);
		expect(child.parent).toBeNull();
	});
});
