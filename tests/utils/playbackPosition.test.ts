import { describe, expect, it } from "vitest";

import type { PlaybackPosition } from "@/interfaces/PlaybackPosition";
import type { LoopMode } from "@/types/LoopMode";
import {
	getPlaybackDuration,
	getPlaybackElapsedTime,
	normalizeIterations,
	normalizeLoopMode,
	resolveBackwardPlaybackPosition,
	resolvePlaybackPosition,
	resolveSeekPosition
} from "@/utils/playbackPosition";

const DURATION: number = 5000;

const POSITION_CASES: [LoopMode, number, number, PlaybackPosition][] = [
	["normal", 1, 0, { position: 0, iterationIndex: 0, isReversed: false }],
	["normal", 1, 2500, { position: 2500, iterationIndex: 0, isReversed: false }],
	["normal", 3, 5000, { position: 0, iterationIndex: 1, isReversed: false }],
	["normal", Infinity, 12000, { position: 2000, iterationIndex: 2, isReversed: false }],
	["normal", 3, 15000, { position: 5000, iterationIndex: 2, isReversed: false }],
	["normal", 3, 20000, { position: 5000, iterationIndex: 2, isReversed: false }],
	["reverse", 1, 0, { position: 5000, iterationIndex: 0, isReversed: true }],
	["reverse", 1, 2000, { position: 3000, iterationIndex: 0, isReversed: true }],
	["reverse", 3, 5000, { position: 5000, iterationIndex: 1, isReversed: true }],
	["reverse", Infinity, 12000, { position: 3000, iterationIndex: 2, isReversed: true }],
	["reverse", 3, 15000, { position: 0, iterationIndex: 2, isReversed: true }],
	["pingPong", 3, 0, { position: 0, iterationIndex: 0, isReversed: false }],
	["pingPong", 3, 5000, { position: 5000, iterationIndex: 1, isReversed: true }],
	["pingPong", 3, 7500, { position: 2500, iterationIndex: 1, isReversed: true }],
	["pingPong", 3, 10000, { position: 0, iterationIndex: 2, isReversed: false }],
	["pingPong", Infinity, 12000, { position: 2000, iterationIndex: 2, isReversed: false }],
	["pingPong", 2, 10000, { position: 0, iterationIndex: 1, isReversed: true }],
	["pingPong", 3, 15000, { position: 5000, iterationIndex: 2, isReversed: false }]
];

const BACKWARD_DURATION: number = 5000;
const BACKWARD_ITERATIONS: number = 3;

