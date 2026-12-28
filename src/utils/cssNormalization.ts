import type { CSSTransform } from "@/interfaces/CSSTransform";
import type { CSSNumericProperty } from "@/types/CSSNumericProperty";
import type { NormalizedCSSValue } from "@/types/NormalizedCSSValue";

type NumericUnit = "px" | "deg" | "";

const CSS_NUMERIC_UNITS: Readonly<Record<CSSNumericProperty, NumericUnit>> = {
	top: "px",
	right: "px",
	bottom: "px",
	left: "px",
	width: "px",
	height: "px",
	minWidth: "px",
	minHeight: "px",
	maxWidth: "px",
	maxHeight: "px",
	margin: "px",
	marginTop: "px",
	marginRight: "px",
	marginBottom: "px",
	marginLeft: "px",
	padding: "px",
	paddingTop: "px",
	paddingRight: "px",
	paddingBottom: "px",
	paddingLeft: "px",
	borderWidth: "px",
	borderTopWidth: "px",
	borderRightWidth: "px",
	borderBottomWidth: "px",
	borderLeftWidth: "px",
	borderRadius: "px",
	borderTopLeftRadius: "px",
	borderTopRightRadius: "px",
	borderBottomLeftRadius: "px",
	borderBottomRightRadius: "px",
	outlineWidth: "px",
	outlineOffset: "px",
	fontSize: "px",
	letterSpacing: "px",
	wordSpacing: "px",
	textIndent: "px",
	gap: "px",
	rowGap: "px",
	columnGap: "px",
	flexBasis: "px",
	perspective: "px",
	opacity: "",
	zIndex: "",
	fontWeight: "",
	lineHeight: "",
	flex: "",
	flexGrow: "",
	flexShrink: "",
	order: "",
	scale: "",
	zoom: "",
	fillOpacity: "",
	strokeOpacity: ""
};

const TRANSFORM_NUMERIC_UNITS: Readonly<Record<keyof CSSTransform, NumericUnit>> = {
	translate: "px",
	translateX: "px",
	translateY: "px",
	translateZ: "px",
	scale: "",
	scaleX: "",
	scaleY: "",
	scaleZ: "",
	rotate: "deg",
	rotateX: "deg",
	rotateY: "deg",
	rotateZ: "deg",
	skew: "deg",
	skewX: "deg",
	skewY: "deg",
	perspective: "px"
};

const EMPTY_SIZE: number = 0;

const isRecord = (value: unknown): value is Record<string, unknown> => {
	return typeof value === "object" && value !== null && !Array.isArray(value);
};

const hasOwn = <T extends object>(object: T, property: string): property is keyof T & string => {
	return Object.hasOwn(object, property);
};

const normalizePropertyName = (property: string): string => {
	if (property.startsWith("--")) {
		return property;
	}

	if (property === "float") {
		return "cssFloat";
	}

	return property
		.replace(/^-(webkit|moz|ms|o)-/u, "$1-")
		.replace(/-[a-z]/gu, (match: string): string => match.replace("-", "").toUpperCase());
};

const normalizeNumericValue = (value: number, unit: NumericUnit): string => {
	if (!Number.isFinite(value)) {
		throw new RangeError("CSS numeric values must be finite.");
	}

	return `${value}${unit}`;
};

const normalizeTransform = (transform: unknown): ReadonlyMap<string, string> => {
	if (!isRecord(transform)) {
		throw new TypeError("Structured CSS transformations must be objects.");
	}

	const components: Map<string, string> = new Map();

	for (const [component, value] of Object.entries(transform)) {
		if (value === undefined) {
			continue;
		}

		if (!hasOwn(TRANSFORM_NUMERIC_UNITS, component)) {
			throw new TypeError(`Unsupported transformation component "${component}".`);
		}

		if (typeof value === "string") {
			components.set(component, value);
		} else if (typeof value === "number") {
			components.set(component, normalizeNumericValue(value, TRANSFORM_NUMERIC_UNITS[component]));
		} else {
			throw new TypeError(`Invalid value for transformation component "${component}".`);
		}
	}

	return components;
};

/**
 * Normalizes CSS declarations into browser-compatible values.
 *
 * Numeric values receive their corresponding CSS units, while textual
 * values are preserved without interpretation.
 *
 * Structured transformations retain their component insertion order.
 *
 * @param properties - The CSS declarations to normalize.
 * @returns The normalized CSS declarations.
 * @throws {TypeError} If a declaration has an unsupported value type.
 * @throws {RangeError} If a numeric value is not finite.
 */
export const normalizeCSSProperties = (properties: unknown): ReadonlyMap<string, NormalizedCSSValue> => {
	if (!isRecord(properties)) {
		throw new TypeError("CSS declarations must be an object.");
	}

	const normalized: Map<string, NormalizedCSSValue> = new Map();

	for (const [name, value] of Object.entries(properties)) {
		if (value === undefined) {
			continue;
		}

		const property: string = normalizePropertyName(name);

		if (typeof value === "string") {
			normalized.set(property, value);
		} else if (property === "transform") {
			const components: ReadonlyMap<string, string> = normalizeTransform(value);

			if (components.size !== EMPTY_SIZE) {
				normalized.set(property, components);
			}
		} else if (typeof value === "number" && hasOwn(CSS_NUMERIC_UNITS, property)) {
			normalized.set(property, normalizeNumericValue(value, CSS_NUMERIC_UNITS[property]));
		} else {
			throw new TypeError(`Invalid value for CSS property "${property}".`);
		}
	}

	return normalized;
};
