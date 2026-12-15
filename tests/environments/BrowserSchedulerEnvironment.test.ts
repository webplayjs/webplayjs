import { afterEach, describe, expect, it, type Mock, vi } from "vitest";

import { BrowserSchedulerEnvironment } from "@/environments/BrowserSchedulerEnvironment";

describe("BrowserSchedulerEnvironment", () => {
	afterEach((): void => {
		vi.unstubAllGlobals();
	});

	describe("constructor", () => {
		it("initializes without accessing browser globals", (): void => {
			vi.stubGlobal("window", undefined);
			vi.stubGlobal("document", undefined);

			expect(() => new BrowserSchedulerEnvironment()).not.toThrow();
		});
	});

	describe("requestAnimationFrame", () => {
		it("delegates the request and returns its identifier", (): void => {
			const mock: Mock = vi.fn().mockReturnValue(10);

			vi.stubGlobal("window", {
				requestAnimationFrame: mock
			});

			const environment: BrowserSchedulerEnvironment = new BrowserSchedulerEnvironment();
			const callback: () => void = vi.fn();

			const id: number = environment.requestAnimationFrame(callback);

			expect(mock).toHaveBeenCalledWith(callback);
			expect(id).toBe(10);
		});
	});

	describe("cancelAnimationFrame", () => {
		it("delegates the cancellation", (): void => {
			const mock: Mock = vi.fn();

			vi.stubGlobal("window", {
				cancelAnimationFrame: mock
			});

			const environment: BrowserSchedulerEnvironment = new BrowserSchedulerEnvironment();

			environment.cancelAnimationFrame(10);

			expect(mock).toHaveBeenCalledWith(10);
		});
	});

	describe("setTimeout", () => {
		it("delegates the timeout and returns its identifier", (): void => {
			const mock: Mock = vi.fn().mockReturnValue(20);

			vi.stubGlobal("window", {
				setTimeout: mock
			});

			const environment: BrowserSchedulerEnvironment = new BrowserSchedulerEnvironment();
			const callback: () => void = vi.fn();

			const id: number = environment.setTimeout(callback, 100);

			expect(mock).toHaveBeenCalledWith(callback, 100);
			expect(id).toBe(20);
		});
	});

	describe("clearTimeout", () => {
		it("delegates the timeout cancellation", (): void => {
			const mock: Mock = vi.fn();

			vi.stubGlobal("window", {
				clearTimeout: mock
			});

			const environment: BrowserSchedulerEnvironment = new BrowserSchedulerEnvironment();

			environment.clearTimeout(20);

			expect(mock).toHaveBeenCalledWith(20);
		});
	});

	describe("queueMicrotask", () => {
		it("delegates the microtask request", (): void => {
			const mock: Mock = vi.fn();

			vi.stubGlobal("window", {
				queueMicrotask: mock
			});

			const environment: BrowserSchedulerEnvironment = new BrowserSchedulerEnvironment();
			const callback: () => void = vi.fn();

			environment.queueMicrotask(callback);

			expect(mock).toHaveBeenCalledWith(callback);
		});
	});

	describe("isVisible", () => {
		it("returns true when the document is visible", (): void => {
			vi.stubGlobal("document", {
				visibilityState: "visible"
			});

			const environment: BrowserSchedulerEnvironment = new BrowserSchedulerEnvironment();

			expect(environment.isVisible()).toBe(true);
		});

		it("returns false when the document is hidden", (): void => {
			vi.stubGlobal("document", {
				visibilityState: "hidden"
			});

			const environment: BrowserSchedulerEnvironment = new BrowserSchedulerEnvironment();

			expect(environment.isVisible()).toBe(false);
		});
	});

	describe("addVisibilityListener", () => {
		it("registers a document visibility listener", (): void => {
			const mock: Mock = vi.fn();

			vi.stubGlobal("document", {
				addEventListener: mock
			});

			const environment: BrowserSchedulerEnvironment = new BrowserSchedulerEnvironment();
			const callback: () => void = vi.fn();

			environment.addVisibilityListener(callback);

			expect(mock).toHaveBeenCalledWith("visibilitychange", callback);
		});
	});

	describe("removeVisibilityListener", () => {
		it("removes a document visibility listener", (): void => {
			const mock: Mock = vi.fn();

			vi.stubGlobal("document", {
				removeEventListener: mock
			});

			const environment: BrowserSchedulerEnvironment = new BrowserSchedulerEnvironment();
			const callback: () => void = vi.fn();

			environment.removeVisibilityListener(callback);

			expect(mock).toHaveBeenCalledWith("visibilitychange", callback);
		});
	});
});
