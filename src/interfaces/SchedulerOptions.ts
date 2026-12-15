import type { SchedulerEnvironment } from "@/interfaces/SchedulerEnvironment";
import type { SchedulerErrorHandler } from "@/types/SchedulerErrorHandler";
import type { TimeSource } from "@/types/TimeSource";

/**
 * Defines the configurable behavior of a scheduler.
 */
export interface SchedulerOptions {
	/** The background tick interval in milliseconds. Defaults to 100. */
	backgroundInterval?: number;

	/** The monotonic temporal source. Defaults to performance.now(). */
	timeSource?: TimeSource;

	/** The execution environment. Defaults to the native browser environment. */
	environment?: SchedulerEnvironment;

	/** The callback error handler. Defaults to console.error(). */
	onError?: SchedulerErrorHandler;
}
