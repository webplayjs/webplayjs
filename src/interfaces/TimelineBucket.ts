import type { TimelineEntry } from "@/interfaces/TimelineEntry";

/**
 * Groups timeline entries registered at the same temporal position.
 */
export interface TimelineBucket {
	readonly time: number;
	readonly entries: Map<number, TimelineEntry>;
}
