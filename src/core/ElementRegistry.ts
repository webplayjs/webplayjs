import { ElementAnimation } from "@/core/ElementAnimation";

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

		const animations: ElementAnimation[] = [];

		for (const element of elements) {
			let animation: ElementAnimation | undefined = this.registeredAnimations.get(element);

			if (animation === undefined) {
				animation = new ElementAnimation(element);

				this.registeredAnimations.set(element, animation);
			}

			animations.push(animation);
		}

		return animations;
	}

	/**
	 * Clears all registered animations and removes their element references.
	 *
	 * Does not modify the elements or their styles.
	 */
	public clear(): void {
		for (const animation of this.registeredAnimations.values()) {
			animation.clear();
		}

		this.registeredAnimations.clear();
	}

	private readonly registeredAnimations: Map<Element, ElementAnimation> = new Map();
}
