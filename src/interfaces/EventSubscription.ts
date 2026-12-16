import type { EventListener } from "@/types/EventListener";

export interface EventSubscription<T extends unknown[]> {
	readonly listener: EventListener<T>;
	readonly once: boolean;
}
