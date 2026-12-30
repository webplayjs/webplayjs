import type { TimelineElementDeclaration } from "@/interfaces/TimelineElementDeclaration";
import type { TimelineAction } from "@/types/TimelineAction";

/**
 * Defines a function that registers an action or visual declaration
 * at a bound temporal position.
 *
 * @param action - The action or declaration to register.
 */
export type TimelineActionRegistrar = (action: TimelineAction | TimelineElementDeclaration) => void;
