import { describe, expect, it } from "vitest";

import { Playable } from "@/core/Playable";
import { Scheduler } from "@/core/Scheduler";

import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

describe("Temporal sampling", (): void => {
	it("uses the scheduler temporal source by default", (): void => {
		const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
		const scheduler: Scheduler = new Scheduler({
			environment,
			timeSource: environment.timeSource
		});
		const playable: Playable = new Playable({ scheduler });

		playable.at(5);
		playable.play();

		environment.advanceTime(1250);

		expect(playable.currentTime).toBe(1.25);
	});

	it("evaluates playables using the same scheduler timestamp", (): void => {
		const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
		const scheduler: Scheduler = new Scheduler({
			environment,
			timeSource: environment.timeSource
		});
		const first: Playable = new Playable({ scheduler });
		const second: Playable = new Playable({ scheduler });
		const calls: string[] = [];

		first.at(1, (): void => {
			calls.push("first");
			environment.advanceTime(1000);
		});

		second.at(1.5, (): void => {
			calls.push("second");
		});

		first.at(5);
		second.at(5);

		first.play();
		second.play();

		environment.advanceTime(1000);
		environment.runFrame();

		expect(calls).toEqual(["first"]);

		environment.runFrame();

		expect(calls).toEqual(["first", "second"]);
	});
});
