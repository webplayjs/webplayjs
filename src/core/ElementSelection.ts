import type { ElementTimelinePoint } from "@/core/ElementTimelinePoint";
import type { ElementAnimationOptions } from "@/interfaces/ElementAnimationOptions";
import type { CSSProperties } from "@/types/CSSProperties";
import type { TimelineCallback } from "@/types/TimelineCallback";
import type { TimeValue } from "@/types/TimeValue";
import { normalizeMillis, toMillis } from "@/utils/timeConversion";

const INITIAL_TIME: number = 0;

/**
 * Represents a reference to a selection of animated DOM elements.
 *
 * Temporal declarations are registered within the owning playable.
 */
export class ElementSelection {
	/**
	 * Creates an element selection with a bound temporal reference factory.
	 *
	 * @param createPoint - The factory associated with the selected elements.
	 */
	public constructor(
		private readonly createPoint: (
			time: number,
			value: CSSProperties | TimelineCallback | undefined,
			options: ElementAnimationOptions,
			once: boolean
		) => ElementTimelinePoint
	) {}

	/**
	 * Creates an absolute temporal reference for the selected elements.
	 *
	 * Numeric values are expressed in seconds.
	 * Omitting the value registers a temporal marker.
	 *
	 * @param time - The absolute temporal position.
	 * @param value - Optional CSS declarations or a timeline callback.
	 * @param options - The interpolation options for CSS declarations.
	 * @returns A new element and temporal reference.
	 * @throws {RangeError} If the time or a numeric CSS value is invalid.
	 * @throws {TypeError} If the provided declarations are invalid.
	 */
	public at(
		time: TimeValue,
		value?: CSSProperties | TimelineCallback,
		options: ElementAnimationOptions = {}
	): ElementTimelinePoint {
		return this.atMillis(toMillis(time), value, options);
	}

	/**
	 * Creates an absolute temporal reference in milliseconds.
	 *
	 * Empty CSS declarations do not register a keyframe.
	 *
	 * @param time - The absolute temporal position in milliseconds.
	 * @param value - Optional CSS declarations or a timeline callback.
	 * @param options - The interpolation options for CSS declarations.
	 * @returns A new element and temporal reference.
	 * @throws {RangeError} If the time or a numeric CSS value is invalid.
	 * @throws {TypeError} If the provided declarations are invalid.
	 */
	public atMillis(
		time: number,
		value?: CSSProperties | TimelineCallback,
		options: ElementAnimationOptions = {}
	): ElementTimelinePoint {
		return this.createReference(time, value, options, false);
	}

	/**
	 * Registers a one-shot callback while preserving the element selection.
	 *
	 * Numeric values are expressed in seconds.
	 *
	 * @param time - The absolute temporal position.
	 * @param callback - The callback to execute once.
	 * @returns A new element and temporal reference.
	 * @throws {RangeError} If the temporal position is invalid.
	 * @throws {TypeError} If the callback is not a function.
	 */
	public onceAt(time: TimeValue, callback: TimelineCallback): ElementTimelinePoint {
		return this.onceAtMillis(toMillis(time), callback);
	}

	/**
	 * Registers a one-shot callback in milliseconds while preserving the selection.
	 *
	 * @param time - The absolute temporal position in milliseconds.
	 * @param callback - The callback to execute once.
	 * @returns A new element and temporal reference.
	 * @throws {RangeError} If the temporal position is invalid.
	 * @throws {TypeError} If the callback is not a function.
	 */
	public onceAtMillis(time: number, callback: TimelineCallback): ElementTimelinePoint {
		if (typeof callback !== "function") {
			throw new TypeError("Timeline callback must be a function.");
		}

		return this.createReference(time, callback, {}, true);
	}

	private createReference(
		time: number,
		value: CSSProperties | TimelineCallback | undefined,
		options: ElementAnimationOptions,
		once: boolean
	): ElementTimelinePoint {
		const milliseconds: number = normalizeMillis(time);

		if (milliseconds < INITIAL_TIME) {
			throw new RangeError("Invalid element keyframe time.");
		}

		return this.createPoint(milliseconds, value, options, once);
	}
}
