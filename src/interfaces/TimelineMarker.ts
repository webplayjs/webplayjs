import type { TimelineActionType } from "@/enums/TimelineActionType";

/**
 * Represents a temporal marker without executable behavior.
 */
export interface TimelineMarker {
	readonly type: TimelineActionType.Marker;
}
