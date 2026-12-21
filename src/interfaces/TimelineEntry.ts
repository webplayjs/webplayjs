import type { TimelineAction } from "@/types/TimelineAction";

/**
 * Associates a timeline action with an identifier and a temporal position.
 */
export interface TimelineEntry {
	readonly id: number;
	readonly time: number;
	readonly action: TimelineAction;
}