describe("playbackPosition", (): void => {
	describe("normalizeIterations", (): void => {
		it.each([1, 2, 10, Number.MAX_SAFE_INTEGER, Infinity])("accepts valid iterations %s", (iterations): void => {
			const result: number = normalizeIterations(iterations);

			expect(result).toBe(iterations);
		});

		it.each([0, -1, 1.5, NaN, -Infinity, Number.MAX_SAFE_INTEGER + 1])(
			"rejects invalid iterations %s",
			(iterations): void => {
				expect(() => normalizeIterations(iterations)).toThrow(RangeError);
			}
		);

		it.each(["3", null, undefined, true, {}])("rejects non-numeric iterations", (iterations): void => {
			expect(() => normalizeIterations(iterations)).toThrow(TypeError);
		});
	});

	describe("getPlaybackDuration", (): void => {
		it("calculates finite playback duration", (): void => {
			const result: number = getPlaybackDuration(DURATION, 3);

			expect(result).toBe(15000);
		});

		it("returns infinite duration for infinite iterations", (): void => {
			const result: number = getPlaybackDuration(DURATION, Infinity);

			expect(result).toBe(Infinity);
		});

		it("preserves fractional duration", (): void => {
			const result: number = getPlaybackDuration(0.125, 3);

			expect(result).toBe(0.375);
		});

		it("returns zero for an empty finite playback", (): void => {
			const result: number = getPlaybackDuration(0, 3);

			expect(result).toBe(0);
		});

		it("returns zero for an empty infinite playback", (): void => {
			const result: number = getPlaybackDuration(0, Infinity);

			expect(result).toBe(0);
		});

		it.each([-1, NaN, Infinity, -Infinity])("rejects invalid durations %s", (duration): void => {
			expect(() => getPlaybackDuration(duration, 1)).toThrow(RangeError);
		});

		it("rejects invalid iterations", (): void => {
			expect(() => getPlaybackDuration(DURATION, 0)).toThrow(RangeError);
		});

		it("rejects finite duration overflow", (): void => {
			expect(() => getPlaybackDuration(Number.MAX_VALUE, 2)).toThrow(RangeError);
		});
	});

	describe("resolvePlaybackPosition", (): void => {
		it.each(POSITION_CASES)(
			"resolves %s playback with %s iterations at %s milliseconds",
			(mode, iterations, elapsedTime, expected): void => {
				const result: PlaybackPosition = resolvePlaybackPosition(elapsedTime, DURATION, iterations, mode);

				expect(result).toEqual(expected);
			}
		);

		it("resolves an empty playable", (): void => {
			const result: PlaybackPosition = resolvePlaybackPosition(1000, 0, Infinity, "normal");

			expect(result).toEqual({
				position: 0,
				iterationIndex: 0,
				isReversed: false
			});
		});

		it("resolves an empty reverse playable", (): void => {
			const result: PlaybackPosition = resolvePlaybackPosition(1000, 0, 1, "reverse");

			expect(result).toEqual({
				position: 0,
				iterationIndex: 0,
				isReversed: true
			});
		});

		it("preserves fractional playback positions", (): void => {
			const result: PlaybackPosition = resolvePlaybackPosition(0.125, DURATION, 1, "normal");

			expect(result.position).toBe(0.125);
		});

		it.each([-1, NaN, Infinity, -Infinity])("rejects invalid elapsed time %s", (elapsedTime): void => {
			expect(() => {
				resolvePlaybackPosition(elapsedTime, DURATION, 1, "normal");
			}).toThrow(RangeError);
		});
	});
	describe("normalizeLoopMode", (): void => {
		it.each(["normal", "reverse", "pingPong"])("accepts supported mode %s", (mode): void => {
			expect(normalizeLoopMode(mode)).toBe(mode);
		});

		it.each(["", "alternate", "unknown"])("rejects unsupported mode %s", (mode): void => {
			expect(() => normalizeLoopMode(mode)).toThrow(RangeError);
		});

		it.each([null, undefined, 1, true, {}])("rejects non-string modes", (mode): void => {
			expect(() => normalizeLoopMode(mode)).toThrow(TypeError);
		});
	});

	describe("resolveSeekPosition", (): void => {
		it("resolves a normal timeline position", (): void => {
			const position: PlaybackPosition = resolveSeekPosition(2000, 5000, 1, "normal");

			expect(position).toEqual({
				position: 2000,
				iterationIndex: 0,
				isReversed: false
			});
		});

		it("preserves the requested position during reverse playback", (): void => {
			const position: PlaybackPosition = resolveSeekPosition(2000, 5000, 1, "reverse");

			expect(position).toEqual({
				position: 2000,
				iterationIndex: 0,
				isReversed: true
			});
		});

		it("resolves a position within a reversed ping-pong iteration", (): void => {
			const position: PlaybackPosition = resolveSeekPosition(7000, 5000, 3, "pingPong");

			expect(position).toEqual({
				position: 2000,
				iterationIndex: 1,
				isReversed: true
			});
		});

		it("resolves a position within an infinite loop", (): void => {
			const position: PlaybackPosition = resolveSeekPosition(12000, 5000, Infinity, "normal");

			expect(position).toEqual({
				position: 2000,
				iterationIndex: 2,
				isReversed: false
			});
		});
	});

	describe("resolveBackwardPlaybackPosition", (): void => {
		it("preserves positions within an iteration", (): void => {
			const position: PlaybackPosition = resolveBackwardPlaybackPosition(
				7000,
				BACKWARD_DURATION,
				BACKWARD_ITERATIONS,
				"normal"
			);

			expect(position).toEqual({
				position: 2000,
				iterationIndex: 1,
				isReversed: false
			});
		});

		it("preserves the beginning of the playback sequence", (): void => {
			const position: PlaybackPosition = resolveBackwardPlaybackPosition(
				0,
				BACKWARD_DURATION,
				BACKWARD_ITERATIONS,
				"normal"
			);

			expect(position).toEqual({
				position: 0,
				iterationIndex: 0,
				isReversed: false
			});
		});

		it("resolves iteration boundaries to the preceding normal iteration", (): void => {
			const position: PlaybackPosition = resolveBackwardPlaybackPosition(
				5000,
				BACKWARD_DURATION,
				BACKWARD_ITERATIONS,
				"normal"
			);

			expect(position).toEqual({
				position: 5000,
				iterationIndex: 0,
				isReversed: false
			});

			expect(getPlaybackElapsedTime(position, BACKWARD_DURATION)).toBe(5000);
		});

		it("resolves iteration boundaries to the preceding reversed iteration", (): void => {
			const position: PlaybackPosition = resolveBackwardPlaybackPosition(
				10000,
				BACKWARD_DURATION,
				BACKWARD_ITERATIONS,
				"pingPong"
			);

			expect(position).toEqual({
				position: 0,
				iterationIndex: 1,
				isReversed: true
			});

			expect(getPlaybackElapsedTime(position, BACKWARD_DURATION)).toBe(10000);
		});

		it("preserves the terminal position of a finite sequence", (): void => {
			const position: PlaybackPosition = resolveBackwardPlaybackPosition(
				15000,
				BACKWARD_DURATION,
				BACKWARD_ITERATIONS,
				"normal"
			);

			expect(position).toEqual({
				position: 5000,
				iterationIndex: 2,
				isReversed: false
			});
		});

		it("supports backward traversal of infinite sequences", (): void => {
			const position: PlaybackPosition = resolveBackwardPlaybackPosition(
				20000,
				BACKWARD_DURATION,
				Infinity,
				"normal"
			);

			expect(position).toEqual({
				position: 5000,
				iterationIndex: 3,
				isReversed: false
			});
		});
	});
});
