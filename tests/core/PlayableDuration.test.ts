import { describe, expect, it } from "vitest";

import { Playable } from "@/core/Playable";
import { Scheduler } from "@/core/Scheduler";
import type { TimelinePoint } from "@/core/TimelinePoint";

import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

describe("Playable hierarchical duration", (): void => {
	it("includes the remaining playback duration of scheduled children", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.at(5);

		parent.at(2).play(child);

		expect(parent.duration).toBe(7);
		expect(parent.playbackDuration).toBe(7);
	});

	it("does not include children without scheduled playback instructions", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.at(10);
		parent.at(2);

		expect(parent.duration).toBe(2);
	});

	it("truncates the duration at scheduled pause operations", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.at(5);

		parent.at(2).play(child);
		parent.at(4).pause(child);

		expect(parent.duration).toBe(4);
	});

	it("includes the remaining playback duration after resuming a child", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.at(5);

		parent.at(2).play(child);
		parent.at(4).pause(child);
		parent.at(6).play(child);

		expect(parent.duration).toBe(9);
	});

	it("includes finite child loop iterations", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.at(5);

		parent.at(2).loop(child, { iterations: 3 });

		expect(parent.duration).toBe(17);
	});

	it("does not extend the parent duration for infinite dependent loops", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.at(5);

		parent.at(2).loop(child);
		parent.at(10);

		expect(parent.duration).toBe(10);
	});

	it("does not extend the parent duration for independent playback", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.at(5);

		parent.at(2).play(child, { independent: true });

		expect(parent.duration).toBe(2);
	});

	it("uses the greatest contribution among scheduled children", (): void => {
		const parent: Playable = new Playable();
		const firstChild: Playable = new Playable();
		const secondChild: Playable = new Playable();

		parent.addChild(firstChild);
		parent.addChild(secondChild);

		firstChild.at(10);
		secondChild.at(4);

		parent.at(2).play(firstChild);
		parent.at(3).play(secondChild);

		expect(parent.duration).toBe(12);

		parent.at(5).pause(firstChild);

		expect(parent.duration).toBe(7);
	});

	it("preserves explicit timeline markers beyond child playback", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.at(5);

		parent.at(2).play(child);
		parent.at(20);

		expect(parent.duration).toBe(20);
	});

	it("updates the parent duration when a child duration increases", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.at(5);
		parent.at(2).play(child);

		child.at(10);

		expect(parent.duration).toBe(12);
	});

	it("updates the parent duration when a child duration decreases", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.at(5);
		child.at(10);
		parent.at(2).play(child);

		child.clearAt(10);

		expect(parent.duration).toBe(7);
	});

	it("propagates duration changes through multiple ancestors", (): void => {
		const root: Playable = new Playable();
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		root.addChild(parent);
		parent.addChild(child);

		child.at(5);
		parent.at(2).play(child);
		root.at(3).play(parent);

		expect(root.duration).toBe(10);

		child.at(10);

		expect(parent.duration).toBe(12);
		expect(root.duration).toBe(15);
	});

	it("updates ancestor durations before dispatching duration change notifications", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();
		const durations: number[] = [];

		parent.addChild(child);
		parent.at(2).play(child);

		child.on("durationChange", (): void => {
			durations.push(parent.duration);
		});

		child.at(5);

		expect(durations).toEqual([7]);
	});

	it("does not notify ancestors when their effective duration is unchanged", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();
		const durations: number[] = [];

		parent.addChild(child);
		child.at(5);
		parent.at(2).play(child);
		parent.at(4).pause(child);

		parent.on("durationChange", (duration): void => {
			durations.push(duration);
		});

		child.at(10);

		expect(parent.duration).toBe(4);
		expect(durations).toEqual([]);
	});

	it("extends the duration when a scheduled pause is removed", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.at(5);

		parent.at(2).play(child);
		parent.at(4).pause(child);

		parent.clearAt(4);

		expect(parent.duration).toBe(7);
	});

	it("removes the contribution when all child instructions are removed", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.at(5);

		parent.at(2).play(child).pause(child);

		parent.clearAt(2);

		expect(parent.duration).toBe(0);
	});

	it("preserves other tracks when removing a child", (): void => {
		const parent: Playable = new Playable();
		const firstChild: Playable = new Playable();
		const secondChild: Playable = new Playable();

		parent.addChild(firstChild);
		parent.addChild(secondChild);

		firstChild.at(10);
		secondChild.at(5);

		parent.at(2).play(firstChild);
		parent.at(2).play(secondChild);

		parent.removeChild(firstChild);

		expect(parent.duration).toBe(7);
		expect(firstChild.duration).toBe(10);
	});

	it("updates the parent duration when clearing a scheduled child", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.at(5);
		parent.at(2).play(child);

		child.clear();

		expect(child.parent).toBe(parent);
		expect(child.duration).toBe(0);
		expect(parent.duration).toBe(2);
	});

	it("recalculates child contributions after clearing and reusing a parent", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.at(5);
		parent.at(2).play(child);

		parent.clear({ cascade: false });

		expect(parent.duration).toBe(0);

		parent.addChild(child);
		parent.at(3).play(child);

		expect(parent.duration).toBe(8);
	});

	it("updates the playback duration of a looping parent", (): void => {
		const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
		const scheduler: Scheduler = new Scheduler({
			environment,
			timeSource: environment.timeSource
		});
		const parent: Playable = new Playable({
			scheduler,
			timeSource: environment.timeSource
		});
		const child: Playable = new Playable({
			scheduler,
			timeSource: environment.timeSource
		});

		parent.addChild(child);
		child.at(5);
		parent.at(2).play(child);
		parent.loop({ iterations: 3 });

		child.at(10);

		expect(parent.duration).toBe(12);
		expect(parent.playbackDuration).toBe(36);
	});

	it("rejects child instructions producing an overflowing parent duration", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.atMillis(Number.MAX_VALUE);

		const point: TimelinePoint = parent.atMillis(Number.MAX_VALUE);

		expect(() => point.play(child)).toThrow(RangeError);
		expect(parent.duration).toBe(Number.MAX_VALUE / 1000);

		parent.removeChild(child);

		expect(parent.duration).toBe(Number.MAX_VALUE / 1000);
	});

	it("preserves existing durations when a child modification would overflow an ancestor", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.at(1);
		parent.atMillis(Number.MAX_VALUE).play(child);

		expect(() => child.atMillis(Number.MAX_VALUE)).toThrow(RangeError);
		expect(child.duration).toBe(1);
		expect(parent.duration).toBe(Number.MAX_VALUE / 1000);
	});

	it("rejects removal of a pause when the resulting duration would overflow", (): void => {
		const parent: Playable = new Playable();
		const child: Playable = new Playable();

		parent.addChild(child);
		child.atMillis(Number.MAX_VALUE);

		parent.atMillis(Number.MAX_VALUE).pause(child);
		parent.atMillis(Number.MAX_VALUE / 2).play(child);

		expect(() => parent.clearAtMillis(Number.MAX_VALUE)).toThrow(RangeError);
		expect(parent.duration).toBe(Number.MAX_VALUE / 1000);
	});

	it("preserves the parent duration when removing an unscheduled child", (): void => {
		const parent: Playable = new Playable();
		const scheduledChild: Playable = new Playable();
		const unscheduledChild: Playable = new Playable();
		const durations: number[] = [];

		parent.addChild(scheduledChild);
		parent.addChild(unscheduledChild);

		scheduledChild.at(5);
		unscheduledChild.at(20);
		parent.at(2).play(scheduledChild);

		parent.on("durationChange", (duration): void => {
			durations.push(duration);
		});

		parent.removeChild(unscheduledChild);

		expect(parent.duration).toBe(7);
		expect(unscheduledChild.parent).toBeNull();
		expect(unscheduledChild.duration).toBe(20);
		expect(durations).toEqual([]);
	});
});
