import type { ElementAnimationEffect } from "@/interfaces/ElementAnimationEffect";
import type { ElementKeyframe } from "@/interfaces/ElementKeyframe";
import type { NormalizedCSSValue } from "@/types/NormalizedCSSValue";
import { compilePropertyKeyframes } from "@/utils/cssKeyframes";

interface TransformComponentTrack {
	readonly index: number;
	readonly keyframes: ElementKeyframe[];
}

interface StructuredDeclaration {
	readonly components: ReadonlyMap<string, string>;
	readonly easing: string;
}

interface TransformPoint {
	readonly time: number;
	readonly structured: StructuredDeclaration[];
	textual: string | null;
	easing: string;
	reset: boolean;
}

interface TextualTransformBlock {
	readonly kind: "textual";
	readonly startTime: number;
	readonly keyframes: ElementKeyframe[];
}

interface StructuredTransformBlock {
	readonly kind: "structured";
	readonly startTime: number;
	readonly keyframes: ElementKeyframe[];
	components: ReadonlyMap<string, string>;
}

interface ResolvedStructuredPoint {
	readonly components: ReadonlyMap<string, string>;
	readonly easings: ReadonlyMap<string, string>;
}

type TransformBlock = TextualTransformBlock | StructuredTransformBlock;

const INITIAL_TIME: number = 0;
const EMPTY_SIZE: number = 0;
const FIRST_COMPONENT_INDEX: number = 0;
const NO_COMPONENT_INDEX: number = -1;
const SINGLE_COMPONENT_COUNT: number = 1;

const TRANSFORM_PROPERTY: string = "transform";
const IDENTITY_TRANSFORM: string = "none";
const DEFAULT_EASING: string = "linear";

const createTransformKeyframe = (time: number, value: NormalizedCSSValue, easing: string): ElementKeyframe => ({
	time,
	properties: new Map<string, NormalizedCSSValue>([[TRANSFORM_PROPERTY, value]]),
	easing
});

/**
 * Compiles a structured transformation block with stable component order.
 *
 * The first component replaces the underlying transformation, while
 * subsequent components are composed additively.
 *
 * When the first component has no explicit initial value, its initial
 * transformation is resolved by the native animation engine.
 *
 * Additional components without an explicit initial value interpolate
 * from the neutral transformation.
 *
 * @param keyframes - The visual declarations in chronological order.
 * @param duration - The transformation block duration in milliseconds.
 * @returns The compiled native transformation effects.
 * @throws {TypeError} If the block contains a textual transformation.
 * @throws {RangeError} If the block changes component order.
 */
export const compileStableTransformBlock = (
	keyframes: readonly ElementKeyframe[],
	duration: number
): readonly ElementAnimationEffect[] => {
	const tracks: Map<string, TransformComponentTrack> = new Map();

	for (const keyframe of keyframes) {
		const transform: NormalizedCSSValue | undefined = keyframe.properties.get(TRANSFORM_PROPERTY);

		if (transform === undefined) {
			continue;
		}

		if (typeof transform === "string") {
			throw new TypeError("Stable transformation blocks require structured transformations.");
		}

		let previousIndex: number = NO_COMPONENT_INDEX;

		for (const [component, value] of transform) {
			let track: TransformComponentTrack | undefined = tracks.get(component);

			if (track === undefined) {
				track = {
					index: tracks.size,
					keyframes: []
				};

				if (keyframe.time > INITIAL_TIME && track.index !== FIRST_COMPONENT_INDEX) {
					track.keyframes.push(createTransformKeyframe(INITIAL_TIME, IDENTITY_TRANSFORM, DEFAULT_EASING));
				}

				tracks.set(component, track);
			} else {
				if (track.index < previousIndex) {
					throw new RangeError("A stable transformation block cannot reorder existing components.");
				}

				previousIndex = track.index;
			}

			track.keyframes.push(createTransformKeyframe(keyframe.time, `${component}(${value})`, keyframe.easing));
		}
	}

	const effects: ElementAnimationEffect[] = [];

	for (const track of tracks.values()) {
		const componentEffects: readonly ElementAnimationEffect[] = compilePropertyKeyframes(track.keyframes, duration);

		for (const effect of componentEffects) {
			effects.push({
				keyframes: effect.keyframes,
				options: {
					...effect.options,
					composite: track.index === FIRST_COMPONENT_INDEX ? "replace" : "add"
				}
			});
		}
	}

	return effects;
};

