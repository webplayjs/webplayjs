import type { EventListener } from "@/types/EventListener";

/**
 * Represents an individual event listener subscription.
 *
 * @typeParam T - The argument tuple passed to the listener.
 */
export interface EventSubscription<T extends unknown[]> {
	/** The callback associated with the subscription. */
	readonly listener: EventListener<T>;

	/** Indicates whether the subscription is removed before its first invocation. */
	readonly once: boolean;
}
