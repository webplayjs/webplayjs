import { describe, expect, it } from "vitest";

import { TimelinePlaybackOperation } from "@/enums/TimelinePlaybackOperation";

describe("TimelinePlaybackOperation", (): void => {
	it("defines the supported child playback operations", (): void => {
		expect(Object.values(TimelinePlaybackOperation)).toEqual([
			"play",
			"reverse",
			"loop",
			"pause",
			"stop",
			"seek",
			"finish"
		]);
	});
});
