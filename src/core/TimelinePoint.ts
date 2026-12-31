import type { ElementTimelinePoint } from "@/core/ElementTimelinePoint";
import type { Playable } from "@/core/Playable";
import { TimelineActionType } from "@/enums/TimelineActionType";
import { TimelineChildOperation } from "@/enums/TimelineChildOperation";
import type { ElementAnimationOptions } from "@/interfaces/ElementAnimationOptions";
import type { LoopOptions } from "@/interfaces/LoopOptions";
import type { PlaybackScopeOptions } from "@/interfaces/PlaybackScopeOptions";
import type { PlayOptions } from "@/interfaces/PlayOptions";
import type { CSSProperties } from "@/types/CSSProperties";
import type { LoopMode } from "@/types/LoopMode";
import type { TimelineActionRegistrar } from "@/types/TimelineActionRegistrar";
import type { TimelineCallback } from "@/types/TimelineCallback";
import type { TimelineChildCommand } from "@/types/TimelineChildCommand";
import type { TimelineElementSelector } from "@/types/TimelineElementSelector";
import type { TimeValue } from "@/types/TimeValue";
import { normalizeIterations, normalizeLoopMode } from "@/utils/playbackPosition";
import { normalizeMillis, toMillis } from "@/utils/timeConversion";

const DEFAULT_LOOP_ITERATIONS: number = Infinity;
const DEFAULT_LOOP_MODE: LoopMode = "normal";

/**
 * Represents an immutable temporal reference within a playable.
 */
export class TimelinePoint {
	/**
	 * Creates a temporal reference with bound action and element registrars.
	 *
	 * @param playable - The playable that owns the temporal reference.
	 * @param registerAction - The registrar bound to the temporal position.
	 * @param selectElement - The element selector bound to the temporal position.
	 */
	public constructor(
		private readonly playable: Playable,
		private readonly registerAction: TimelineActionRegistrar,
		private readonly selectElement: TimelineElementSelector
	) {}

	/**
	 * Registers a persistent callback at this temporal position.
	 *
	 * @param callback - The callback to execute.
	 * @returns This temporal reference.
	 * @throws {TypeError} If the callback is not a function.
	 */
	public call(callback: TimelineCallback): this {
		return this.addTrigger(callback, false);
	}

	/**
	 * Registers a callback that executes only once.
	 *
	 * @param callback - The callback to execute.
	 * @returns This temporal reference.
	 * @throws {TypeError} If the callback is not a function.
	 */
	public once(callback: TimelineCallback): this {
		return this.addTrigger(callback, true);
	}

	/**
	 * Creates a new reference at an absolute temporal position.
	 *
	 * Numeric values are expressed in seconds.
	 *
	 * @param time - The temporal position.
	 * @param callback - An optional callback registered at the position.
	 * @returns A new temporal reference.
	 */
	public at(time: TimeValue, callback?: TimelineCallback): TimelinePoint {
		return this.playable.at(time, callback);
	}

	/**
	 * Creates a new reference at an absolute temporal position in milliseconds.
	 *
	 * @param time - The temporal position in milliseconds.
	 * @param callback - An optional callback registered at the position.
	 * @returns A new temporal reference.
	 */
	public atMillis(time: number, callback?: TimelineCallback): TimelinePoint {
		return this.playable.atMillis(time, callback);
	}

	/**
	 * Creates a temporal reference at the current calculated duration.
	 *
	 * @returns A new temporal reference at the end of the owning playable.
	 */
	public atEnd(): TimelinePoint {
		return this.playable.atEnd();
	}

	/**
	 * Selects DOM elements at this temporal position.
	 *
	 * Optionally registers visual declarations for the selected elements.
	 *
	 * @param target - A DOM element or CSS selector.
	 * @param properties - Optional CSS declarations to reach at this position.
	 * @param options - The default interpolation options for the selection.
	 * @returns A new element and temporal reference.
	 * @throws {TypeError} If the target or CSS declarations are invalid.
	 * @throws {RangeError} If a numeric CSS value is invalid.
	 * @throws {DOMException} If the selector syntax is invalid.
	 */
	public element(
		target: Element | string,
		properties?: CSSProperties,
		options: ElementAnimationOptions = {}
	): ElementTimelinePoint {
		return this.selectElement(target, properties, options);
	}

