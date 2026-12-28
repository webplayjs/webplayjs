import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from "vitest";

import { ElementRegistry } from "@/core/ElementRegistry";

const createQuerySelectorAll = (): Mock<(selector: string) => readonly EventTarget[]> => {
	const querySelectorAll: Mock<(selector: string) => readonly EventTarget[]> = vi.fn();

	vi.stubGlobal("document", { querySelectorAll });

	return querySelectorAll;
};

describe("ElementRegistry", (): void => {
	beforeEach((): void => {
		vi.stubGlobal("Element", EventTarget);
	});

	afterEach((): void => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	describe("constructor", (): void => {
		it("starts with no registered elements", (): void => {
			const registry: ElementRegistry = new ElementRegistry();

			expect(registry.size).toBe(0);
			expect(registry.elements).toEqual([]);
		});
	});

	describe("register", (): void => {
		it("registers a direct element reference", (): void => {
			const registry: ElementRegistry = new ElementRegistry();
			const element: EventTarget = new EventTarget();

			const registered: readonly Element[] = registry.register(element);

			expect(registered).toHaveLength(1);
			expect(registered[0]).toBe(element);
			expect(registry.size).toBe(1);
			expect(registry.elements[0]).toBe(element);
		});

		it("does not duplicate direct element references", (): void => {
			const registry: ElementRegistry = new ElementRegistry();
			const element: EventTarget = new EventTarget();

			registry.register(element);
			registry.register(element);

			expect(registry.size).toBe(1);
		});

		it("registers all elements matching a selector", (): void => {
			const registry: ElementRegistry = new ElementRegistry();
			const first: EventTarget = new EventTarget();
			const second: EventTarget = new EventTarget();
			const querySelectorAll: Mock<(selector: string) => readonly EventTarget[]> = createQuerySelectorAll();

			querySelectorAll.mockReturnValue([first, second]);

			const registered: readonly Element[] = registry.register(".animated");

			expect(querySelectorAll).toHaveBeenCalledWith(".animated");
			expect(registered).toHaveLength(2);
			expect(registered[0]).toBe(first);
			expect(registered[1]).toBe(second);
			expect(registry.size).toBe(2);
		});

		it("deduplicates elements matched by overlapping selectors", (): void => {
			const registry: ElementRegistry = new ElementRegistry();
			const first: EventTarget = new EventTarget();
			const second: EventTarget = new EventTarget();
			const third: EventTarget = new EventTarget();
			const querySelectorAll: Mock<(selector: string) => readonly EventTarget[]> = createQuerySelectorAll();

			querySelectorAll.mockReturnValueOnce([first, second]);
			querySelectorAll.mockReturnValueOnce([second, third]);

			registry.register(".first");
			registry.register(".second");

			expect(registry.size).toBe(3);
			expect(registry.elements[0]).toBe(first);
			expect(registry.elements[1]).toBe(second);
			expect(registry.elements[2]).toBe(third);
		});

		it("deduplicates selector matches and direct references", (): void => {
			const registry: ElementRegistry = new ElementRegistry();
			const element: EventTarget = new EventTarget();
			const querySelectorAll: Mock<(selector: string) => readonly EventTarget[]> = createQuerySelectorAll();

			querySelectorAll.mockReturnValue([element]);

			registry.register(element);
			registry.register("#box");

			expect(registry.size).toBe(1);
		});

		it("resolves selectors again when explicitly registered", (): void => {
			const registry: ElementRegistry = new ElementRegistry();
			const first: EventTarget = new EventTarget();
			const second: EventTarget = new EventTarget();
			const querySelectorAll: Mock<(selector: string) => readonly EventTarget[]> = createQuerySelectorAll();

			querySelectorAll.mockReturnValueOnce([first]);
			querySelectorAll.mockReturnValueOnce([first, second]);

			registry.register(".animated");
			registry.register(".animated");

			expect(querySelectorAll).toHaveBeenCalledTimes(2);
			expect(registry.size).toBe(2);
		});

		it("warns when a selector matches no elements", (): void => {
			const registry: ElementRegistry = new ElementRegistry();
			const querySelectorAll: Mock<(selector: string) => readonly EventTarget[]> = createQuerySelectorAll();

			querySelectorAll.mockReturnValue([]);
			vi.spyOn(console, "warn").mockImplementation((): void => {});

			const registered: readonly Element[] = registry.register("#missing");

			expect(registered).toEqual([]);
			expect(registry.size).toBe(0);
			expect(console.warn).toHaveBeenCalledWith('No elements match selector "#missing".');
		});

		it("does not cache unmatched selectors", (): void => {
			const registry: ElementRegistry = new ElementRegistry();
			const element: EventTarget = new EventTarget();
			const querySelectorAll: Mock<(selector: string) => readonly EventTarget[]> = createQuerySelectorAll();

			querySelectorAll.mockReturnValueOnce([]);
			querySelectorAll.mockReturnValueOnce([element]);
			vi.spyOn(console, "warn").mockImplementation((): void => {});

			registry.register("#box");
			registry.register("#box");

			expect(registry.size).toBe(1);
			expect(registry.elements[0]).toBe(element);
		});

		it("preserves native selector errors", (): void => {
			const registry: ElementRegistry = new ElementRegistry();
			const querySelectorAll: Mock<(selector: string) => readonly EventTarget[]> = createQuerySelectorAll();
			const error: DOMException = new DOMException("Invalid selector.", "SyntaxError");

			querySelectorAll.mockImplementation((): readonly EventTarget[] => {
				throw error;
			});

			expect(() => registry.register("[")).toThrow(error);
			expect(registry.size).toBe(0);
		});

		it("rejects invalid element targets", (): void => {
			const registry: ElementRegistry = new ElementRegistry();

			expect(() => registry.register(null)).toThrow(TypeError);
			expect(() => registry.register(100)).toThrow(TypeError);
			expect(() => registry.register({})).toThrow(TypeError);
			expect(() => registry.register(undefined)).toThrow(TypeError);
		});

		it("rejects selector resolution without a browser document", (): void => {
			const registry: ElementRegistry = new ElementRegistry();

			vi.stubGlobal("document", undefined);

			expect(() => registry.register("#box")).toThrow(Error);
		});

		it("rejects element references when the DOM element constructor is unavailable", (): void => {
			const registry: ElementRegistry = new ElementRegistry();
			const element: EventTarget = new EventTarget();

			vi.stubGlobal("Element", undefined);

			expect(() => registry.register(element)).toThrow(TypeError);
		});
	});

	describe("elements", (): void => {
		it("returns an independent snapshot of registered elements", (): void => {
			const registry: ElementRegistry = new ElementRegistry();
			const first: EventTarget = new EventTarget();
			const second: EventTarget = new EventTarget();

			registry.register(first);

			const snapshot: readonly Element[] = registry.elements;

			registry.register(second);

			expect(snapshot).toHaveLength(1);
			expect(snapshot[0]).toBe(first);
			expect(registry.elements).toHaveLength(2);
		});
	});

	describe("clear", (): void => {
		it("removes all registered element references", (): void => {
			const registry: ElementRegistry = new ElementRegistry();

			registry.register(new EventTarget());
			registry.register(new EventTarget());

			registry.clear();

			expect(registry.size).toBe(0);
			expect(registry.elements).toEqual([]);
		});

		it("supports registration after clearing", (): void => {
			const registry: ElementRegistry = new ElementRegistry();
			const element: EventTarget = new EventTarget();

			registry.register(element);
			registry.clear();
			registry.register(element);

			expect(registry.size).toBe(1);
			expect(registry.elements[0]).toBe(element);
		});

		it("supports repeated clearing", (): void => {
			const registry: ElementRegistry = new ElementRegistry();

			registry.clear();
			registry.clear();

			expect(registry.size).toBe(0);
		});
	});
});
