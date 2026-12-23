import { describe, expect, it } from "vitest";

import { Playable } from "@/core/Playable";
import { PlaybackCoordinator } from "@/core/PlaybackCoordinator";
import { Scheduler } from "@/core/Scheduler";
import { PlaybackState } from "@/enums/PlaybackState";

import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

interface PlaybackSchedulingContext {
	environment: FakeSchedulerEnvironment;
	scheduler: Scheduler;
	coordinator: PlaybackCoordinator;
}

const createContext = (): PlaybackSchedulingContext => {
	const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

	const scheduler: Scheduler = new Scheduler({
		environment,
		timeSource: environment.timeSource
	});

	return {
		environment,
		scheduler,
		coordinator: PlaybackCoordinator.forScheduler(scheduler)
	};
};

const createPlayable = (context: PlaybackSchedulingContext): Playable =>
	new Playable({
		scheduler: context.scheduler,
		timeSource: context.environment.timeSource
	});

const advance = (context: PlaybackSchedulingContext, milliseconds: number): void => {
	context.environment.advanceTime(milliseconds);
	context.environment.runFrame();
	context.environment.flushMicrotasks();
};

describe("Scheduled child playback", (): void => {
	it("executes scheduled playback and compensates for delayed ticks", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);
		const order: string[] = [];

		parent.addChild(child);

		child.at(1, (): void => {
			order.push("child:1");
		});

		child.at(10);

		parent.at(2).play(child);

		parent.at(4, (): void => {
			order.push("parent:4");
		});

		parent.play();

		advance(context, 6000);

		expect(order).toEqual(["child:1", "parent:4"]);
		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(4);
		expect(parent.duration).toBe(12);
	});

	it("executes scheduled pause and resume instructions", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);

		parent.at(2).play(child);
		parent.at(5).pause(child);
		parent.at(8).play(child);

		parent.play();

		advance(context, 6000);

		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(3);

		advance(context, 4000);

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(5);
		expect(parent.duration).toBe(15);

		advance(context, 5000);

		expect(child.state).toBe(PlaybackState.Finished);
		expect(parent.state).toBe(PlaybackState.Finished);
		expect(context.coordinator.size).toBe(0);
	});

	it("executes scheduled reverse playback", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(10);

		parent.at(2).reverse(child);

		parent.play();

		advance(context, 5000);

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(7);

		advance(context, 7000);

		expect(child.state).toBe(PlaybackState.Finished);
		expect(child.currentTime).toBe(0);
	});

	it("executes scheduled independent loops", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(2);

		parent.at(2).loop(child, { independent: true });
		parent.at(5);

		parent.play();

		advance(context, 7000);

		expect(parent.state).toBe(PlaybackState.Finished);
		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.isIndependent).toBe(true);
		expect(child.currentTime).toBe(1);
		expect(context.scheduler.size).toBe(0);
	});

	it("executes scheduled seeks at their logical timestamps", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);
		const positions: number[] = [];

		parent.addChild(child);

		child.at(6, (time): void => {
			positions.push(time);
		});

		child.at(10);

		parent.at(2).play(child);
		parent.at(4).seek(child, 6);
		parent.at(5).pause(child);
		parent.at(10);

		parent.play();

		advance(context, 6000);

		expect(positions).toEqual([6]);
		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(7);
	});

	it("executes scheduled stop instructions", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);
		const events: string[] = [];

		parent.addChild(child);

		child.at(10);

		child.on("stop", (): void => {
			events.push("stop");
		});

		parent.at(2).play(child);
		parent.at(5).stop(child);
		parent.at(10);

		parent.play();

		advance(context, 6000);

		expect(child.state).toBe(PlaybackState.Stopped);
		expect(child.currentTime).toBe(0);
		expect(events).toEqual(["stop"]);
	});

	it("finishes infinite playback at the programmed iteration", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		child.at(5);

		parent.at(1).loop(child, { mode: "pingPong" });
		parent.at(8).finish(child);
		parent.at(15);

		parent.play();

		advance(context, 13000);

		expect(child.state).toBe(PlaybackState.Finished);
		expect(child.currentTime).toBe(0);
	});

	it("executes initial child instructions without repeating initial triggers", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		let triggerCount: number = 0;

		parent.addChild(child);

		child.at(5);

		parent.at(0, (): void => {
			triggerCount++;
		});

		parent.at(0).play(child);

		expect(child.state).toBe(PlaybackState.Stopped);
		expect(triggerCount).toBe(1);

		parent.play();

		advance(context, 3000);

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(3);
		expect(triggerCount).toBe(1);
	});

	it("uses the child's temporal source when executing instructions across schedulers", (): void => {
		const parentEnvironment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
		const childEnvironment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

		const parentScheduler: Scheduler = new Scheduler({
			environment: parentEnvironment,
			timeSource: parentEnvironment.timeSource
		});

		const childScheduler: Scheduler = new Scheduler({
			environment: childEnvironment,
			timeSource: childEnvironment.timeSource
		});

		const parent: Playable = new Playable({
			scheduler: parentScheduler,
			timeSource: parentEnvironment.timeSource
		});

		const child: Playable = new Playable({
			scheduler: childScheduler,
			timeSource: childEnvironment.timeSource
		});

		parentEnvironment.advanceTime(10000);
		childEnvironment.advanceTime(1000);

		parent.addChild(child);

		child.at(5);
		parent.at(2).play(child);
		parent.at(10);

		parent.play();

		parentEnvironment.advanceTime(3000);
		parentEnvironment.runFrame();
		parentEnvironment.flushMicrotasks();

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(0);

		childEnvironment.advanceTime(1000);
		childEnvironment.runFrame();
		childEnvironment.flushMicrotasks();

		expect(child.currentTime).toBe(1);
	});

	it("stops dependent descendants across different schedulers", (): void => {
		const parentEnvironment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
		const childEnvironment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();

		const parentScheduler: Scheduler = new Scheduler({
			environment: parentEnvironment,
			timeSource: parentEnvironment.timeSource
		});

		const childScheduler: Scheduler = new Scheduler({
			environment: childEnvironment,
			timeSource: childEnvironment.timeSource
		});

		const root: Playable = new Playable({
			scheduler: parentScheduler,
			timeSource: parentEnvironment.timeSource
		});

		const parent: Playable = new Playable({
			scheduler: parentScheduler,
			timeSource: parentEnvironment.timeSource
		});

		const child: Playable = new Playable({
			scheduler: childScheduler,
			timeSource: childEnvironment.timeSource
		});

		parentEnvironment.advanceTime(10000);
		childEnvironment.advanceTime(1000);

		root.addChild(parent);
		parent.addChild(child);

		parent.at(10);
		child.at(10);

		root.at(0).play(parent);
		root.at(3).stop(parent);
		root.at(10);

		root.play();
		child.play();

		childEnvironment.advanceTime(2000);
		childEnvironment.runFrame();
		childEnvironment.flushMicrotasks();

		expect(child.state).toBe(PlaybackState.Playing);
		expect(child.currentTime).toBe(2);

		parentEnvironment.advanceTime(4000);
		parentEnvironment.runFrame();
		parentEnvironment.flushMicrotasks();

		expect(root.state).toBe(PlaybackState.Playing);
		expect(parent.state).toBe(PlaybackState.Stopped);
		expect(parent.currentTime).toBe(0);
		expect(child.state).toBe(PlaybackState.Stopped);
		expect(child.currentTime).toBe(0);
		expect(childScheduler.size).toBe(0);
	});
});
