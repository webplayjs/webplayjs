/**
 * Defines a synchronous playback evaluation callback.
 *
 * @param deadline - The scheduled source timestamp in milliseconds.
 * @param timestamp - The shared scheduler timestamp in milliseconds.
 */
export type PlaybackDeadlineCallback = (deadline: number, timestamp: number) => void;
