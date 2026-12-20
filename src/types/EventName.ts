/**
 * Extracts the string-based event names from an event map.
 *
 * @typeParam T - The event map.
 */
export type EventName<T> = Extract<keyof T, string>;
