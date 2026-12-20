/**
 * Defines a callback invoked when an event is emitted.
 *
 * Listeners may execute synchronously or asynchronously without blocking
 * subsequent listener invocations while awaiting asynchronous operations.
 *
 * A listener may omit arguments that it does not need.
 *
 * @typeParam T - The argument tuple associated with the event.
 * @param args - The arguments provided by the emission.
 */
export type EventListener<T extends unknown[]> = (...args: T) => void | Promise<void>;
