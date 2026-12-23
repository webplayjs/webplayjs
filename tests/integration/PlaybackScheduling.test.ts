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

describe("Playback scheduling", (): void => {
	it("shares a single scheduler registration across active playables", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const first: Playable = createPlayable(context);
		const second: Playable = createPlayable(context);
		const third: Playable = createPlayable(context);

		first.at(5);
		second.at(10);
		third.at(15);

		first.play();
		second.play();
		third.play();

		expect(context.scheduler.size).toBe(1);
		expect(context.coordinator.size).toBe(3);

		advance(context, 5000);

		expect(first.state).toBe(PlaybackState.Finished);
		expect(second.currentTime).toBe(5);
		expect(third.currentTime).toBe(5);
		expect(context.scheduler.size).toBe(1);
		expect(context.coordinator.size).toBe(2);

		advance(context, 10000);

		expect(second.state).toBe(PlaybackState.Finished);
		expect(third.state).toBe(PlaybackState.Finished);
		expect(context.scheduler.size).toBe(0);
		expect(context.coordinator.size).toBe(0);
	});

	it("cancels pending evaluations when playback is paused or cleared", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const first: Playable = createPlayable(context);
		const second: Playable = createPlayable(context);

		first.at(10);
		second.at(10);

		first.play();
		second.play();

		first.pause();

		expect(context.coordinator.size).toBe(1);
		expect(context.scheduler.size).toBe(1);

		second.clear();

		expect(context.coordinator.size).toBe(0);
		expect(context.scheduler.size).toBe(0);
	});

	it("preserves clock progression without pending evaluations", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const playable: Playable = createPlayable(context);

		playable.at(5);
		playable.loop();

		advance(context, 12500);

		expect(playable.state).toBe(PlaybackState.Playing);
		expect(playable.currentTime).toBe(2.5);
		expect(context.scheduler.size).toBe(0);
		expect(context.coordinator.size).toBe(0);
	});

	it("completes repeated marker-only playback", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const playable: Playable = createPlayable(context);

		playable.at(1);
		playable.loop({ iterations: 1000000 });

		advance(context, 1000000000);

		expect(playable.state).toBe(PlaybackState.Finished);
		expect(playable.currentTime).toBe(1);
		expect(context.scheduler.size).toBe(0);
	});

	it("schedules executable actions added to marker-only playback", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const playable: Playable = createPlayable(context);
		const positions: number[] = [];

		playable.at(2);
		playable.loop();

		advance(context, 12500);

		playable.at(1, (time): void => {
			positions.push(time);
		});

		expect(context.scheduler.size).toBe(1);
		expect(positions).toEqual([]);

		advance(context, 499);

		expect(positions).toEqual([]);

		advance(context, 1);

		expect(positions).toEqual([1]);
	});

	it("reschedules playback when an earlier action is registered", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const playable: Playable = createPlayable(context);
		const positions: number[] = [];

		playable.at(8, (time): void => {
			positions.push(time);
		});

		playable.at(10);
		playable.play();

		advance(context, 1000);

		playable.at(3, (time): void => {
			positions.push(time);
		});

		advance(context, 2000);

		expect(positions).toEqual([3]);

		advance(context, 5000);

		expect(positions).toEqual([3, 8]);
	});

	it("reschedules playback when the next action is removed", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const playable: Playable = createPlayable(context);
		const positions: number[] = [];

		playable.at(2, (time): void => {
			positions.push(time);
		});

		playable.at(5, (time): void => {
			positions.push(time);
		});

		playable.at(10);
		playable.play();

		playable.clearAt(2);

		advance(context, 2000);

		expect(positions).toEqual([]);

		advance(context, 3000);

		expect(positions).toEqual([5]);
	});

	it("reschedules playback after seeking", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const playable: Playable = createPlayable(context);
		const positions: number[] = [];

		playable.at(7, (time): void => {
			positions.push(time);
		});

		playable.at(10);
		playable.play();

		playable.seek(5);

		advance(context, 1999);

		expect(positions).toEqual([]);

		advance(context, 1);

		expect(positions).toEqual([7]);
	});

	it("schedules a pending initial position after a reentrant restart", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const playable: Playable = createPlayable(context);
		const positions: number[] = [];

		playable.at(0, (time): void => {
			positions.push(time);
		});

		playable.at(2, (): void => {
			playable.finish();
			playable.play();
		});

		playable.at(5);
		playable.play();

		advance(context, 2000);

		expect(playable.state).toBe(PlaybackState.Playing);
		expect(playable.currentTime).toBe(0);
		expect(positions).toEqual([0]);
		expect(context.coordinator.size).toBe(1);

		advance(context, 1);

		expect(positions).toEqual([0, 0]);
		expect(playable.state).toBe(PlaybackState.Playing);
		expect(context.coordinator.size).toBe(1);
	});

	it("does not execute actions registered behind the current playback position", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const playable: Playable = createPlayable(context);
		const positions: number[] = [];

		playable.at(2, (time): void => {
			positions.push(time);
		});

		playable.at(8, (time): void => {
			positions.push(time);
		});

		playable.at(10);
		playable.loop();

		context.environment.advanceTime(6000);

		playable.at(3, (time): void => {
			positions.push(time);
		});

		playable.at(6, (time): void => {
			positions.push(time);
		});

		playable.at(7, (time): void => {
			positions.push(time);
		});

		advance(context, 1000);

		expect(positions).toEqual([2, 7]);

		advance(context, 9000);

		expect(positions).toEqual([2, 7, 8, 2, 3, 6]);
	});

	it("excludes new actions from previously crossed iterations", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const playable: Playable = createPlayable(context);
		const positions: number[] = [];

		playable.at(2, (time): void => {
			positions.push(time);
		});

		playable.at(10);
		playable.loop();

		context.environment.advanceTime(25000);

		playable.at(3, (time): void => {
			positions.push(time);
		});

		playable.at(7, (time): void => {
			positions.push(time);
		});

		advance(context, 2000);

		expect(positions).toEqual([2, 2, 2, 7]);

		advance(context, 6000);

		expect(positions).toEqual([2, 2, 2, 7, 2, 3]);
	});

	it("respects registration positions during reverse playback", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const playable: Playable = createPlayable(context);
		const positions: number[] = [];

		playable.at(8, (time): void => {
			positions.push(time);
		});

		playable.at(10);
		playable.loop({ mode: "reverse" });

		context.environment.advanceTime(4000);

		playable.at(7, (time): void => {
			positions.push(time);
		});

		playable.at(5, (time): void => {
			positions.push(time);
		});

		advance(context, 1000);

		expect(positions).toEqual([8, 5]);

		advance(context, 8000);

		expect(positions).toEqual([8, 5, 8, 7]);
	});

	it("preserves registration eligibility across pause and resume", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const playable: Playable = createPlayable(context);
		const positions: number[] = [];

		playable.at(8, (time): void => {
			positions.push(time);
		});

		playable.at(10);
		playable.play();

		context.environment.advanceTime(5000);

		playable.pause();

		playable.at(4, (time): void => {
			positions.push(time);
		});

		playable.at(6, (time): void => {
			positions.push(time);
		});

		playable.play();

		expect(positions).toEqual([]);

		advance(context, 1000);

		expect(positions).toEqual([6]);

		advance(context, 2000);

		expect(positions).toEqual([6, 8]);
	});

	it("restores action eligibility after seeking to an earlier position", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const playable: Playable = createPlayable(context);
		const positions: number[] = [];

		playable.at(8);
		playable.at(10);
		playable.play();

		context.environment.advanceTime(5000);

		playable.at(3, (time): void => {
			positions.push(time);
		});

		playable.seek(1);

		advance(context, 2000);

		expect(positions).toEqual([3]);
	});

	it("allows explicit visits to newly registered actions", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const playable: Playable = createPlayable(context);
		const positions: number[] = [];

		playable.at(10);
		playable.play();

		context.environment.advanceTime(5000);

		playable.at(3, (time): void => {
			positions.push(time);
		});

		expect(positions).toEqual([]);

		playable.seek(3);

		expect(positions).toEqual([3]);
	});

	it("executes actions across root playables in chronological order", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const first: Playable = createPlayable(context);
		const second: Playable = createPlayable(context);
		const order: string[] = [];

		first.at(2, (): void => {
			order.push("first:2");
		});

		first.at(4, (): void => {
			order.push("first:4");
		});

		second.at(3, (): void => {
			order.push("second:3");
		});

		first.at(10);
		second.at(10);

		first.play();
		second.play();

		advance(context, 5000);

		expect(order).toEqual(["first:2", "second:3", "first:4"]);
		expect(first.currentTime).toBe(5);
		expect(second.currentTime).toBe(5);
		expect(context.scheduler.size).toBe(1);
	});

	it("preserves FIFO ordering across unrelated playables with matching deadlines", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const first: Playable = createPlayable(context);
		const second: Playable = createPlayable(context);
		const order: string[] = [];

		first.at(2, (): void => {
			order.push("first");
		});

		second.at(2, (): void => {
			order.push("second");
		});

		first.play();
		second.play();

		advance(context, 3000);

		expect(order).toEqual(["first", "second"]);
		expect(first.state).toBe(PlaybackState.Finished);
		expect(second.state).toBe(PlaybackState.Finished);
	});

	it("evaluates dependent children before parent completion", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);
		const order: string[] = [];

		parent.addChild(child);

		parent.at(5);

		parent.on("finish", (): void => {
			order.push("parent:finish");
		});

		child.at(1, (): void => {
			order.push("child:1");
		});

		child.at(5, (): void => {
			order.push("child:5");
		});

		child.at(8, (): void => {
			order.push("child:8");
		});

		child.at(10);

		parent.play();
		child.play();

		advance(context, 9000);

		expect(order).toEqual(["child:1", "child:5", "parent:finish"]);
		expect(parent.state).toBe(PlaybackState.Finished);
		expect(child.state).toBe(PlaybackState.Paused);
		expect(child.currentTime).toBe(5);
		expect(context.coordinator.size).toBe(0);
	});

	it("evaluates simultaneous descendant actions before ancestor actions", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);
		const grandchild: Playable = createPlayable(context);
		const sibling: Playable = createPlayable(context);
		const order: string[] = [];

		parent.addChild(child);
		child.addChild(grandchild);
		parent.addChild(sibling);

		parent.at(2, (): void => {
			order.push("parent");
		});

		grandchild.at(2, (): void => {
			order.push("grandchild");
		});

		sibling.at(2, (): void => {
			order.push("sibling");
		});

		parent.at(10);
		child.at(10);
		grandchild.at(10);
		sibling.at(10);

		parent.play();
		child.play();
		grandchild.play();
		sibling.play();

		advance(context, 3000);

		expect(order).toEqual(["grandchild", "sibling", "parent"]);
	});

	it("pauses dependent playback at the exact parent action timestamp", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);

		parent.addChild(child);

		parent.at(5, (): void => {
			parent.pause();
		});

		parent.at(10);
		child.at(10);

		parent.play();
		child.play();

		advance(context, 8000);

		expect(parent.state).toBe(PlaybackState.Paused);
		expect(child.state).toBe(PlaybackState.Paused);
		expect(parent.currentTime).toBe(5);
		expect(child.currentTime).toBe(5);
		expect(context.scheduler.size).toBe(0);
	});

	it("does not duplicate descendants ordered before their ancestors", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const parent: Playable = createPlayable(context);
		const child: Playable = createPlayable(context);
		const order: string[] = [];

		parent.addChild(child);

		parent.at(2, (): void => {
			order.push("parent");
		});

		child.at(2, (): void => {
			order.push("child");
		});

		parent.at(5);
		child.at(5);

		child.play({ independent: true });
		parent.play();

		advance(context, 2000);

		expect(order).toEqual(["child", "parent"]);
		expect(context.coordinator.size).toBe(2);
	});

	it("preserves processed playables across matching deadline groups", (): void => {
		const context: PlaybackSchedulingContext = createContext();
		const first: Playable = createPlayable(context);
		const second: Playable = createPlayable(context);
		const order: string[] = [];

		context.coordinator.schedule(first, 1000, (deadline): void => {
			order.push("first");

			context.coordinator.schedule(second, deadline, (): void => {
				order.push("second");

				context.coordinator.schedule(first, deadline, (): void => {
					order.push("deferred");
				});
			});
		});

		advance(context, 1000);

		expect(order).toEqual(["first", "second"]);
		expect(context.coordinator.size).toBe(1);

		advance(context, 1);

		expect(order).toEqual(["first", "second", "deferred"]);
		expect(context.coordinator.size).toBe(0);
	});
});
