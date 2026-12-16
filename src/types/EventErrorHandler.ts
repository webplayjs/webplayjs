import type { EventName } from "@/types/EventName";

export type EventErrorHandler<T> = (error: unknown, event: EventName<T>) => void | Promise<void>;
