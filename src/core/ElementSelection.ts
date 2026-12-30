import type { ElementAnimationOptions } from "@/interfaces/ElementAnimationOptions";
import type { ElementKeyframe } from "@/interfaces/ElementKeyframe";
import type { CSSProperties } from "@/types/CSSProperties";
import type { NormalizedCSSValue } from "@/types/NormalizedCSSValue";
import type { TimeValue } from "@/types/TimeValue";
import { normalizeCSSProperties } from "@/utils/cssNormalization";
import { normalizeMillis, toMillis } from "@/utils/timeConversion";

const INITIAL_TIME: number = 0;
const EMPTY_SIZE: number = 0;
const DEFAULT_EASING: string = "linear";

/**
 * Represents a reference to a selection of animated DOM elements.
 *
 * Temporal declarations are registered within the owning playable.
 */
export class ElementSelection {
	/**
	 * Creates an element selection with a bound keyframe registrar.
	 *
	 * @param registerKeyframe - The registrar associated with the selected elements.
	 * @param options - The default interpolation options for this selection.
	 */
	public constructor(
		private readonly registerKeyframe: (keyframe: ElementKeyframe) => void,
		options: ElementAnimationOptions = {}
	) {
		this.easing = options.easing ?? DEFAULT_EASING;
	}

	/**
	 * Registers CSS declarations at an absolute temporal position.
	 *
	 * Numeric values are expressed in seconds.
	 *
	 * @param time - The absolute temporal position.
	 * @param properties - The CSS declarations to reach at this position.
	 * @param options - The interpolation options for this keyframe.
	 * @returns This element selection.
	 * @throws {RangeError} If the time or a numeric CSS value is invalid.
	 * @throws {TypeError} If the provided declarations are invalid.
	 */
	public at(time: TimeValue, properties: CSSProperties, options: ElementAnimationOptions = {}): ElementSelection {
		return this.atMillis(toMillis(time), properties, options);
	}

	/**
	 * Registers CSS declarations at an absolute temporal position in milliseconds.
	 *
	 * Empty declarations do not register a keyframe.
	 *
	 * @param time - The absolute temporal position in milliseconds.
	 * @param properties - The CSS declarations to reach at this position.
	 * @param options - The interpolation options for this keyframe.
	 * @returns This element selection.
	 * @throws {RangeError} If the time or a numeric CSS value is invalid.
	 * @throws {TypeError} If the provided declarations are invalid.
	 */
	public atMillis(time: number, properties: CSSProperties, options: ElementAnimationOptions = {}): ElementSelection {
		const milliseconds: number = normalizeMillis(time);

		if (milliseconds < INITIAL_TIME) {
			throw new RangeError("Invalid element keyframe time.");
		}

		const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties(properties);

		if (normalized.size === EMPTY_SIZE) {
			return this;
		}

		this.registerKeyframe({
			time: milliseconds,
			properties: normalized,
			easing: options.easing ?? this.easing
		});

		return this;
	}

	private readonly easing: string;
}
