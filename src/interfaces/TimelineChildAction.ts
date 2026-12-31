import type { Playable } from "@/core/Playable";
import type { TimelineActionType } from "@/enums/TimelineActionType";
import type { TimelinePlaybackCommand } from "@/types/TimelinePlaybackCommand";

/**
 * Represents a scheduled playback instruction targeting a direct child.
 */
export interface TimelineChildAction {
	readonly type: TimelineActionType.Child;
	readonly child: Playable;
	readonly command: TimelinePlaybackCommand;
}
