import type { NormalizedCSSValue } from "@/types/NormalizedCSSValue";

/**
 * Represents a visual declaration at a specific timeline position.
 */
export interface ElementKeyframe {
	/** The temporal position in milliseconds. */
	readonly time: number;

	/** The normalized CSS declarations. */
	readonly properties: ReadonlyMap<string, NormalizedCSSValue>;

	/** The easing used to reach the declared property values. */
	readonly easing: string;
}
