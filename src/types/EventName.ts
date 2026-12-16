export type EventName<T> = Extract<keyof T, string>;
