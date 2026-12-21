import type { Playable } from "@/core/Playable";
import { TimelineActionType } from "@/enums/TimelineActionType";
import type { TimelineActionRegistrar } from "@/types/TimelineActionRegistrar";
import type { TimelineCallback } from "@/types/TimelineCallback";
import type { TimeValue } from "@/types/TimeValue";

/**
 * Represents an immutable temporal reference within a playable.
 */
export class TimelinePoint {
	/**
	 * Creates a temporal reference with a bound action registrar.
	 *
	 * @param playable - The playable that owns the temporal reference.
	 * @param registerAction - The registrar bound to the temporal position.
	 */
	public constructor(
		private readonly playable: Playable,
		private readonly registerAction: TimelineActionRegistrar
	) {}

	/**
	 * Registers a persistent callback at this temporal position.
	 *
	 * @param callback - The callback to execute.
	 * @returns This temporal reference.
	 * @throws {TypeError} If the callback is not a function.
	 */
	public call(callback: TimelineCallback): TimelinePoint {
		return this.addTrigger(callback, false);
	}

	/**
	 * Registers a callback that executes only once.
	 *
	 * @param callback - The callback to execute.
	 * @returns This temporal reference.
	 * @throws {TypeError} If the callback is not a function.
	 */
	public once(callback: TimelineCallback): TimelinePoint {
		return this.addTrigger(callback, true);
	}

	/**
	 * Creates a new reference at an absolute temporal position.
	 *
	 * Numeric values are expressed in seconds.
	 *
	 * @param time - The temporal position.
	 * @param callback - An optional callback registered at the position.
	 * @returns A new temporal reference.
	 */
	public at(time: TimeValue, callback?: TimelineCallback): TimelinePoint {
		return this.playable.at(time, callback);
	}

	/**
	 * Creates a new reference at an absolute temporal position in milliseconds.
	 *
	 * @param time - The temporal position in milliseconds.
	 * @param callback - An optional callback registered at the position.
	 * @returns A new temporal reference.
	 */
	public atMillis(time: number, callback?: TimelineCallback): TimelinePoint {
		return this.playable.atMillis(time, callback);
	}

	private addTrigger(callback: TimelineCallback, once: boolean): TimelinePoint {
		if (typeof callback !== "function") {
			throw new TypeError("Timeline callback must be a function.");
		}

		this.registerAction({
			type: TimelineActionType.Trigger,
			callback,
			once
		});

		return this;
	}
}
