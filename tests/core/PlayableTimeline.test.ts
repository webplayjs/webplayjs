import { describe, expect, it } from "vitest";

import { Playable } from "@/core/Playable";
import { Scheduler } from "@/core/Scheduler";
import { Timeline } from "@/core/Timeline";
import type { TimelinePoint } from "@/core/TimelinePoint";
import { PlaybackState } from "@/enums/PlaybackState";
import { TimelineActionType } from "@/enums/TimelineActionType";
import { TimelineChildOperation } from "@/enums/TimelineChildOperation";
import type { PlayOptions } from "@/interfaces/PlayOptions";
import type { TimelineChildEntry } from "@/interfaces/TimelineChildEntry";
import type { TimelineEntry } from "@/interfaces/TimelineEntry";
import type { TimelineCallback } from "@/types/TimelineCallback";

import { FakeSchedulerEnvironment } from "../helpers/FakeSchedulerEnvironment";

interface TimelinePlaybackTestContext {
	playable: Playable;
	scheduler: Scheduler;
	environment: FakeSchedulerEnvironment;
}

const createPlaybackContext = (): TimelinePlaybackTestContext => {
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
		playable,
		scheduler,
		environment
	};
};

const advance = (environment: FakeSchedulerEnvironment, milliseconds: number): void => {
	environment.advanceTime(milliseconds);
	environment.runFrame();
	environment.flushMicrotasks();
};

const getTimeline = (playable: Playable): Timeline => {
	const timeline: unknown = Reflect.get(playable, "timeline");

	if (!(timeline instanceof Timeline)) {
		throw new TypeError("Playable timeline is not available.");
	}

	return timeline;
};

const callbackA: TimelineCallback = (): void => {};
const callbackB: TimelineCallback = (): void => {};

