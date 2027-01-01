/**
 * Represents a CSS easing function.
 *
 * Provides autocomplete for predefined CSS easing keywords while allowing
 * custom easing functions and future CSS values.
 */
export type CSSEasing =
	| "linear"
	| "ease"
	| "ease-in"
	| "ease-out"
	| "ease-in-out"
	| "step-start"
	| "step-end"
	| (string & Record<never, never>);
