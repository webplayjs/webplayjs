import type { CSSTransform } from "@/interfaces/CSSTransform";
import type { CSSNumericProperty } from "@/types/CSSNumericProperty";

type CSSPropertyName = Exclude<
	{
		[Property in keyof CSSStyleDeclaration]: Property extends string
			? CSSStyleDeclaration[Property] extends string
				? Property
				: never
			: never;
	}[keyof CSSStyleDeclaration],
	"cssText"
>;

type CSSKebabCase<Value extends string> = Value extends `${infer Character}${infer Remaining}`
	? Character extends Lowercase<Character>
		? `${Character}${CSSKebabCase<Remaining>}`
		: `-${Lowercase<Character>}${CSSKebabCase<Remaining>}`
	: Value;

type CSSPropertyAlias<Property extends string> = Property extends "cssFloat"
	? "float"
	: Property extends `webkit${string}`
		? `-${CSSKebabCase<Property>}`
		: CSSKebabCase<Property>;

type CSSPropertyValue<Property extends string> = Property extends "transform"
	? string | CSSTransform
	: Property extends CSSNumericProperty
		? string | number
		: string;

/**
 * Defines CSS declarations supported by element animations.
 *
 * Standard property names are derived from the native CSSOM declarations.
 * Both camelCase and kebab-case property names are supported.
 *
 * Selected properties accept numeric shorthand values, while transform
 * accepts either a CSS string or a structured transformation.
 *
 * Custom CSS properties accept string values.
 */
export type CSSProperties = {
	[Property in CSSPropertyName as Property | CSSPropertyAlias<Property>]?: CSSPropertyValue<Property>;
} & {
	[Property in `--${string}`]?: string;
};
