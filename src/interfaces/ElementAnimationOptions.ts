import type { CSSEasing } from "@/types/CSSEasing";

/**
 * Defines the interpolation options for element animations.
 */
export interface ElementAnimationOptions {
	/**
	 * The CSS easing function used to reach a declared keyframe.
	 *
	 * Defaults to linear when no selection-level easing is configured.
	 */
	easing?: CSSEasing;
}
