import { describe, expect, it } from "vitest";

import { TimelineActionType } from "@/enums/TimelineActionType";

describe("TimelineActionType", (): void => {
	it("defines the marker action type", (): void => {
		expect(TimelineActionType.Marker).toBe("marker");
	});

	it("defines the trigger action type", (): void => {
		expect(TimelineActionType.Trigger).toBe("trigger");
	});

	it("defines the child action type", (): void => {
		expect(TimelineActionType.Child).toBe("child");
	});

	it("defines the self playback action type", (): void => {
		expect(TimelineActionType.Self).toBe("self");
	});
});
