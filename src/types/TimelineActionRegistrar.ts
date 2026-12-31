import type { TimelineAction } from "@/types/TimelineAction";

/**
 * Defines a function that registers an action at a bound temporal position.
 *
 * @param action - The timeline action to register.
 */
export type TimelineActionRegistrar = (action: TimelineAction) => void;
