import { IndexedMinHeap } from "@/collections/IndexedMinHeap";
import { BrowserSchedulerEnvironment } from "@/environments/BrowserSchedulerEnvironment";
import type { SchedulerEntry } from "@/interfaces/SchedulerEntry";
import type { SchedulerEnvironment } from "@/interfaces/SchedulerEnvironment";
import type { SchedulerOptions } from "@/interfaces/SchedulerOptions";
import type { SchedulerCallback } from "@/types/SchedulerCallback";
import type { SchedulerErrorHandler } from "@/types/SchedulerErrorHandler";
import type { TimeSource } from "@/types/TimeSource";

const DEFAULT_BACKGROUND_INTERVAL: number = 100;
const DEFAULT_INTERVAL: number = 0;
const DEFAULT_DELAY: number = 0;
const DEFAULT_PRIORITY: number = 0;
const CONTINUOUS_INTERVAL: number = 0;
const EMPTY_SIZE: number = 0;
const INITIAL_ID: number = 1;
const UNIT_INCREMENT: number = 1;

const defaultTimeSource = (): number => performance.now();

const defaultErrorHandler = (error: unknown, id: number): void => {
	console.error("Scheduler callback failed.", id, error);
};

const compareExecutionOrder = (a: SchedulerEntry, b: SchedulerEntry): number => {
	if (a.priority === b.priority) {
		return a.id - b.id;
	}

	return b.priority - a.priority;
};

const compareDeadlines = (a: SchedulerEntry, b: SchedulerEntry): number => {
	if (a.nextExecutionTime === b.nextExecutionTime) {
		return a.id - b.id;
	}

	return a.nextExecutionTime - b.nextExecutionTime;
};

/**
 * Coordinates asynchronous callback execution using a monotonic time source.
 *
 * Continuous callbacks execute on every tick. Timed callbacks execute
 * when their deadlines are reached.
 *
 * The scheduler automatically activates and deactivates its execution
 * environment according to the presence of active registrations.
 */
export class Scheduler {
	/**
	 * Returns the lazily initialized shared scheduler instance.
	 */
	public static get shared(): Scheduler {
		if (Scheduler.sharedInstance === undefined) {
			Scheduler.sharedInstance = new Scheduler();
		}

		return Scheduler.sharedInstance;
	}

	/**
	 * Creates an inactive scheduler.
	 *
	 * @param options - The scheduler configuration.
	 * @throws {TypeError} If a configured function is invalid.
	 * @throws {RangeError} If the background interval is invalid.
	 */
	public constructor(options: SchedulerOptions = {}) {
		const {
			backgroundInterval = DEFAULT_BACKGROUND_INTERVAL,
			timeSource = defaultTimeSource,
			environment = new BrowserSchedulerEnvironment(),
			onError = defaultErrorHandler
		}: SchedulerOptions = options;

		if (typeof timeSource !== "function") {
			throw new TypeError("Invalid scheduler time source.");
		}

		if (typeof onError !== "function") {
			throw new TypeError("Invalid scheduler error handler.");
		}

		if (!Number.isFinite(backgroundInterval) || backgroundInterval <= DEFAULT_INTERVAL) {
			throw new RangeError("Invalid scheduler background interval.");
		}

		this.backgroundInterval = backgroundInterval;
		this.timeSource = timeSource;
		this.environment = environment;
		this.onError = onError;
	}

	/**
	 * Indicates whether the scheduler contains active registrations.
	 */
	public get isRunning(): boolean {
		return this.size > EMPTY_SIZE;
	}

	/**
	 * Returns the number of active registrations.
	 */
	public get size(): number {
		return this.entries.size;
	}

	/**
	 * Registers a recurring callback.
	 *
	 * An interval of zero executes the callback on every tick.
	 * Positive intervals execute the callback when its deadline is reached.
	 *
	 * @param callback - The callback to register.
	 * @param interval - The execution interval in milliseconds.
	 * @param priority - The callback execution priority.
	 * @returns The unique registration identifier.
	 * @throws {TypeError} If the callback is invalid.
	 * @throws {RangeError} If the interval or priority is invalid.
	 */
	public subscribe(
		callback: SchedulerCallback,
		interval: number = DEFAULT_INTERVAL,
		priority: number = DEFAULT_PRIORITY
	): number {
		const delay: number = interval;

		return this.register(callback, interval, delay, priority);
	}

	/**
	 * Registers a callback for a single execution.
	 *
	 * A delay of zero makes the callback eligible on the next tick.
	 *
	 * @param callback - The callback to register.
	 * @param delay - The execution delay in milliseconds.
	 * @param priority - The callback execution priority.
	 * @returns The unique registration identifier.
	 * @throws {TypeError} If the callback is invalid.
	 * @throws {RangeError} If the delay or priority is invalid.
	 */
	public schedule(
		callback: SchedulerCallback,
		delay: number = DEFAULT_DELAY,
		priority: number = DEFAULT_PRIORITY
	): number {
		return this.register(callback, null, delay, priority);
	}

