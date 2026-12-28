import type { ElementAnimationEffect } from "@/interfaces/ElementAnimationEffect";
import type { ElementKeyframe } from "@/interfaces/ElementKeyframe";

interface PropertyKeyframe {
	readonly time: number;
	readonly value: string;
	readonly easing: string;
}

type PropertyTracks = Map<string, Map<number, PropertyKeyframe>>;
type KeyframeGroup = Map<number, Map<string, Keyframe>>;

const INITIAL_TIME: number = 0;
const FINAL_OFFSET: number = 1;
const SINGLE_KEYFRAME: number = 1;
const DEFAULT_EASING: string = "linear";

const RESERVED_KEYFRAME_PROPERTIES: ReadonlySet<string> = new Set(["easing", "composite", "computedOffset"]);

const collectPropertyTracks = (keyframes: readonly ElementKeyframe[]): PropertyTracks => {
	const tracks: PropertyTracks = new Map();

	for (const keyframe of keyframes) {
		for (const [property, value] of keyframe.properties) {
			if (typeof value !== "string" || RESERVED_KEYFRAME_PROPERTIES.has(property)) {
				continue;
			}

			const name: string = property === "offset" ? "cssOffset" : property;

			let track: Map<number, PropertyKeyframe> | undefined = tracks.get(name);

			if (track === undefined) {
				track = new Map();

				tracks.set(name, track);
			}

			track.set(keyframe.time, {
				time: keyframe.time,
				value,
				easing: keyframe.easing
			});
		}
	}

	return tracks;
};

const appendKeyframe = (group: KeyframeGroup, time: number, property: string, value: string, easing: string): void => {
	let easings: Map<string, Keyframe> | undefined = group.get(time);

	if (easings === undefined) {
		easings = new Map();

		group.set(time, easings);
	}

	let keyframe: Keyframe | undefined = easings.get(easing);

	if (keyframe === undefined) {
		keyframe = {};

		easings.set(easing, keyframe);
	}

	keyframe[property] = value;
};

const appendMainKeyframe = (
	groups: Map<number, KeyframeGroup>,
	startTime: number,
	time: number,
	property: string,
	value: string,
	easing: string
): void => {
	let group: KeyframeGroup | undefined = groups.get(startTime);

	if (group === undefined) {
		group = new Map();

		groups.set(startTime, group);
	}

	appendKeyframe(group, time, property, value, easing);
};

const compileInitialEffects = (group: KeyframeGroup): ElementAnimationEffect[] => {
	const effects: ElementAnimationEffect[] = [];

	for (const [time, easings] of group) {
		for (const [easing, keyframe] of easings) {
			keyframe.offset = FINAL_OFFSET;

			effects.push({
				keyframes: [keyframe],
				options: {
					delay: INITIAL_TIME,
					duration: time,
					easing,
					fill: "both"
				}
			});
		}
	}

	return effects;
};

const compileMainEffects = (groups: Map<number, KeyframeGroup>, duration: number): ElementAnimationEffect[] => {
	const effects: ElementAnimationEffect[] = [];

	for (const [startTime, group] of groups) {
		const effectDuration: number = duration - startTime;
		const entries: [number, Map<string, Keyframe>][] = Array.from(group.entries());
		const keyframes: Keyframe[] = [];

		entries.sort(([first], [second]): number => first - second);

		for (const [time, easings] of entries) {
			const offset: number = effectDuration === INITIAL_TIME ? FINAL_OFFSET : (time - startTime) / effectDuration;

			for (const [easing, keyframe] of easings) {
				keyframe.offset = offset;
				keyframe.easing = easing;

				keyframes.push(keyframe);
			}
		}

		effects.push({
			keyframes,
			options: {
				delay: startTime,
				duration: effectDuration,
				easing: DEFAULT_EASING,
				fill: startTime === INITIAL_TIME ? "both" : "forwards"
			}
		});
	}

	return effects;
};

const compilePropertyTracks = (tracks: PropertyTracks, duration: number): readonly ElementAnimationEffect[] => {
	const initialGroup: KeyframeGroup = new Map();
	const mainGroups: Map<number, KeyframeGroup> = new Map();

	for (const [property, track] of tracks) {
		let startTime: number = INITIAL_TIME;
		let previous: PropertyKeyframe | null = null;

		for (const current of track.values()) {
			if (previous === null) {
				if (current.time > INITIAL_TIME && current.easing !== DEFAULT_EASING) {
					appendKeyframe(initialGroup, current.time, property, current.value, current.easing);

					if (track.size === SINGLE_KEYFRAME) {
						break;
					}

					startTime = current.time;
				}
			} else {
				appendMainKeyframe(mainGroups, startTime, previous.time, property, previous.value, current.easing);
			}

			previous = current;
		}

		if (previous === null) {
			continue;
		}

		appendMainKeyframe(mainGroups, startTime, previous.time, property, previous.value, DEFAULT_EASING);

		if (previous.time < duration) {
			appendMainKeyframe(mainGroups, startTime, duration, property, previous.value, DEFAULT_EASING);
		}
	}

	return [...compileInitialEffects(initialGroup), ...compileMainEffects(mainGroups, duration)];
};

/**
 * Compiles normalized textual property declarations into native animation effects.
 *
 * Structured transformations are excluded from compilation.
 *
 * @param keyframes - The visual declarations in chronological order.
 * @param duration - The animation duration in milliseconds.
 * @returns The compiled native animation effects.
 */
export const compilePropertyKeyframes = (
	keyframes: readonly ElementKeyframe[],
	duration: number
): readonly ElementAnimationEffect[] => {
	return compilePropertyTracks(collectPropertyTracks(keyframes), duration);
};

/**
 * Compiles ordinary CSS declarations into native animation effects.
 *
 * Compatible property keyframes are grouped while preserving independent
 * interpolation intervals and easing functions.
 *
 * Structured and textual transformations are excluded from compilation.
 *
 * @param keyframes - The visual declarations in chronological order.
 * @param duration - The animation duration in milliseconds.
 * @returns The compiled native animation effects.
 */
export const compileCSSKeyframes = (
	keyframes: readonly ElementKeyframe[],
	duration: number
): readonly ElementAnimationEffect[] => {
	const tracks: PropertyTracks = collectPropertyTracks(keyframes);

	tracks.delete("transform");

	return compilePropertyTracks(tracks, duration);
};
