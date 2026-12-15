import type { SchedulerEnvironment } from "@/interfaces/SchedulerEnvironment";
import type { TimeSource } from "@/types/TimeSource";

/**
 * Provides a deterministic scheduler environment for unit testing.
 */
export class FakeSchedulerEnvironment implements SchedulerEnvironment {
	public readonly timeSource: TimeSource = (): number => this.time;

	public get pendingFrameCount(): number {
		return this.frames.size;
	}

	public get pendingTimeoutCount(): number {
		return this.timeouts.size;
	}

	public get pendingMicrotaskCount(): number {
		return this.microtasks.length;
	}

	public get visibilityListenerCount(): number {
		return this.visibilityListeners.size;
	}

	public requestAnimationFrame(callback: () => void): number {
		const id: number = this.getNextId();

		this.frames.set(id, callback);

		return id;
	}

	public cancelAnimationFrame(id: number): void {
		this.frames.delete(id);
	}

	public setTimeout(callback: () => void, delay: number): number {
		const id: number = this.getNextId();

		this.timeouts.set(id, {
			callback,
			deadline: this.time + delay
		});

		return id;
	}

	public clearTimeout(id: number): void {
		this.timeouts.delete(id);
	}

	public queueMicrotask(callback: () => void): void {
		this.microtasks.push(callback);
	}

	public isVisible(): boolean {
		return this.visible;
	}

	public addVisibilityListener(callback: () => void): void {
		this.visibilityListeners.add(callback);
	}

	public removeVisibilityListener(callback: () => void): void {
		this.visibilityListeners.delete(callback);
	}

	/**
	 * Advances the temporal source without executing pending callbacks.
	 */
	public advanceTime(deltaTime: number): void {
		if (!Number.isFinite(deltaTime) || deltaTime < 0) {
			throw new RangeError("Invalid time increment.");
		}

		this.time += deltaTime;
	}

	/**
	 * Executes animation frames pending at the beginning of the frame.
	 */
	public runFrame(): void {
		const ids: number[] = [...this.frames.keys()];

		for (const id of ids) {
			const callback: (() => void) | undefined = this.frames.get(id);

			if (callback !== undefined) {
				this.frames.delete(id);
				callback();
			}
		}
	}

	/**
	 * Executes timeouts that have reached their deadlines.
	 */
	public runDueTimeouts(): void {
		const ids: number[] = [...this.timeouts.entries()]
			.filter(([, timeout]) => timeout.deadline <= this.time)
			.sort(([, a], [, b]) => a.deadline - b.deadline)
			.map(([id]) => id);

		for (const id of ids) {
			const callback: (() => void) | undefined = this.timeouts.get(id)?.callback;

			if (callback !== undefined) {
				this.timeouts.delete(id);
				callback();
			}
		}
	}

	/**
	 * Executes pending microtasks until the queue becomes empty.
	 *
	 * The execution limit prevents infinite loops in failing tests.
	 */
	public flushMicrotasks(maxCallbacks: number = 1000): void {
		let count: number = 0;

		while (this.microtasks.length > 0) {
			if (count >= maxCallbacks) {
				throw new Error("Microtask execution limit exceeded.");
			}

			const callback: (() => void) | undefined = this.microtasks.shift();

			count++;
			callback?.();
		}
	}

	/**
	 * Changes the visibility state and notifies registered listeners.
	 */
	public setVisible(visible: boolean): void {
		if (this.visible === visible) {
			return;
		}

		this.visible = visible;

		for (const listener of [...this.visibilityListeners]) {
			if (this.visibilityListeners.has(listener)) {
				listener();
			}
		}
	}

	private time: number = 0;
	private visible: boolean = true;
	private nextId: number = 1;

	private readonly frames: Map<number, () => void> = new Map();
	private readonly timeouts: Map<number, { callback: () => void; deadline: number }> = new Map();

	private readonly microtasks: (() => void)[] = [];
	private readonly visibilityListeners: Set<() => void> = new Set();

	private getNextId(): number {
		const id: number = this.nextId;

		this.nextId++;

		return id;
	}
}
