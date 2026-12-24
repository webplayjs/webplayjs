import { describe, expect, it } from "vitest";

import { TimelineChildOperation } from "@/enums/TimelineChildOperation";

describe("TimelineChildOperation", (): void => {
	it("defines the supported child playback operations", (): void => {
		expect(Object.values(TimelineChildOperation)).toEqual([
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
