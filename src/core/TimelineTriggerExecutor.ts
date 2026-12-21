import type { Playable } from "@/core/Playable";
import type { Timeline } from "@/core/Timeline";
import { TimelineActionType } from "@/enums/TimelineActionType";
import type { TimelineEntry } from "@/interfaces/TimelineEntry";
import type { TimelineTrigger } from "@/interfaces/TimelineTrigger";
import type { TimelineErrorHandler } from "@/types/TimelineErrorHandler";
import { toSeconds } from "@/utils/timeConversion";

const INITIAL_EXECUTION_DEPTH: number = 0;

const defaultErrorHandler: TimelineErrorHandler = (error, entry): void => {
	console.error(`Unhandled timeline callback error at ${toSeconds(entry.time)}s.`, error);
};

/**
 * Executes timeline triggers while preserving their registration semantics.
 *
 * Asynchronous callbacks are executed without blocking subsequent actions.
 */
export class TimelineTriggerExecutor {
	/**
	 * Creates a trigger executor for a timeline.
	 *
	 * @param timeline - The timeline containing the registered triggers.
	 * @param onError - The handler for callback execution errors.
	 */
	public constructor(
		private readonly timeline: Timeline,
		private readonly onError: TimelineErrorHandler = defaultErrorHandler
	) {}

	/**
	 * Indicates whether a synchronous trigger execution is in progress.
	 */
	public get isExecuting(): boolean {
		return this.executionDepth > INITIAL_EXECUTION_DEPTH;
	}

	/**
	 * Executes a registered trigger.
	 *
	 * Removed entries, markers and previously executed one-shot triggers are ignored.
	 *
	 * @param id - The identifier of the timeline entry.
	 * @param playable - The playable that owns the executed trigger.
	 */
	public execute(id: number, playable: Playable): void {
		const entry: TimelineEntry | undefined = this.timeline.getEntry(id);

		if (entry === undefined || entry.action.type !== TimelineActionType.Trigger) {
			return;
		}

		const trigger: TimelineTrigger = entry.action;

		if (this.activeTriggers.has(entry)) {
			return;
		}

		if (trigger.once) {
			if (this.consumedTriggers.has(entry)) {
				return;
			}

			this.consumedTriggers.add(entry);
		}

		this.activeTriggers.add(entry);
		this.executionDepth++;

		try {
			const result: void | Promise<void> = trigger.callback(toSeconds(entry.time), playable);

			if (result !== undefined) {
				void Promise.resolve(result).catch((error: unknown): void => {
					this.reportError(error, entry);
				});
			}
		} catch (error) {
			this.reportError(error, entry);
		} finally {
			this.activeTriggers.delete(entry);
			this.executionDepth--;
		}
	}

	private readonly consumedTriggers: WeakSet<TimelineEntry> = new WeakSet();
	private readonly activeTriggers: WeakSet<TimelineEntry> = new WeakSet();
	private executionDepth: number = INITIAL_EXECUTION_DEPTH;

	private reportError(error: unknown, entry: TimelineEntry): void {
		try {
			const result: void | Promise<void> = this.onError(error, entry);

			if (result !== undefined) {
				void Promise.resolve(result).catch((): void => {});
			}
		} catch {
			return;
		}
	}
}