describe("Playable timeline", (): void => {
	describe("at", (): void => {
		it("registers a temporal marker using seconds", (): void => {
			const playable: Playable = new Playable();

			playable.at(2);

			expect(getTimeline(playable).getEntriesAt(2000)).toMatchObject([
				{
					time: 2000,
					action: { type: TimelineActionType.Marker }
				}
			]);
		});

		it("supports textual temporal positions", (): void => {
			const playable: Playable = new Playable();

			playable.at("1m 30s");

			expect(getTimeline(playable).duration).toBe(90000);
		});

		it("registers a callback without retaining a marker", (): void => {
			const playable: Playable = new Playable();

			playable.at(5, callbackA);

			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
				{
					action: {
						type: TimelineActionType.Trigger,
						callback: callbackA,
						once: false
					}
				}
			]);
		});

		it("rejects negative temporal positions", (): void => {
			const playable: Playable = new Playable();

			expect(() => playable.at(-1)).toThrow(RangeError);
			expect(getTimeline(playable).size).toBe(0);
		});

		it("rejects invalid textual temporal positions", (): void => {
			const playable: Playable = new Playable();

			expect(() => playable.at("invalid")).toThrow(RangeError);
		});

		it("rejects invalid callbacks without registering a marker", (): void => {
			const playable: Playable = new Playable();

			expect(() => playable.at(5, null as unknown as TimelineCallback)).toThrow(TypeError);
			expect(getTimeline(playable).size).toBe(0);
		});
	});

	describe("atMillis", (): void => {
		it("registers a temporal position in milliseconds", (): void => {
			const playable: Playable = new Playable();

			playable.atMillis(1500.5);

			expect(getTimeline(playable).duration).toBe(1500.5);
		});

		it("registers callbacks at millisecond positions", (): void => {
			const playable: Playable = new Playable();

			playable.atMillis(1500, callbackA);

			expect(getTimeline(playable).getEntriesAt(1500)).toMatchObject([
				{
					action: {
						type: TimelineActionType.Trigger,
						callback: callbackA,
						once: false
					}
				}
			]);
		});

		it("rejects non-finite temporal positions", (): void => {
			const playable: Playable = new Playable();

			expect(() => playable.atMillis(Infinity)).toThrow(RangeError);
		});
	});

	describe("TimelinePoint", (): void => {
		describe("call", (): void => {
			it("replaces its marker with a persistent trigger", (): void => {
				const playable: Playable = new Playable();
				const point: TimelinePoint = playable.at(5);

				const result: TimelinePoint = point.call(callbackA);

				expect(result).toBe(point);
				expect(getTimeline(playable).size).toBe(1);
				expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
					{
						action: {
							type: TimelineActionType.Trigger,
							callback: callbackA,
							once: false
						}
					}
				]);
			});

			it("supports multiple actions at the same temporal point", (): void => {
				const playable: Playable = new Playable();

				playable.at(5).call(callbackA).call(callbackB);

				expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
					{ action: { callback: callbackA } },
					{ action: { callback: callbackB } }
				]);
			});

			it("preserves markers created by other temporal references", (): void => {
				const playable: Playable = new Playable();

				playable.at(5);
				playable.at(5).call(callbackA);

				expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
					{ action: { type: TimelineActionType.Marker } },
					{ action: { type: TimelineActionType.Trigger } }
				]);
			});

			it("preserves action registration order independently of reference creation", (): void => {
				const playable: Playable = new Playable();
				const first: TimelinePoint = playable.at(5);
				const second: TimelinePoint = playable.at(5);

				second.call(callbackB);
				first.call(callbackA);

				expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
					{ action: { callback: callbackB } },
					{ action: { callback: callbackA } }
				]);
			});

			it("rejects invalid callbacks without removing the marker", (): void => {
				const playable: Playable = new Playable();
				const point: TimelinePoint = playable.at(5);

				expect(() => point.call(null as unknown as TimelineCallback)).toThrow(TypeError);
				expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
					{ action: { type: TimelineActionType.Marker } }
				]);
			});
		});

		describe("once", (): void => {
			it("registers a one-shot trigger", (): void => {
				const playable: Playable = new Playable();
				const point: TimelinePoint = playable.at(5);

				const result: TimelinePoint = point.once(callbackA);

				expect(result).toBe(point);
				expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
					{
						action: {
							type: TimelineActionType.Trigger,
							callback: callbackA,
							once: true
						}
					}
				]);
			});

			it("supports persistent and one-shot triggers at the same position", (): void => {
				const playable: Playable = new Playable();

				playable.at(5).call(callbackA).once(callbackB);

				expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
					{ action: { callback: callbackA, once: false } },
					{ action: { callback: callbackB, once: true } }
				]);
			});
		});

		describe("at", (): void => {
			it("creates independent absolute temporal references", (): void => {
				const playable: Playable = new Playable();
				const first: TimelinePoint = playable.at(5);
				const second: TimelinePoint = first.at(10);

				first.call(callbackA);
				second.call(callbackB);

				expect(second).not.toBe(first);
				expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([{ action: { callback: callbackA } }]);
				expect(getTimeline(playable).getEntriesAt(10000)).toMatchObject([{ action: { callback: callbackB } }]);
			});

			it("supports chained callback registration", (): void => {
				const playable: Playable = new Playable();

				playable.at(2, callbackA).at(5, callbackB);

				const entries: readonly TimelineEntry[] = getTimeline(playable).getEntriesBetween(0, 5000);

				expect(entries).toMatchObject([
					{ time: 2000, action: { callback: callbackA } },
					{ time: 5000, action: { callback: callbackB } }
				]);
			});
		});

		describe("atMillis", (): void => {
			it("supports absolute millisecond references", (): void => {
				const playable: Playable = new Playable();

				playable.at(5).atMillis(1500, callbackA);

				expect(getTimeline(playable).getEntriesAt(1500)).toMatchObject([{ action: { callback: callbackA } }]);
			});
		});
	});

	describe("clearAt", (): void => {
		it("removes all actions at a temporal position", (): void => {
			const playable: Playable = new Playable();

			playable.at(5);
			playable.at(5, callbackA);
			playable.at(10, callbackB);

			playable.clearAt(5);

			expect(getTimeline(playable).getEntriesAt(5000)).toEqual([]);
			expect(getTimeline(playable).size).toBe(1);
		});

		it("removes only markers when requested", (): void => {
			const playable: Playable = new Playable();

			playable.at(5);
			playable.at(5, callbackA);

			playable.clearAt(5, { markersOnly: true });

			expect(getTimeline(playable).getEntriesAt(5000)).toMatchObject([
				{ action: { type: TimelineActionType.Trigger } }
			]);
		});
	});

	describe("clearAtMillis", (): void => {
		it("removes actions at millisecond positions", (): void => {
			const playable: Playable = new Playable();

			playable.atMillis(1500, callbackA);

			playable.clearAtMillis(1500);

			expect(getTimeline(playable).size).toBe(0);
		});

		it("supports removing only markers at millisecond positions", (): void => {
			const playable: Playable = new Playable();

			playable.atMillis(1500);
			playable.atMillis(1500, callbackA);

			playable.clearAtMillis(1500, { markersOnly: true });

			expect(getTimeline(playable).size).toBe(1);
			expect(getTimeline(playable).getEntriesAt(1500)).toMatchObject([{ action: { callback: callbackA } }]);
		});

		it("preserves subsequent markers when reusing a cleared temporal reference", (): void => {
			const playable: Playable = new Playable();
			const point: TimelinePoint = playable.atMillis(1500);

			playable.clearAtMillis(1500);
			playable.atMillis(1500);
			point.call(callbackA);

			expect(getTimeline(playable).getEntriesAt(1500)).toMatchObject([
				{ action: { type: TimelineActionType.Marker } },
				{ action: { type: TimelineActionType.Trigger, callback: callbackA } }
			]);
		});
	});

	describe("clear", (): void => {
		it("clears the timeline", (): void => {
			const playable: Playable = new Playable();

			playable.at(5, callbackA);
			playable.at(10);

			playable.clear();

			expect(getTimeline(playable).size).toBe(0);
		});

		it("recursively clears child timelines by default", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);
			parent.at(5);
			child.at(10, callbackA);

			parent.clear();

			expect(getTimeline(parent).size).toBe(0);
			expect(getTimeline(child).size).toBe(0);
		});

		it("preserves child timelines when cascade is disabled", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);
			parent.at(5);
			child.at(10, callbackA);

			parent.clear({ cascade: false });

			expect(getTimeline(parent).size).toBe(0);
			expect(getTimeline(child).size).toBe(1);
		});
	});

	describe("duration", (): void => {
		it("derives the duration from the greatest registered temporal position", (): void => {
			const playable: Playable = new Playable();

			playable.at(10);
			playable.at(2);
			playable.atMillis(12500);

			expect(playable.duration).toBe(12.5);
			expect(playable.playbackDuration).toBe(12.5);
		});

		it("includes callback positions in the calculated duration", (): void => {
			const playable: Playable = new Playable();

			playable.at(5, callbackA);
			playable.at(10).once(callbackB);

			expect(playable.duration).toBe(10);
		});

		it("updates the duration after clearing the greatest temporal position", (): void => {
			const playable: Playable = new Playable();

			playable.at(5);
			playable.at(10, callbackA);

			playable.clearAt(10);

			expect(playable.duration).toBe(5);
			expect(playable.playbackDuration).toBe(5);
		});

		it("preserves the duration when clearing markers alongside triggers", (): void => {
			const playable: Playable = new Playable();

			playable.at(5);
			playable.at(5, callbackA);

			playable.clearAt(5, { markersOnly: true });

			expect(playable.duration).toBe(5);
		});

		it("emits durationChange without reporting intermediate marker replacements", (): void => {
			const playable: Playable = new Playable();
			const durations: [number, number][] = [];

			playable.on("durationChange", (duration, playbackDuration): void => {
				durations.push([duration, playbackDuration]);
			});

			playable.at(5).call(callbackA).once(callbackB);
			playable.at(2);
			playable.clearAt(5);

			expect(durations).toEqual([
				[5, 5],
				[2, 2]
			]);
		});

		it("resets the calculated duration when clearing the playable", (): void => {
			const playable: Playable = new Playable();

			playable.at(10);

			playable.clear();

			expect(playable.duration).toBe(0);
			expect(playable.playbackDuration).toBe(0);
		});

		it("returns zero duration when the last temporal position is removed", (): void => {
			const playable: Playable = new Playable();

			playable.at(10);

			playable.clearAt(10);

			expect(playable.duration).toBe(0);
			expect(playable.playbackDuration).toBe(0);
		});
	});
	describe("initial triggers", (): void => {
		it("executes triggers registered at the initial position immediately", (): void => {
			const playable: Playable = new Playable();
			const positions: number[] = [];

			playable.at(0, (time): void => {
				positions.push(time);
			});

			expect(positions).toEqual([0]);
		});

		it("executes initial triggers registered through temporal references", (): void => {
			const playable: Playable = new Playable();
			const order: string[] = [];

			playable
				.at(0)
				.call((): void => {
					order.push("first");
				})
				.once((): void => {
					order.push("second");
				});

			expect(order).toEqual(["first", "second"]);
		});

		it("does not immediately execute triggers registered at future positions", (): void => {
			const playable: Playable = new Playable();

			let count: number = 0;

			playable.at(5, (): void => {
				count++;
			});

			expect(count).toBe(0);
		});

		it("does not immediately execute initial triggers outside the initial state", (): void => {
			const playable: Playable = new Playable();

			let count: number = 0;

			playable.at(10);
			playable.seek(5);

			playable.at(0, (): void => {
				count++;
			});

			expect(count).toBe(0);
		});

		it("defers new initial triggers registered during an active trigger execution", (): void => {
			const playable: Playable = new Playable();
			const order: string[] = [];

			playable.at(0, (): void => {
				order.push("first");

				playable.at(0, (): void => {
					order.push("second");
				});
			});

			expect(order).toEqual(["first"]);
			expect(getTimeline(playable).size).toBe(2);
		});

		it("allows new initial one-shot registrations after clearing the playable", (): void => {
			const playable: Playable = new Playable();

			let count: number = 0;

			const callback: TimelineCallback = (): void => {
				count++;
			};

			playable.at(0).once(callback);
			playable.clear();
			playable.at(0).once(callback);

			expect(count).toBe(2);
		});
	});

	describe("playback traversal", (): void => {
		it("executes crossed triggers in chronological order", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();
			const positions: number[] = [];

			const callback: TimelineCallback = (time): void => {
				positions.push(time);
			};

			playable.at(3, callback);
			playable.at(1, callback);
			playable.at(2, callback);
			playable.at(5);

			playable.play();
			advance(environment, 3500);

			expect(positions).toEqual([1, 2, 3]);
			expect(playable.currentTime).toBe(3.5);
		});

		it("preserves FIFO ordering at the same temporal position", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();
			const order: string[] = [];

			playable
				.at(2)
				.call((): void => {
					order.push("first");
				})
				.once((): void => {
					order.push("second");
				})
				.call((): void => {
					order.push("third");
				});

			playable.at(5);

			playable.play();
			advance(environment, 3000);

			expect(order).toEqual(["first", "second", "third"]);
		});

		it("exposes the exact programmed position during trigger execution", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();
			const positions: number[] = [];

			playable.at(2, (): void => {
				positions.push(playable.currentTime);
			});

			playable.at(3, (): void => {
				positions.push(playable.currentTime);
			});

			playable.at(5);

			playable.play();
			advance(environment, 4000);

			expect(positions).toEqual([2, 3]);
			expect(playable.currentTime).toBe(4);
		});

		it("does not replay initial triggers when starting normal playback", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();

			let count: number = 0;

			playable.at(0, (): void => {
				count++;
			});

			playable.at(5);

			playable.play();
			advance(environment, 1000);

			expect(count).toBe(1);
		});

		it("executes terminal triggers before natural completion", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();
			const order: string[] = [];

			playable.at(5, (): void => {
				order.push("trigger");
			});

			playable.on("finish", (): void => {
				order.push("finish");
			});

			playable.play();
			advance(environment, 6000);

			expect(order).toEqual(["trigger", "finish"]);
			expect(playable.state).toBe(PlaybackState.Finished);
			expect(playable.currentTime).toBe(5);
		});

		it("executes triggers during reverse traversal", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();
			const positions: number[] = [];

			const callback: TimelineCallback = (time): void => {
				positions.push(time);
			};

			playable.at(1, callback);
			playable.at(2, callback);
			playable.at(4, callback);
			playable.at(5);

			playable.reverse();
			advance(environment, 4500);

			expect(positions).toEqual([4, 2, 1]);
			expect(playable.currentTime).toBe(0.5);
		});

		it("executes triggers across multiple loop iterations", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();

			let count: number = 0;

			playable.at(1, (): void => {
				count++;
			});

			playable.at(2);

			playable.loop({ iterations: 3 });
			advance(environment, 6000);

			expect(count).toBe(3);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("visits shared endpoints independently during ping-pong playback", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();
			const positions: number[] = [];

			const callback: TimelineCallback = (time): void => {
				positions.push(time);
			};

			playable.at(0, callback);
			playable.at(2, callback);
			playable.at(5, callback);

			playable.loop({
				iterations: 2,
				mode: "pingPong"
			});

			advance(environment, 10000);

			expect(positions).toEqual([0, 2, 5, 5, 2, 0]);
			expect(playable.state).toBe(PlaybackState.Finished);
			expect(playable.currentTime).toBe(0);
		});

		it("preserves one-shot semantics across loop iterations", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();

			let count: number = 0;

			playable.at(1).once((): void => {
				count++;
			});

			playable.at(2);

			playable.loop({ iterations: 3 });
			advance(environment, 6000);

			expect(count).toBe(1);
			expect(playable.duration).toBe(2);
		});
	});

	describe("traversal interruption", (): void => {
		it("pauses exactly at the programmed position and completes its actions", (): void => {
			const { playable, environment, scheduler }: TimelinePlaybackTestContext = createPlaybackContext();
			const order: string[] = [];

			playable
				.at(5)
				.once((): void => {
					order.push("pause");
					playable.pause();
				})
				.call((): void => {
					order.push("same position");
				});

			playable.at(6, (): void => {
				order.push("next position");
			});

			playable.at(10);

			playable.play();
			advance(environment, 7000);

			expect(order).toEqual(["pause", "same position"]);
			expect(playable.currentTime).toBe(5);
			expect(playable.state).toBe(PlaybackState.Paused);
			expect(scheduler.size).toBe(0);

			playable.play();
			advance(environment, 1000);

			expect(order).toEqual(["pause", "same position", "next position"]);
			expect(playable.currentTime).toBe(6);
		});

		it("interrupts the previous traversal when seeking from a trigger", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();
			const order: string[] = [];

			playable
				.at(2)
				.once((): void => {
					order.push("seek");
					playable.seek(7);
				})
				.call((): void => {
					order.push("obsolete");
				});

			playable.at(3, (): void => {
				order.push("obsolete");
			});

			playable.at(10);

			playable.play();
			advance(environment, 4000);

			expect(order).toEqual(["seek"]);
			expect(playable.currentTime).toBe(9);
		});

		it("interrupts traversal when stopping from a trigger", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();
			const order: string[] = [];

			playable
				.at(2)
				.call((): void => {
					order.push("stop");
					playable.stop();
				})
				.call((): void => {
					order.push("obsolete");
				});

			playable.at(5);

			playable.play();
			advance(environment, 4000);

			expect(order).toEqual(["stop"]);
			expect(playable.currentTime).toBe(0);
			expect(playable.state).toBe(PlaybackState.Stopped);
		});

		it("interrupts traversal when explicitly finishing from a trigger", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();
			const order: string[] = [];

			playable.at(2, (): void => {
				order.push("finish");
				playable.finish();
			});

			playable.at(5, (): void => {
				order.push("obsolete");
			});

			playable.play();
			advance(environment, 4000);

			expect(order).toEqual(["finish"]);
			expect(playable.currentTime).toBe(5);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("interrupts traversal when clearing from a trigger", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();
			const order: string[] = [];

			playable
				.at(2)
				.call((): void => {
					order.push("clear");
					playable.clear();
				})
				.call((): void => {
					order.push("obsolete");
				});

			playable.at(5);

			playable.play();
			advance(environment, 4000);

			expect(order).toEqual(["clear"]);
			expect(playable.currentTime).toBe(0);
			expect(playable.duration).toBe(0);
			expect(playable.state).toBe(PlaybackState.Stopped);
		});

		it("ignores actions removed during an active traversal", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();
			const order: string[] = [];

			playable.at(1, (): void => {
				order.push("first");
				playable.clearAt(2);
			});

			playable.at(2, (): void => {
				order.push("removed");
			});

			playable.at(3, (): void => {
				order.push("last");
			});

			playable.at(5);

			playable.play();
			advance(environment, 4000);

			expect(order).toEqual(["first", "last"]);
		});

		it("makes new actions available on their next logical visit", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();
			const order: string[] = [];

			playable.at(1).once((): void => {
				order.push("first");

				playable.at(1, (): void => {
					order.push("same position");
				});

				playable.at(2, (): void => {
					order.push("future");
				});
			});

			playable.at(3, (): void => {
				order.push("last");
			});

			playable.at(5);

			playable.loop({ iterations: 2 });
			advance(environment, 4000);

			expect(order).toEqual(["first", "future", "last"]);

			advance(environment, 3000);

			expect(order).toEqual(["first", "future", "last", "same position", "future"]);
		});

		it("completes the current visit when the duration changes during execution", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();
			const order: string[] = [];

			playable
				.at(2)
				.once((): void => {
					order.push("extend");
					playable.at(10);
				})
				.call((): void => {
					order.push("same position");
				});

			playable.at(3, (): void => {
				order.push("next position");
			});

			playable.at(5);

			playable.play();
			advance(environment, 4000);

			expect(order).toEqual(["extend", "same position"]);
			expect(playable.duration).toBe(10);
			expect(playable.currentTime).toBe(4);

			advance(environment, 0);

			expect(order).toEqual(["extend", "same position", "next position"]);
		});
	});

	describe("explicit timeline visits", (): void => {
		it("executes only the exact seek destination during playback", (): void => {
			const { playable }: TimelinePlaybackTestContext = createPlaybackContext();
			const positions: number[] = [];

			const callback: TimelineCallback = (time): void => {
				positions.push(time);
			};

			playable.at(1, callback);
			playable.at(2, callback);
			playable.at(3, callback);
			playable.at(5);

			playable.play();
			playable.seek(3);

			expect(positions).toEqual([3]);
			expect(playable.currentTime).toBe(3);
		});

		it("executes persistent triggers on repeated explicit seeks", (): void => {
			const { playable }: TimelinePlaybackTestContext = createPlaybackContext();

			let count: number = 0;

			playable.at(2, (): void => {
				count++;
			});

			playable.at(5);

			playable.play();

			playable.seek(2);
			playable.seek(2);

			expect(count).toBe(2);
		});

		it("preserves one-shot semantics during explicit seeks", (): void => {
			const { playable }: TimelinePlaybackTestContext = createPlaybackContext();

			let count: number = 0;

			playable.at(2).once((): void => {
				count++;
			});

			playable.at(5);

			playable.play();

			playable.seek(2);
			playable.seek(2);

			expect(count).toBe(1);
		});

		it("does not execute nonzero seek destinations while paused", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();

			let count: number = 0;

			playable.at(2, (): void => {
				count++;
			});

			playable.at(5);

			playable.play();
			playable.pause();
			playable.seek(2);

			expect(count).toBe(0);

			playable.play();
			advance(environment, 1000);

			expect(count).toBe(0);
		});

		it("executes the initial position when seeking to zero while paused", (): void => {
			const { playable }: TimelinePlaybackTestContext = createPlaybackContext();

			let count: number = 0;

			playable.at(0, (): void => {
				count++;
			});

			playable.at(5);
			playable.seek(3);

			playable.seek(0);

			expect(count).toBe(2);
			expect(playable.state).toBe(PlaybackState.Stopped);
		});

		it("executes the exact seek destination during reverse playback", (): void => {
			const { playable }: TimelinePlaybackTestContext = createPlaybackContext();
			const positions: number[] = [];

			const callback: TimelineCallback = (time): void => {
				positions.push(time);
			};

			playable.at(1, callback);
			playable.at(2, callback);
			playable.at(3, callback);
			playable.at(5);

			playable.reverse();
			playable.seek(2);

			expect(positions).toEqual([2]);
			expect(playable.currentTime).toBe(2);
		});

		it("executes the initial position on stop without duplicating it on play", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();

			let count: number = 0;

			playable.at(0, (): void => {
				count++;
			});

			playable.at(5);

			playable.play();
			advance(environment, 1000);

			playable.stop();
			playable.stop();

			expect(count).toBe(2);

			playable.play();

			expect(count).toBe(2);
		});

		it("does not execute triggers when explicitly finishing playback", (): void => {
			const { playable }: TimelinePlaybackTestContext = createPlaybackContext();

			let count: number = 0;

			playable.at(5, (): void => {
				count++;
			});

			playable.play();
			playable.finish();

			expect(count).toBe(0);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("executes the terminal position when starting reverse playback", (): void => {
			const { playable }: TimelinePlaybackTestContext = createPlaybackContext();
			const positions: number[] = [];

			playable.at(5, (time): void => {
				positions.push(time);
			});

			playable.reverse();

			expect(positions).toEqual([5]);
		});

		it("executes initial triggers again when restarting finished playback", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();

			let count: number = 0;

			playable.at(0, (): void => {
				count++;
			});

			playable.at(2);

			playable.play();
			advance(environment, 2000);

			playable.play();

			expect(count).toBe(2);
			expect(playable.currentTime).toBe(0);
		});

		it("does not duplicate zero-duration initial triggers when starting reverse playback", (): void => {
			const { playable }: TimelinePlaybackTestContext = createPlaybackContext();

			let count: number = 0;

			playable.at(0, (): void => {
				count++;
			});

			playable.reverse();

			expect(count).toBe(1);
			expect(playable.state).toBe(PlaybackState.Finished);
		});

		it("prevents recursive execution when a trigger seeks to its own position", (): void => {
			const { playable, environment }: TimelinePlaybackTestContext = createPlaybackContext();

			let count: number = 0;

			playable.at(2, (): void => {
				count++;
				playable.seek(2);
			});

			playable.at(5);

			playable.play();
			advance(environment, 3000);

			expect(count).toBe(1);
			expect(playable.currentTime).toBe(3);
		});

		it("does not execute stale destination triggers after a reentrant seek", (): void => {
			const { playable }: TimelinePlaybackTestContext = createPlaybackContext();
			const positions: number[] = [];

			const callback: TimelineCallback = (time): void => {
				positions.push(time);
			};

			playable.at(2, callback);
			playable.at(3, callback);
			playable.at(5);

			playable.once("seek", (): void => {
				playable.seek(3);
			});

			playable.play();
			playable.seek(2);

			expect(positions).toEqual([3]);
			expect(playable.currentTime).toBe(3);
		});

		it("defers initial reverse triggers until inherited playback can advance", (): void => {
			const { playable: parent, scheduler, environment }: TimelinePlaybackTestContext = createPlaybackContext();

			const child: Playable = new Playable({
				scheduler,
				timeSource: environment.timeSource
			});

			let count: number = 0;

			parent.at(10);

			child.at(5, (): void => {
				count++;
			});

			parent.addChild(child);

			child.reverse();

			expect(child.state).toBe(PlaybackState.Paused);
			expect(count).toBe(0);

			parent.play();

			expect(child.state).toBe(PlaybackState.Playing);
			expect(count).toBe(1);
		});

		it("keeps pending initial positions valid after reducing the duration", (): void => {
			const { playable: parent, scheduler, environment }: TimelinePlaybackTestContext = createPlaybackContext();

			const child: Playable = new Playable({
				scheduler,
				timeSource: environment.timeSource
			});

			const positions: number[] = [];

			parent.at(10);

			child.at(3, (time): void => {
				positions.push(time);
			});

			child.at(5);

			parent.addChild(child);
			child.reverse();

			child.clearAt(5);

			parent.play();

			expect(positions).toEqual([3]);
			expect(child.currentTime).toBe(3);
		});
	});

	it("halts initial reverse traversal when a callback pauses playback", (): void => {
		const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
		const scheduler: Scheduler = new Scheduler({
			environment,
			timeSource: environment.timeSource
		});
		const playable: Playable = new Playable({
			scheduler,
			timeSource: environment.timeSource
		});

		playable.at(5, (): void => {
			playable.pause();
		});

		playable.reverse();

		expect(playable.state).toBe(PlaybackState.Paused);
		expect(playable.currentTime).toBe(5);
		expect(scheduler.size).toBe(0);
	});

	it("invalidates initial reverse traversal when a callback seeks", (): void => {
		const environment: FakeSchedulerEnvironment = new FakeSchedulerEnvironment();
		const scheduler: Scheduler = new Scheduler({
			environment,
			timeSource: environment.timeSource
		});
		const playable: Playable = new Playable({
			scheduler,
			timeSource: environment.timeSource
		});

		playable.at(5, (): void => {
			playable.seek(2);
		});

		playable.reverse();

		expect(playable.state).toBe(PlaybackState.Playing);
		expect(playable.currentTime).toBe(2);
	});

	describe("scheduled child playback", (): void => {
		it("registers child playback instructions in FIFO order", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);

			parent
				.at(2)
				.play(child)
				.reverse(child)
				.loop(child)
				.pause(child)
				.stop(child)
				.seek(child, "1s")
				.finish(child);

			expect(
				getTimeline(parent)
					.getEntriesAt(2000)
					.map((entry) => entry.action)
			).toEqual([
				{
					type: TimelineActionType.Child,
					child,
					command: {
						operation: TimelineChildOperation.Play,
						independent: false
					}
				},
				{
					type: TimelineActionType.Child,
					child,
					command: {
						operation: TimelineChildOperation.Reverse,
						independent: false
					}
				},
				{
					type: TimelineActionType.Child,
					child,
					command: {
						operation: TimelineChildOperation.Loop,
						independent: false,
						iterations: Infinity,
						mode: "normal"
					}
				},
				{
					type: TimelineActionType.Child,
					child,
					command: {
						operation: TimelineChildOperation.Pause,
						all: false
					}
				},
				{
					type: TimelineActionType.Child,
					child,
					command: {
						operation: TimelineChildOperation.Stop,
						all: false
					}
				},
				{
					type: TimelineActionType.Child,
					child,
					command: {
						operation: TimelineChildOperation.Seek,
						time: 1000
					}
				},
				{
					type: TimelineActionType.Child,
					child,
					command: {
						operation: TimelineChildOperation.Finish
					}
				}
			]);

			expect(getTimeline(parent).size).toBe(7);
		});

		it("normalizes custom child playback options", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);

			parent
				.at(2)
				.play(child, { independent: true })
				.reverse(child, { independent: true })
				.loop(child, {
					independent: true,
					iterations: 3,
					mode: "pingPong"
				})
				.pause(child, { all: true })
				.stop(child, { all: true })
				.seekMillis(child, 1500);

			expect(
				getTimeline(parent)
					.getEntriesAt(2000)
					.map((entry) => entry.action)
			).toMatchObject([
				{
					command: {
						operation: TimelineChildOperation.Play,
						independent: true
					}
				},
				{
					command: {
						operation: TimelineChildOperation.Reverse,
						independent: true
					}
				},
				{
					command: {
						operation: TimelineChildOperation.Loop,
						independent: true,
						iterations: 3,
						mode: "pingPong"
					}
				},
				{
					command: {
						operation: TimelineChildOperation.Pause,
						all: true
					}
				},
				{
					command: {
						operation: TimelineChildOperation.Stop,
						all: true
					}
				},
				{
					command: {
						operation: TimelineChildOperation.Seek,
						time: 1500
					}
				}
			]);
		});

		it("preserves registered options independently of external mutations", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();
			const options: PlayOptions = { independent: true };

			parent.addChild(child);
			parent.at(2).play(child, options);

			options.independent = false;

			expect(getTimeline(parent).getEntriesAt(2000)).toMatchObject([
				{
					action: {
						command: {
							operation: TimelineChildOperation.Play,
							independent: true
						}
					}
				}
			]);
		});

		it("rejects playback instructions targeting unattached playables", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();
			const point: TimelinePoint = parent.at(2);

			expect(() => point.play(child)).toThrow(Error);
			expect(getTimeline(parent).getEntriesAt(2000)).toMatchObject([
				{
					action: {
						type: TimelineActionType.Marker
					}
				}
			]);
		});

		it("rejects playback instructions targeting indirect descendants", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();
			const descendant: Playable = new Playable();

			parent.addChild(child);
			child.addChild(descendant);

			expect(() => parent.at(2).play(descendant)).toThrow(Error);
		});

		it("rejects invalid loop configuration", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);

			expect(() => parent.at(2).loop(child, { iterations: 0 })).toThrow(RangeError);
		});

		it("rejects invalid child seek positions", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);

			expect(() => parent.at(2).seekMillis(child, Infinity)).toThrow(RangeError);
		});

		it("replaces temporal markers with child playback instructions", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);

			const point: TimelinePoint = parent.at(2);

			expect(point.play(child)).toBe(point);
			expect(getTimeline(parent).size).toBe(1);
		});

		it("removes scheduled instructions when detaching a child", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();
			const otherChild: Playable = new Playable();

			parent.addChild(child);
			parent.addChild(otherChild);

			child.at(10);

			parent.at(2).play(child).play(otherChild);
			parent.at(5).pause(child);
			parent.at(8).stop(child);

			parent.removeChild(child);

			expect(getTimeline(parent).size).toBe(1);
			expect(parent.duration).toBe(2);
			expect(child.duration).toBe(10);
			expect(child.parent).toBeNull();
		});

		it("does not restore removed instructions when reattaching a child", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);
			parent.at(2).play(child);

			parent.removeChild(child);
			parent.addChild(child);

			expect(getTimeline(parent).size).toBe(0);
			expect(parent.duration).toBe(0);
		});

		it("preserves other action types when detaching a child", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();
			const callback: TimelineCallback = (): void => {};

			parent.addChild(child);

			parent.at(2).play(child).call(callback);
			parent.at(5);

			parent.removeChild(child);

			expect(getTimeline(parent).size).toBe(2);
			expect(parent.duration).toBe(5);
		});

		it("preserves child instructions when clearing only markers", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);

			parent.at(2);
			parent.at(2).play(child);

			parent.clearAt(2, { markersOnly: true });

			expect(getTimeline(parent).size).toBe(1);
			expect(parent.duration).toBe(2);
		});

		it("removes cleared instructions from the child index", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);

			parent.at(2).play(child);
			parent.at(5).pause(child);

			parent.clearAt(2);
			parent.removeChild(child);

			expect(getTimeline(parent).size).toBe(0);
		});

		it("clears the child index alongside the timeline", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);
			parent.at(2).play(child);

			parent.clear({ cascade: false });
			parent.addChild(child);
			parent.at(5).play(child);

			parent.removeChild(child);

			expect(getTimeline(parent).size).toBe(0);
			expect(parent.duration).toBe(0);
		});
	});

	describe("child instruction indexing", (): void => {
		it("returns child instructions in chronological and FIFO order", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();
			const otherChild: Playable = new Playable();

			parent.addChild(child);
			parent.addChild(otherChild);

			parent.at(5).play(child);
			parent.at(2).pause(child);
			parent.at(2).play(otherChild);
			parent.at(2).stop(child);
			parent.at(1);

			const entries: readonly TimelineChildEntry[] = getTimeline(parent).getChildEntries(child);

			expect(entries.map((entry) => entry.time)).toEqual([2000, 2000, 5000]);

			expect(entries.map((entry) => entry.action.command.operation)).toEqual([
				TimelineChildOperation.Pause,
				TimelineChildOperation.Stop,
				TimelineChildOperation.Play
			]);
		});

		it("returns no instructions for an unscheduled child", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);

			expect(getTimeline(parent).getChildEntries(child)).toEqual([]);
		});

		it("excludes removed child instructions", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);

			parent.at(2).play(child);
			parent.at(5).pause(child);

			parent.clearAt(2);

			expect(
				getTimeline(parent)
					.getChildEntries(child)
					.map((entry) => entry.time)
			).toEqual([5000]);
		});

		it("returns no instructions after detaching a child", (): void => {
			const parent: Playable = new Playable();
			const child: Playable = new Playable();

			parent.addChild(child);
			parent.at(2).play(child);

			parent.removeChild(child);

			expect(getTimeline(parent).getChildEntries(child)).toEqual([]);
		});
	});
});
