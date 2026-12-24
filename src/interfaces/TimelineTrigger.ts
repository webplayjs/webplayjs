import type { TimelineActionType } from "@/enums/TimelineActionType";
import type { TimelineCallback } from "@/types/TimelineCallback";

/**
 * Represents a callback registered at a specific timeline position.
 */
export interface TimelineTrigger {
	readonly type: TimelineActionType.Trigger;
	readonly callback: TimelineCallback;
	readonly once: boolean;
}
