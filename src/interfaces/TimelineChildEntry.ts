import type { TimelineChildAction } from "@/interfaces/TimelineChildAction";
import type { TimelineEntry } from "@/interfaces/TimelineEntry";

/**
 * Represents a timeline entry containing a child playback instruction.
 */
export interface TimelineChildEntry extends TimelineEntry {
	readonly action: TimelineChildAction;
}
