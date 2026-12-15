import { describe, expect, it } from "vitest";

import { IndexedMinHeap } from "@/collections/IndexedMinHeap";

const createHeap = (values: number[] = []): IndexedMinHeap<number, number> => {
	const heap: IndexedMinHeap<number, number> = new IndexedMinHeap(
		(value): number => value,
		(a, b): number => a - b
	);

	for (const value of values) {
		heap.insert(value);
	}

	return heap;
};

describe("IndexedMinHeap", () => {
	describe("constructor", () => {
		it("initializes an empty heap", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap();

			expect(heap.size).toBe(0);
			expect(heap.isEmpty).toBe(true);
		});

		it("supports custom key extractors and comparators", (): void => {
			const heap: IndexedMinHeap<string, number> = new IndexedMinHeap(
				(value): string => String(value),
				(a, b): number => b - a
			);

			heap.insert(10);
			heap.insert(30);
			heap.insert(20);

			expect(heap.peek()).toBe(30);
			expect(heap.get("20")).toBe(20);
		});
	});

	describe("insert", () => {
		it("inserts an element into an empty heap", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap();

			heap.insert(100);

			expect(heap.size).toBe(1);
			expect(heap.isEmpty).toBe(false);
			expect(heap.peek()).toBe(100);
		});

		it("moves the smallest element to the root", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([100, 250, 150, 500]);

			heap.insert(50);

			expect(heap.peek()).toBe(50);
			expect(heap.size).toBe(5);
		});

		it("rejects duplicate keys", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([100]);

			expect((): void => heap.insert(100)).toThrow(Error);
			expect(heap.size).toBe(1);
			expect(heap.peek()).toBe(100);
		});

		it("accepts equal priorities with different keys", (): void => {
			const heap: IndexedMinHeap<number, number> = new IndexedMinHeap(
				(value): number => value,
				(a, b): number => Math.abs(a) - Math.abs(b)
			);

			heap.insert(100);
			heap.insert(-100);

			expect(heap.size).toBe(2);
			expect(heap.has(100)).toBe(true);
			expect(heap.has(-100)).toBe(true);
		});
	});

	describe("peek", () => {
		it("returns undefined when empty", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap();

			expect(heap.peek()).toBeUndefined();
		});

		it("returns the minimum without removing it", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([300, 100, 200]);

			expect(heap.peek()).toBe(100);
			expect(heap.peek()).toBe(100);
			expect(heap.size).toBe(3);
		});
	});

	describe("pop", () => {
		it("returns undefined when empty", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap();

			expect(heap.pop()).toBeUndefined();
		});

		it("removes the only element", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([100]);

			expect(heap.pop()).toBe(100);
			expect(heap.isEmpty).toBe(true);
			expect(heap.has(100)).toBe(false);
		});

		it("extracts elements in ascending order", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([500, 100, 300, 200, 400, 50]);

			expect(heap.pop()).toBe(50);
			expect(heap.pop()).toBe(100);
			expect(heap.pop()).toBe(200);
			expect(heap.pop()).toBe(300);
			expect(heap.pop()).toBe(400);
			expect(heap.pop()).toBe(500);
			expect(heap.isEmpty).toBe(true);
		});

		it("preserves the index after extracting the minimum", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([100, 200, 300, 400, 500]);

			heap.pop();

			expect(heap.has(100)).toBe(false);
			expect(heap.get(200)).toBe(200);
			expect(heap.get(300)).toBe(300);
			expect(heap.get(400)).toBe(400);
			expect(heap.get(500)).toBe(500);
		});
	});

	describe("get", () => {
		it("returns an element by its key", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([300, 100, 200]);

			expect(heap.get(200)).toBe(200);
		});

		it("returns undefined for an unknown key", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([100]);

			expect(heap.get(500)).toBeUndefined();
		});

		it("preserves the index after upward movement", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([500, 400, 300, 200, 100]);

			expect(heap.get(500)).toBe(500);
			expect(heap.get(400)).toBe(400);
			expect(heap.get(300)).toBe(300);
			expect(heap.get(200)).toBe(200);
			expect(heap.get(100)).toBe(100);
		});
	});

	describe("has", () => {
		it("returns true for a registered key", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([100]);

			expect(heap.has(100)).toBe(true);
		});

		it("returns false for an unknown key", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap();

			expect(heap.has(100)).toBe(false);
		});
	});

	describe("remove", () => {
		it("returns undefined for an unknown key", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([100, 200]);

			expect(heap.remove(300)).toBeUndefined();
			expect(heap.size).toBe(2);
		});

		it("removes the root element", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([100, 200, 300]);

			expect(heap.remove(100)).toBe(100);
			expect(heap.peek()).toBe(200);
			expect(heap.has(100)).toBe(false);
		});

		it("removes the last element", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([100, 200, 300]);

			expect(heap.remove(300)).toBe(300);
			expect(heap.size).toBe(2);
			expect(heap.has(300)).toBe(false);
		});

		it("restores the heap through upward movement", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([1, 10, 2, 11, 12, 3, 4]);

			expect(heap.remove(11)).toBe(11);
			expect(heap.has(11)).toBe(false);
			expect(heap.get(4)).toBe(4);

			expect(heap.pop()).toBe(1);
			expect(heap.pop()).toBe(2);
			expect(heap.pop()).toBe(3);
			expect(heap.pop()).toBe(4);
			expect(heap.pop()).toBe(10);
			expect(heap.pop()).toBe(12);
		});

		it("restores the heap through downward movement", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([1, 2, 3, 4, 5, 6, 7]);

			expect(heap.remove(2)).toBe(2);
			expect(heap.has(2)).toBe(false);
			expect(heap.get(7)).toBe(7);

			expect(heap.pop()).toBe(1);
			expect(heap.pop()).toBe(3);
			expect(heap.pop()).toBe(4);
			expect(heap.pop()).toBe(5);
			expect(heap.pop()).toBe(6);
			expect(heap.pop()).toBe(7);
		});

		it("allows reinserting a previously removed key", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([100, 200]);

			heap.remove(100);
			heap.insert(100);

			expect(heap.peek()).toBe(100);
			expect(heap.size).toBe(2);
		});
	});

	describe("clear", () => {
		it("removes all elements and indexed keys", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([100, 200, 300]);

			heap.clear();

			expect(heap.size).toBe(0);
			expect(heap.isEmpty).toBe(true);
			expect(heap.peek()).toBeUndefined();
			expect(heap.has(100)).toBe(false);
			expect(heap.has(200)).toBe(false);
			expect(heap.has(300)).toBe(false);
		});

		it("allows reusing the heap after clearing", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap([100, 200]);

			heap.clear();
			heap.insert(100);

			expect(heap.size).toBe(1);
			expect(heap.peek()).toBe(100);
		});

		it("has no effect when already empty", (): void => {
			const heap: IndexedMinHeap<number, number> = createHeap();

			heap.clear();

			expect(heap.isEmpty).toBe(true);
		});
	});
});
