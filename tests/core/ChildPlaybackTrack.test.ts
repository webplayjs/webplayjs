import { describe, expect, it } from "vitest";

import { ChildPlaybackTrack } from "@/core/ChildPlaybackTrack";
import { Playable } from "@/core/Playable";
import { Timeline } from "@/core/Timeline";
import { PlaybackState } from "@/enums/PlaybackState";
import { TimelineActionType } from "@/enums/TimelineActionType";
import { TimelineChildOperation } from "@/enums/TimelineChildOperation";
import type { ChildPlaybackState } from "@/interfaces/ChildPlaybackState";
import type { TimelineChildCommand } from "@/types/TimelineChildCommand";

interface ScheduledCommand {
	readonly time: number;
	readonly command: TimelineChildCommand;
}

const DURATION: number = 5000;

const PLAY: TimelineChildCommand = {
	operation: TimelineChildOperation.Play,
	independent: false
};

const PAUSE: TimelineChildCommand = {
	operation: TimelineChildOperation.Pause,
	all: false
};

const STOP: TimelineChildCommand = {
	operation: TimelineChildOperation.Stop,
	all: false
};

const INDEPENDENT_PLAY: TimelineChildCommand = {
	operation: TimelineChildOperation.Play,
	independent: true
};

const createTrack = (instructions: readonly ScheduledCommand[], duration: number = DURATION): ChildPlaybackTrack => {
	const timeline: Timeline = new Timeline();
	const child: Playable = new Playable();

	for (const instruction of instructions) {
		timeline.register(instruction.time, {
			type: TimelineActionType.Child,
			child,
			command: instruction.command
		});
	}

	return new ChildPlaybackTrack(duration, timeline.getChildEntries(child));
};

