/**
 * Defines the execution environment required by the scheduler.
 *
 * Implementations must schedule callbacks asynchronously and provide
 * consistent cancellation and visibility notification mechanisms.
 */
export interface SchedulerEnvironment {
	/**
	 * Requests an animation frame.
	 *
	 * @param callback - The callback to execute.
	 * @returns The animation frame identifier.
	 */
	requestAnimationFrame(callback: () => void): number;

	/**
	 * Cancels a pending animation frame.
	 *
	 * @param id - The animation frame identifier.
	 */
	cancelAnimationFrame(id: number): void;

	/**
	 * Schedules a callback after a specified delay.
	 *
	 * @param callback - The callback to execute.
	 * @param delay - The delay in milliseconds.
	 * @returns The timeout identifier.
	 */
	setTimeout(callback: () => void, delay: number): number;

	/**
	 * Cancels a pending timeout.
	 *
	 * @param id - The timeout identifier.
	 */
	clearTimeout(id: number): void;

	/**
	 * Queues a callback for asynchronous microtask execution.
	 *
	 * @param callback - The callback to execute.
	 */
	queueMicrotask(callback: () => void): void;

	/**
	 * Indicates whether the execution environment is currently visible.
	 */
	isVisible(): boolean;

	/**
	 * Registers a visibility change listener.
	 *
	 * @param callback - The listener to register.
	 */
	addVisibilityListener(callback: () => void): void;

	/**
	 * Removes a previously registered visibility change listener.
	 *
	 * @param callback - The listener to remove.
	 */
	removeVisibilityListener(callback: () => void): void;
}
