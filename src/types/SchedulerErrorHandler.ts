/**
 * Handles errors produced by scheduled callbacks.
 *
 * @param error - The error thrown or rejected by the callback.
 * @param id - The identifier of the registration that produced the error.
 */
export type SchedulerErrorHandler = (error: unknown, id: number) => void;
