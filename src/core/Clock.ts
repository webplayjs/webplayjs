const INITIAL_TIME: number = 0;
const INVALID_TIME_MESSAGE: string = "Invalid clock time.";

/**
 * Maintains the current time of a playback sequence.
 */
export class Clock {
	/**
	 * Returns the current time in milliseconds.
	 */
	public get currentTime(): number {
		return this.time;
	}

	/**
	 * Advances the clock by the specified number of milliseconds.
	 *
	 * @param deltaTime - The time offset in milliseconds.
	 */
	public advance(deltaTime: number): void {
		this.seek(this.time + deltaTime);
	}

	/**
	 * Sets the current time in milliseconds.
	 *
	 * @param time - The target time in milliseconds.
	 * @throws {RangeError} If the target time is invalid.
	 */
	public seek(time: number): void {
		if (!Number.isFinite(time) || time < INITIAL_TIME) {
			throw new RangeError(INVALID_TIME_MESSAGE);
		}

		this.time = time;
	}

	/**
	 * Resets the clock to its initial time.
	 */
	public reset(): void {
		this.time = INITIAL_TIME;
	}

	private time: number = INITIAL_TIME;
}
