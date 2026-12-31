/**
 * Represents a compiled native element animation effect.
 */
export interface ElementAnimationEffect {
	/** The native animation keyframes. */
	readonly keyframes: Keyframe[];

	/** The native animation timing options. */
	readonly options: KeyframeAnimationOptions &
		Required<Pick<KeyframeAnimationOptions, "delay" | "duration" | "easing" | "fill">>;
}
