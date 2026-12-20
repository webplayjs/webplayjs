import { describe, expect, it } from "vitest";

import { PlaybackState } from "@/enums/PlaybackState";

describe("PlaybackState", (): void => {
	it("defines the supported playback states", (): void => {
		const states: PlaybackState[] = Object.values(PlaybackState);

		expect(states).toEqual(["stopped", "playing", "paused", "finished"]);
	});
});