describe("ChildPlaybackTrack", (): void => {
	describe("endTime", (): void => {
		it("returns zero for an empty track", (): void => {
			const track: ChildPlaybackTrack = createTrack([]);

			expect(track.endTime).toBe(0);
		});

		it("includes the remaining duration of a started child", (): void => {
			const track: ChildPlaybackTrack = createTrack([{ time: 2000, command: PLAY }]);

			expect(track.endTime).toBe(7000);
		});

		it("truncates playback when a pause is scheduled", (): void => {
			const track: ChildPlaybackTrack = createTrack([
				{ time: 2000, command: PLAY },
				{ time: 4000, command: PAUSE }
			]);

			expect(track.endTime).toBe(4000);
		});

		it("includes the remaining duration after resuming playback", (): void => {
			const track: ChildPlaybackTrack = createTrack([
				{ time: 2000, command: PLAY },
				{ time: 4000, command: PAUSE },
				{ time: 6000, command: PLAY }
			]);

			expect(track.endTime).toBe(9000);
		});

		it("truncates playback when a stop is scheduled", (): void => {
			const track: ChildPlaybackTrack = createTrack([
				{ time: 2000, command: PLAY },
				{ time: 3000, command: STOP }
			]);

			expect(track.endTime).toBe(3000);
		});

		it("includes all iterations of finite loops", (): void => {
			const track: ChildPlaybackTrack = createTrack([
				{
					time: 2000,
					command: {
						operation: TimelineChildOperation.Loop,
						independent: false,
						iterations: 3,
						mode: "normal"
					}
				}
			]);

			expect(track.endTime).toBe(17000);
		});

		it("does not extend the timeline for infinite loops", (): void => {
			const track: ChildPlaybackTrack = createTrack([
				{
					time: 2000,
					command: {
						operation: TimelineChildOperation.Loop,
						independent: false,
						iterations: Infinity,
						mode: "normal"
					}
				}
			]);

			expect(track.endTime).toBe(2000);
		});

		it("does not extend the timeline through independent playback", (): void => {
			const track: ChildPlaybackTrack = createTrack([{ time: 2000, command: INDEPENDENT_PLAY }]);

			expect(track.endTime).toBe(2000);
		});

		it("truncates the contribution when playback becomes independent", (): void => {
			const track: ChildPlaybackTrack = createTrack([
				{ time: 2000, command: PLAY },
				{ time: 4000, command: INDEPENDENT_PLAY }
			]);

			expect(track.endTime).toBe(4000);
		});

		it("restores the contribution when playback becomes dependent again", (): void => {
			const track: ChildPlaybackTrack = createTrack([
				{ time: 2000, command: PLAY },
				{ time: 4000, command: INDEPENDENT_PLAY },
				{ time: 10000, command: PLAY }
			]);

			expect(track.endTime).toBe(13000);
		});

		it("accounts for scheduled seek operations", (): void => {
			const track: ChildPlaybackTrack = createTrack([
				{ time: 2000, command: PLAY },
				{
					time: 3000,
					command: {
						operation: TimelineChildOperation.Seek,
						time: 4000
					}
				}
			]);

			expect(track.endTime).toBe(4000);
		});

		it("includes subsequent playback after natural completion", (): void => {
			const track: ChildPlaybackTrack = createTrack([
				{ time: 2000, command: PLAY },
				{ time: 10000, command: PLAY }
			]);

			expect(track.endTime).toBe(15000);
		});

		it("supports children with zero duration", (): void => {
			const track: ChildPlaybackTrack = createTrack([{ time: 2000, command: PLAY }], 0);

			expect(track.endTime).toBe(2000);
		});

		it("rejects end times exceeding the supported range", (): void => {
			expect(() => createTrack([{ time: Number.MAX_VALUE, command: PLAY }], Number.MAX_VALUE)).toThrow(
				RangeError
			);
		});
	});

	describe("resolve", (): void => {
		it("returns the initial state for an empty track", (): void => {
			const track: ChildPlaybackTrack = createTrack([]);

			const state: ChildPlaybackState = track.resolve(5000);

			expect(state.state).toBe(PlaybackState.Stopped);
			expect(state.position.position).toBe(0);
		});

		it("returns the initial state before the first instruction", (): void => {
			const track: ChildPlaybackTrack = createTrack([{ time: 2000, command: PLAY }]);

			const state: ChildPlaybackState = track.resolve(1000);

			expect(state.state).toBe(PlaybackState.Stopped);
			expect(state.position.position).toBe(0);
		});

		it("includes instructions at the exact requested position", (): void => {
			const track: ChildPlaybackTrack = createTrack([{ time: 2000, command: PLAY }]);

			const state: ChildPlaybackState = track.resolve(2000);

			expect(state.state).toBe(PlaybackState.Playing);
			expect(state.position.position).toBe(0);
		});

		it("resolves playback between instructions", (): void => {
			const track: ChildPlaybackTrack = createTrack([
				{ time: 2000, command: PLAY },
				{ time: 4000, command: PAUSE }
			]);

			const state: ChildPlaybackState = track.resolve(3000);

			expect(state.state).toBe(PlaybackState.Playing);
			expect(state.position.position).toBe(1000);
		});

		it("preserves the paused position between instructions", (): void => {
			const track: ChildPlaybackTrack = createTrack([
				{ time: 2000, command: PLAY },
				{ time: 4000, command: PAUSE },
				{ time: 6000, command: PLAY }
			]);

			const state: ChildPlaybackState = track.resolve(5000);

			expect(state.state).toBe(PlaybackState.Paused);
			expect(state.position.position).toBe(2000);
		});

		it("resolves resumed playback from its preserved position", (): void => {
			const track: ChildPlaybackTrack = createTrack([
				{ time: 2000, command: PLAY },
				{ time: 4000, command: PAUSE },
				{ time: 6000, command: PLAY }
			]);

			const state: ChildPlaybackState = track.resolve(7000);

			expect(state.state).toBe(PlaybackState.Playing);
			expect(state.position.position).toBe(3000);
		});

		it("resolves terminal states beyond the track end time", (): void => {
			const track: ChildPlaybackTrack = createTrack([{ time: 2000, command: PLAY }]);

			const state: ChildPlaybackState = track.resolve(10000);

			expect(state.state).toBe(PlaybackState.Finished);
			expect(state.position.position).toBe(5000);
		});

		it("applies all instructions at a shared position in FIFO order", (): void => {
			const track: ChildPlaybackTrack = createTrack([
				{ time: 2000, command: PLAY },
				{ time: 2000, command: PAUSE },
				{ time: 2000, command: STOP }
			]);

			const state: ChildPlaybackState = track.resolve(2000);

			expect(state.state).toBe(PlaybackState.Stopped);
			expect(state.position.position).toBe(0);
		});

		it("resolves positions independently of previous resolution requests", (): void => {
			const track: ChildPlaybackTrack = createTrack([
				{ time: 2000, command: PLAY },
				{ time: 4000, command: PAUSE },
				{ time: 6000, command: PLAY }
			]);

			const later: ChildPlaybackState = track.resolve(8000);
			const earlier: ChildPlaybackState = track.resolve(3000);

			expect(later.position.position).toBe(4000);
			expect(earlier.position.position).toBe(1000);
		});
	});
});
