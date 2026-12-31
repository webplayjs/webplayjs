import { describe, expect, it } from "vitest";

import { PlaybackState } from "@/enums/PlaybackState";
import { TimelinePlaybackOperation } from "@/enums/TimelinePlaybackOperation";
import type { ChildPlaybackState } from "@/interfaces/ChildPlaybackState";
import type { TimelinePlaybackCommand } from "@/types/TimelinePlaybackCommand";
import {
	advanceChildPlayback,
	applyChildPlaybackCommand,
	createChildPlaybackState,
	getRemainingChildPlaybackDuration
} from "@/utils/childPlayback";

const DURATION: number = 5000;

const PLAY: TimelinePlaybackCommand = {
	operation: TimelinePlaybackOperation.Play,
	independent: false
};

const INDEPENDENT_PLAY: TimelinePlaybackCommand = {
	operation: TimelinePlaybackOperation.Play,
	independent: true
};

const REVERSE: TimelinePlaybackCommand = {
	operation: TimelinePlaybackOperation.Reverse,
	independent: false
};

const PAUSE: TimelinePlaybackCommand = {
	operation: TimelinePlaybackOperation.Pause,
	all: false
};

const STOP: TimelinePlaybackCommand = {
	operation: TimelinePlaybackOperation.Stop,
	all: false
};

const FINISH: TimelinePlaybackCommand = {
	operation: TimelinePlaybackOperation.Finish
};

const LOOP: TimelinePlaybackCommand = {
	operation: TimelinePlaybackOperation.Loop,
	independent: false,
	iterations: 3,
	mode: "normal"
};

const INFINITE_LOOP: TimelinePlaybackCommand = {
	operation: TimelinePlaybackOperation.Loop,
	independent: false,
	iterations: Infinity,
	mode: "pingPong"
};

const createPlayingState = (): ChildPlaybackState =>
	applyChildPlaybackCommand(createChildPlaybackState(), DURATION, PLAY);

