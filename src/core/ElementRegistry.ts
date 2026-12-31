import { ElementAnimation } from "@/core/ElementAnimation";
import type { ElementKeyframe } from "@/interfaces/ElementKeyframe";

const EMPTY_SIZE: number = 0;

/**
 * Maintains a collection of unique DOM elements and their animations
 * associated with a playable.
 */
export class ElementRegistry {
	/**
	 * Returns the number of registered elements.
	 */
	public get size(): number {
		return this.registeredAnimations.size;
	}

	/**
	 * Returns a snapshot of the registered elements in insertion order.
	 */
	public get elements(): readonly Element[] {
		return [...this.registeredAnimations.keys()];
	}

	/**
	 * Returns a snapshot of the registered element animations.
	 */
	public get animations(): readonly ElementAnimation[] {
		return [...this.registeredAnimations.values()];
	}

	/**
	 * Registers an element or all elements matching a CSS selector.
	 *
	 * Previously registered elements reuse their existing animations.
	 * Unmatched selectors produce a warning and return an empty collection.
	 *
	 * @param target - A DOM element or CSS selector.
	 * @returns The element animations resolved from the provided target.
	 * @throws {TypeError} If the target is neither an element nor a selector.
	 * @throws {DOMException} If the selector syntax is invalid.
	 * @throws {Error} If selector resolution is attempted without a document.
	 */
	public register(target: unknown): readonly ElementAnimation[] {
		let elements: Element[];

		if (typeof target === "string") {
			if (typeof document === "undefined") {
				throw new Error("Element selection requires a browser document.");
			}

			elements = Array.from(document.querySelectorAll(target));

			if (elements.length === EMPTY_SIZE) {
				console.warn(`No elements match selector "${target}".`);
			}
		} else {
			if (typeof Element === "undefined" || !(target instanceof Element)) {
				throw new TypeError("Target must be a DOM element or a CSS selector.");
			}

			elements = [target];
		}

		return elements.map((element): ElementAnimation => this.registerElement(element));
	}

	/**
	 * Registers a visual declaration for the specified elements.
	 *
	 * Previously registered elements reuse their existing animations.
	 *
	 * @param elements - The elements associated with the declaration.
	 * @param keyframe - The normalized visual declaration.
	 * @returns The element animations affected by the declaration.
	 */
	public addKeyframe(elements: readonly Element[], keyframe: ElementKeyframe): readonly ElementAnimation[] {
		const animations: ElementAnimation[] = [];

		for (const element of elements) {
			const animation: ElementAnimation = this.registerElement(element);

			animation.addKeyframe(keyframe.time, keyframe.properties, keyframe.easing);

			animations.push(animation);
		}

		return animations;
	}

	/**
	 * Releases all native animation effects without removing registered elements
	 * or visual declarations.
	 *
	 * The effects can be reconstructed during subsequent playback.
	 */
	public release(): void {
		for (const animation of this.registeredAnimations.values()) {
			animation.release();
		}
	}

	/**
	 * Clears all registered animations and removes their element references.
	 *
	 * When a temporal position is provided, existing native animation effects
	 * are committed to their elements before being released.
	 *
	 * @param position - The optional visual position to preserve in milliseconds.
	 */
	public clear(position?: number): void {
		for (const animation of this.registeredAnimations.values()) {
			animation.clear(position);
		}

		this.registeredAnimations.clear();
	}

	private readonly registeredAnimations: Map<Element, ElementAnimation> = new Map();

	private registerElement(element: Element): ElementAnimation {
		let animation: ElementAnimation | undefined = this.registeredAnimations.get(element);

		if (animation === undefined) {
			animation = new ElementAnimation(element);

			this.registeredAnimations.set(element, animation);
		}

		return animation;
	}
}
