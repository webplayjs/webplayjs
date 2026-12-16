import type { EventErrorHandler } from "@/types/EventErrorHandler";

export interface EventEmitterOptions<T> {
	onError?: EventErrorHandler<T>;
}
