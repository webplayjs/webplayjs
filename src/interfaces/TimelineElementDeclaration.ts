import type { ElementAnimationOptions } from "@/interfaces/ElementAnimationOptions";
import type { CSSProperties } from "@/types/CSSProperties";

/**
 * Defines a visual declaration associated with a temporal reference.
 */
export interface TimelineElementDeclaration {
	readonly target: Element | string;
	readonly properties: CSSProperties;
	readonly options: ElementAnimationOptions;
}
