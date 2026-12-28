import type { ElementKeyframe } from "@/interfaces/ElementKeyframe";
import type { NormalizedCSSValue } from "@/types/NormalizedCSSValue";

const INITIAL_TIME: number = 0;
const EMPTY_SIZE: number = 0;
const DEFAULT_EASING: string = "linear";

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

		return true;
	}

	/**
	 * Removes all visual animation declarations.
	 */
	public clear(): void {
		this.keyframesByTime.clear();
		this.durationTime = INITIAL_TIME;
	}

	private readonly keyframesByTime: Map<number, ElementKeyframe[]> = new Map();
	private durationTime: number = INITIAL_TIME;

	private validateTime(time: number): void {
		if (!Number.isFinite(time) || time < INITIAL_TIME) {
			throw new RangeError("Invalid element keyframe time.");
		}
	}
}
