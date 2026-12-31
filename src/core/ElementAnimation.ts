import type { ElementAnimationEffect } from "@/interfaces/ElementAnimationEffect";
import type { ElementKeyframe } from "@/interfaces/ElementKeyframe";
import type { NormalizedCSSValue } from "@/types/NormalizedCSSValue";
import { compileCSSKeyframes } from "@/utils/cssKeyframes";
import { compileTransformKeyframes } from "@/utils/transformKeyframes";

const INITIAL_TIME: number = 0;
const EMPTY_SIZE: number = 0;
const DEFAULT_EASING: string = "linear";
const FORWARD_RATE: number = 1;
const REVERSE_RATE: number = -1;

const cancelAnimations = (animations: readonly Animation[]): void => {
	for (const animation of animations) {
		animation.cancel();
	}
};

/**
 * Maintains the visual animation declarations associated with a DOM element.
 */
export class ElementAnimation {
	/**
	 * Creates an animation associated with a DOM element.
	 *
	 * @param element - The target DOM element.
	 */
	public constructor(public readonly element: Element) {}

	/**
	 * Returns the greatest registered temporal position in milliseconds.
	 */
	public get duration(): number {
		return this.durationTime;
	}

	/**
	 * Returns the registered keyframe declarations in chronological order.
	 *
	 * Declarations at the same position retain their registration order.
	 */
	public get keyframes(): readonly ElementKeyframe[] {
		const entries: [number, ElementKeyframe[]][] = Array.from(this.keyframesByTime.entries());

		entries.sort(([first], [second]): number => first - second);

		return entries.flatMap(([, keyframes]): ElementKeyframe[] => keyframes);
	}

	/**
	 * Registers a normalized visual declaration.
	 *
	 * Empty declarations do not contribute to the animation duration.
	 *
	 * @param time - The temporal position in milliseconds.
	 * @param properties - The normalized CSS declarations.
	 * @param easing - The easing used to reach the declared values.
	 * @throws {RangeError} If the temporal position is invalid.
	 */
	public addKeyframe(
		time: number,
		properties: ReadonlyMap<string, NormalizedCSSValue>,
		easing: string = DEFAULT_EASING
	): void {
		this.validateTime(time);

		if (properties.size === EMPTY_SIZE) {
			return;
		}

		let keyframes: ElementKeyframe[] | undefined = this.keyframesByTime.get(time);

		if (keyframes === undefined) {
			keyframes = [];

			this.keyframesByTime.set(time, keyframes);
		}

		keyframes.push({
			time,
			properties,
			easing
		});

		this.dirty = true;
		this.durationTime = Math.max(this.durationTime, time);
	}

	/**
	 * Removes all visual declarations at the specified temporal position.
	 *
	 * @param time - The temporal position in milliseconds.
	 * @returns Whether any declarations were removed.
	 * @throws {RangeError} If the temporal position is invalid.
	 */
	public clearAt(time: number): boolean {
		this.validateTime(time);

		if (!this.keyframesByTime.delete(time)) {
			return false;
		}

		if (time === this.durationTime) {
			this.durationTime = INITIAL_TIME;

			for (const position of this.keyframesByTime.keys()) {
				this.durationTime = Math.max(this.durationTime, position);
			}
		}

		this.dirty = true;
		return true;
	}

	/**
	 * Prepares the native animation effects when the visual declarations change.
	 *
	 * Newly created effects are persisted and paused at the requested position.
	 * Existing valid effects are reused without changing their playback state.
	 *
	 * If preparation fails, previously prepared effects remain available.
	 *
	 * @param position - The initial position of newly created effects in milliseconds.
	 * @returns Whether the native animation effects were rebuilt.
	 * @throws {RangeError} If the temporal position is invalid.
	 */
	public prepare(position: number = INITIAL_TIME): boolean {
		this.validateTime(position);

		if (!this.dirty) {
			return false;
		}

		const keyframes: readonly ElementKeyframe[] = this.keyframes;

		const effects: readonly ElementAnimationEffect[] = [
			...compileCSSKeyframes(keyframes, this.durationTime),
			...compileTransformKeyframes(keyframes, this.durationTime)
		];

		const animations: Animation[] = [];

		try {
			for (const effect of effects) {
				const animation: Animation = this.element.animate(effect.keyframes, effect.options);

				animations.push(animation);

				animation.persist();
				animation.pause();
				animation.currentTime = position;
			}
		} catch (error) {
			cancelAnimations(animations);

			throw error;
		}

		cancelAnimations(this.nativeAnimations);

		this.nativeAnimations = animations;
		this.dirty = false;

		return true;
	}

	/**
	 * Starts native playback from a specified temporal position.
	 *
	 * The reference timestamp allows playback to compensate for delayed execution
	 * without requiring continuous synchronization.
	 *
	 * @param position - The playback position in milliseconds.
	 * @param timestamp - The reference timestamp in milliseconds.
	 * @param reversed - Whether playback advances in reverse.
	 * @throws {RangeError} If the position or timestamp is invalid.
	 */
	public playAt(position: number, timestamp: number, reversed: boolean = false): void {
		if (!Number.isFinite(timestamp)) {
			throw new RangeError("Invalid animation timestamp.");
		}

		this.prepare(position);

		const rate: number = reversed ? REVERSE_RATE : FORWARD_RATE;
		const startTime: number = timestamp - position / rate;

		for (const animation of this.nativeAnimations) {
			animation.playbackRate = rate;
			animation.currentTime = position;
			animation.play();
			animation.startTime = startTime;
		}
	}

	/**
	 * Pauses native playback at a specified temporal position.
	 *
	 * @param position - The playback position in milliseconds.
	 * @throws {RangeError} If the position is invalid.
	 */
	public pauseAt(position: number): void {
		if (this.prepare(position)) {
			return;
		}

		for (const animation of this.nativeAnimations) {
			animation.pause();
			animation.currentTime = position;
		}
	}

	/**
	 * Releases the native animation effects without removing their declarations.
	 *
	 * The effects will be reconstructed when preparation is requested again.
	 */
	public release(): void {
		cancelAnimations(this.nativeAnimations);

		this.nativeAnimations = [];
		this.dirty = this.keyframesByTime.size !== EMPTY_SIZE;
	}

	/**
	 * Removes all visual declarations and releases their native animation effects.
	 *
	 * When a temporal position is provided, existing native effects are committed
	 * to the element before being released.
	 * Unprepared effects are not constructed during cleanup.
	 *
	 * @param position - The optional visual position to preserve in milliseconds.
	 * @throws {RangeError} If the temporal position is invalid.
	 */
	public clear(position?: number): void {
		if (position !== undefined) {
			this.validateTime(position);

			for (const animation of this.nativeAnimations) {
				animation.pause();
				animation.currentTime = position;
			}

			for (const animation of this.nativeAnimations) {
				try {
					animation.commitStyles();
				} catch (error) {
					console.warn("Unable to preserve native animation styles.", error);
				}
			}
		}

		this.keyframesByTime.clear();
		this.durationTime = INITIAL_TIME;

		this.release();
	}

	private readonly keyframesByTime: Map<number, ElementKeyframe[]> = new Map();
	private durationTime: number = INITIAL_TIME;
	private nativeAnimations: Animation[] = [];
	private dirty: boolean = false;

	private validateTime(time: number): void {
		if (!Number.isFinite(time) || time < INITIAL_TIME) {
			throw new RangeError("Invalid element keyframe time.");
		}
	}
}
