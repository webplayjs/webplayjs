const EMPTY_SIZE: number = 0;

/**
 * Maintains a collection of unique DOM elements associated with a playable.
 *
 * Elements are identified by their DOM references rather than their
 * selectors.
 */
export class ElementRegistry {
	/**
	 * Returns the number of registered elements.
	 */
	public get size(): number {
		return this.registeredElements.size;
	}

	/**
	 * Returns a snapshot of the registered elements in insertion order.
	 */
	public get elements(): readonly Element[] {
		return [...this.registeredElements];
	}

	/**
	 * Registers an element or all elements matching a CSS selector.
	 *
	 * Previously registered elements are not duplicated.
	 * Unmatched selectors produce a warning and return an empty collection.
	 *
	 * @param target - A DOM element or CSS selector.
	 * @returns The elements resolved from the provided target.
	 * @throws {TypeError} If the target is neither an element nor a selector.
	 * @throws {DOMException} If the selector syntax is invalid.
	 * @throws {Error} If selector resolution is attempted without a document.
	 */
	public register(target: unknown): readonly Element[] {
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

		for (const element of elements) {
			this.registeredElements.add(element);
		}

		return elements;
	}

	/**
	 * Removes all registered element references.
	 *
	 * Does not modify the elements or their styles.
	 */
	public clear(): void {
		this.registeredElements.clear();
	}

	private readonly registeredElements: Set<Element> = new Set();
}