	/**
	 * Cancels an active registration.
	 *
	 * Unknown or previously cancelled identifiers are ignored.
	 *
	 * @param id - The registration identifier.
	 */
	public cancel(id: number): void {
		const entry: SchedulerEntry | undefined = this.entries.get(id);

		if (entry === undefined) {
			return;
		}

		this.entries.delete(id);

		if (entry.interval === CONTINUOUS_INTERVAL) {
			this.needsContinuousCompaction = true;
		} else {
			this.timedEntries.remove(id);
		}

		if (!this.isRunning) {
			this.deactivate();
		}
	}

	/**
	 * Requests an asynchronous scheduler tick.
	 *
	 * Pending requests are coalesced. Requests made during a tick
	 * or while the scheduler is inactive are ignored.
	 */
	public tick(): void {
		if (!this.isRunning || this.isProcessingTick || this.pendingMicrotask !== null) {
			return;
		}

		const token: symbol = Symbol();

		this.pendingMicrotask = token;

		try {
			this.environment.queueMicrotask((): void => {
				if (this.pendingMicrotask !== token) {
					return;
				}

				this.pendingMicrotask = null;

				this.executeTick();
			});
		} catch (error) {
			this.pendingMicrotask = null;

			throw error;
		}
	}

	/**
	 * Removes all registrations and releases execution resources.
	 *
	 * The scheduler remains reusable, and registration identifiers
	 * are not reset.
	 */
	public clear(): void {
		this.entries.clear();
		this.deactivate();
	}

	/**
	 * Returns the current timestamp from the scheduler's monotonic time source.
	 */
	public get currentTime(): number {
		return this.timeSource();
	}

	private static sharedInstance: Scheduler | undefined;

	private readonly backgroundInterval: number;
	private readonly timeSource: TimeSource;
	private readonly environment: SchedulerEnvironment;
	private readonly onError: SchedulerErrorHandler;

	private readonly entries: Map<number, SchedulerEntry> = new Map();

	private readonly timedEntries: IndexedMinHeap<number, SchedulerEntry> = new IndexedMinHeap(
		(entry): number => entry.id,
		compareDeadlines
	);

	private continuousEntries: SchedulerEntry[] = [];
	private needsContinuousCompaction: boolean = false;
	private needsContinuousSorting: boolean = false;

	private nextId: number = INITIAL_ID;
	private generation: symbol = Symbol();

	private isProcessingTick: boolean = false;
	private pendingMicrotask: symbol | null = null;

	private driverId: number | null = null;
	private driverToken: symbol | null = null;
	private driverIsFrame: boolean = false;

	private hasVisibilityListener: boolean = false;

	private readonly visibilityListener: () => void = (): void => {
		if (!this.isRunning) {
			return;
		}

		this.cancelDriver();
		this.ensureDriver();
	};

	private register(callback: SchedulerCallback, interval: number | null, delay: number, priority: number): number {
		if (typeof callback !== "function") {
			throw new TypeError("Invalid scheduler callback.");
		}

		if (!Number.isFinite(delay) || delay < DEFAULT_DELAY) {
			throw new RangeError("Invalid scheduler delay or interval.");
		}

		if (!Number.isFinite(priority)) {
			throw new RangeError("Invalid scheduler priority.");
		}

		if (!Number.isSafeInteger(this.nextId)) {
			throw new RangeError("Scheduler registration identifier limit exceeded.");
		}

		const timestamp: number = this.timeSource();
		const wasRunning: boolean = this.isRunning;
		const id: number = this.nextId;

		this.nextId++;

		const entry: SchedulerEntry = {
			id,
			callback,
			priority,
			interval,
			lastExecutionTime: timestamp,
			nextExecutionTime:
				delay === DEFAULT_DELAY ? timestamp : this.getNextExecutionTime(timestamp, timestamp, delay)
		};

		this.entries.set(id, entry);

		if (interval === CONTINUOUS_INTERVAL) {
			this.continuousEntries.push(entry);
			this.needsContinuousSorting = true;
		} else {
			this.timedEntries.insert(entry);
		}

		if (!wasRunning) {
			try {
				this.activate();
			} catch (error) {
				this.clear();

				throw error;
			}
		}

		return id;
	}

	private activate(): void {
		this.environment.addVisibilityListener(this.visibilityListener);
		this.hasVisibilityListener = true;

		this.ensureDriver();
	}

	private deactivate(): void {
		this.generation = Symbol();
		this.pendingMicrotask = null;

		this.continuousEntries.length = EMPTY_SIZE;
		this.timedEntries.clear();

		this.needsContinuousCompaction = false;
		this.needsContinuousSorting = false;

		this.cancelDriver();

		if (this.hasVisibilityListener) {
			this.environment.removeVisibilityListener(this.visibilityListener);
			this.hasVisibilityListener = false;
		}
	}

