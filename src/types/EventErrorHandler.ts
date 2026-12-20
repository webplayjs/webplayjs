import type { EventName } from "@/types/EventName";

/**
 * Defines a callback that handles event listener failures.
 *
 * The handler may execute synchronously or asynchronously.
 * Exceptions and rejected promises produced by the handler are suppressed.
 *
 * @typeParam T - A mapping of event names to their argument tuples.
 * @param error - The exception or rejection produced by the listener.
 * @param event - The event associated with the listener failure.
 */
export type EventErrorHandler<T> = (error: unknown, event: EventName<T>) => void | Promise<void>;
