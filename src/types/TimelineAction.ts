import type { TimelineChildAction } from "@/interfaces/TimelineChildAction";
import type { TimelineMarker } from "@/interfaces/TimelineMarker";
import type { TimelineSelfAction } from "@/interfaces/TimelineSelfAction";
import type { TimelineTrigger } from "@/interfaces/TimelineTrigger";

/**
 * Represents an action that can be registered in a timeline.
 */
export type TimelineAction = TimelineMarker | TimelineTrigger | TimelineChildAction | TimelineSelfAction;
