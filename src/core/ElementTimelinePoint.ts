import type { ElementSelection } from "@/core/ElementSelection";
import type { Playable } from "@/core/Playable";
import { TimelinePoint } from "@/core/TimelinePoint";
import type { ElementAnimationOptions } from "@/interfaces/ElementAnimationOptions";
import type { CSSProperties } from "@/types/CSSProperties";
import type { TimelineActionRegistrar } from "@/types/TimelineActionRegistrar";
import type { TimelineCallback } from "@/types/TimelineCallback";
import type { TimelineElementSelector } from "@/types/TimelineElementSelector";
import type { TimeValue } from "@/types/TimeValue";

/**
 * Represents an immutable temporal reference associated with selected elements.
 *
 * Preserves the element selection when creating new temporal references.
 */
export class ElementTimelinePoint extends TimelinePoint {
	/**
	 * Creates a temporal reference with an associated element selection.
	 *
	 * @param playable - The playable that owns the temporal reference.
	 * @param registerAction - The registrar bound to the temporal position.
	 * @param selectElement - The element selector bound to the temporal position.
	 * @param selection - The associated element selection.
	 */
	public constructor(
		playable: Playable,
		registerAction: TimelineActionRegistrar,
		selectElement: TimelineElementSelector,
		private readonly selection: ElementSelection
	) {
		super(playable, registerAction, selectElement);
	}

	/**
	 * Creates a new absolute temporal reference preserving the element selection.
	 *
	 * @param time - The absolute temporal position.
	 * @param value - Optional CSS declarations or a timeline callback.
	 * @param options - The interpolation options for CSS declarations.
	 * @returns A new element and temporal reference.
	 */
	public override at(
		time: TimeValue,
		value?: CSSProperties | TimelineCallback,
		options: ElementAnimationOptions = {}
	): ElementTimelinePoint {
		return this.selection.at(time, value, options);
	}

	/**
	 * Creates a new temporal reference in milliseconds preserving the selection.
	 *
	 * @param time - The absolute temporal position in milliseconds.
	 * @param value - Optional CSS declarations or a timeline callback.
	 * @param options - The interpolation options for CSS declarations.
	 * @returns A new element and temporal reference.
	 */
	public override atMillis(
		time: number,
		value?: CSSProperties | TimelineCallback,
		options: ElementAnimationOptions = {}
	): ElementTimelinePoint {
		return this.selection.atMillis(time, value, options);
	}

	/** @inheritdoc */
	public override onceAt(time: TimeValue, callback: TimelineCallback): ElementTimelinePoint {
		return this.selection.onceAt(time, callback);
	}

	/** @inheritdoc */
	public override onceAtMillis(time: number, callback: TimelineCallback): ElementTimelinePoint {
		return this.selection.onceAtMillis(time, callback);
	}
}
