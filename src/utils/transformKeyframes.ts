import type { ElementAnimationEffect } from "@/interfaces/ElementAnimationEffect";
import type { ElementKeyframe } from "@/interfaces/ElementKeyframe";
import type { NormalizedCSSValue } from "@/types/NormalizedCSSValue";
import { compilePropertyKeyframes } from "@/utils/cssKeyframes";

interface TransformComponentTrack {
	readonly index: number;
	readonly keyframes: ElementKeyframe[];
}

const INITIAL_TIME: number = 0;
const EMPTY_SIZE: number = 0;
const FIRST_COMPONENT_INDEX: number = 0;
const NO_COMPONENT_INDEX: number = -1;

const TRANSFORM_PROPERTY: string = "transform";
const IDENTITY_TRANSFORM: string = "none";
const DEFAULT_EASING: string = "linear";

const createComponentKeyframe = (time: number, value: string, easing: string): ElementKeyframe => ({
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
 * Components introduced after the initial position interpolate from
 * the neutral transformation.
 *
 * @param keyframes - The visual declarations in chronological order.
 * @param duration - The transformation block duration in milliseconds.
 * @returns The compiled native transformation effects.
 * @throws {TypeError} If the block contains a textual transformation.
 * @throws {RangeError} If the block lacks an explicit initial position or changes component order.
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

		if (tracks.size === EMPTY_SIZE && keyframe.time !== INITIAL_TIME) {
			throw new RangeError("A stable transformation block must start at zero.");
		}

		let previousIndex: number = NO_COMPONENT_INDEX;

		for (const [component, value] of transform) {
			let track: TransformComponentTrack | undefined = tracks.get(component);

			if (track === undefined) {
				track = {
					index: tracks.size,
					keyframes: []
				};

				if (keyframe.time > INITIAL_TIME) {
					track.keyframes.push(createComponentKeyframe(INITIAL_TIME, IDENTITY_TRANSFORM, DEFAULT_EASING));
				}

				tracks.set(component, track);
			} else {
				if (track.index < previousIndex) {
					throw new RangeError("A stable transformation block cannot reorder existing components.");
				}

				previousIndex = track.index;
			}

			track.keyframes.push(createComponentKeyframe(keyframe.time, `${component}(${value})`, keyframe.easing));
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
