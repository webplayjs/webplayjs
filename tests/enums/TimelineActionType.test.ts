import { describe, expect, it } from "vitest";

import { TimelineActionType } from "@/enums/TimelineActionType";

describe("TimelineActionType", (): void => {
	it("defines the marker action type", (): void => {
		expect(TimelineActionType.Marker).toBe("marker");
	});

	it("defines the trigger action type", (): void => {
		expect(TimelineActionType.Trigger).toBe("trigger");
	});
});
