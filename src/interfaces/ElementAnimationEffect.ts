/**
 * Represents a compiled native element animation effect.
 */
export interface ElementAnimationEffect {
	/** The native animation keyframes. */
	readonly keyframes: Keyframe[];

	/** The native animation timing options. */
	readonly options: KeyframeAnimationOptions & {
		delay: number;
		duration: number;
		easing: string;
		fill: "both" | "forwards";
	};
}
