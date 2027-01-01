import type { ElementTimelinePoint } from "@/core/ElementTimelinePoint";
import { Playable } from "@/core/Playable";
import { TimelineActionType } from "@/enums/TimelineActionType";
import { TimelinePlaybackOperation } from "@/enums/TimelinePlaybackOperation";
import type { ElementAnimationOptions } from "@/interfaces/ElementAnimationOptions";
import type { LoopOptions } from "@/interfaces/LoopOptions";
import type { PlaybackScopeOptions } from "@/interfaces/PlaybackScopeOptions";
import type { PlayOptions } from "@/interfaces/PlayOptions";
import type { CSSProperties } from "@/types/CSSProperties";
import type { LoopMode } from "@/types/LoopMode";
import type { TimelineActionRegistrar } from "@/types/TimelineActionRegistrar";
import type { TimelineCallback } from "@/types/TimelineCallback";
import type { TimelineElementSelector } from "@/types/TimelineElementSelector";
import type { TimelinePlaybackCommand } from "@/types/TimelinePlaybackCommand";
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
	 * Creates a temporal reference with a one-shot callback.
	 *
	 * @param time - The absolute temporal position.
	 * @param callback - The callback to execute once.
	 * @returns A new temporal reference.
	 */
	public onceAt(time: TimeValue, callback: TimelineCallback): TimelinePoint {
		return this.playable.onceAt(time, callback);
	}

	/**
	 * Creates a temporal reference in milliseconds with a one-shot callback.
	 *
	 * @param time - The absolute temporal position in milliseconds.
	 * @param callback - The callback to execute once.
	 * @returns A new temporal reference.
	 */
	public onceAtMillis(time: number, callback: TimelineCallback): TimelinePoint {
		return this.playable.onceAtMillis(time, callback);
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
	 * Schedules forward playback of the owning playable.
	 *
	 * @param options - The playback options.
	 * @returns This temporal reference.
	 */
	public play(options?: PlayOptions): this;

	/**
	 * Schedules forward playback of a direct child.
	 *
	 * @param child - The child playable to start or resume.
	 * @param options - The playback options.
	 * @returns This temporal reference.
	 */
	public play(child: Playable, options?: PlayOptions): this;
	public play(childOrOptions?: Playable | PlayOptions, options: PlayOptions = {}): this {
		const [child, configuration]: [Playable | undefined, PlayOptions] = this.resolveTarget(childOrOptions, options);

		return this.addPlaybackCommand(child, {
			operation: TimelinePlaybackOperation.Play,
			independent: configuration.independent ?? false
		});
	}

	/**
	 * Schedules reverse playback of the owning playable.
	 *
	 * @param options - The playback options.
	 * @returns This temporal reference.
	 */
	public reverse(options?: PlayOptions): this;

	/**
	 * Schedules reverse playback of a direct child.
	 *
	 * @param child - The child playable to reverse.
	 * @param options - The playback options.
	 * @returns This temporal reference.
	 */
	public reverse(child: Playable, options?: PlayOptions): this;
	public reverse(childOrOptions?: Playable | PlayOptions, options: PlayOptions = {}): this {
		const [child, configuration]: [Playable | undefined, PlayOptions] = this.resolveTarget(childOrOptions, options);

		return this.addPlaybackCommand(child, {
			operation: TimelinePlaybackOperation.Reverse,
			independent: configuration.independent ?? false
		});
	}

	/**
	 * Schedules repeated playback of the owning playable.
	 *
	 * @param options - The loop configuration.
	 * @returns This temporal reference.
	 */
	public loop(options?: LoopOptions): this;

	/**
	 * Schedules repeated playback of a direct child.
	 *
	 * @param child - The child playable to loop.
	 * @param options - The loop configuration.
	 * @returns This temporal reference.
	 */
	public loop(child: Playable, options?: LoopOptions): this;
	public loop(childOrOptions?: Playable | LoopOptions, options: LoopOptions = {}): this {
		const [child, configuration]: [Playable | undefined, LoopOptions] = this.resolveTarget(childOrOptions, options);

		return this.addPlaybackCommand(child, {
			operation: TimelinePlaybackOperation.Loop,
			independent: configuration.independent ?? false,
			iterations: normalizeIterations(configuration.iterations ?? DEFAULT_LOOP_ITERATIONS),
			mode: normalizeLoopMode(configuration.mode ?? DEFAULT_LOOP_MODE)
		});
	}

	/**
	 * Schedules a pause operation on the owning playable.
	 *
	 * @param options - The propagation scope of the operation.
	 * @returns This temporal reference.
	 */
	public pause(options?: PlaybackScopeOptions): this;

	/**
	 * Schedules a pause operation on a direct child.
	 *
	 * @param child - The child playable to pause.
	 * @param options - The propagation scope of the operation.
	 * @returns This temporal reference.
	 */
	public pause(child: Playable, options?: PlaybackScopeOptions): this;
	public pause(childOrOptions?: Playable | PlaybackScopeOptions, options: PlaybackScopeOptions = {}): this {
		const [child, configuration]: [Playable | undefined, PlaybackScopeOptions] = this.resolveTarget(
			childOrOptions,
			options
		);

		return this.addPlaybackCommand(child, {
			operation: TimelinePlaybackOperation.Pause,
			all: configuration.all ?? false
		});
	}

	/**
	 * Schedules a stop operation on the owning playable.
	 *
	 * @param options - The propagation scope of the operation.
	 * @returns This temporal reference.
	 */
	public stop(options?: PlaybackScopeOptions): this;

	/**
	 * Schedules a stop operation on a direct child.
	 *
	 * @param child - The child playable to stop.
	 * @param options - The propagation scope of the operation.
	 * @returns This temporal reference.
	 */
	public stop(child: Playable, options?: PlaybackScopeOptions): this;
	public stop(childOrOptions?: Playable | PlaybackScopeOptions, options: PlaybackScopeOptions = {}): this {
		const [child, configuration]: [Playable | undefined, PlaybackScopeOptions] = this.resolveTarget(
			childOrOptions,
			options
		);

		return this.addPlaybackCommand(child, {
			operation: TimelinePlaybackOperation.Stop,
			all: configuration.all ?? false
		});
	}

	/**
	 * Schedules a seek operation on the owning playable.
	 *
	 * Numeric values are expressed in seconds.
	 *
	 * @param time - The target position.
	 * @returns This temporal reference.
	 */
	public seek(time: TimeValue): this;

	/**
	 * Schedules a seek operation on a direct child.
	 *
	 * Numeric values are expressed in seconds.
	 *
	 * @param child - The child playable to reposition.
	 * @param time - The target position.
	 * @returns This temporal reference.
	 */
	public seek(child: Playable, time: TimeValue): this;
	public seek(childOrTime: Playable | TimeValue, time?: TimeValue): this {
		if (childOrTime instanceof Playable) {
			if (time === undefined) {
				throw new TypeError("Seek time must be provided.");
			}

			return this.seekMillis(childOrTime, toMillis(time));
		}

		return this.seekMillis(toMillis(childOrTime));
	}

	/**
	 * Schedules a seek operation on the owning playable using milliseconds.
	 *
	 * @param time - The target position in milliseconds.
	 * @returns This temporal reference.
	 */
	public seekMillis(time: number): this;

	/**
	 * Schedules a seek operation on a direct child using milliseconds.
	 *
	 * @param child - The child playable to reposition.
	 * @param time - The target position in milliseconds.
	 * @returns This temporal reference.
	 */
	public seekMillis(child: Playable, time: number): this;
	public seekMillis(childOrTime: Playable | number, time?: number): this {
		if (childOrTime instanceof Playable) {
			if (time === undefined) {
				throw new TypeError("Seek time must be provided.");
			}

			return this.addPlaybackCommand(childOrTime, {
				operation: TimelinePlaybackOperation.Seek,
				time: normalizeMillis(time)
			});
		}

		return this.addPlaybackCommand(undefined, {
			operation: TimelinePlaybackOperation.Seek,
			time: normalizeMillis(childOrTime)
		});
	}

	/**
	 * Schedules a finish operation on the owning playable or a direct child.
	 *
	 * @param child - The optional child playable to finish.
	 * @returns This temporal reference.
	 */
	public finish(child?: Playable): this {
		return this.addPlaybackCommand(child, {
			operation: TimelinePlaybackOperation.Finish
		});
	}

	private resolveTarget<T extends object>(
		childOrOptions: Playable | T | undefined,
		options: T
	): [Playable | undefined, T] {
		if (childOrOptions instanceof Playable) {
			return [childOrOptions, options];
		}

		return [undefined, childOrOptions ?? options];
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

	private addPlaybackCommand(child: Playable | undefined, command: TimelinePlaybackCommand): this {
		this.registerAction(
			child === undefined
				? {
						type: TimelineActionType.Self,
						command
					}
				: {
						type: TimelineActionType.Child,
						child,
						command
					}
		);

		return this;
	}
}