	private ensureDriver(): void {
		if (!this.isRunning || this.driverToken !== null) {
			return;
		}

		const visible: boolean = this.environment.isVisible();
		const token: symbol = Symbol();

		this.driverToken = token;
		this.driverIsFrame = visible;

		const callback = (): void => {
			if (this.driverToken !== token) {
				return;
			}

			this.driverId = null;
			this.driverToken = null;

			try {
				this.executeTick();
			} finally {
				this.ensureDriver();
			}
		};

		try {
			if (visible) {
				this.driverId = this.environment.requestAnimationFrame(callback);
			} else {
				this.driverId = this.environment.setTimeout(callback, this.backgroundInterval);
			}
		} catch (error) {
			this.driverToken = null;

			throw error;
		}
	}

	private cancelDriver(): void {
		const id: number | null = this.driverId;
		const isFrame: boolean = this.driverIsFrame;

		this.driverId = null;
		this.driverToken = null;

		if (id === null) {
			return;
		}

		if (isFrame) {
			this.environment.cancelAnimationFrame(id);
		} else {
			this.environment.clearTimeout(id);
		}
	}

	private executeTick(): void {
		if (!this.isRunning || this.isProcessingTick) {
			return;
		}

		this.isProcessingTick = true;
		this.pendingMicrotask = null;

		const generation: symbol = this.generation;

		try {
			const timestamp: number = this.timeSource();

			this.prepareContinuousEntries();

			const continuousCount: number = this.continuousEntries.length;
			const dueEntries: SchedulerEntry[] = this.extractDueEntries(timestamp);

			for (let index: number = EMPTY_SIZE; index < continuousCount; index++) {
				if (this.generation !== generation) {
					return;
				}

				const entry: SchedulerEntry | undefined = this.continuousEntries[index];

				if (entry !== undefined && this.entries.has(entry.id)) {
					this.executeEntry(entry, timestamp);
				}
			}

			for (const entry of dueEntries) {
				if (this.generation !== generation) {
					return;
				}

				if (this.entries.has(entry.id)) {
					this.executeEntry(entry, timestamp);
				}
			}
		} finally {
			this.isProcessingTick = false;
		}
	}

	private prepareContinuousEntries(): void {
		if (this.needsContinuousCompaction) {
			this.continuousEntries = this.continuousEntries.filter((entry): boolean => this.entries.has(entry.id));

			this.needsContinuousCompaction = false;
		}

		if (this.needsContinuousSorting) {
			this.continuousEntries.sort(compareExecutionOrder);
			this.needsContinuousSorting = false;
		}
	}

	private extractDueEntries(timestamp: number): SchedulerEntry[] {
		const dueEntries: SchedulerEntry[] = [];

		while (true) {
			const entry: SchedulerEntry | undefined = this.timedEntries.peek();

			if (entry === undefined || entry.nextExecutionTime > timestamp) {
				break;
			}

			this.timedEntries.pop();
			dueEntries.push(entry);
		}

		dueEntries.sort(compareExecutionOrder);

		return dueEntries;
	}

	private executeEntry(entry: SchedulerEntry, timestamp: number): void {
		const deltaTime: number = timestamp - entry.lastExecutionTime;

		entry.lastExecutionTime = timestamp;

		if (entry.interval === null) {
			this.cancel(entry.id);
		} else if (entry.interval > CONTINUOUS_INTERVAL) {
			entry.nextExecutionTime = this.getNextExecutionTime(entry.nextExecutionTime, timestamp, entry.interval);

			this.timedEntries.insert(entry);
		}

		try {
			const result: void | Promise<void> = entry.callback(timestamp, deltaTime, entry.id);

			if (result !== undefined) {
				void Promise.resolve(result).catch((error: unknown): void => {
					this.reportError(error, entry.id);
				});
			}
		} catch (error) {
			this.reportError(error, entry.id);
		}
	}

	private getNextExecutionTime(deadline: number, timestamp: number, interval: number): number {
		const elapsed: number = timestamp - deadline;
		const intervals: number = Math.floor(elapsed / interval) + UNIT_INCREMENT;
		const nextExecutionTime: number = deadline + intervals * interval;

		if (Number.isFinite(nextExecutionTime) && nextExecutionTime > timestamp) {
			return nextExecutionTime;
		}

		const fallbackTime: number = timestamp + interval;

		if (fallbackTime > timestamp) {
			return fallbackTime;
		}

		const minimumIncrement: number = Math.max(Math.abs(timestamp) * Number.EPSILON, Number.MIN_VALUE);

		return timestamp + minimumIncrement;
	}

	private reportError(error: unknown, id: number): void {
		try {
			void Promise.resolve(this.onError(error, id)).catch((handlerError: unknown): void => {
				console.error("Scheduler error handler failed.", handlerError, error, id);
			});
		} catch (handlerError) {
			console.error("Scheduler error handler failed.", handlerError, error, id);
		}
	}
}
