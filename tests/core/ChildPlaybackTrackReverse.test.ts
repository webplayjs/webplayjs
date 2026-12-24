import { describe, expect, it } from "vitest";

import { ChildPlaybackTrack } from "@/core/ChildPlaybackTrack";
import { Playable } from "@/core/Playable";
import { Timeline } from "@/core/Timeline";
import { PlaybackState } from "@/enums/PlaybackState";
import { TimelineActionType } from "@/enums/TimelineActionType";
import { TimelineChildOperation } from "@/enums/TimelineChildOperation";
import type { ChildPlaybackResolution } from "@/interfaces/ChildPlaybackResolution";
import type { TimelineChildCommand } from "@/types/TimelineChildCommand";

interface TrackInstruction {
	readonly time: number;
	readonly command: TimelineChildCommand;
}

const createTrack = (duration: number, instructions: readonly TrackInstruction[]): ChildPlaybackTrack => {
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
	describe("resolveBefore", (): void => {
		it("returns the initial state before the first instruction", (): void => {
			const track: ChildPlaybackTrack = createTrack(5000, [
				{
					time: 2000,
					command: {
						operation: TimelineChildOperation.Play,
						independent: false
					}
				}
			]);

			const resolution: ChildPlaybackResolution = track.resolveBefore(2000);

			expect(resolution.instructionId).toBeNull();
			expect(resolution.state.state).toBe(PlaybackState.Stopped);
			expect(resolution.state.position.position).toBe(0);
		});

		it("excludes every instruction at the requested position", (): void => {
			const track: ChildPlaybackTrack = createTrack(10000, [
				{
					time: 2000,
					command: {
						operation: TimelineChildOperation.Play,
						independent: false
					}
				},
				{
					time: 5000,
					command: {
						operation: TimelineChildOperation.Pause,
						all: false
					}
				},
				{
					time: 5000,
					command: {
						operation: TimelineChildOperation.Seek,
						time: 7000
					}
				}
			]);

			const before: ChildPlaybackResolution = track.resolveBefore(5000);
			const current: ChildPlaybackResolution = track.resolveAt(5000);

			expect(before.state.state).toBe(PlaybackState.Playing);
			expect(before.state.position.position).toBe(3000);
			expect(current.state.state).toBe(PlaybackState.Paused);
			expect(current.state.position.position).toBe(7000);
			expect(before.instructionId).not.toBe(current.instructionId);
		});

		it("preserves the preceding playing state at natural completion", (): void => {
			const track: ChildPlaybackTrack = createTrack(5000, [
				{
					time: 2000,
					command: {
						operation: TimelineChildOperation.Play,
						independent: false
					}
				}
			]);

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
			const track: ChildPlaybackTrack = createTrack(5000, [
				{
					time: 2000,
					command: {
						operation: TimelineChildOperation.Loop,
						iterations: Infinity,
						mode: "normal",
						independent: false
					}
				}
			]);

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
			const track: ChildPlaybackTrack = createTrack(5000, [
				{
					time: 2000,
					command: {
						operation: TimelineChildOperation.Loop,
						iterations: Infinity,
						mode: "pingPong",
						independent: false
					}
				}
			]);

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
			const track: ChildPlaybackTrack = createTrack(5000, [
				{
					time: 2000,
					command: {
						operation: TimelineChildOperation.Play,
						independent: true
					}
				}
			]);

			const resolution: ChildPlaybackResolution = track.resolveBefore(15000);

			expect(resolution.state.independent).toBe(true);
			expect(resolution.state.state).toBe(PlaybackState.Playing);
			expect(resolution.state.position.position).toBe(0);
		});

		it("preserves paused playback before a subsequent instruction", (): void => {
			const track: ChildPlaybackTrack = createTrack(10000, [
				{
					time: 2000,
					command: {
						operation: TimelineChildOperation.Play,
						independent: false
					}
				},
				{
					time: 5000,
					command: {
						operation: TimelineChildOperation.Pause,
						all: false
					}
				},
				{
					time: 8000,
					command: {
						operation: TimelineChildOperation.Play,
						independent: false
					}
				}
			]);

			const resolution: ChildPlaybackResolution = track.resolveBefore(8000);

			expect(resolution.state.state).toBe(PlaybackState.Paused);
			expect(resolution.state.position.position).toBe(3000);
		});
	});

	describe("getPreviousBoundary", (): void => {
		it("locates previous instructions and natural completion boundaries", (): void => {
			const track: ChildPlaybackTrack = createTrack(5000, [
				{
					time: 2000,
					command: {
						operation: TimelineChildOperation.Play,
						independent: false
					}
				},
				{
					time: 10000,
					command: {
						operation: TimelineChildOperation.Pause,
						all: false
					}
				}
			]);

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
			const track: ChildPlaybackTrack = createTrack(5000, [
				{
					time: 2000,
					command: {
						operation: TimelineChildOperation.Loop,
						iterations: Infinity,
						mode: "normal",
						independent: false
					}
				}
			]);

			expect(track.getPreviousBoundary(20000)).toBe(2000);
		});

		it("does not introduce natural completion boundaries for independent playback", (): void => {
			const track: ChildPlaybackTrack = createTrack(5000, [
				{
					time: 2000,
					command: {
						operation: TimelineChildOperation.Play,
						independent: true
					}
				}
			]);

			expect(track.getPreviousBoundary(20000)).toBe(2000);
		});
	});
});
