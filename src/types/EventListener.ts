export type EventListener<T extends unknown[]> = (...args: T) => void | Promise<void>;
