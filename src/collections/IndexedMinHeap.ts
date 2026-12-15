const ROOT_INDEX: number = 0;
const EMPTY_SIZE: number = 0;
const INDEX_OFFSET: number = 1;
const CHILDREN_PER_NODE: number = 2;
const EQUAL_COMPARISON: number = 0;
const DUPLICATE_KEY_MESSAGE: string = "An element with the same key already exists.";

/**
 * Provides a binary min heap with indexed access to its elements.
 *
 * Keys must be unique and remain unchanged while elements are stored.
 * Values affecting the comparison must not be modified while stored.
 *
 * @typeParam K - The type of the element keys.
 * @typeParam T - The type of the stored elements.
 */
export class IndexedMinHeap<K, T> {
	/**
	 * Creates an empty indexed min heap.
	 *
	 * @param getKey - Extracts the unique key of an element.
	 * @param compare - Compares two elements using their relative order.
	 */
	public constructor(
		private readonly getKey: (value: T) => K,
		private readonly compare: (a: T, b: T) => number
	) {}

	/**
	 * Returns the number of stored elements.
	 */
	public get size(): number {
		return this.heap.length;
	}

	/**
	 * Indicates whether the heap contains no elements.
	 */
	public get isEmpty(): boolean {
		return this.size === EMPTY_SIZE;
	}

	/**
	 * Inserts an element and restores the heap order.
	 *
	 * @param value - The element to insert.
	 * @throws {Error} If an element with the same key already exists.
	 */
	public insert(value: T): void {
		const key: K = this.getKey(value);

		if (this.index.has(key)) {
			throw new Error(DUPLICATE_KEY_MESSAGE);
		}

		const index: number = this.heap.length;

		this.heap.push(value);
		this.index.set(key, index);

		this.siftUp(index);
	}

	/**
	 * Returns the minimum element without removing it.
	 *
	 * @returns The minimum element, or undefined if the heap is empty.
	 */
	public peek(): T | undefined {
		return this.heap[ROOT_INDEX];
	}

	/**
	 * Removes and returns the minimum element.
	 *
	 * @returns The removed element, or undefined if the heap is empty.
	 */
	public pop(): T | undefined {
		if (this.isEmpty) {
			return undefined;
		}

		return this.removeAt(ROOT_INDEX);
	}

	/**
	 * Returns an element associated with the specified key.
	 *
	 * @param key - The key to look up.
	 * @returns The associated element, or undefined if not found.
	 */
	public get(key: K): T | undefined {
		const index: number | undefined = this.index.get(key);

		if (index === undefined) {
			return undefined;
		}

		return this.getAt(index);
	}

	/**
	 * Determines whether an element exists with the specified key.
	 *
	 * @param key - The key to look up.
	 */
	public has(key: K): boolean {
		return this.index.has(key);
	}

	/**
	 * Removes the element associated with the specified key.
	 *
	 * @param key - The key of the element to remove.
	 * @returns The removed element, or undefined if not found.
	 */
	public remove(key: K): T | undefined {
		const index: number | undefined = this.index.get(key);

		if (index === undefined) {
			return undefined;
		}

		return this.removeAt(index);
	}

	/**
	 * Removes all elements and their associated index entries.
	 */
	public clear(): void {
		this.heap.length = EMPTY_SIZE;
		this.index.clear();
	}

	private readonly heap: T[] = [];
	private readonly index: Map<K, number> = new Map<K, number>();

	private getAt(index: number): T {
		// Internal callers guarantee a valid index within the dense heap.
		return this.heap[index] as T;
	}

	private swap(a: number, b: number): void {
		const first: T = this.getAt(a);
		const second: T = this.getAt(b);

		this.heap[a] = second;
		this.heap[b] = first;

		this.index.set(this.getKey(first), b);
		this.index.set(this.getKey(second), a);
	}

	private siftUp(index: number): number {
		let currentIndex: number = index;

		while (currentIndex > ROOT_INDEX) {
			const parentIndex: number = Math.floor((currentIndex - INDEX_OFFSET) / CHILDREN_PER_NODE);

			const current: T = this.getAt(currentIndex);
			const parent: T = this.getAt(parentIndex);

			if (this.compare(current, parent) >= EQUAL_COMPARISON) {
				break;
			}

			this.swap(currentIndex, parentIndex);
			currentIndex = parentIndex;
		}

		return currentIndex;
	}

	private siftDown(index: number): void {
		let currentIndex: number = index;

		while (true) {
			const leftIndex: number = CHILDREN_PER_NODE * currentIndex + INDEX_OFFSET;
			const rightIndex: number = leftIndex + INDEX_OFFSET;

			let smallestIndex: number = currentIndex;

			if (
				leftIndex < this.heap.length &&
				this.compare(this.getAt(leftIndex), this.getAt(smallestIndex)) < EQUAL_COMPARISON
			) {
				smallestIndex = leftIndex;
			}

			if (
				rightIndex < this.heap.length &&
				this.compare(this.getAt(rightIndex), this.getAt(smallestIndex)) < EQUAL_COMPARISON
			) {
				smallestIndex = rightIndex;
			}

			if (smallestIndex === currentIndex) {
				break;
			}

			this.swap(currentIndex, smallestIndex);
			currentIndex = smallestIndex;
		}
	}

	private removeAt(index: number): T {
		const removed: T = this.getAt(index);
		const last: T = this.getAt(this.heap.length - INDEX_OFFSET);

		this.heap.pop();
		this.index.delete(this.getKey(removed));

		if (index < this.heap.length) {
			this.heap[index] = last;
			this.index.set(this.getKey(last), index);

			const newIndex: number = this.siftUp(index);

			if (newIndex === index) {
				this.siftDown(index);
			}
		}

		return removed;
	}
}
