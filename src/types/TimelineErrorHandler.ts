import type { TimelineEntry } from "@/interfaces/TimelineEntry";

/**
 * Defines a handler for errors produced by timeline callbacks.
 *
 * @param error - The error produced during callback execution.
 * @param entry - The timeline entry associated with the error.
 */
export type TimelineErrorHandler = (error: unknown, entry: TimelineEntry) => void | Promise<void>;
