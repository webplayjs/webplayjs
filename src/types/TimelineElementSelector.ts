import type { ElementTimelinePoint } from "@/core/ElementTimelinePoint";
import type { ElementAnimationOptions } from "@/interfaces/ElementAnimationOptions";
import type { CSSProperties } from "@/types/CSSProperties";

/**
 * Creates an element reference bound to a temporal position.
 *
 * @param target - A DOM element or CSS selector.
 * @param properties - Optional CSS declarations at the bound position.
 * @param options - The interpolation options for the element selection.
 * @returns The resulting element and temporal reference.
 */
export type TimelineElementSelector = (
	target: Element | string,
	properties: CSSProperties | undefined,
	options: ElementAnimationOptions
) => ElementTimelinePoint;
