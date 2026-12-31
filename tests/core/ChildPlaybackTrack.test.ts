import { describe, expect, it } from "vitest";

import { ChildPlaybackTrack } from "@/core/ChildPlaybackTrack";
import { Playable } from "@/core/Playable";
import { Timeline } from "@/core/Timeline";
import { PlaybackState } from "@/enums/PlaybackState";
import { TimelineActionType } from "@/enums/TimelineActionType";
import { TimelinePlaybackOperation } from "@/enums/TimelinePlaybackOperation";
import type { ChildPlaybackResolution } from "@/interfaces/ChildPlaybackResolution";
import type { ChildPlaybackState } from "@/interfaces/ChildPlaybackState";
import type { TimelinePlaybackCommand } from "@/types/TimelinePlaybackCommand";

interface ScheduledCommand {
	readonly time: number;
	readonly command: TimelinePlaybackCommand;
}

const DURATION: number = 5000;

const PLAY: TimelinePlaybackCommand = {
	operation: TimelinePlaybackOperation.Play,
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

const INDEPENDENT_PLAY: TimelinePlaybackCommand = {
	operation: TimelinePlaybackOperation.Play,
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
						operation: TimelinePlaybackOperation.Loop,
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
						operation: TimelinePlaybackOperation.Loop,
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
						operation: TimelinePlaybackOperation.Seek,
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

	describe("resolveBefore", (): void => {
		it("returns the initial state before the first instruction", (): void => {
			const track: ChildPlaybackTrack = createTrack(
				[
					{
						time: 2000,
						command: {
							operation: TimelinePlaybackOperation.Play,
							independent: false
						}
					}
				],
				5000
			);

			const resolution: ChildPlaybackResolution = track.resolveBefore(2000);

			expect(resolution.instructionId).toBeNull();
			expect(resolution.state.state).toBe(PlaybackState.Stopped);
			expect(resolution.state.position.position).toBe(0);
		});

		it("excludes every instruction at the requested position", (): void => {
			const track: ChildPlaybackTrack = createTrack(
				[
					{
						time: 2000,
						command: {
							operation: TimelinePlaybackOperation.Play,
							independent: false
						}
					},
					{
						time: 5000,
						command: {
							operation: TimelinePlaybackOperation.Pause,
							all: false
						}
					},
					{
						time: 5000,
						command: {
							operation: TimelinePlaybackOperation.Seek,
							time: 7000
						}
					}
				],
				10000
			);

			const before: ChildPlaybackResolution = track.resolveBefore(5000);
			const current: ChildPlaybackResolution = track.resolveAt(5000);

			expect(before.state.state).toBe(PlaybackState.Playing);
			expect(before.state.position.position).toBe(3000);
			expect(current.state.state).toBe(PlaybackState.Paused);
			expect(current.state.position.position).toBe(7000);
			expect(before.instructionId).not.toBe(current.instructionId);
		});

		it("preserves the preceding playing state at natural completion", (): void => {
			const track: ChildPlaybackTrack = createTrack(
				[
					{
						time: 2000,
						command: {
							operation: TimelinePlaybackOperation.Play,
							independent: false
						}
					}
				],
				5000
			);

			const before: ChildPlaybackResolution = track.resolveBefore(7000);
			const current: ChildPlaybackResolution = track.resolveAt(7000);
			const after: ChildPlaybackResolution = track.resolveBefore(8000);

			expect(before.state.state).toBe(PlaybackState.Playing);
			expect(before.state.position.position).toBe(5000);
			expect(before.state.elapsedTime).toBe(5000);
			expect(current.state.state).toBe(PlaybackState.Finished);
			expect(after.state.state).toBe(PlaybackState.Finished);
		});

		it("preserves the terminal position of the preceding normal iteration", (): void => {
			const track: ChildPlaybackTrack = createTrack(
				[
					{
						time: 2000,
						command: {
							operation: TimelinePlaybackOperation.Loop,
							iterations: Infinity,
							mode: "normal",
							independent: false
						}
					}
				],
				5000
			);

			const before: ChildPlaybackResolution = track.resolveBefore(7000);
			const current: ChildPlaybackResolution = track.resolveAt(7000);

			expect(before.state.position).toEqual({
				position: 5000,
				iterationIndex: 0,
				isReversed: false
			});

			expect(current.state.position).toEqual({
				position: 0,
				iterationIndex: 1,
				isReversed: false
			});
		});

		it("preserves the preceding direction at ping-pong iteration boundaries", (): void => {
			const track: ChildPlaybackTrack = createTrack(
				[
					{
						time: 2000,
						command: {
							operation: TimelinePlaybackOperation.Loop,
							iterations: Infinity,
							mode: "pingPong",
							independent: false
						}
					}
				],
				5000
			);

			const ping: ChildPlaybackResolution = track.resolveBefore(7000);
			const pong: ChildPlaybackResolution = track.resolveBefore(12000);

			expect(ping.state.position).toEqual({
				position: 5000,
				iterationIndex: 0,
				isReversed: false
			});

			expect(pong.state.position).toEqual({
				position: 0,
				iterationIndex: 1,
				isReversed: true
			});
		});

		it("preserves independent playback without advancing its temporal position", (): void => {
			const track: ChildPlaybackTrack = createTrack(
				[
					{
						time: 2000,
						command: {
							operation: TimelinePlaybackOperation.Play,
							independent: true
						}
					}
				],
				5000
			);

			const resolution: ChildPlaybackResolution = track.resolveBefore(15000);

			expect(resolution.state.independent).toBe(true);
			expect(resolution.state.state).toBe(PlaybackState.Playing);
			expect(resolution.state.position.position).toBe(0);
		});

		it("preserves paused playback before a subsequent instruction", (): void => {
			const track: ChildPlaybackTrack = createTrack(
				[
					{
						time: 2000,
						command: {
							operation: TimelinePlaybackOperation.Play,
							independent: false
						}
					},
					{
						time: 5000,
						command: {
							operation: TimelinePlaybackOperation.Pause,
							all: false
						}
					},
					{
						time: 8000,
						command: {
							operation: TimelinePlaybackOperation.Play,
							independent: false
						}
					}
				],
				10000
			);

			const resolution: ChildPlaybackResolution = track.resolveBefore(8000);

			expect(resolution.state.state).toBe(PlaybackState.Paused);
			expect(resolution.state.position.position).toBe(3000);
		});
	});

	describe("getPreviousBoundary", (): void => {
		it("locates previous instructions and natural completion boundaries", (): void => {
			const track: ChildPlaybackTrack = createTrack(
				[
					{
						time: 2000,
						command: {
							operation: TimelinePlaybackOperation.Play,
							independent: false
						}
					},
					{
						time: 10000,
						command: {
							operation: TimelinePlaybackOperation.Pause,
							all: false
						}
					}
				],
				5000
			);

			expect(track.getPreviousBoundary(1000)).toBeNull();
			expect(track.getPreviousBoundary(2000)).toBeNull();
			expect(track.getPreviousBoundary(2000, true)).toBe(2000);
			expect(track.getPreviousBoundary(4000)).toBe(2000);
			expect(track.getPreviousBoundary(7000)).toBe(2000);
			expect(track.getPreviousBoundary(7000, true)).toBe(7000);
			expect(track.getPreviousBoundary(9000)).toBe(7000);
			expect(track.getPreviousBoundary(10000)).toBe(7000);
			expect(track.getPreviousBoundary(10000, true)).toBe(10000);
			expect(track.getPreviousBoundary(12000)).toBe(10000);
		});

		it("does not introduce natural completion boundaries for infinite playback", (): void => {
			const track: ChildPlaybackTrack = createTrack(
				[
					{
						time: 2000,
						command: {
							operation: TimelinePlaybackOperation.Loop,
							iterations: Infinity,
							mode: "normal",
							independent: false
						}
					}
				],
				5000
			);

			expect(track.getPreviousBoundary(20000)).toBe(2000);
		});

		it("does not introduce natural completion boundaries for independent playback", (): void => {
			const track: ChildPlaybackTrack = createTrack(
				[
					{
						time: 2000,
						command: {
							operation: TimelinePlaybackOperation.Play,
							independent: true
						}
					}
				],
				5000
			);

			expect(track.getPreviousBoundary(20000)).toBe(2000);
		});
	});
});
