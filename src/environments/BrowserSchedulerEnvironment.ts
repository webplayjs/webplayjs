import type { SchedulerEnvironment } from "@/interfaces/SchedulerEnvironment";

const VISIBILITY_CHANGE_EVENT: string = "visibilitychange";
const VISIBLE_STATE: DocumentVisibilityState = "visible";

/**
 * Provides a scheduler environment based on native browser APIs.
 *
 * Browser globals are accessed only when an operation is requested.
 */
export class BrowserSchedulerEnvironment implements SchedulerEnvironment {
	/** @inheritdoc */
	public requestAnimationFrame(callback: () => void): number {
		return window.requestAnimationFrame(callback);
	}

	/** @inheritdoc */
	public cancelAnimationFrame(id: number): void {
		window.cancelAnimationFrame(id);
	}

	/** @inheritdoc */
	public setTimeout(callback: () => void, delay: number): number {
		return window.setTimeout(callback, delay);
	}

	/** @inheritdoc */
	public clearTimeout(id: number): void {
		window.clearTimeout(id);
	}

	/** @inheritdoc */
	public queueMicrotask(callback: () => void): void {
		window.queueMicrotask(callback);
	}

	/** @inheritdoc */
	public isVisible(): boolean {
		return document.visibilityState === VISIBLE_STATE;
	}

	/** @inheritdoc */
	public addVisibilityListener(callback: () => void): void {
		document.addEventListener(VISIBILITY_CHANGE_EVENT, callback);
	}

	/** @inheritdoc */
	public removeVisibilityListener(callback: () => void): void {
		document.removeEventListener(VISIBILITY_CHANGE_EVENT, callback);
	}
}
