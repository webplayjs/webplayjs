import type { TimelineActionType } from "@/enums/TimelineActionType";
import type { TimelinePlaybackCommand } from "@/types/TimelinePlaybackCommand";

/**
 * Represents a scheduled playback instruction targeting the owning playable.
 */
export interface TimelineSelfAction {
	readonly type: TimelineActionType.Self;
	readonly command: TimelinePlaybackCommand;
}
