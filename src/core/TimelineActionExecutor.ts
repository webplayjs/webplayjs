import type { Playable } from "@/core/Playable";
import type { Timeline } from "@/core/Timeline";
import { TimelineActionType } from "@/enums/TimelineActionType";
import type { TimelineChildAction } from "@/interfaces/TimelineChildAction";
import type { TimelineEntry } from "@/interfaces/TimelineEntry";
import type { TimelineSelfAction } from "@/interfaces/TimelineSelfAction";
import type { TimelineTrigger } from "@/interfaces/TimelineTrigger";
import type { TimelineChildActionHandler } from "@/types/TimelineChildActionHandler";
import type { TimelineErrorHandler } from "@/types/TimelineErrorHandler";
import type { TimelinePlaybackCommand } from "@/types/TimelinePlaybackCommand";
import { toSeconds } from "@/utils/timeConversion";

const INITIAL_EXECUTION_DEPTH: number = 0;

const defaultErrorHandler: TimelineErrorHandler = (error, entry): void => {
	console.error(`Unhandled timeline callback error at ${toSeconds(entry.time)}s.`, error);
};

/**
 * Executes registered timeline actions while preserving their registration semantics.
 *
 * Asynchronous callbacks are executed without blocking subsequent actions.
 */
export class TimelineActionExecutor {
	/**
	 * Creates an action executor for a timeline.
	 *
	 * @param timeline - The timeline containing the registered actions.
	 * @param onError - The handler for action execution errors.
	 * @param executeSelf - The optional handler for owning playable instructions.
	 */
	public constructor(
		private readonly timeline: Timeline,
		private readonly onError: TimelineErrorHandler = defaultErrorHandler,
		private readonly executeSelf?: (command: TimelinePlaybackCommand) => void
	) {}

	/**
	 * Indicates whether a synchronous action execution is in progress.
	 */
	public get isExecuting(): boolean {
		return this.executionDepth > INITIAL_EXECUTION_DEPTH;
	}

	/**
	 * Executes a registered timeline action.
	 *
	 * Removed entries, markers and previously executed one-shot triggers are ignored.
	 * Child actions are executed only when a child action handler is provided.
	 * Self actions are executed only when an owning playable handler is configured.
	 *
	 * @param id - The identifier of the timeline entry.
	 * @param playable - The playable that owns the executed action.
	 * @param executeChild - The optional handler receiving the child instruction and its registration identifier.
	 */
	public execute(id: number, playable: Playable, executeChild?: TimelineChildActionHandler): void {
		const entry: TimelineEntry | undefined = this.timeline.getEntry(id);

		if (entry === undefined || entry.action.type === TimelineActionType.Marker) {
			return;
		}

		const action: TimelineTrigger | TimelineChildAction | TimelineSelfAction = entry.action;

		if (this.activeEntries.has(entry)) {
			return;
		}

		if (action.type === TimelineActionType.Trigger && action.once) {
			if (this.consumedTriggers.has(entry)) {
				return;
			}

			this.consumedTriggers.add(entry);
		}

		this.activeEntries.add(entry);
		this.executionDepth++;

		try {
			let result: void | Promise<void>;

			if (action.type === TimelineActionType.Trigger) {
				result = action.callback(toSeconds(entry.time), playable);
			} else if (action.type === TimelineActionType.Child) {
				result = executeChild?.(action, id);
			} else {
				result = this.executeSelf?.(action.command);
			}

			if (result !== undefined) {
				void Promise.resolve(result).catch((error: unknown): void => {
					this.reportError(error, entry);
				});
			}
		} catch (error) {
			this.reportError(error, entry);
		} finally {
			this.activeEntries.delete(entry);
			this.executionDepth--;
		}
	}

	private readonly consumedTriggers: WeakSet<TimelineEntry> = new WeakSet();
	private readonly activeEntries: WeakSet<TimelineEntry> = new WeakSet();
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
