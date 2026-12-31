/**
 * Defines structured CSS transformations.
 *
 * Numeric translations use pixels, numeric rotations and skews use
 * degrees, and numeric scales are unitless.
 *
 * Property insertion order determines the declared transformation order.
 */
export interface CSSTransform {
	/** Translates an element along one or two axes. */
	translate?: string | number;

	/** Translates an element along the X axis. */
	translateX?: string | number;

	/** Translates an element along the Y axis. */
	translateY?: string | number;

	/** Translates an element along the Z axis. */
	translateZ?: string | number;

	/** Scales an element along one or two axes. */
	scale?: string | number;

	/** Scales an element along the X axis. */
	scaleX?: string | number;

	/** Scales an element along the Y axis. */
	scaleY?: string | number;

	/** Scales an element along the Z axis. */
	scaleZ?: string | number;

	/** Rotates an element in two-dimensional space. */
	rotate?: string | number;

	/** Rotates an element around the X axis. */
	rotateX?: string | number;

	/** Rotates an element around the Y axis. */
	rotateY?: string | number;

	/** Rotates an element around the Z axis. */
	rotateZ?: string | number;

	/** Skews an element along one or two axes. */
	skew?: string | number;

	/** Skews an element along the X axis. */
	skewX?: string | number;

	/** Skews an element along the Y axis. */
	skewY?: string | number;

	/** Defines the perspective distance using pixels for numeric values. */
	perspective?: string | number;
}
