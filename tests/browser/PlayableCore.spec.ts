import { expect, test } from "@playwright/test";

import type { Playable } from "@/core/Playable";
import type { Scheduler } from "@/core/Scheduler";
import type { PlaybackState } from "@/enums/PlaybackState";

interface PlaybackEventResult {
	order: string[];
	parentPaused: boolean;
	childPaused: boolean;
	schedulerSize: number;
}

test.describe("PlayableCore", (): void => {
	test.beforeEach(async ({ page }): Promise<void> => {
		await page.goto("/tests/browser/fixtures/index.html");
		await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
	});

	test("preserves playback progression across pause and resume", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();
			const playable: Playable = new window.temporalCore.playableClass({
				scheduler
			});

			playable.at(60);

			const states: typeof PlaybackState = window.temporalCore.playbackState;

			try {
				const initiallyStopped: boolean = playable.state === states.Stopped && playable.currentTime === 0;

				playable.play();

				await window.temporalCore.waitForFrames();

				const progressed: boolean = playable.currentTime > 0;
				const playing: boolean = playable.state === states.Playing;

				playable.pause();

				const pausedTime: number = playable.currentTime;
				const paused: boolean = playable.state === states.Paused;
				const schedulerPaused: boolean = !scheduler.isRunning;

				await window.temporalCore.waitForFrames();

				const preservedPosition: boolean = playable.currentTime === pausedTime;

				playable.play();

				await window.temporalCore.waitForFrames();

				const resumed: boolean = playable.currentTime > pausedTime;

				playable.stop();

				return {
					initiallyStopped,
					progressed,
					playing,
					paused,
					schedulerPaused,
					preservedPosition,
					resumed,
					stopped: playable.state === states.Stopped,
					resetPosition: playable.currentTime === 0,
					schedulerStopped: !scheduler.isRunning
				};
			} finally {
				playable.clear();
				scheduler.clear();
			}
		});

		expect(result).toEqual({
			initiallyStopped: true,
			progressed: true,
			playing: true,
			paused: true,
			schedulerPaused: true,
			preservedPosition: true,
			resumed: true,
			stopped: true,
			resetPosition: true,
			schedulerStopped: true
		});
	});

	test("finishes naturally through native animation frames", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();
			const playable: Playable = new window.temporalCore.playableClass({
				scheduler
			});

			playable.at("100ms");

			const states: typeof PlaybackState = window.temporalCore.playbackState;

			let finishCount: number = 0;

			try {
				await new Promise<void>((resolve): void => {
					playable.on("finish", (): void => {
						finishCount++;
						resolve();
					});

					playable.play();
				});

				await window.temporalCore.waitForFrames();

				return {
					finished: playable.state === states.Finished,
					finalPosition: playable.currentTime === playable.duration,
					finishedOnce: finishCount === 1,
					schedulerStopped: !scheduler.isRunning,
					noRegistrations: scheduler.size === 0
				};
			} finally {
				playable.clear();
				scheduler.clear();
			}
		});

		expect(result).toEqual({
			finished: true,
			finalPosition: true,
			finishedOnce: true,
			schedulerStopped: true,
			noRegistrations: true
		});
	});

	test("supports seeking while paused and playing", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();
			const playable: Playable = new window.temporalCore.playableClass({
				scheduler
			});

			playable.at(60);

			const states: typeof PlaybackState = window.temporalCore.playbackState;

			try {
				playable.seek("2s");

				const initialSeek: boolean = playable.currentTime === 2 && playable.state === states.Paused;

				playable.seekMillis(3500);

				const millisecondsSeek: boolean = playable.currentTime === 3.5;

				await window.temporalCore.waitForFrames();

				const preservedPosition: boolean = playable.currentTime === 3.5;

				playable.play();

				await window.temporalCore.waitForFrames();

				const progressed: boolean = playable.currentTime > 3.5;

				playable.seek(10);

				await window.temporalCore.waitForFrames();

				const continuedPlayback: boolean = playable.currentTime > 10 && playable.state === states.Playing;

				playable.pause();
				playable.seek(0);

				return {
					initialSeek,
					millisecondsSeek,
					preservedPosition,
					progressed,
					continuedPlayback,
					stoppedAtOrigin: playable.state === states.Stopped && playable.currentTime === 0
				};
			} finally {
				playable.clear();
				scheduler.clear();
			}
		});

		expect(result).toEqual({
			initialSeek: true,
			millisecondsSeek: true,
			preservedPosition: true,
			progressed: true,
			continuedPlayback: true,
			stoppedAtOrigin: true
		});
	});

	test("progresses backwards during reverse playback", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();
			const playable: Playable = new window.temporalCore.playableClass({
				scheduler
			});

			playable.at(60);

			const states: typeof PlaybackState = window.temporalCore.playbackState;

			try {
				playable.reverse();

				const initialPosition: number = playable.currentTime;

				await window.temporalCore.waitForFrames();

				const reversed: boolean = playable.currentTime < initialPosition;

				playable.seek(30);

				const seekPosition: number = playable.currentTime;

				await window.temporalCore.waitForFrames();

				const continuedReverse: boolean = playable.currentTime < seekPosition;

				playable.finish();

				return {
					startedNearEnd: initialPosition > 59,
					reversed,
					continuedReverse,
					finished: playable.state === states.Finished,
					finishedAtOrigin: playable.currentTime === 0,
					schedulerStopped: !scheduler.isRunning
				};
			} finally {
				playable.clear();
				scheduler.clear();
			}
		});

		expect(result).toEqual({
			startedNearEnd: true,
			reversed: true,
			continuedReverse: true,
			finished: true,
			finishedAtOrigin: true,
			schedulerStopped: true
		});
	});

	test("finishes finite ping-pong playback at the expected boundary", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();
			const playable: Playable = new window.temporalCore.playableClass({
				scheduler
			});

			playable.at("100ms");

			const states: typeof PlaybackState = window.temporalCore.playbackState;

			try {
				await new Promise<void>((resolve): void => {
					playable.once("finish", (): void => {
						resolve();
					});

					playable.loop({
						iterations: 3,
						mode: "pingPong"
					});
				});

				const oddIterationsEnd: boolean = playable.currentTime === playable.duration;
				const oddIterationsFinished: boolean = playable.state === states.Finished;

				await new Promise<void>((resolve): void => {
					playable.once("finish", (): void => {
						resolve();
					});

					playable.loop({
						iterations: 2,
						mode: "pingPong"
					});
				});

				return {
					oddIterationsEnd,
					oddIterationsFinished,
					evenIterationsEnd: playable.currentTime === 0,
					evenIterationsFinished: playable.state === states.Finished,
					schedulerStopped: !scheduler.isRunning
				};
			} finally {
				playable.clear();
				scheduler.clear();
			}
		});

		expect(result).toEqual({
			oddIterationsEnd: true,
			oddIterationsFinished: true,
			evenIterationsEnd: true,
			evenIterationsFinished: true,
			schedulerStopped: true
		});
	});

	test("preserves infinite loop playback and iteration position", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();
			const playable: Playable = new window.temporalCore.playableClass({
				scheduler
			});

			playable.at(60);

			const states: typeof PlaybackState = window.temporalCore.playbackState;

			try {
				playable.loop({
					mode: "pingPong"
				});

				const infinite: boolean = playable.playbackDuration === Infinity;

				playable.pause();
				playable.seek(75);

				const iterationPosition: boolean = playable.currentTime === 15;

				playable.loop({
					mode: "pingPong"
				});

				await window.temporalCore.waitForFrames();

				const reversed: boolean = playable.currentTime < 15;
				const stillPlaying: boolean = playable.state === states.Playing;

				playable.finish();

				return {
					infinite,
					iterationPosition,
					reversed,
					stillPlaying,
					finished: playable.state === states.Finished,
					finishedAtBoundary: playable.currentTime === 0,
					schedulerStopped: !scheduler.isRunning
				};
			} finally {
				playable.clear();
				scheduler.clear();
			}
		});

		expect(result).toEqual({
			infinite: true,
			iterationPosition: true,
			reversed: true,
			stillPlaying: true,
			finished: true,
			finishedAtBoundary: true,
			schedulerStopped: true
		});
	});

	test("coordinates dependent and independent hierarchical playback", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();

			const parent: Playable = new window.temporalCore.playableClass({ scheduler });
			const dependent: Playable = new window.temporalCore.playableClass({ scheduler });
			const independent: Playable = new window.temporalCore.playableClass({ scheduler });
			const descendant: Playable = new window.temporalCore.playableClass({ scheduler });

			parent.at(60);
			dependent.at(60);
			independent.at(60);
			descendant.at(60);

			const states: typeof PlaybackState = window.temporalCore.playbackState;

			try {
				parent.addChild(dependent);
				parent.addChild(independent);
				independent.addChild(descendant);

				parent.play();

				dependent.loop();
				independent.loop({ independent: true });
				descendant.loop();

				await window.temporalCore.waitForFrames();

				parent.pause();

				const dependentTime: number = dependent.currentTime;
				const independentTime: number = independent.currentTime;
				const descendantTime: number = descendant.currentTime;

				await window.temporalCore.waitForFrames();

				const dependentPaused: boolean =
					dependent.state === states.Paused && dependent.currentTime === dependentTime;

				const independentProgressed: boolean =
					independent.state === states.Playing && independent.currentTime > independentTime;

				const descendantProgressed: boolean =
					descendant.state === states.Playing && descendant.currentTime > descendantTime;

				parent.pause({ all: true });

				const forcedPause: boolean = independent.state === states.Paused && descendant.state === states.Paused;

				const forcedPosition: number = independent.currentTime;

				await window.temporalCore.waitForFrames();

				const forcedPositionPreserved: boolean = independent.currentTime === forcedPosition;
				const schedulerPaused: boolean = !scheduler.isRunning;

				parent.play();

				await window.temporalCore.waitForFrames();

				const resumed: boolean =
					parent.state === states.Playing &&
					dependent.state === states.Playing &&
					independent.state === states.Playing &&
					descendant.state === states.Playing &&
					independent.currentTime > forcedPosition;

				parent.stop();

				const ordinaryStop: boolean =
					parent.state === states.Stopped &&
					dependent.state === states.Stopped &&
					independent.state === states.Playing &&
					descendant.state === states.Playing;

				parent.stop({ all: true });

				return {
					dependentPaused,
					independentProgressed,
					descendantProgressed,
					forcedPause,
					forcedPositionPreserved,
					schedulerPaused,
					resumed,
					ordinaryStop,
					forcedStop: independent.state === states.Stopped && descendant.state === states.Stopped,
					schedulerStopped: !scheduler.isRunning
				};
			} finally {
				parent.clear();
				scheduler.clear();
			}
		});

		expect(result).toEqual({
			dependentPaused: true,
			independentProgressed: true,
			descendantProgressed: true,
			forcedPause: true,
			forcedPositionPreserved: true,
			schedulerPaused: true,
			resumed: true,
			ordinaryStop: true,
			forcedStop: true,
			schedulerStopped: true
		});
	});

	test("preserves notification order during reentrant hierarchical playback", async ({ page }): Promise<void> => {
		const result: PlaybackEventResult = await page.evaluate((): PlaybackEventResult => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();
			const parent: Playable = new window.temporalCore.playableClass({ scheduler });
			const child: Playable = new window.temporalCore.playableClass({ scheduler });

			parent.at(60);
			child.at(60);

			const states: typeof PlaybackState = window.temporalCore.playbackState;
			const order: string[] = [];

			try {
				parent.addChild(child);

				child.play();

				parent.on("play", (): void => {
					order.push("parent:play");
					parent.pause();
				});

				child.on("play", (): void => {
					order.push("child:play");
				});

				parent.on("pause", (): void => {
					order.push("parent:pause");
				});

				child.on("pause", (): void => {
					order.push("child:pause");
				});

				parent.play();

				return {
					order,
					parentPaused: parent.state === states.Paused,
					childPaused: child.state === states.Paused,
					schedulerSize: scheduler.size
				};
			} finally {
				parent.clear();
				scheduler.clear();
			}
		});

		expect(result.order).toEqual(["parent:play", "child:play", "parent:pause", "child:pause"]);

		expect(result.parentPaused).toBe(true);
		expect(result.childPaused).toBe(true);
		expect(result.schedulerSize).toBe(0);
	});

	test("clears a hierarchy without affecting unrelated root playables", async ({ page }): Promise<void> => {
		const result: Record<string, boolean> = await page.evaluate(async (): Promise<Record<string, boolean>> => {
			const scheduler: Scheduler = new window.temporalCore.schedulerClass();

			const parent: Playable = new window.temporalCore.playableClass({ scheduler });
			const child: Playable = new window.temporalCore.playableClass({ scheduler });
			const unrelated: Playable = new window.temporalCore.playableClass({ scheduler });

			parent.at(60);
			child.at(60);
			unrelated.at(60);

			const states: typeof PlaybackState = window.temporalCore.playbackState;

			let playCount: number = 0;

			try {
				parent.addChild(child);

				parent.on("play", (): void => {
					playCount++;
				});

				parent.play();
				child.loop({ independent: true });
				unrelated.loop();

				await window.temporalCore.waitForFrames();

				parent.clear();

				const unrelatedTime: number = unrelated.currentTime;

				const hierarchyCleared: boolean =
					parent.children.length === 0 &&
					child.parent === null &&
					parent.state === states.Stopped &&
					child.state === states.Stopped;

				const registrationsReleased: boolean = scheduler.size === 0;

				await window.temporalCore.waitForFrames();

				const unrelatedProgressed: boolean =
					unrelated.state === states.Playing && unrelated.currentTime > unrelatedTime;

				parent.at(60);

				parent.play();

				const reusable: boolean = parent.state === states.Playing;
				const listenersCleared: boolean = playCount === 1;

				parent.stop();
				unrelated.stop();

				return {
					hierarchyCleared,
					registrationsReleased,
					unrelatedProgressed,
					reusable,
					listenersCleared,
					schedulerStopped: !scheduler.isRunning,
					noRegistrations: scheduler.size === 0
				};
			} finally {
				parent.clear();
				unrelated.clear();
				scheduler.clear();
			}
		});

		expect(result).toEqual({
			hierarchyCleared: true,
			registrationsReleased: true,
			unrelatedProgressed: true,
			reusable: true,
			listenersCleared: true,
			schedulerStopped: true,
			noRegistrations: true
		});
	});
});
