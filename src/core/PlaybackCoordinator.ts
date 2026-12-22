import { IndexedMinHeap } from "@/collections/IndexedMinHeap";
import type { Playable } from "@/core/Playable";
import type { Scheduler } from "@/core/Scheduler";
import type { PlaybackDeadline } from "@/interfaces/PlaybackDeadline";
import type { PlaybackDeadlineCallback } from "@/types/PlaybackDeadlineCallback";

const INITIAL_IDENTIFIER: number = 1;
const INITIAL_DELAY: number = 0;
const EMPTY_SIZE: number = 0;
const PLAYBACK_PRIORITY: number = Number.MAX_VALUE;

const compareDeadlines = (a: PlaybackDeadline, b: PlaybackDeadline): number => {
	if (a.timestamp === b.timestamp) {
		return a.id - b.id;
	}

	return a.timestamp - b.timestamp;
};

/**
 * Coordinates pending playable evaluations through a shared scheduler.
 *
 * All deadlines are expressed as monotonic source timestamps.
 */
export class PlaybackCoordinator {
	/**
	 * Returns the shared playback coordinator associated with a scheduler.
	 *
	 * @param scheduler - The scheduler coordinating temporal execution.
	 * @returns The associated playback coordinator.
	 */
	public static forScheduler(scheduler: Scheduler): PlaybackCoordinator {
		let coordinator: PlaybackCoordinator | undefined = PlaybackCoordinator.coordinators.get(scheduler);

		if (coordinator === undefined) {
			coordinator = new PlaybackCoordinator(scheduler);

			PlaybackCoordinator.coordinators.set(scheduler, coordinator);
		}

		return coordinator;
	}

	/**
	 * Returns the number of pending playable evaluations.
	 */
	public get size(): number {
		return this.entries.size;
	}

	/**
	 * Schedules the next evaluation of a playable.
	 *
	 * Replaces any previously scheduled evaluation for the same playable.
	 * @param playable - The playable requiring evaluation.
	 * @param timestamp - The source timestamp at which evaluation is required.
	 * @param callback - The synchronous evaluation callback.
	 * @param nextTick - Whether execution must be deferred until the next scheduler tick
	 * when a tick is already being processed.
	 * @throws {RangeError} If the timestamp or registration identifier is invalid.
	 */
	public schedule(
		playable: Playable,
		timestamp: number,
		callback: PlaybackDeadlineCallback,
		nextTick: boolean = false
	): void {
		if (!Number.isFinite(timestamp)) {
			throw new RangeError("Invalid playback deadline.");
		}

		if (!Number.isSafeInteger(this.nextId)) {
			throw new RangeError("Playback deadline identifier limit exceeded.");
		}

		this.removeEntry(playable);

		const entry: PlaybackDeadline = {
			id: this.nextId++,
			playable,
			timestamp,
			callback
		};

		this.entries.set(playable, entry);

		if ((nextTick && this.processingTimestamp !== null) || this.shouldDefer(entry)) {
			this.deferredEntries.set(playable, entry);
		} else {
			this.deadlines.insert(entry);
		}

		this.synchronizeRegistration();
	}

	/**
	 * Cancels the pending evaluation of a playable.
	 *
	 * Has no effect if the playable has no pending evaluation.
	 * @param playable - The playable whose evaluation should be cancelled.
	 */
	public cancel(playable: Playable): void {
		this.removeEntry(playable);
		this.synchronizeRegistration();
	}

	private static readonly coordinators: WeakMap<Scheduler, PlaybackCoordinator> = new WeakMap();

	private readonly entries: Map<Playable, PlaybackDeadline> = new Map();
	private readonly deferredEntries: Map<Playable, PlaybackDeadline> = new Map();

	private readonly deadlines: IndexedMinHeap<number, PlaybackDeadline> = new IndexedMinHeap(
		(entry): number => entry.id,
		compareDeadlines
	);

	private readonly processedPlayables: Set<Playable> = new Set();

	private nextId: number = INITIAL_IDENTIFIER;

	private registrationId: number | null = null;
	private scheduledTimestamp: number | null = null;
	private processingTimestamp: number | null = null;

	private constructor(private readonly scheduler: Scheduler) {}

	private removeEntry(playable: Playable): void {
		const entry: PlaybackDeadline | undefined = this.entries.get(playable);

		if (entry === undefined) {
			return;
		}

		this.entries.delete(playable);
		this.deadlines.remove(entry.id);
		this.deferredEntries.delete(playable);
	}

	private shouldDefer(entry: PlaybackDeadline): boolean {
		return (
			this.processingTimestamp !== null &&
			(entry.timestamp < this.processingTimestamp ||
				(entry.timestamp === this.processingTimestamp && this.processedPlayables.has(entry.playable)))
		);
	}

	private synchronizeRegistration(): void {
		if (this.processingTimestamp !== null) {
			return;
		}

		const timestamp: number | null = this.deadlines.peek()?.timestamp ?? null;

		if (timestamp === this.scheduledTimestamp) {
			return;
		}

		if (this.registrationId !== null) {
			this.scheduler.cancel(this.registrationId);

			this.registrationId = null;
		}

		this.scheduledTimestamp = null;

		if (timestamp !== null) {
			const delay: number = Math.max(INITIAL_DELAY, timestamp - this.scheduler.currentTime);

			this.registrationId = this.scheduler.schedule(
				(currentTimestamp): void => {
					this.execute(currentTimestamp);
				},
				delay,
				PLAYBACK_PRIORITY
			);

			this.scheduledTimestamp = timestamp;
		}
	}

	private execute(timestamp: number): void {
		this.registrationId = null;
		this.scheduledTimestamp = null;

		const errors: unknown[] = [];

		try {
			while (true) {
				const entry: PlaybackDeadline | undefined = this.deadlines.peek();

				if (entry === undefined || entry.timestamp > timestamp) {
					break;
				}

				this.deadlines.pop();
				this.entries.delete(entry.playable);

				if (this.processingTimestamp !== entry.timestamp) {
					this.processingTimestamp = entry.timestamp;
					this.processedPlayables.clear();
				}

				this.processedPlayables.add(entry.playable);

				try {
					entry.callback(entry.timestamp, timestamp);
				} catch (error) {
					errors.push(error);
				}
			}
		} finally {
			this.processingTimestamp = null;
			this.processedPlayables.clear();

			for (const entry of this.deferredEntries.values()) {
				this.deadlines.insert(entry);
			}

			this.deferredEntries.clear();

			this.synchronizeRegistration();
		}

		if (errors.length > EMPTY_SIZE) {
			throw new AggregateError(errors, "Playback deadline evaluation failed.");
		}
	}
}
