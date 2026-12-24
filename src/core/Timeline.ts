import type { Playable } from "@/core/Playable";
import { TimelineActionType } from "@/enums/TimelineActionType";
import type { TimelineBucket } from "@/interfaces/TimelineBucket";
import type { TimelineChildEntry } from "@/interfaces/TimelineChildEntry";
import type { TimelineEntry } from "@/interfaces/TimelineEntry";
import type { TimelineAction } from "@/types/TimelineAction";

const INITIAL_TIME: number = 0;
const INITIAL_IDENTIFIER: number = 1;
const INITIAL_INDEX: number = 0;
const EMPTY_SIZE: number = 0;
const INDEX_INCREMENT: number = 1;
const BINARY_SEARCH_DIVISOR: number = 2;

/**
 * Stores and indexes programmed temporal actions.
 *
 * All temporal positions are expressed in milliseconds.
 */
export class Timeline {
	/**
	 * Returns the number of registered actions.
	 */
	public get size(): number {
		return this.entryBuckets.size;
	}

	/**
	 * Returns the greatest registered temporal position in milliseconds.
	 */
	public get duration(): number {
		if (this.durationDirty) {
			this.maximumTime = INITIAL_TIME;

			for (const time of this.buckets.keys()) {
				this.maximumTime = Math.max(this.maximumTime, time);
			}

			this.durationDirty = false;
		}

		return this.maximumTime;
	}

	/**
	 * Registers an action at a temporal position.
	 *
	 * @param time - The temporal position in milliseconds.
	 * @param action - The action to register.
	 * @returns The unique identifier assigned to the action.
	 * @throws {RangeError} If the time is invalid or the identifier limit is exceeded.
	 */
	public register(time: number, action: TimelineAction): number {
		this.validateTime(time);

		if (!Number.isSafeInteger(this.nextId)) {
			throw new RangeError("Timeline identifier limit exceeded.");
		}

		const id: number = this.nextId++;
		const entry: TimelineEntry = {
			id,
			time,
			action
		};

		let bucket: TimelineBucket | undefined = this.buckets.get(time);

		if (bucket === undefined) {
			bucket = {
				time,
				entries: new Map()
			};

			this.buckets.set(time, bucket);
			this.timesDirty = true;
			this.maximumTime = Math.max(this.maximumTime, time);
		}

		bucket.entries.set(id, entry);
		this.entryBuckets.set(id, bucket);

		if (action.type !== TimelineActionType.Marker) {
			this.executableActionCount++;
		}

		if (action.type === TimelineActionType.Child) {
			let identifiers: Set<number> | undefined = this.childEntries.get(action.child);

			if (identifiers === undefined) {
				identifiers = new Set();

				this.childEntries.set(action.child, identifiers);
			}

			identifiers.add(id);
		}

		return id;
	}

	/**
	 * Returns the entry associated with an identifier.
	 *
	 * @param id - The entry identifier.
	 * @returns The registered entry, or undefined if it does not exist.
	 */
	public getEntry(id: number): TimelineEntry | undefined {
		return this.entryBuckets.get(id)?.entries.get(id);
	}

	/**
	 * Returns a snapshot of the entries registered at a temporal position.
	 *
	 * Entries preserve their registration order.
	 *
	 * @param time - The temporal position in milliseconds.
	 * @returns The entries registered at the specified position.
	 */
	public getEntriesAt(time: number): readonly TimelineEntry[] {
		this.validateTime(time);

		const bucket: TimelineBucket | undefined = this.buckets.get(time);

		return bucket === undefined ? [] : Array.from(bucket.entries.values());
	}

	/**
	 * Returns entries crossed between two temporal positions.
	 *
	 * The previous position is excluded and the current position is included.
	 * Entries at the same position preserve their registration order.
	 *
	 * @param previousTime - The previous position in milliseconds.
	 * @param currentTime - The current position in milliseconds.
	 * @returns A snapshot of crossed entries in traversal order.
	 */
	public getEntriesBetween(previousTime: number, currentTime: number): readonly TimelineEntry[] {
		this.validateTime(previousTime);
		this.validateTime(currentTime);

		const forward: boolean = previousTime <= currentTime;
		const startTime: number = forward ? previousTime : currentTime;
		const endTime: number = forward ? currentTime : previousTime;

		const startIndex: number = this.findIndex(startTime, forward);
		const endIndex: number = this.findIndex(endTime, forward);

		const times: number[] = this.getOrderedTimes().slice(startIndex, endIndex);

		if (!forward) {
			times.reverse();
		}

		return times.flatMap((time): readonly TimelineEntry[] => this.getEntriesAt(time));
	}