	/**
	 * Schedules forward playback of a direct child.
	 *
	 * @param child - The child playable to start or resume.
	 * @param options - The playback options.
	 * @returns This temporal reference.
	 */
	public play(child: Playable, options: PlayOptions = {}): this {
		return this.addChildCommand(child, {
			operation: TimelineChildOperation.Play,
			independent: options.independent ?? false
		});
	}

	/**
	 * Schedules reverse playback of a direct child.
	 *
	 * @param child - The child playable to reverse.
	 * @param options - The playback options.
	 * @returns This temporal reference.
	 */
	public reverse(child: Playable, options: PlayOptions = {}): this {
		return this.addChildCommand(child, {
			operation: TimelineChildOperation.Reverse,
			independent: options.independent ?? false
		});
	}

	/**
	 * Schedules repeated playback of a direct child.
	 *
	 * @param child - The child playable to loop.
	 * @param options - The loop configuration.
	 * @returns This temporal reference.
	 */
	public loop(child: Playable, options: LoopOptions = {}): this {
		return this.addChildCommand(child, {
			operation: TimelineChildOperation.Loop,
			independent: options.independent ?? false,
			iterations: normalizeIterations(options.iterations ?? DEFAULT_LOOP_ITERATIONS),
			mode: normalizeLoopMode(options.mode ?? DEFAULT_LOOP_MODE)
		});
	}

	/**
	 * Schedules a pause operation on a direct child.
	 *
	 * @param child - The child playable to pause.
	 * @param options - The propagation scope of the operation.
	 * @returns This temporal reference.
	 */
	public pause(child: Playable, options: PlaybackScopeOptions = {}): this {
		return this.addChildCommand(child, {
			operation: TimelineChildOperation.Pause,
			all: options.all ?? false
		});
	}

	/**
	 * Schedules a stop operation on a direct child.
	 *
	 * @param child - The child playable to stop.
	 * @param options - The propagation scope of the operation.
	 * @returns This temporal reference.
	 */
	public stop(child: Playable, options: PlaybackScopeOptions = {}): this {
		return this.addChildCommand(child, {
			operation: TimelineChildOperation.Stop,
			all: options.all ?? false
		});
	}

	/**
	 * Schedules a seek operation on a direct child.
	 *
	 * Numeric values are expressed in seconds.
	 *
	 * @param child - The child playable to reposition.
	 * @param time - The target position.
	 * @returns This temporal reference.
	 */
	public seek(child: Playable, time: TimeValue): this {
		return this.seekMillis(child, toMillis(time));
	}

	/**
	 * Schedules a seek operation on a direct child using milliseconds.
	 *
	 * @param child - The child playable to reposition.
	 * @param time - The target position in milliseconds.
	 * @returns This temporal reference.
	 */
	public seekMillis(child: Playable, time: number): this {
		return this.addChildCommand(child, {
			operation: TimelineChildOperation.Seek,
			time: normalizeMillis(time)
		});
	}

	/**
	 * Schedules a finish operation on a direct child.
	 *
	 * @param child - The child playable to finish.
	 * @returns This temporal reference.
	 */
	public finish(child: Playable): this {
		return this.addChildCommand(child, {
			operation: TimelineChildOperation.Finish
		});
	}

	private addTrigger(callback: TimelineCallback, once: boolean): this {
		if (typeof callback !== "function") {
			throw new TypeError("Timeline callback must be a function.");
		}

		this.registerAction({
			type: TimelineActionType.Trigger,
			callback,
			once
		});

		return this;
	}

	private addChildCommand(child: Playable, command: TimelineChildCommand): this {
		this.registerAction({
			type: TimelineActionType.Child,
			child,
			command
		});

		return this;
	}
}