const collectTransformPoints = (keyframes: readonly ElementKeyframe[]): readonly TransformPoint[] => {
	const points: Map<number, TransformPoint> = new Map();

	for (const keyframe of keyframes) {
		const transform: NormalizedCSSValue | undefined = keyframe.properties.get(TRANSFORM_PROPERTY);

		if (transform === undefined) {
			continue;
		}

		let point: TransformPoint | undefined = points.get(keyframe.time);

		if (point === undefined) {
			point = {
				time: keyframe.time,
				structured: [],
				textual: null,
				easing: keyframe.easing,
				reset: false
			};

			points.set(keyframe.time, point);
		}

		point.easing = keyframe.easing;

		if (typeof transform === "string") {
			point.structured.length = EMPTY_SIZE;
			point.textual = transform;
			point.reset = true;
		} else {
			point.textual = null;

			point.structured.push({
				components: transform,
				easing: keyframe.easing
			});
		}
	}

	return [...points.values()];
};

const serializeTransform = (components: ReadonlyMap<string, string>): string => {
	return Array.from(components, ([component, value]): string => `${component}(${value})`).join(" ");
};

const updateComponents = (components: Map<string, string>, declaration: StructuredDeclaration): void => {
	const updates: [string, string][] = Array.from(declaration.components.entries());

	const existing: [string, string][] = updates.filter(([component]): boolean => components.has(component));

	const currentOrder: string[] = Array.from(components.keys()).filter((component): boolean =>
		declaration.components.has(component)
	);

	const reordered: boolean = existing.some(([component], index): boolean => component !== currentOrder[index]);

	if (!reordered) {
		for (const [component, value] of updates) {
			components.set(component, value);
		}

		return;
	}

	const additions: [string, string][] = updates.filter(([component]): boolean => !components.has(component));

	const entries: [string, string][] = Array.from(components.entries()).flatMap(
		([component, value]): [string, string][] =>
			declaration.components.has(component)
				? existing.splice(FIRST_COMPONENT_INDEX, SINGLE_COMPONENT_COUNT)
				: [[component, value]]
	);

	components.clear();

	for (const [component, value] of [...entries, ...additions]) {
		components.set(component, value);
	}
};

const resolveStructuredPoint = (
	previousComponents: ReadonlyMap<string, string>,
	point: TransformPoint
): ResolvedStructuredPoint => {
	const components: Map<string, string> = new Map(previousComponents);
	const easings: Map<string, string> = new Map();

	for (const declaration of point.structured) {
		updateComponents(components, declaration);

		for (const component of declaration.components.keys()) {
			easings.set(component, declaration.easing);
		}
	}

	return {
		components,
		easings
	};
};

const hasOrderChanged = (previous: ReadonlyMap<string, string>, current: ReadonlyMap<string, string>): boolean => {
	const currentOrder: string[] = Array.from(current.keys());

	return Array.from(previous.keys()).some((component, index): boolean => component !== currentOrder[index]);
};

const createTextualBlock = (startTime: number, initialValue: string | null): TextualTransformBlock => {
	const keyframes: ElementKeyframe[] = [];

	if (initialValue !== null) {
		keyframes.push(createTransformKeyframe(INITIAL_TIME, initialValue, DEFAULT_EASING));
	}

	return {
		kind: "textual",
		startTime,
		keyframes
	};
};