describe("childPlayback", (): void => {
	describe("createChildPlaybackState", (): void => {
		it("creates an initial stopped playback state", (): void => {
			const state: ChildPlaybackState = createChildPlaybackState();

			expect(state).toEqual({
				state: PlaybackState.Stopped,
				position: {
					position: 0,
					iterationIndex: 0,
					isReversed: false
				},
				elapsedTime: 0,
				mode: "normal",
				iterations: 1,
				independent: false
			});
		});
	});

	describe("advanceChildPlayback", (): void => {
		it("advances dependent playback without modifying the original state", (): void => {
			const state: ChildPlaybackState = createPlayingState();

			const result: ChildPlaybackState = advanceChildPlayback(state, DURATION, 2000);

			expect(result.position.position).toBe(2000);
			expect(result.elapsedTime).toBe(2000);
			expect(state.position.position).toBe(0);
		});

		it("does not advance stopped playback", (): void => {
			const state: ChildPlaybackState = createChildPlaybackState();

			expect(advanceChildPlayback(state, DURATION, 2000)).toBe(state);
		});

		it("does not advance independent playback through the parent timeline", (): void => {
			const state: ChildPlaybackState = applyChildPlaybackCommand(
				createChildPlaybackState(),
				DURATION,
				INDEPENDENT_PLAY
			);

			expect(advanceChildPlayback(state, DURATION, 2000)).toBe(state);
		});

		it("preserves the state when no time has elapsed", (): void => {
			const state: ChildPlaybackState = createPlayingState();

			expect(advanceChildPlayback(state, DURATION, 0)).toBe(state);
		});

		it("finishes playback when its total duration is reached", (): void => {
			const state: ChildPlaybackState = createPlayingState();

			const result: ChildPlaybackState = advanceChildPlayback(state, DURATION, 7000);

			expect(result.state).toBe(PlaybackState.Finished);
			expect(result.elapsedTime).toBe(5000);
			expect(result.position.position).toBe(5000);
		});

		it("advances reverse playback", (): void => {
			const state: ChildPlaybackState = applyChildPlaybackCommand(createChildPlaybackState(), DURATION, REVERSE);

			const result: ChildPlaybackState = advanceChildPlayback(state, DURATION, 2000);

			expect(result.position.position).toBe(3000);
			expect(result.position.isReversed).toBe(true);
		});

		it("advances across iterations of infinite ping-pong playback", (): void => {
			const state: ChildPlaybackState = applyChildPlaybackCommand(
				createChildPlaybackState(),
				DURATION,
				INFINITE_LOOP
			);

			const result: ChildPlaybackState = advanceChildPlayback(state, DURATION, 7000);

			expect(result.position.position).toBe(3000);
			expect(result.position.iterationIndex).toBe(1);
			expect(result.position.isReversed).toBe(true);
		});
	});

	describe("applyChildPlaybackCommand", (): void => {
		it("starts forward playback", (): void => {
			const state: ChildPlaybackState = createPlayingState();

			expect(state.state).toBe(PlaybackState.Playing);
			expect(state.position.position).toBe(0);
		});

		it("starts reverse playback from the terminal position", (): void => {
			const state: ChildPlaybackState = applyChildPlaybackCommand(createChildPlaybackState(), DURATION, REVERSE);

			expect(state.position.position).toBe(5000);
			expect(state.position.isReversed).toBe(true);
		});

		it("preserves the current position when starting an equivalent playback", (): void => {
			const state: ChildPlaybackState = advanceChildPlayback(createPlayingState(), DURATION, 2000);

			const result: ChildPlaybackState = applyChildPlaybackCommand(state, DURATION, PLAY);

			expect(result.position.position).toBe(2000);
			expect(result.elapsedTime).toBe(2000);
		});

		it("restarts finished playback", (): void => {
			const state: ChildPlaybackState = advanceChildPlayback(createPlayingState(), DURATION, 5000);

			const result: ChildPlaybackState = applyChildPlaybackCommand(state, DURATION, PLAY);

			expect(result.state).toBe(PlaybackState.Playing);
			expect(result.position.position).toBe(0);
		});

		it("pauses and resumes playback from its preserved position", (): void => {
			const state: ChildPlaybackState = advanceChildPlayback(createPlayingState(), DURATION, 2000);

			const paused: ChildPlaybackState = applyChildPlaybackCommand(state, DURATION, PAUSE);
			const waiting: ChildPlaybackState = advanceChildPlayback(paused, DURATION, 3000);
			const resumed: ChildPlaybackState = applyChildPlaybackCommand(waiting, DURATION, PLAY);

			expect(paused.state).toBe(PlaybackState.Paused);
			expect(waiting.position.position).toBe(2000);
			expect(resumed.state).toBe(PlaybackState.Playing);
			expect(resumed.position.position).toBe(2000);
		});

		it("ignores pause requests when playback is stopped", (): void => {
			const state: ChildPlaybackState = createChildPlaybackState();

			expect(applyChildPlaybackCommand(state, DURATION, PAUSE)).toBe(state);
		});

		it("changes playback direction while preserving the position", (): void => {
			const state: ChildPlaybackState = advanceChildPlayback(createPlayingState(), DURATION, 2000);

			const result: ChildPlaybackState = applyChildPlaybackCommand(state, DURATION, REVERSE);

			expect(result.position.position).toBe(2000);
			expect(result.position.isReversed).toBe(true);
			expect(result.elapsedTime).toBe(3000);
		});

		it("changes the number of iterations while preserving the position", (): void => {
			const state: ChildPlaybackState = advanceChildPlayback(createPlayingState(), DURATION, 2000);

			const result: ChildPlaybackState = applyChildPlaybackCommand(state, DURATION, LOOP);

			expect(result.iterations).toBe(3);
			expect(result.position.position).toBe(2000);
			expect(result.elapsedTime).toBe(2000);
		});

		it("releases and restores inherited temporal control", (): void => {
			const state: ChildPlaybackState = advanceChildPlayback(createPlayingState(), DURATION, 2000);

			const released: ChildPlaybackState = applyChildPlaybackCommand(state, DURATION, INDEPENDENT_PLAY);

			const waiting: ChildPlaybackState = advanceChildPlayback(released, DURATION, 3000);
			const restored: ChildPlaybackState = applyChildPlaybackCommand(waiting, DURATION, PLAY);

			expect(released.independent).toBe(true);
			expect(restored.independent).toBe(false);
			expect(restored.position.position).toBe(2000);
		});

		it("stops playback and restores its initial position", (): void => {
			const state: ChildPlaybackState = advanceChildPlayback(createPlayingState(), DURATION, 2000);

			const result: ChildPlaybackState = applyChildPlaybackCommand(state, DURATION, STOP);

			expect(result.state).toBe(PlaybackState.Stopped);
			expect(result.position.position).toBe(0);
			expect(result.elapsedTime).toBe(0);
		});

		it("ignores stop requests when playback is already stopped", (): void => {
			const state: ChildPlaybackState = createChildPlaybackState();

			expect(applyChildPlaybackCommand(state, DURATION, STOP)).toBe(state);
		});

		it("seeks during active playback without pausing it", (): void => {
			const state: ChildPlaybackState = createPlayingState();

			const result: ChildPlaybackState = applyChildPlaybackCommand(state, DURATION, {
				operation: TimelinePlaybackOperation.Seek,
				time: 3000
			});

			expect(result.state).toBe(PlaybackState.Playing);
			expect(result.position.position).toBe(3000);
			expect(result.elapsedTime).toBe(3000);
		});

		it("seeks during inactive playback and enters the paused state", (): void => {
			const state: ChildPlaybackState = createChildPlaybackState();

			const result: ChildPlaybackState = applyChildPlaybackCommand(state, DURATION, {
				operation: TimelinePlaybackOperation.Seek,
				time: 3000
			});

			expect(result.state).toBe(PlaybackState.Paused);
			expect(result.position.position).toBe(3000);
		});

		it("clamps negative seek positions to the initial position", (): void => {
			const state: ChildPlaybackState = createChildPlaybackState();

			const result: ChildPlaybackState = applyChildPlaybackCommand(state, DURATION, {
				operation: TimelinePlaybackOperation.Seek,
				time: -1000
			});

			expect(result.state).toBe(PlaybackState.Stopped);
			expect(result.elapsedTime).toBe(0);
		});

		it("finishes active playback when seeking beyond its duration", (): void => {
			const state: ChildPlaybackState = createPlayingState();

			const result: ChildPlaybackState = applyChildPlaybackCommand(state, DURATION, {
				operation: TimelinePlaybackOperation.Seek,
				time: 6000
			});

			expect(result.state).toBe(PlaybackState.Finished);
			expect(result.position.position).toBe(5000);
		});

		it("finishes finite playback", (): void => {
			const state: ChildPlaybackState = applyChildPlaybackCommand(createChildPlaybackState(), DURATION, LOOP);

			const result: ChildPlaybackState = applyChildPlaybackCommand(state, DURATION, FINISH);

			expect(result.state).toBe(PlaybackState.Finished);
			expect(result.elapsedTime).toBe(15000);
			expect(result.position.position).toBe(5000);
			expect(result.position.iterationIndex).toBe(2);
		});

		it("finishes infinite playback at the end of its current iteration", (): void => {
			const state: ChildPlaybackState = applyChildPlaybackCommand(
				createChildPlaybackState(),
				DURATION,
				INFINITE_LOOP
			);

			const advanced: ChildPlaybackState = advanceChildPlayback(state, DURATION, 7000);
			const result: ChildPlaybackState = applyChildPlaybackCommand(advanced, DURATION, FINISH);

			expect(result.state).toBe(PlaybackState.Finished);
			expect(result.elapsedTime).toBe(10000);
			expect(result.position.position).toBe(0);
			expect(result.position.iterationIndex).toBe(1);
		});

		it("immediately finishes playback with zero duration", (): void => {
			const state: ChildPlaybackState = createChildPlaybackState();

			const result: ChildPlaybackState = applyChildPlaybackCommand(state, 0, PLAY);

			expect(result.state).toBe(PlaybackState.Finished);
			expect(result.elapsedTime).toBe(0);
		});
	});

	describe("getRemainingChildPlaybackDuration", (): void => {
		it("returns the remaining time of finite dependent playback", (): void => {
			const state: ChildPlaybackState = advanceChildPlayback(createPlayingState(), DURATION, 2000);

			expect(getRemainingChildPlaybackDuration(state, DURATION)).toBe(3000);
		});

		it("includes the remaining iterations of finite loops", (): void => {
			const state: ChildPlaybackState = applyChildPlaybackCommand(createChildPlaybackState(), DURATION, LOOP);

			const result: ChildPlaybackState = advanceChildPlayback(state, DURATION, 7000);

			expect(getRemainingChildPlaybackDuration(result, DURATION)).toBe(8000);
		});

		it("does not include infinite playback", (): void => {
			const state: ChildPlaybackState = applyChildPlaybackCommand(
				createChildPlaybackState(),
				DURATION,
				INFINITE_LOOP
			);

			expect(getRemainingChildPlaybackDuration(state, DURATION)).toBe(0);
		});

		it("does not include independent playback", (): void => {
			const state: ChildPlaybackState = applyChildPlaybackCommand(
				createChildPlaybackState(),
				DURATION,
				INDEPENDENT_PLAY
			);

			expect(getRemainingChildPlaybackDuration(state, DURATION)).toBe(0);
		});

		it("does not include stopped playback", (): void => {
			const state: ChildPlaybackState = createChildPlaybackState();

			expect(getRemainingChildPlaybackDuration(state, DURATION)).toBe(0);
		});

		it("does not include paused playback", (): void => {
			const state: ChildPlaybackState = applyChildPlaybackCommand(createPlayingState(), DURATION, PAUSE);

			expect(getRemainingChildPlaybackDuration(state, DURATION)).toBe(0);
		});
	});
});