	/**
	 * Returns the next registered temporal position in the traversal direction.
	 *
	 * The supplied position is excluded.
	 *
	 * @param time - The current position in milliseconds.
	 * @param reversed - Whether traversal proceeds backwards.
	 * @returns The next position, or null when no position remains.
	 */
	public getNextTime(time: number, reversed: boolean = false): number | null {
		this.validateTime(time);

		const index: number = reversed ? this.findIndex(time, false) - INDEX_INCREMENT : this.findIndex(time, true);

		return this.getOrderedTimes()[index] ?? null;
	}

	/**
	 * Removes a registered action.
	 *
	 * @param id - The entry identifier.
	 * @returns Whether an entry was removed.
	 */
	public remove(id: number): boolean {
		const bucket: TimelineBucket | undefined = this.entryBuckets.get(id);

		if (bucket === undefined) {
			return false;
		}

		const entry: TimelineEntry = bucket.entries.get(id) as TimelineEntry;

		if (entry.action.type !== TimelineActionType.Marker) {
			this.executableActionCount--;
		}

		if (entry.action.type === TimelineActionType.Child) {
			const identifiers: Set<number> = this.childEntries.get(entry.action.child) as Set<number>;

			identifiers.delete(id);

			if (identifiers.size === EMPTY_SIZE) {
				this.childEntries.delete(entry.action.child);
			}
		}

		bucket.entries.delete(id);
		this.entryBuckets.delete(id);

		if (bucket.entries.size === EMPTY_SIZE) {
			this.buckets.delete(bucket.time);
			this.timesDirty = true;

			if (bucket.time === this.maximumTime) {
				this.durationDirty = true;
			}
		}

		return true;
	}

	/**
	 * Removes all scheduled playback instructions targeting a child.
	 *
	 * @param child - The child whose instructions should be removed.
	 */
	public removeChildActions(child: Playable): void {
		const identifiers: Set<number> | undefined = this.childEntries.get(child);

		if (identifiers === undefined) {
			return;
		}

		for (const id of identifiers) {
			this.remove(id);
		}
	}

	/**
	 * Removes actions registered at a temporal position.
	 *
	 * @param time - The temporal position in milliseconds.
	 * @param markersOnly - Whether only marker actions should be removed.
	 */
	public clearAt(time: number, markersOnly: boolean = false): void {
		this.validateTime(time);

		const bucket: TimelineBucket | undefined = this.buckets.get(time);

		if (bucket === undefined) {
			return;
		}

		for (const entry of bucket.entries.values()) {
			if (!markersOnly || entry.action.type === TimelineActionType.Marker) {
				this.remove(entry.id);
			}
		}
	}

	/**
	 * Removes all registered actions and cached temporal positions.
	 */
	public clear(): void {
		this.buckets.clear();
		this.entryBuckets.clear();
		this.childEntries.clear();

		this.orderedTimes = [];
		this.timesDirty = false;
		this.maximumTime = INITIAL_TIME;
		this.durationDirty = false;
		this.executableActionCount = EMPTY_SIZE;
	}

	/**
	 * Returns the greatest identifier assigned to a timeline registration.
	 */
	public get lastRegistrationId(): number {
		return this.nextId - INDEX_INCREMENT;
	}

	/**
	 * Returns the scheduled playback instructions targeting a child.
	 *
	 * Entries are ordered chronologically and preserve FIFO ordering
	 * at shared temporal positions.
	 *
	 * @param child - The child whose instructions should be retrieved.
	 * @returns An ordered snapshot of the child's playback instructions.
	 */
	public getChildEntries(child: Playable): readonly TimelineChildEntry[] {
		const identifiers: Set<number> | undefined = this.childEntries.get(child);

		if (identifiers === undefined) {
			return [];
		}

		const entries: TimelineChildEntry[] = Array.from(
			identifiers,
			(id): TimelineChildEntry => this.getEntry(id) as TimelineChildEntry
		);

		return entries.sort((a, b): number => (a.time === b.time ? a.id - b.id : a.time - b.time));
	}