const createStructuredBlock = (point: TransformPoint, resolved: ResolvedStructuredPoint): StructuredTransformBlock => ({
	kind: "structured",
	startTime: point.time,
	keyframes: [createTransformKeyframe(INITIAL_TIME, resolved.components, DEFAULT_EASING)],
	components: resolved.components
});

const appendStructuredPoint = (
	block: StructuredTransformBlock,
	point: TransformPoint,
	resolved: ResolvedStructuredPoint
): void => {
	for (const [component, value] of resolved.components) {
		const easing: string | undefined = resolved.easings.get(component);

		if (easing === undefined) {
			continue;
		}

		block.keyframes.push(
			createTransformKeyframe(point.time - block.startTime, new Map([[component, value]]), easing)
		);
	}

	block.components = resolved.components;
};

const compileBlock = (block: TransformBlock, endTime: number): readonly ElementAnimationEffect[] => {
	const duration: number = endTime - block.startTime;

	const effects: readonly ElementAnimationEffect[] =
		block.kind === "structured"
			? compileStableTransformBlock(block.keyframes, duration)
			: compilePropertyKeyframes(block.keyframes, duration);

	if (block.startTime === INITIAL_TIME) {
		return effects;
	}

	return effects.map((effect): ElementAnimationEffect => ({
		keyframes: effect.keyframes,
		options: {
			...effect.options,
			delay: effect.options.delay + block.startTime,
			fill: "forwards"
		}
	}));
};

/**
 * Compiles textual and structured transformations into native animation effects.
 *
 * Full transformation transitions connect independent structured blocks
 * and interpolate explicit component order changes.
 *
 * Components omitted during reordering retain their previously declared
 * values and positions.
 *
 * An implicit initial value is delegated to the native animation engine.
 *
 * @param keyframes - The visual declarations in chronological order.
 * @param duration - The animation duration in milliseconds.
 * @returns The compiled native transformation effects.
 */
export const compileTransformKeyframes = (
	keyframes: readonly ElementKeyframe[],
	duration: number
): readonly ElementAnimationEffect[] => {
	const points: readonly TransformPoint[] = collectTransformPoints(keyframes);
	const effects: ElementAnimationEffect[] = [];

	let block: TransformBlock | null = null;
	let previousTime: number = INITIAL_TIME;

	for (const point of points) {
		if (point.textual !== null) {
			if (block === null) {
				block = createTextualBlock(INITIAL_TIME, null);
			} else if (block.kind === "structured") {
				effects.push(...compileBlock(block, previousTime));

				block = createTextualBlock(previousTime, serializeTransform(block.components));
			}

			block.keyframes.push(createTransformKeyframe(point.time - block.startTime, point.textual, point.easing));
		} else if (block === null) {
			block = {
				kind: "structured",
				startTime: INITIAL_TIME,
				keyframes: [],
				components: new Map()
			};

			appendStructuredPoint(block, point, resolveStructuredPoint(block.components, point));
		} else {
			const previousComponents: ReadonlyMap<string, string> =
				block.kind === "structured" && !point.reset ? block.components : new Map();

			const resolved: ResolvedStructuredPoint = resolveStructuredPoint(previousComponents, point);

			if (
				block.kind === "structured" &&
				!point.reset &&
				!hasOrderChanged(block.components, resolved.components)
			) {
				appendStructuredPoint(block, point, resolved);
			} else {
				const nextBlock: StructuredTransformBlock = createStructuredBlock(point, resolved);

				if (block.kind === "structured") {
					effects.push(...compileBlock(block, previousTime));

					block = createTextualBlock(previousTime, serializeTransform(block.components));
				}

				block.keyframes.push(
					createTransformKeyframe(
						point.time - block.startTime,
						serializeTransform(nextBlock.components),
						point.easing
					)
				);

				effects.push(...compileBlock(block, point.time));

				block = nextBlock;
			}
		}

		previousTime = point.time;
	}

	if (block !== null) {
		effects.push(...compileBlock(block, duration));
	}

	return effects;
};
