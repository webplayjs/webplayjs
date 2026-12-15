import type { TimeSource } from "@/types/TimeSource";

const INITIAL_TIME: number = 0;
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
		if (this.startTime === null) {
			return this.pausedTime;
		}

		return this.timeSource() - this.startTime;
	}

	/**
	 * Indicates whether the clock is currently advancing.
	 */
	public get isRunning(): boolean {
		return this.startTime !== null;
	}

	/**
	 * Starts or resumes the clock from its current temporal position.
	 *
	 * Has no effect if the clock is already running.
	 */
	public start(): void {
		if (this.isRunning) {
			return;
		}

		this.startTime = this.timeSource() - this.pausedTime;
	}

	/**
	 * Pauses the clock and preserves its current temporal position.
	 *
	 * Has no effect if the clock is already paused.
	 */
	public pause(): void {
		if (!this.isRunning) {
			return;
		}

		this.pausedTime = this.currentTime;
		this.startTime = null;
	}

	/**
	 * Sets the temporal position without changing the running state.
	 *
	 * @param time - The target position in milliseconds.
	 * @throws {RangeError} If the time is negative or not finite.
	 */
	public seek(time: number): void {
		if (!Number.isFinite(time) || time < INITIAL_TIME) {
			throw new RangeError(INVALID_TIME_MESSAGE);
		}

		if (this.isRunning) {
			this.startTime = this.timeSource() - time;
		} else {
			this.pausedTime = time;
		}
	}

	/**
	 * Resets the temporal position to zero without changing the running state.
	 */
	public reset(): void {
		this.seek(INITIAL_TIME);
	}

	/**
	 * Pauses the clock and resets its temporal position to zero.
	 */
	public stop(): void {
		this.pause();
		this.reset();
	}

	private startTime: number | null = null;
	private pausedTime: number = INITIAL_TIME;
}