	/**
	 * Calculates the timeline duration excluding the specified entries.
	 *
	 * Does not modify the registered timeline.
	 *
	 * @param identifiers - The identifiers of the entries to exclude.
	 * @returns The resulting timeline duration in milliseconds.
	 */
	public getDurationExcluding(identifiers: ReadonlySet<number>): number {
		const maximumTime: number = this.duration;
		const bucket: TimelineBucket | undefined = this.buckets.get(maximumTime);

		if (bucket === undefined || this.hasRemainingEntries(bucket, identifiers)) {
			return maximumTime;
		}

		let duration: number = INITIAL_TIME;

		for (const candidate of this.buckets.values()) {
			if (candidate.time > duration && this.hasRemainingEntries(candidate, identifiers)) {
				duration = candidate.time;
			}
		}

		return duration;
	}

	/**
	 * Returns the next temporal position containing an executable action.
	 *
	 * Marker-only positions are excluded.
	 *
	 * @param time - The current position in milliseconds.
	 * @param reversed - Whether traversal proceeds backwards.
	 * @param includeCurrent - Whether the current position is included.
	 * @returns The next executable position, or null if none remains.
	 */
	public getNextActionTime(time: number, reversed: boolean = false, includeCurrent: boolean = false): number | null {
		this.validateTime(time);

		if (!this.hasExecutableActions) {
			return null;
		}

		const times: readonly number[] = this.getOrderedTimes();

		let index: number = reversed
			? this.findIndex(time, includeCurrent) - INDEX_INCREMENT
			: this.findIndex(time, !includeCurrent);

		const step: number = reversed ? -INDEX_INCREMENT : INDEX_INCREMENT;

		while (index >= INITIAL_INDEX && index < times.length) {
			const candidateTime: number = times[index] as number;
			const bucket: TimelineBucket = this.buckets.get(candidateTime) as TimelineBucket;

			for (const entry of bucket.entries.values()) {
				if (entry.action.type !== TimelineActionType.Marker) {
					return candidateTime;
				}
			}

			index += step;
		}

		return null;
	}

	/**
	 * Indicates whether the timeline contains executable actions.
	 */
	public get hasExecutableActions(): boolean {
		return this.executableActionCount > EMPTY_SIZE;
	}

	private readonly buckets: Map<number, TimelineBucket> = new Map();
	private readonly entryBuckets: Map<number, TimelineBucket> = new Map();
	private readonly childEntries: Map<Playable, Set<number>> = new Map();

	private orderedTimes: number[] = [];
	private timesDirty: boolean = false;
	private nextId: number = INITIAL_IDENTIFIER;
	private maximumTime: number = INITIAL_TIME;
	private durationDirty: boolean = false;
	private executableActionCount: number = EMPTY_SIZE;

	private getOrderedTimes(): readonly number[] {
		if (this.timesDirty) {
			this.orderedTimes = Array.from(this.buckets.keys()).sort((a, b): number => a - b);
			this.timesDirty = false;
		}

		return this.orderedTimes;
	}

	private findIndex(time: number, after: boolean): number {
		const times: readonly number[] = this.getOrderedTimes();

		let start: number = INITIAL_INDEX;
		let end: number = times.length;

		while (start < end) {
			const middle: number = Math.floor((start + end) / BINARY_SEARCH_DIVISOR);
			const middleTime: number = times[middle] as number;

			if (middleTime < time || (after && middleTime === time)) {
				start = middle + INDEX_INCREMENT;
			} else {
				end = middle;
			}
		}

		return start;
	}

	private validateTime(time: number): void {
		if (!Number.isFinite(time) || time < INITIAL_TIME) {
			throw new RangeError("Invalid timeline position.");
		}
	}

	private hasRemainingEntries(bucket: TimelineBucket, identifiers: ReadonlySet<number>): boolean {
		for (const id of bucket.entries.keys()) {
			if (!identifiers.has(id)) {
				return true;
			}
		}

		return false;
	}
}
