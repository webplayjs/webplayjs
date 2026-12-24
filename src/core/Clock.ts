import type { TimeSource } from "@/types/TimeSource";

const INITIAL_TIME: number = 0;
const FORWARD_DIRECTION: number = 1;
const BACKWARD_DIRECTION: number = -1;

const INVALID_TIME_MESSAGE: string = "Invalid clock time.";

/**
 * Maintains a controllable temporal position using a monotonic time source.
 *
 * All temporal values are expressed in milliseconds and preserve
 * the precision provided by the time source.
 */
export class Clock {
	/**
	 * Creates a paused clock with an initial temporal position of zero.
	 *
	 * @param timeSource - The temporal source used to calculate elapsed time.
	 */
	public constructor(private readonly timeSource: TimeSource = (): number => performance.now()) {}

	/**
	 * Returns the current temporal position in milliseconds.
	 */
	public get currentTime(): number {
		return this.getTimeAt();
	}

	/**
	 * Indicates whether the clock is currently advancing.
	 */
	public get isRunning(): boolean {
		return this.startTime !== null;
	}

	/**
	 * Indicates whether the temporal position decreases as time advances.
	 */
	public get isBackward(): boolean {
		return this.direction === BACKWARD_DIRECTION;
	}

	/**
	 * Returns the temporal position at a specified source timestamp.
	 *
	 * The resulting position may be negative when backward progression
	 * exceeds the initial temporal position.
	 *
	 * @param timestamp - A timestamp from the clock's monotonic time source.
	 * Defaults to reading the current time source.
	 * @returns The temporal position in milliseconds.
	 */
	public getTimeAt(timestamp?: number): number {
		if (this.startTime === null) {
			return this.pausedTime;
		}

		const sourceTimestamp: number = timestamp ?? this.timeSource();

		return this.isBackward ? this.startTime - sourceTimestamp : sourceTimestamp - this.startTime;
	}

	/**
	 * Calculates the source timestamp corresponding to a temporal position.
	 *
	 * When paused, assumes progression resumes at the reference timestamp.
	 *
	 * @param time - The target temporal position in milliseconds.
	 * @param timestamp - The reference source timestamp.
	 * @returns The corresponding source timestamp.
	 */
	public getTimestampFor(time: number, timestamp: number): number {
		const referenceTime: number = this.startTime ?? timestamp - this.pausedTime * this.direction;

		return referenceTime + time * this.direction;
	}

	/**
	 * Changes the direction of temporal progression.
	 *
	 * Preserves the current temporal position and running state.
	 * Has no effect if the requested direction is already configured.
	 *
	 * @param backward - Whether the temporal position progresses backwards.
	 * @param timestamp - The optional source timestamp at which the direction changes.
	 */
	public setBackward(backward: boolean, timestamp?: number): void {
		const direction: number = backward ? BACKWARD_DIRECTION : FORWARD_DIRECTION;

		if (this.direction === direction) {
			return;
		}

		if (this.startTime !== null) {
			const sourceTimestamp: number = timestamp ?? this.timeSource();
			const currentTime: number = this.getTimeAt(sourceTimestamp);

			this.startTime = sourceTimestamp - currentTime * direction;
		}

		this.direction = direction;
	}

	/**
	 * Starts or resumes the clock from its current temporal position.
	 *
	 * Has no effect if the clock is already running.
	 *
	 * @param timestamp - The optional source timestamp at which playback starts.
	 */
	public start(timestamp?: number): void {
		if (this.isRunning) {
			return;
		}

		this.startTime = (timestamp ?? this.timeSource()) - this.pausedTime * this.direction;
	}

	/**
	 * Pauses the clock and preserves its current temporal position.
	 *
	 * Has no effect if the clock is already paused.
	 *
	 * @param timestamp - The optional source timestamp at which playback pauses.
	 */
	public pause(timestamp?: number): void {
		if (!this.isRunning) {
			return;
		}

		this.pausedTime = this.getTimeAt(timestamp);
		this.startTime = null;
	}

	/**
	 * Sets the temporal position without changing the running state or direction.
	 *
	 * @param time - The target position in milliseconds.
	 * @param timestamp - The optional source timestamp at which the position is set.
	 * @throws {RangeError} If the time is negative or not finite.
	 */
	public seek(time: number, timestamp?: number): void {
		if (!Number.isFinite(time) || time < INITIAL_TIME) {
			throw new RangeError(INVALID_TIME_MESSAGE);
		}

		if (this.isRunning) {
			this.startTime = (timestamp ?? this.timeSource()) - time * this.direction;
		} else {
			this.pausedTime = time;
		}
	}

	/**
	 * Resets the temporal position to zero without changing the running state or direction.
	 *
	 * @param timestamp - The optional source timestamp at which the clock resets.
	 */
	public reset(timestamp?: number): void {
		this.seek(INITIAL_TIME, timestamp);
	}

	/**
	 * Pauses the clock and resets its temporal position to zero.
	 *
	 * Preserves the configured temporal direction.
	 */
	public stop(): void {
		this.pause();
		this.reset();
	}

	private startTime: number | null = null;
	private pausedTime: number = INITIAL_TIME;
	private direction: number = FORWARD_DIRECTION;
}
