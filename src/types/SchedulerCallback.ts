/**
 * Defines a callback executed by the scheduler.
 *
 * @param timestamp - The shared timestamp of the current tick in milliseconds.
 * @param deltaTime - The elapsed time since registration or the previous execution.
 * @param id - The unique identifier of the registration.
 */
export type SchedulerCallback = (timestamp: number, deltaTime: number, id: number) => void | Promise<void>;
