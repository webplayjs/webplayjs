import type { TimelineChildAction } from "@/interfaces/TimelineChildAction";

/**
 * Executes a registered child playback instruction.
 *
 * @param action - The child playback instruction.
 * @param id - The identifier of the registered timeline entry.
 */
export type TimelineChildActionHandler = (action: TimelineChildAction, id: number) => void;
