import type { EventErrorHandler } from "@/types/EventErrorHandler";

/**
 * Defines the configuration of an event emitter.
 *
 * @typeParam T - A mapping of event names to their argument tuples.
 */
export interface EventEmitterOptions<T> {
	/**
	 * Handles synchronous listener exceptions and asynchronous rejections.
	 *
	 * Defaults to reporting errors through console.error.
	 * Errors produced by the handler itself are suppressed.
	 */
	onError?: EventErrorHandler<T>;
}
