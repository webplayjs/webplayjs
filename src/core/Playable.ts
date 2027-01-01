import { ChildPlaybackTrack } from "@/core/ChildPlaybackTrack";
import { Clock } from "@/core/Clock";
import type { ElementAnimation } from "@/core/ElementAnimation";
import { ElementRegistry } from "@/core/ElementRegistry";
import { ElementSelection } from "@/core/ElementSelection";
import { ElementTimelinePoint } from "@/core/ElementTimelinePoint";
import { EventEmitter } from "@/core/EventEmitter";
import { PlaybackCoordinator } from "@/core/PlaybackCoordinator";
import { Scheduler } from "@/core/Scheduler";
import { Timeline } from "@/core/Timeline";
import { TimelineActionExecutor } from "@/core/TimelineActionExecutor";
import { TimelinePoint } from "@/core/TimelinePoint";
import { TimelineTraversal } from "@/core/TimelineTraversal";
import { PlaybackState } from "@/enums/PlaybackState";
import { TimelineActionType } from "@/enums/TimelineActionType";
import { TimelinePlaybackOperation } from "@/enums/TimelinePlaybackOperation";
import type { ChildPlaybackResolution } from "@/interfaces/ChildPlaybackResolution";
import type { ChildPlaybackState } from "@/interfaces/ChildPlaybackState";
import type { ClearAtOptions } from "@/interfaces/ClearAtOptions";
import type { ClearOptions } from "@/interfaces/ClearOptions";
import type { ElementAnimationOptions } from "@/interfaces/ElementAnimationOptions";
import type { ElementKeyframe } from "@/interfaces/ElementKeyframe";
import type { LoopOptions } from "@/interfaces/LoopOptions";
import type { PlayableDurationUpdate } from "@/interfaces/PlayableDurationUpdate";
import type { PlayableEvents } from "@/interfaces/PlayableEvents";
import type { PlayableOptions } from "@/interfaces/PlayableOptions";
import type { PlaybackPosition } from "@/interfaces/PlaybackPosition";
import type { PlaybackScopeOptions } from "@/interfaces/PlaybackScopeOptions";
import type { PlaybackTransition } from "@/interfaces/PlaybackTransition";
import type { PlayOptions } from "@/interfaces/PlayOptions";
import type { StopPlaybackContext } from "@/interfaces/StopPlaybackContext";
import type { TimelineChildAction } from "@/interfaces/TimelineChildAction";
import type { TimelineChildEntry } from "@/interfaces/TimelineChildEntry";
import type { TimelineEntry } from "@/interfaces/TimelineEntry";
import type { TimelineRegistrationPosition } from "@/interfaces/TimelineRegistrationPosition";
import type { TimelineVisit } from "@/interfaces/TimelineVisit";
import type { CSSProperties } from "@/types/CSSProperties";
import type { EventListener } from "@/types/EventListener";
import type { EventName } from "@/types/EventName";
import type { LoopMode } from "@/types/LoopMode";
import type { NormalizedCSSValue } from "@/types/NormalizedCSSValue";
import type { TimelineAction } from "@/types/TimelineAction";
import type { TimelineActionRegistrar } from "@/types/TimelineActionRegistrar";
import type { TimelineCallback } from "@/types/TimelineCallback";
import type { TimelineChildActionHandler } from "@/types/TimelineChildActionHandler";
import type { TimelineElementSelector } from "@/types/TimelineElementSelector";
import type { TimelinePlaybackCommand } from "@/types/TimelinePlaybackCommand";
import type { TimeValue } from "@/types/TimeValue";
import type { Unsubscribe } from "@/types/Unsubscribe";
import { normalizeCSSProperties } from "@/utils/cssNormalization";
import {
	getPlaybackDuration,
	getPlaybackElapsedTime,
	normalizeIterations,
	normalizeLoopMode,
	resolveBackwardPlaybackPosition,
	resolvePlaybackPosition,
	resolveSeekPosition
} from "@/utils/playbackPosition";
import { normalizeMillis, toMillis, toSeconds } from "@/utils/timeConversion";

const INITIAL_TIME: number = 0;
const DEFAULT_INDEPENDENT: boolean = false;
const SINGLE_ITERATION: number = 1;
const DEFAULT_LOOP_ITERATIONS: number = Infinity;
const FIRST_ITERATION: number = 0;
const ITERATION_INCREMENT: number = 1;
const EMPTY_SIZE: number = 0;
const DEFAULT_EASING: string = "linear";

const NORMAL_MODE: LoopMode = "normal";
const REVERSE_MODE: LoopMode = "reverse";

const FORWARD_DIRECTION: number = 1;
const BACKWARD_DIRECTION: number = -1;

const INITIAL_INDEX: number = 0;
const INDEX_INCREMENT: number = 1;
const BINARY_SEARCH_DIVISOR: number = 2;

/**
 * Coordinates the temporal execution of a playable.
 *
 * Synchronous playback operations performed during a shared scheduler
 * evaluation use the logical evaluation timestamp when available.
 */
export class Playable {
	/**
	 * Creates a playable with the provided playback configuration.
	 *
	 * @param options - The initial playback configuration.
	 */
	public constructor(options: PlayableOptions = {}) {
		const { scheduler = Scheduler.shared, timeSource }: PlayableOptions = options;

		this.scheduler = scheduler;
		this.coordinator = PlaybackCoordinator.forScheduler(scheduler);
		this.clock = new Clock(timeSource ?? ((): number => scheduler.currentTime));
	}

	/**
	 * Returns the effective playback state.
	 */
	public get state(): PlaybackState {
		return this.playbackState;
	}

	/**
	 * Returns the effective playback position in seconds.
	 */
	public get currentTime(): number {
		return toSeconds(this.positionMillis);
	}

	/**
	 * Returns the duration of a single timeline iteration in seconds.
	 *
	 * The duration is derived from the programmed timeline.
	 */
	public get duration(): number {
		return toSeconds(this.durationTime);
	}

	/**
	 * Returns the duration of the configured playback in seconds,
	 * including all iterations.
	 */
	public get playbackDuration(): number {
		return toSeconds(this.playbackDurationTime);
	}

	/**
	 * Indicates whether playback is independent of inherited temporal controls.
	 */
	public get isIndependent(): boolean {
		return this.independent;
	}

	/**
	 * Starts or resumes forward playback.
	 *
	 * A finished playable starts a new playback from its initial position.
	 * Scheduled child playback is reconstructed when restarting a prepared
	 * or completed timeline.
	 *
	 * @param options - The options applied to the requested playback.
	 */
	public play(options: PlayOptions = {}): void {
		this.startPlayback(NORMAL_MODE, SINGLE_ITERATION, options, this.operationTimestamp);
	}

	/**
	 * Starts or resumes reverse playback.
	 *
	 * A stopped or finished playable starts reverse playback from its final position.
	 * Scheduled child playback is reconstructed at the starting position.
	 *
	 * @param options - The options applied to the requested playback.
	 */
	public reverse(options: PlayOptions = {}): void {
		this.startPlayback(REVERSE_MODE, SINGLE_ITERATION, options, this.operationTimestamp);
	}

	/**
	 * Starts or resumes repeated playback.
	 *
	 * An equivalent playback configuration preserves the current iteration.
	 * Changing the configuration starts a new sequence of iterations while
	 * preserving the effective timeline position.
	 * Scheduled child playback is reconstructed when restarting a prepared
	 * or completed timeline.
	 *
	 * @param options - The options defining the repeated playback.
	 * @throws {TypeError} If a playback option has an unsupported type.
	 * @throws {RangeError} If the mode, number of iterations or playback duration is invalid.
	 */
	public loop(options: LoopOptions = {}): void {
		const iterations: number = normalizeIterations(options.iterations ?? DEFAULT_LOOP_ITERATIONS);

		const mode: LoopMode = normalizeLoopMode(options.mode ?? NORMAL_MODE);

		this.startPlayback(mode, iterations, options, this.operationTimestamp);
	}

	/**
	 * Pauses local playback and preserves the current timeline position.
	 *
	 * Cancels the local playback intent even when playback is already
	 * suspended by a parent.
	 *
	 * @param options - The scope of the pause operation.
	 */
	public pause(options: PlaybackScopeOptions = {}): void {
		this.pauseAt(options.all ?? false, this.operationTimestamp);
	}

	/**
	 * Stops playback and restores the initial timeline position.
	 *
	 * Dependent descendants are stopped by default.
	 * Scheduled child playback is reconstructed at the initial position.
	 * Independent playback belonging to the same instruction is preserved.
	 * When all is enabled, every descendant is stopped without reconstruction.
	 * Initial triggers are executed for playables that transition to the stopped state.
	 * Scheduled local playback instructions are not executed during this operation.
	 *
	 * @param options - The scope of the stop operation.
	 */
	public stop(options: PlaybackScopeOptions = {}): void {
		this.stopAt(options.all ?? false, this.operationTimestamp);
	}

	/**
	 * Stops playback and restores the underlying visual state of registered elements.
	 *
	 * All descendants are restored, including independently playing descendants.
	 * Native animation effects are released without removing visual declarations,
	 * timeline actions, child relationships or event subscriptions.
	 *
	 * Initial timeline triggers are not executed during restoration.
	 */
	public restore(): void {
		this.stopAt(true, this.operationTimestamp, true);
	}

	/**
	 * Completes playback immediately at its terminal timeline position.
	 *
	 * Infinite playback completes at the end of its current iteration.
	 * Scheduled child playback is reconstructed at the terminal position.
	 * Independent playback belonging to the same instruction is preserved.
	 * Timeline triggers are not executed during completion.
	 */
	public finish(): void {
		this.finishPlayback(this.operationTimestamp);
	}

	/**
	 * Moves playback to the specified timeline position.
	 *
	 * Numeric values are expressed in seconds.
	 * Positions outside the playback duration are clamped.
	 * Scheduled child playback is reconstructed at the destination.
	 * Independent playback is preserved when the destination belongs to the same instruction.
	 * During reverse playback, the destination state is preserved until
	 * natural timeline traversal resumes.
	 *
	 * @param time - The target timeline position.
	 */
	public seek(time: TimeValue): void {
		this.seekMillis(toMillis(time));
	}

	/**
	 * Moves playback to the specified timeline position in milliseconds.
	 *
	 * Positions outside the playback duration are clamped.
	 * Scheduled child playback is reconstructed at the destination.
	 * Independent playback is preserved when the destination belongs to the same instruction.
	 * Triggers at the destination are executed during active playback
	 * or when seeking to the initial position.
	 * During reverse playback, the destination state is preserved until
	 * natural timeline traversal resumes.
	 *
	 * @param time - The target timeline position in milliseconds.
	 * @throws {RangeError} If the provided time is not finite.
	 */
	public seekMillis(time: number): void {
		this.seekAt(time, this.operationTimestamp);
	}

	/**
	 * Creates a visual animation reference for a DOM element or CSS selector.
	 *
	 * Selectors are resolved when the selection is created. Subsequent
	 * declarations operate on the resolved elements.
	 *
	 * @param target - A DOM element or CSS selector.
	 * @param options - The default interpolation options for the selection.
	 * @returns A reference for registering visual keyframes.
	 * @throws {TypeError} If the target is neither an element nor a selector.
	 * @throws {DOMException} If the selector syntax is invalid.
	 * @throws {Error} If selector resolution requires an unavailable document.
	 */
	public element(target: Element | string, options: ElementAnimationOptions = {}): ElementSelection {
		return this.createElementSelection(this.selectElements(target), options);
	}

	/**
	 * Registers a temporal position within the playable.
	 *
	 * Numeric values are expressed in seconds.
	 * When no callback is provided, a temporal marker is registered.
	 *
	 * @param time - The absolute temporal position.
	 * @param callback - An optional callback registered at the position.
	 * @returns A new temporal reference bound to the specified position.
	 */
	public at(time: TimeValue, callback?: TimelineCallback): TimelinePoint {
		return this.atMillis(toMillis(time), callback);
	}

	/**
	 * Registers a temporal position in milliseconds.
	 *
	 * When no callback is provided, a temporal marker is registered.
	 *
	 * @param time - The absolute temporal position in milliseconds.
	 * @param callback - An optional callback registered at the position.
	 * @returns A new temporal reference bound to the specified position.
	 * @throws {RangeError} If the temporal position or resulting duration is invalid.
	 * @throws {TypeError} If the callback is not a function.
	 */
	public atMillis(time: number, callback?: TimelineCallback): TimelinePoint {
		const milliseconds: number = normalizeMillis(time);
		const point: TimelinePoint = this.createTimelinePoint(milliseconds, callback === undefined);

		if (callback !== undefined) {
			point.call(callback);
		}

		return point;
	}

	/**
	 * Registers a one-shot callback at an absolute temporal position.
	 *
	 * Numeric values are expressed in seconds.
	 *
	 * @param time - The absolute temporal position.
	 * @param callback - The callback to execute once.
	 * @returns A new temporal reference bound to the specified position.
	 * @throws {RangeError} If the temporal position is invalid.
	 * @throws {TypeError} If the callback is not a function.
	 */
	public onceAt(time: TimeValue, callback: TimelineCallback): TimelinePoint {
		return this.onceAtMillis(toMillis(time), callback);
	}

	/**
	 * Registers a one-shot callback at an absolute temporal position in milliseconds.
	 *
	 * @param time - The absolute temporal position in milliseconds.
	 * @param callback - The callback to execute once.
	 * @returns A new temporal reference bound to the specified position.
	 * @throws {RangeError} If the temporal position is invalid.
	 * @throws {TypeError} If the callback is not a function.
	 */
	public onceAtMillis(time: number, callback: TimelineCallback): TimelinePoint {
		const milliseconds: number = normalizeMillis(time);

		return this.createTimelinePoint(milliseconds, false).once(callback);
	}

	/**
	 * Removes actions registered at an absolute temporal position.
	 *
	 * Numeric values are expressed in seconds.
	 *
	 * @param time - The temporal position to clear.
	 * @param options - The scope of the cleanup operation.
	 */
	public clearAt(time: TimeValue, options: ClearAtOptions = {}): void {
		this.clearAtMillis(toMillis(time), options);
	}

	/**
	 * Removes actions registered at an absolute temporal position in milliseconds.
	 *
	 * @param time - The temporal position in milliseconds.
	 * @param options - The scope of the cleanup operation.
	 */
	public clearAtMillis(time: number, options: ClearAtOptions = {}): void {
		const milliseconds: number = normalizeMillis(time);
		const markersOnly: boolean = options.markersOnly ?? false;

		const entries: TimelineEntry[] = this.timeline
			.getEntriesAt(milliseconds)
			.filter((entry) => !markersOnly || entry.action.type === TimelineActionType.Marker);

		const identifiers: Set<number> = new Set(entries.map((entry) => entry.id));
		const tracks: Map<Playable, ChildPlaybackTrack | null> = new Map();

		for (const entry of entries) {
			if (entry.action.type !== TimelineActionType.Child || tracks.has(entry.action.child)) {
				continue;
			}

			const child: Playable = entry.action.child;

			const remainingEntries: TimelineChildEntry[] = this.timeline
				.getChildEntries(child)
				.filter((childEntry) => childEntry.time !== milliseconds);

			tracks.set(
				child,
				remainingEntries.length === EMPTY_SIZE
					? null
					: new ChildPlaybackTrack(child.durationTime, remainingEntries)
			);
		}

		const elementDuration: number = markersOnly
			? this.elementDurationTime
			: this.getElementDurationExcluding(milliseconds);

		const updates: PlayableDurationUpdate[] = Playable.prepareDurationUpdates(
			this,
			this.timeline.getDurationExcluding(identifiers),
			tracks,
			elementDuration
		);

		this.timeline.clearAt(milliseconds, markersOnly);

		const animations: ElementAnimation[] = [];

		if (!markersOnly && this.elementRegistry !== null) {
			for (const animation of this.elementRegistry.animations) {
				if (animation.clearAt(milliseconds)) {
					animations.push(animation);
				}
			}

			this.elementDurationTime = elementDuration;
		}

		Playable.applyDurationUpdates(
			updates,
			this,
			animations.length === EMPTY_SIZE
				? undefined
				: (): void => {
						this.synchronizeCurrentElementAnimations(undefined, animations);
					}
		);
	}

	/**
	 * Registers a persistent playback event listener.
	 *
	 * @typeParam K - The name of the playback event.
	 * @param event - The event to subscribe to.
	 * @param listener - The callback executed when the event is emitted.
	 * @returns An idempotent function that removes the subscription.
	 */
	public on<K extends EventName<PlayableEvents>>(event: K, listener: EventListener<PlayableEvents[K]>): Unsubscribe {
		return this.events.on(event, listener);
	}

	/**
	 * Registers a playback event listener that executes only once.
	 *
	 * @typeParam K - The name of the playback event.
	 * @param event - The event to subscribe to.
	 * @param listener - The callback executed on the first emission.
	 * @returns An idempotent function that removes the subscription.
	 */
	public once<K extends EventName<PlayableEvents>>(
		event: K,
		listener: EventListener<PlayableEvents[K]>
	): Unsubscribe {
		return this.events.once(event, listener);
	}

	/**
	 * Returns the direct parent of this playable.
	 *
	 * @returns The parent playable or null if this playable is a root.
	 */
	public get parent(): Playable | null {
		return this.parentPlayable;
	}

	/**
	 * Returns a snapshot of the direct children in insertion order.
	 *
	 * @returns A read-only array of direct child playables.
	 */
	public get children(): readonly Playable[] {
		return [...this.childPlayables];
	}

	/**
	 * Registers a playable as a direct child.
	 *
	 * Has no effect if the playable is already a direct child.
	 *
	 * @param child - The playable to register.
	 * @throws {TypeError} If the child is not a playable.
	 * @throws {Error} If the child already has a parent or creates a circular hierarchy.
	 */
	public addChild(child: Playable): void {
		if (!(child instanceof Playable)) {
			throw new TypeError("Child must be a playable.");
		}

		if (child === this) {
			throw new Error("A playable cannot be its own child.");
		}

		if (child.parentPlayable === this) {
			return;
		}

		if (child.parentPlayable !== null) {
			throw new Error("Playable already has a parent.");
		}

		let ancestor: Playable | null = this.parentPlayable;

		while (ancestor !== null) {
			if (ancestor === child) {
				throw new Error("Adding this playable would create a circular hierarchy.");
			}

			ancestor = ancestor.parentPlayable;
		}

		this.childPlayables.add(child);
		child.parentPlayable = this;

		child.synchronizePlayback(child.operationTimestamp);
	}

	/**
	 * Removes a direct child and its scheduled playback instructions.
	 *
	 * Preserves the child's local playback configuration.
	 *
	 * @param child - The child playable to remove.
	 */
	public removeChild(child: Playable): void {
		if (!this.childPlayables.has(child)) {
			return;
		}

		let updates: PlayableDurationUpdate[] | null = null;

		if (this.childTracks.has(child)) {
			const entries: readonly TimelineChildEntry[] = this.timeline.getChildEntries(child);
			const identifiers: Set<number> = new Set(entries.map((entry) => entry.id));

			updates = Playable.prepareDurationUpdates(
				this,
				this.timeline.getDurationExcluding(identifiers),
				new Map([[child, null]])
			);
		}

		this.childPlayables.delete(child);
		child.parentPlayable = null;
		child.parentInstructionId = null;

		this.timeline.removeChildActions(child);

		if (updates !== null) {
			Playable.applyDurationUpdates(updates);
		}

		child.synchronizePlayback(child.operationTimestamp);
		child.restoreLocalDirection();
	}

	/**
	 * Clears playback resources, configuration and event subscriptions.
	 *
	 * Preserves the visual result and the relationship with the parent.
	 * Child playables are detached and recursively cleared by default.
	 *
	 * @param options - The scope of the cleanup operation.
	 */
	public clear(options: ClearOptions = {}): void {
		const transitions: PlaybackTransition[] = [];
		const updates: PlayableDurationUpdate[] = this.prepareParentDurationUpdates(INITIAL_TIME);

		this.clearBranch(options.cascade ?? true, transitions);

		Playable.applyDurationUpdates(updates);

		Playable.emitPlaybackTransitions(transitions);
		Playable.updateStartedPlayables(transitions);
	}

	private readonly clock: Clock;
	private readonly scheduler: Scheduler;
	private readonly events: EventEmitter<PlayableEvents> = new EventEmitter<PlayableEvents>();
	private readonly timeline: Timeline = new Timeline();
	private readonly actionExecutor: TimelineActionExecutor = new TimelineActionExecutor(
		this.timeline,
		undefined,
		(command: TimelinePlaybackCommand): void => {
			this.executePlaybackCommand(command, this.operationTimestamp);
		}
	);
	private readonly traversal: TimelineTraversal = new TimelineTraversal(this.timeline);
	private readonly childTracks: Map<Playable, ChildPlaybackTrack> = new Map();
	private readonly childPlayables: Set<Playable> = new Set<Playable>();
	private readonly coordinator: PlaybackCoordinator;
	private readonly timelineRegistrationPositions: WeakMap<TimelineEntry, TimelineRegistrationPosition> =
		new WeakMap();

	private static pendingNotifications: (() => void)[] = [];
	private static isDispatchingNotifications: boolean = false;

	private playbackState: PlaybackState = PlaybackState.Stopped;
	private playbackIntent: PlaybackState = PlaybackState.Stopped;
	private playbackMode: LoopMode = NORMAL_MODE;
	private independent: boolean = DEFAULT_INDEPENDENT;
	private iterations: number = SINGLE_ITERATION;

	private durationTime: number = INITIAL_TIME;
	private playbackDurationTime: number = INITIAL_TIME;
	private notifiedDurationTime: number = INITIAL_TIME;
	private notifiedPlaybackDurationTime: number = INITIAL_TIME;
	private childTrackEndTime: number = INITIAL_TIME;
	private elementDurationTime: number = INITIAL_TIME;

	private traversedPosition: PlaybackPosition = {
		position: INITIAL_TIME,
		iterationIndex: FIRST_ITERATION,
		isReversed: false
	};

	private activeVisit: TimelineVisit | null = null;
	private traversalGeneration: symbol = Symbol();
	private isUpdating: boolean = false;
	private haltAfterVisit: boolean = false;
	private pendingInitialPosition: PlaybackPosition | null = null;
	private activeVisitTimestamp: number | null = null;
	private pendingInitialChildCommandsOnly: boolean = false;
	private initialStatePrepared: boolean = false;
	private elementRegistry: ElementRegistry | null = null;

	private positionSnapshot: PlaybackPosition | null = null;

	private parentPlayable: Playable | null = null;
	private parentInstructionId: number | null = null;
	private pauseAllRequested: boolean = false;
	private notificationGeneration: symbol = Symbol();
	private reverseBoundaries: readonly (readonly [number, readonly Playable[]])[] | null = null;
	private pendingReverseBoundary: boolean = false;

	private get animationRegistry(): ElementRegistry {
		if (this.elementRegistry === null) {
			this.elementRegistry = new ElementRegistry();
		}

		return this.elementRegistry;
	}

	private get positionMillis(): number {
		return this.playbackPosition.position;
	}

	private get playbackPosition(): PlaybackPosition {
		return this.getPlaybackPositionAt();
	}

	private get operationTimestamp(): number | undefined {
		return this.activeVisitTimestamp ?? this.coordinator.evaluationTimestamp ?? undefined;
	}

	private getPlaybackPositionAt(timestamp?: number): PlaybackPosition {
		if (this.activeVisit !== null) {
			return this.activeVisit.position;
		}

		const sourceTimestamp: number | undefined = timestamp ?? this.operationTimestamp;

		return this.resolvePositionAt(Math.max(INITIAL_TIME, this.clock.getTimeAt(sourceTimestamp)));
	}

	private resolvePositionAt(elapsedTime: number): PlaybackPosition {
		const position: PlaybackPosition | null = this.positionSnapshot;

		if (
			position !== null &&
			(this.playbackState !== PlaybackState.Playing || elapsedTime === this.getElapsedTimeForPosition(position))
		) {
			return position;
		}

		const resolve: typeof resolvePlaybackPosition = this.clock.isBackward
			? resolveBackwardPlaybackPosition
			: resolvePlaybackPosition;

		return resolve(Math.max(INITIAL_TIME, elapsedTime), this.durationTime, this.iterations, this.playbackMode);
	}

	private resetTraversal(position: PlaybackPosition): void {
		this.traversedPosition = position;
		this.activeVisit = null;
		this.activeVisitTimestamp = null;
		this.pendingInitialPosition = null;
		this.traversalGeneration = Symbol();
		this.pendingInitialChildCommandsOnly = false;
		this.pendingReverseBoundary = false;
	}

	private get hasInheritedForcedPause(): boolean {
		let ancestor: Playable | null = this.parentPlayable;

		while (ancestor !== null) {
			if (ancestor.pauseAllRequested) {
				return true;
			}

			ancestor = ancestor.parentPlayable;
		}

		return false;
	}

	private getElapsedTimeForPosition(position: PlaybackPosition): number {
		return getPlaybackElapsedTime(position, this.durationTime);
	}

	private startPlayback(mode: LoopMode, iterations: number, options: PlayOptions, timestamp?: number): void {
		const playbackDuration: number = getPlaybackDuration(this.durationTime, iterations);
		const configurationChanged: boolean = this.playbackMode !== mode || this.iterations !== iterations;
		const startsFromStopped: boolean = this.playbackIntent === PlaybackState.Stopped;
		const startsFromFinished: boolean = this.playbackIntent === PlaybackState.Finished;
		const wasBackward: boolean = this.clock.isBackward;

		this.independent = options.independent ?? DEFAULT_INDEPENDENT;

		if (this.playbackIntent === PlaybackState.Playing && !configurationChanged && !wasBackward) {
			this.synchronizePlayback(timestamp);

			return;
		}

		const shouldReconstruct: boolean =
			this.childTracks.size > EMPTY_SIZE &&
			(startsFromFinished ||
				(startsFromStopped && (this.initialStatePrepared || mode === REVERSE_MODE)) ||
				wasBackward ||
				(configurationChanged &&
					!startsFromStopped &&
					this.getPlaybackPositionAt(timestamp).isReversed !== (mode === REVERSE_MODE)));

		const reconstructionTimestamp: number | null = shouldReconstruct
			? (timestamp ?? this.scheduler.currentTime)
			: null;

		const playbackTimestamp: number | undefined =
			reconstructionTimestamp ?? timestamp ?? (wasBackward ? this.scheduler.currentTime : undefined);

		let traversalStart: PlaybackPosition | null = null;

		if (startsFromStopped || startsFromFinished) {
			this.clock.reset(playbackTimestamp);
			this.positionSnapshot = null;

			traversalStart = resolvePlaybackPosition(INITIAL_TIME, this.durationTime, iterations, mode);
		} else if (configurationChanged) {
			const elapsedTime: number = this.getElapsedTimeForPosition({
				position: this.getPlaybackPositionAt(playbackTimestamp).position,
				iterationIndex: FIRST_ITERATION,
				isReversed: mode === REVERSE_MODE
			});

			this.clock.seek(elapsedTime, playbackTimestamp);
			this.positionSnapshot = null;

			traversalStart = resolvePlaybackPosition(elapsedTime, this.durationTime, iterations, mode);
		} else if (wasBackward) {
			const elapsedTime: number = Math.max(INITIAL_TIME, this.clock.getTimeAt(playbackTimestamp));

			this.clock.seek(elapsedTime, playbackTimestamp);
			this.positionSnapshot = null;

			traversalStart = resolvePlaybackPosition(elapsedTime, this.durationTime, iterations, mode);
		}

		this.clock.setBackward(false, playbackTimestamp);

		const wasPlaying: boolean = this.playbackState === PlaybackState.Playing;
		const transitions: PlaybackTransition[] = [];

		let reconstructionNotifications: (() => void)[] | undefined;

		this.playbackMode = mode;
		this.iterations = iterations;
		this.playbackDurationTime = playbackDuration;
		this.playbackIntent = PlaybackState.Playing;

		if (traversalStart !== null) {
			this.resetTraversal(traversalStart);

			this.initialStatePrepared = false;

			if (reconstructionTimestamp !== null) {
				reconstructionNotifications = [];

				this.reconstructChildTracks(
					traversalStart.position,
					reconstructionTimestamp,
					reconstructionNotifications,
					traversalStart.isReversed,
					true
				);
			}

			if (
				startsFromFinished ||
				(startsFromStopped && mode === REVERSE_MODE && this.durationTime > INITIAL_TIME)
			) {
				this.pendingInitialPosition = traversalStart;
			} else if (startsFromStopped && this.childTracks.size > EMPTY_SIZE && reconstructionTimestamp === null) {
				this.pendingInitialPosition = traversalStart;
				this.pendingInitialChildCommandsOnly = true;
			}
		}

		this.reconcilePlayback(transitions, this.hasInheritedForcedPause, playbackTimestamp);

		if (wasPlaying) {
			this.synchronizeCurrentElementAnimations(playbackTimestamp);
		}

		Playable.emitPlaybackTransitions(transitions, reconstructionNotifications);

		this.notifyDurationChange();

		Playable.updateStartedPlayables(transitions);

		if (wasPlaying) {
			this.update(undefined, playbackTimestamp);
		}
	}

	private finishPlayback(timestamp?: number, reconstructChildren: boolean = true): void {
		const sourceTimestamp: number = timestamp ?? this.scheduler.currentTime;

		const finalIterations: number =
			this.iterations === Infinity
				? this.getPlaybackPositionAt(sourceTimestamp).iterationIndex + ITERATION_INCREMENT
				: this.iterations;

		const finalTime: number =
			!reconstructChildren && this.clock.isBackward
				? INITIAL_TIME
				: getPlaybackDuration(this.durationTime, finalIterations);

		const alreadyFinished: boolean =
			this.playbackState === PlaybackState.Finished && this.clock.currentTime === finalTime;

		const shouldReconstruct: boolean = reconstructChildren && this.childTracks.size > EMPTY_SIZE;

		if (alreadyFinished && !shouldReconstruct) {
			return;
		}

		const finalPosition: PlaybackPosition = resolvePlaybackPosition(
			finalTime,
			this.durationTime,
			finalIterations,
			this.playbackMode
		);

		const notifications: (() => void)[] = [];

		if (!alreadyFinished) {
			this.clock.pause(sourceTimestamp);

			this.applyPlaybackPosition(finalPosition, finalTime, sourceTimestamp);
			this.resetTraversal(finalPosition);

			this.cancelUpdate();

			this.playbackIntent = PlaybackState.Finished;
			this.playbackState = PlaybackState.Finished;

			this.synchronizeElementAnimations(finalPosition, sourceTimestamp);

			notifications.push(this.createPlaybackNotification("finish"));
		}

		if (shouldReconstruct) {
			this.reconstructChildTracks(finalPosition.position, sourceTimestamp, notifications);
		}

		const transitions: PlaybackTransition[] = [];

		this.reconcileChildrenPlayback(transitions, this.hasInheritedForcedPause, sourceTimestamp);

		for (const transition of transitions) {
			notifications.push(transition.playable.createPlaybackNotification(transition.event));
		}

		Playable.dispatchPlaybackNotifications(notifications);

		Playable.updateStartedPlayables(transitions);
	}

	private pauseAt(all: boolean, timestamp?: number): void {
		if (this.playbackIntent !== PlaybackState.Playing && !all) {
			return;
		}

		if (all) {
			this.pauseAllRequested = true;
		}

		const transitions: PlaybackTransition[] = [];

		if (this.playbackIntent === PlaybackState.Playing) {
			this.playbackIntent = PlaybackState.Paused;

			if (this.pausePlayback(timestamp)) {
				transitions.push({
					playable: this,
					event: "pause"
				});
			}
		}

		this.reconcileChildrenPlayback(transitions, this.hasInheritedForcedPause, timestamp);

		Playable.emitPlaybackTransitions(transitions);
	}

	private reconstructChildTracks(
		position: number,
		timestamp: number,
		notifications: (() => void)[],
		backward: boolean = false,
		naturalTraversal: boolean = false
	): void {
		const resolveBefore: boolean = naturalTraversal && backward && position > INITIAL_TIME;

		if (!naturalTraversal && backward && position > INITIAL_TIME && this.childTracks.size > EMPTY_SIZE) {
			const boundary: readonly [number, readonly Playable[]] | undefined = this.getReverseBoundary(
				position,
				true
			);

			if (boundary !== undefined) {
				const [boundaryTime]: readonly [number, readonly Playable[]] = boundary;

				this.pendingReverseBoundary = boundaryTime === position;
			}
		}

		for (const [child, track] of this.childTracks) {
			const resolution: ChildPlaybackResolution = resolveBefore
				? track.resolveBefore(position)
				: track.resolveAt(position);

			this.reconstructChildTrack(child, resolution, timestamp, notifications, backward, naturalTraversal);
		}
	}

	private reconstructChildTrack(
		child: Playable,
		resolution: ChildPlaybackResolution,
		timestamp: number,
		notifications: (() => void)[],
		backward: boolean = false,
		naturalTraversal: boolean = false,
		stopContext?: StopPlaybackContext
	): void {
		if (
			resolution.state.independent &&
			child.independent &&
			child.parentInstructionId === resolution.instructionId
		) {
			return;
		}

		const childTimestamp: number = child.scheduler === this.scheduler ? timestamp : child.scheduler.currentTime;

		child.parentInstructionId = resolution.instructionId;

		if (stopContext !== undefined) {
			stopContext.reconstructed = true;
		}

		child.reconstructPlaybackState(
			resolution.state,
			childTimestamp,
			notifications,
			backward,
			naturalTraversal,
			stopContext
		);
	}

	private reconstructReverseBoundary(position: number, timestamp: number): void {
		const boundary: readonly [number, readonly Playable[]] | undefined = this.getReverseBoundary(position, true);

		if (boundary === undefined) {
			return;
		}

		const [boundaryTime, children]: readonly [number, readonly Playable[]] = boundary;

		if (boundaryTime !== position) {
			return;
		}

		const notifications: (() => void)[] = [];
		const transitions: PlaybackTransition[] = [];

		for (const child of children) {
			const track: ChildPlaybackTrack = this.childTracks.get(child) as ChildPlaybackTrack;

			const resolution: ChildPlaybackResolution =
				position === INITIAL_TIME ? track.resolveAt(position) : track.resolveBefore(position);

			this.reconstructChildTrack(child, resolution, timestamp, notifications, true, true);

			const childTimestamp: number | undefined = child.scheduler === this.scheduler ? timestamp : undefined;

			child.reconcilePlayback(transitions, child.hasInheritedForcedPause, childTimestamp);
		}

		for (const transition of transitions) {
			notifications.push(transition.playable.createPlaybackNotification(transition.event));
		}

		Playable.dispatchPlaybackNotifications(notifications);
		Playable.updateStartedPlayables(transitions);
	}

	private reconstructIterationBoundary(position: PlaybackPosition, timestamp: number): ReadonlySet<Playable> {
		const reversed: boolean = position.isReversed !== this.clock.isBackward;
		const preservedChildren: Set<Playable> = new Set();

		const notifications: (() => void)[] = [];
		const transitions: PlaybackTransition[] = [];

		if (reversed) {
			this.reconstructChildTracks(position.position, timestamp, notifications, true, true);
		} else {
			for (const [child, track] of this.childTracks) {
				const resolution: ChildPlaybackResolution = track.resolveAt(position.position);

				if (
					resolution.state.independent &&
					child.independent &&
					child.parentInstructionId === resolution.instructionId
				) {
					preservedChildren.add(child);

					continue;
				}

				this.reconstructChildTrack(
					child,
					track.resolveBefore(position.position),
					timestamp,
					notifications,
					false,
					true
				);
			}
		}

		this.reconcileChildrenPlayback(transitions, this.hasInheritedForcedPause, timestamp);

		for (const transition of transitions) {
			notifications.push(transition.playable.createPlaybackNotification(transition.event));
		}

		Playable.dispatchPlaybackNotifications(notifications);
		Playable.updateStartedPlayables(transitions);

		return preservedChildren;
	}

	private reconstructPlaybackState(
		state: ChildPlaybackState,
		timestamp: number,
		notifications: (() => void)[],
		backward: boolean,
		naturalTraversal: boolean,
		stopContext?: StopPlaybackContext
	): void {
		const previousPosition: number = this.getPlaybackPositionAt(timestamp).position;
		const previousIntent: PlaybackState = this.playbackIntent;

		this.clock.pause(timestamp);
		this.cancelUpdate();
		this.clock.setBackward(backward && !state.independent, timestamp);

		this.playbackMode = state.mode;
		this.iterations = state.iterations;
		this.independent = state.independent;
		this.playbackDurationTime = getPlaybackDuration(this.durationTime, state.iterations);

		this.playbackIntent = state.state;
		this.playbackState = state.state;
		this.initialStatePrepared = state.state === PlaybackState.Stopped;

		this.applyPlaybackPosition(state.position, state.elapsedTime, timestamp);
		this.resetTraversal(state.position);

		if (state.state === PlaybackState.Playing) {
			if (this.canAdvancePlayback(this.hasInheritedForcedPause)) {
				this.pauseAllRequested = false;
				this.clock.start(timestamp);
			} else {
				this.playbackState = PlaybackState.Paused;
			}
		}

		this.synchronizeElementAnimations(state.position, timestamp);

		if (
			stopContext !== undefined &&
			state.state === PlaybackState.Stopped &&
			previousIntent !== PlaybackState.Stopped
		) {
			stopContext.transitions.push({
				playable: this,
				event: "stop",
				timestamp
			});

			notifications.push(this.createPlaybackNotification("stop"));
		} else {
			notifications.push(
				this.createPlaybackNotification(
					"seek",
					toSeconds(state.position.position),
					toSeconds(previousPosition),
					false
				)
			);
		}

		if (this.notifiedPlaybackDurationTime !== this.playbackDurationTime) {
			notifications.push(this.createDurationChangeNotification());
		}

		if (stopContext !== undefined && !this.independent) {
			this.stopChildrenAt(state.position.position, stopContext, false, timestamp);
		} else {
			this.reconstructChildTracks(
				state.position.position,
				timestamp,
				notifications,
				state.position.isReversed !== this.clock.isBackward,
				naturalTraversal
			);
		}

		this.refreshDeadline();
	}

	private seekAt(time: number, timestamp?: number): void {
		const requestedTime: number = normalizeMillis(time);
		const targetTime: number = Math.max(INITIAL_TIME, Math.min(requestedTime, this.playbackDurationTime));
		const sourceTimestamp: number = timestamp ?? this.scheduler.currentTime;
		const previousPosition: number = this.getPlaybackPositionAt(sourceTimestamp).position;
		const position: PlaybackPosition = this.seekPlayback(targetTime, sourceTimestamp);

		const executeDestination: (() => void) | null =
			this.playbackState === PlaybackState.Playing || targetTime === INITIAL_TIME
				? this.createPointExecution(position, sourceTimestamp)
				: null;

		const notifications: (() => void)[] = [
			this.createPlaybackNotification(
				"seek",
				toSeconds(position.position),
				toSeconds(previousPosition),
				requestedTime !== targetTime
			)
		];

		const transitions: PlaybackTransition[] = [];

		if (this.childTracks.size > EMPTY_SIZE) {
			this.reconstructChildTracks(
				position.position,
				sourceTimestamp,
				notifications,
				position.isReversed !== this.clock.isBackward
			);

			this.reconcileChildrenPlayback(transitions, this.hasInheritedForcedPause, sourceTimestamp);

			for (const transition of transitions) {
				notifications.push(transition.playable.createPlaybackNotification(transition.event));
			}
		}

		Playable.dispatchPlaybackNotifications(notifications);

		executeDestination?.();

		Playable.updateStartedPlayables(transitions);

		this.update(undefined, sourceTimestamp);
	}

	private stopAt(all: boolean, timestamp?: number, restore: boolean = false): void {
		const sourceTimestamp: number = timestamp ?? this.scheduler.currentTime;

		const context: StopPlaybackContext = {
			transitions: [],
			notifications: [],
			reconstructed: false,
			restore
		};

		this.stopPlayback(context, all, sourceTimestamp);

		const executions: (() => void)[] = restore
			? []
			: context.transitions.map((transition): (() => void) =>
					transition.playable.createPointExecution(
						transition.playable.traversedPosition,
						transition.timestamp,
						true
					)
				);

		const reconciliations: PlaybackTransition[] = [];

		if (context.reconstructed) {
			this.reconcileChildrenPlayback(reconciliations, this.hasInheritedForcedPause, sourceTimestamp);

			for (const transition of reconciliations) {
				context.notifications.push(transition.playable.createPlaybackNotification(transition.event));
			}
		}

		Playable.dispatchPlaybackNotifications(context.notifications);

		for (const execute of executions) {
			execute();
		}

		Playable.updateStartedPlayables(reconciliations);
	}

	private applyDuration(duration: number, playbackDuration: number): void {
		const timestamp: number | undefined = this.operationTimestamp;
		const previousPosition: PlaybackPosition = this.getPlaybackPositionAt(timestamp);

		this.durationTime = duration;
		this.playbackDurationTime = playbackDuration;

		const position: PlaybackPosition = {
			...previousPosition,
			position: Math.min(previousPosition.position, this.durationTime)
		};

		const elapsedTime: number =
			this.playbackState === PlaybackState.Stopped
				? INITIAL_TIME
				: Math.min(this.getElapsedTimeForPosition(position), this.playbackDurationTime);

		this.clock.seek(elapsedTime, timestamp);
		this.positionSnapshot = this.playbackState === PlaybackState.Playing ? null : position;

		this.traversedPosition = {
			...this.traversedPosition,
			position: Math.min(this.traversedPosition.position, this.durationTime)
		};

		if (this.pendingInitialPosition !== null) {
			this.pendingInitialPosition = {
				...this.pendingInitialPosition,
				position: Math.min(this.pendingInitialPosition.position, this.durationTime)
			};
		}

		if (this.activeVisit !== null) {
			this.haltAfterVisit = true;
		}
	}

	private static applyDurationUpdates(
		updates: readonly PlayableDurationUpdate[],
		timelineOwner?: Playable,
		beforeNotifications?: () => void
	): void {
		const notifications: (() => void)[] = [];

		for (const update of updates) {
			const playable: Playable = update.playable;

			for (const [child, track] of update.tracks) {
				if (track === null) {
					playable.childTracks.delete(child);
				} else {
					playable.childTracks.set(child, track);
				}

				playable.reverseBoundaries = null;
			}

			playable.childTrackEndTime = update.childTrackEndTime;

			if (playable.durationTime !== update.duration) {
				playable.applyDuration(update.duration, update.playbackDuration);

				notifications.push(playable.createDurationChangeNotification());
			}

			playable.refreshDeadline();
		}

		if (updates.length === EMPTY_SIZE) {
			timelineOwner?.refreshDeadline();
		}

		try {
			beforeNotifications?.();
		} finally {
			Playable.dispatchPlaybackNotifications(notifications);
		}
	}

	private notifyDurationChange(): void {
		if (
			this.notifiedDurationTime === this.durationTime &&
			this.notifiedPlaybackDurationTime === this.playbackDurationTime
		) {
			return;
		}

		Playable.dispatchPlaybackNotifications([this.createDurationChangeNotification()]);
	}

	private createDurationChangeNotification(): () => void {
		this.notifiedDurationTime = this.durationTime;
		this.notifiedPlaybackDurationTime = this.playbackDurationTime;

		return this.createPlaybackNotification("durationChange", this.duration, this.playbackDuration);
	}

	private selectElements(target: Element | string): readonly Element[] {
		return this.animationRegistry.register(target).map((animation): Element => animation.element);
	}

	private createElementSelection(elements: readonly Element[], options: ElementAnimationOptions): ElementSelection {
		const easing: string = options.easing ?? DEFAULT_EASING;

		const selection: ElementSelection = new ElementSelection(
			(
				time: number,
				value: CSSProperties | TimelineCallback | undefined,
				keyframeOptions: ElementAnimationOptions,
				once: boolean
			): ElementTimelinePoint => {
				const point: ElementTimelinePoint = this.createTimelinePoint(time, value === undefined, selection);

				if (typeof value === "function") {
					if (once) {
						point.once(value);
					} else {
						point.call(value);
					}
				} else if (value !== undefined) {
					this.registerElementDeclaration(elements, time, value, keyframeOptions.easing ?? easing);
				}

				return point;
			}
		);

		return selection;
	}

	private synchronizeElementAnimations(
		position: PlaybackPosition,
		timestamp: number,
		animations?: readonly ElementAnimation[]
	): void {
		const targets: readonly ElementAnimation[] | undefined = animations ?? this.elementRegistry?.animations;

		if (targets === undefined) {
			return;
		}

		const milliseconds: number = Math.min(position.position, this.durationTime);

		if (this.playbackState !== PlaybackState.Playing) {
			for (const animation of targets) {
				animation.pauseAt(milliseconds);
			}

			return;
		}

		const reversed: boolean = position.isReversed !== this.clock.isBackward;
		const nativeTimestamp: number = performance.now() + (timestamp - this.scheduler.currentTime);

		for (const animation of targets) {
			animation.playAt(milliseconds, nativeTimestamp, reversed);
		}
	}

	private synchronizeCurrentElementAnimations(timestamp?: number, animations?: readonly ElementAnimation[]): void {
		if (this.elementRegistry === null) {
			return;
		}

		const sourceTimestamp: number = timestamp ?? this.operationTimestamp ?? this.scheduler.currentTime;

		this.synchronizeElementAnimations(this.getPlaybackPositionAt(sourceTimestamp), sourceTimestamp, animations);
	}

	private registerElementKeyframe(
		elements: readonly Element[],
		keyframe: ElementKeyframe,
		markerId: number | null = null
	): boolean {
		if (elements.length === EMPTY_SIZE) {
			return false;
		}

		const duration: number = Math.max(this.elementDurationTime, keyframe.time);

		const updates: PlayableDurationUpdate[] =
			duration === this.elementDurationTime
				? []
				: Playable.prepareDurationUpdates(this, this.timeline.duration, new Map(), duration);

		const animations: readonly ElementAnimation[] = this.animationRegistry.addKeyframe(elements, keyframe);

		this.elementDurationTime = duration;

		if (markerId !== null) {
			this.timeline.remove(markerId);
		}

		const updateVisualState: boolean =
			keyframe.time === INITIAL_TIME || this.playbackState !== PlaybackState.Stopped;

		Playable.applyDurationUpdates(
			updates,
			undefined,
			updateVisualState
				? (): void => {
						this.synchronizeCurrentElementAnimations(undefined, animations);
					}
				: undefined
		);

		return true;
	}

	private registerElementDeclaration(
		elements: readonly Element[],
		time: number,
		properties: CSSProperties,
		easing: string,
		markerId: number | null = null
	): boolean {
		const normalized: ReadonlyMap<string, NormalizedCSSValue> = normalizeCSSProperties(properties);

		if (normalized.size === EMPTY_SIZE) {
			return false;
		}

		return this.registerElementKeyframe(
			elements,
			{
				time,
				properties: normalized,
				easing
			},
			markerId
		);
	}

	private registerTimelineAction(time: number, action: TimelineAction, markerId: number | null = null): number {
		if (action.type === TimelineActionType.Child && !this.childPlayables.has(action.child)) {
			throw new Error("Target playable must be a direct child.");
		}

		const registrationPosition: PlaybackPosition | null =
			action.type !== TimelineActionType.Marker &&
			(this.playbackState === PlaybackState.Playing || this.playbackState === PlaybackState.Paused)
				? this.playbackPosition
				: null;

		const synchronizePosition: boolean =
			!this.timeline.hasExecutableActions && this.playbackState === PlaybackState.Playing && !this.isUpdating;

		const id: number = this.timeline.register(time, action);

		let updates: PlayableDurationUpdate[];

		try {
			const tracks: Map<Playable, ChildPlaybackTrack | null> = new Map();

			if (action.type === TimelineActionType.Child) {
				tracks.set(
					action.child,
					new ChildPlaybackTrack(action.child.durationTime, this.timeline.getChildEntries(action.child))
				);
			}

			updates = Playable.prepareDurationUpdates(this, this.timeline.duration, tracks);
		} catch (error) {
			this.timeline.remove(id);

			throw error;
		}

		if (markerId !== null) {
			this.timeline.remove(markerId);
		}

		if (registrationPosition !== null) {
			const entry: TimelineEntry = this.timeline.getEntry(id) as TimelineEntry;

			this.timelineRegistrationPositions.set(entry, {
				generation: this.traversalGeneration,
				position: registrationPosition
			});

			if (synchronizePosition) {
				this.traversedPosition = registrationPosition;
			}
		}

		Playable.applyDurationUpdates(updates, this);

		return id;
	}

	private createTimelinePoint(
		time: number,
		registerMarker: boolean,
		selection: ElementSelection
	): ElementTimelinePoint;
	private createTimelinePoint(time: number, registerMarker: boolean): TimelinePoint;
	private createTimelinePoint(time: number, registerMarker: boolean, selection?: ElementSelection): TimelinePoint {
		let markerId: number | null = registerMarker
			? this.registerTimelineAction(time, {
					type: TimelineActionType.Marker
				})
			: null;

		const registerAction: TimelineActionRegistrar = (action: TimelineAction): void => {
			const id: number = this.registerTimelineAction(time, action, markerId);

			markerId = null;

			if (
				time === INITIAL_TIME &&
				this.playbackState === PlaybackState.Stopped &&
				!this.actionExecutor.isExecuting
			) {
				this.actionExecutor.execute(id, this);
			}
		};

		const selectElement: TimelineElementSelector = (
			target: Element | string,
			properties: CSSProperties | undefined,
			options: ElementAnimationOptions
		): ElementTimelinePoint => {
			const elements: readonly Element[] = this.selectElements(target);
			const selected: ElementSelection = this.createElementSelection(elements, options);

			if (
				properties !== undefined &&
				this.registerElementDeclaration(elements, time, properties, options.easing ?? DEFAULT_EASING, markerId)
			) {
				markerId = null;
			}

			return new ElementTimelinePoint(this, registerAction, selectElement, selected);
		};

		return selection === undefined
			? new TimelinePoint(this, registerAction, selectElement)
			: new ElementTimelinePoint(this, registerAction, selectElement, selection);
	}

	private update(elapsedTime?: number, timestamp?: number): void {
		if (this.playbackState !== PlaybackState.Playing || this.isUpdating) {
			return;
		}

		if (this.pendingReverseBoundary && elapsedTime === undefined) {
			this.refreshDeadline();

			return;
		}

		if (elapsedTime !== undefined) {
			this.positionSnapshot = null;
		}

		const sourceTimestamp: number = timestamp ?? this.scheduler.currentTime;
		const time: number = Math.max(INITIAL_TIME, elapsedTime ?? this.clock.getTimeAt(sourceTimestamp));

		let completed: boolean = false;

		try {
			completed = this.evaluatePlayback(time, sourceTimestamp);
		} finally {
			this.refreshDeadline(!completed || timestamp === undefined);
		}
	}

	private evaluatePlayback(elapsedTime: number, timestamp: number): boolean {
		const targetPosition: PlaybackPosition = this.resolvePositionAt(elapsedTime);
		const registrationLimit: number = this.timeline.lastRegistrationId;
		const backward: boolean = this.clock.isBackward;
		const direction: number = backward ? BACKWARD_DIRECTION : FORWARD_DIRECTION;
		const initialTimestamp: number = this.clock.getTimestampFor(INITIAL_TIME, timestamp);

		this.isUpdating = true;
		this.haltAfterVisit = false;

		try {
			if (this.pendingInitialPosition !== null) {
				const initialPosition: PlaybackPosition = this.pendingInitialPosition;
				const childCommandsOnly: boolean = this.pendingInitialChildCommandsOnly;

				this.pendingInitialPosition = null;
				this.pendingInitialChildCommandsOnly = false;

				const initialVisit: TimelineVisit = this.createTimelineVisit(initialPosition);

				const visit: TimelineVisit = childCommandsOnly
					? {
							...initialVisit,
							entries: initialVisit.entries.filter(
								(entry) => entry.action.type === TimelineActionType.Child
							)
						}
					: initialVisit;

				if (
					!this.executeTimelineVisit(
						visit,
						false,
						initialTimestamp + visit.elapsedTime * direction,
						childCommandsOnly
					) ||
					this.haltAfterVisit
				) {
					return false;
				}
			}

			if (this.pendingReverseBoundary) {
				this.pendingReverseBoundary = false;

				const visit: TimelineVisit = {
					position: this.traversedPosition,
					elapsedTime: this.getElapsedTimeForPosition(this.traversedPosition),
					entries: []
				};

				if (
					!this.executeTimelineVisit(visit, false, initialTimestamp + visit.elapsedTime * direction, true) ||
					this.haltAfterVisit
				) {
					return false;
				}
			}

			if (this.timeline.hasExecutableActions) {
				const getPreviousBoundary: ((time: number) => number | null) | undefined =
					this.childTracks.size === EMPTY_SIZE
						? undefined
						: (time: number): number | null => {
								const boundary: readonly [number, readonly Playable[]] | undefined =
									this.getReverseBoundary(time);

								if (boundary === undefined) {
									return null;
								}

								const [boundaryTime]: readonly [number, readonly Playable[]] = boundary;

								return boundaryTime;
							};

				for (const visit of this.traversal.getVisits(
					this.traversedPosition,
					targetPosition,
					this.durationTime,
					this.playbackMode,
					registrationLimit,
					backward,
					getPreviousBoundary,
					this.childTracks.size > EMPTY_SIZE || this.elementDurationTime > INITIAL_TIME
				)) {
					if (
						!this.executeTimelineVisit(
							visit,
							true,
							initialTimestamp + visit.elapsedTime * direction,
							true
						) ||
						this.haltAfterVisit
					) {
						return false;
					}
				}
			} else if (
				this.elementDurationTime > INITIAL_TIME &&
				targetPosition.iterationIndex !== this.traversedPosition.iterationIndex
			) {
				this.synchronizeElementAnimations(targetPosition, timestamp);
			}

			this.traversedPosition = targetPosition;
		} finally {
			this.activeVisit = null;
			this.activeVisitTimestamp = null;
			this.isUpdating = false;
			this.haltAfterVisit = false;
		}

		const completed: boolean = backward ? elapsedTime === INITIAL_TIME : elapsedTime >= this.playbackDurationTime;

		if (completed) {
			const finalTime: number = backward ? INITIAL_TIME : this.playbackDurationTime;

			this.finishPlayback(initialTimestamp + finalTime * direction, false);
		}

		return true;
	}

	private cancelUpdate(): void {
		this.coordinator.cancel(this);
	}

	private pausePlayback(timestamp?: number): boolean {
		if (this.playbackState !== PlaybackState.Playing) {
			return false;
		}

		this.clock.pause(timestamp);

		if (this.activeVisit !== null) {
			const position: PlaybackPosition = {
				...this.activeVisit.position,
				position: Math.min(this.activeVisit.position.position, this.durationTime)
			};

			const elapsedTime: number = Math.min(this.getElapsedTimeForPosition(position), this.playbackDurationTime);

			this.applyPlaybackPosition(position, elapsedTime);
			this.traversedPosition = position;
			this.haltAfterVisit = true;
		} else {
			this.clock.seek(Math.max(INITIAL_TIME, Math.min(this.clock.currentTime, this.playbackDurationTime)));
			this.positionSnapshot = this.playbackPosition;
		}

		this.cancelUpdate();

		this.playbackState = PlaybackState.Paused;

		this.synchronizeCurrentElementAnimations(timestamp);

		return true;
	}

	private seekPlayback(time: number, timestamp: number): PlaybackPosition {
		const position: PlaybackPosition = resolveSeekPosition(
			time,
			this.durationTime,
			this.iterations,
			this.playbackMode
		);

		const isPlaybackRequested: boolean = this.playbackIntent === PlaybackState.Playing;
		const isInitial: boolean = time === INITIAL_TIME;

		const elapsedTime: number =
			!isPlaybackRequested && isInitial ? INITIAL_TIME : this.getElapsedTimeForPosition(position);

		this.applyPlaybackPosition(position, elapsedTime, timestamp);
		this.resetTraversal(position);

		if (!isPlaybackRequested) {
			this.playbackIntent = isInitial ? PlaybackState.Stopped : PlaybackState.Paused;
			this.playbackState = this.playbackIntent;
			this.initialStatePrepared = isInitial;
		}

		this.synchronizeElementAnimations(position, timestamp);

		return position;
	}

	private applyPlaybackPosition(position: PlaybackPosition, elapsedTime: number, timestamp?: number): void {
		this.clock.seek(elapsedTime, timestamp);
		this.positionSnapshot = position;
	}

	private canAdvancePlayback(inheritedPause: boolean): boolean {
		return (
			!inheritedPause &&
			(this.independent ||
				this.parentPlayable === null ||
				this.parentPlayable.playbackState === PlaybackState.Playing)
		);
	}

	private reconcilePlayback(transitions: PlaybackTransition[], inheritedPause: boolean, timestamp?: number): void {
		if (this.playbackIntent === PlaybackState.Playing) {
			if (this.canAdvancePlayback(inheritedPause)) {
				this.pauseAllRequested = false;

				if (this.playbackState !== PlaybackState.Playing) {
					let playbackTimestamp: number | undefined = timestamp;

					if (this.elementRegistry !== null) {
						const position: PlaybackPosition = this.getPlaybackPositionAt(timestamp);

						for (const animation of this.elementRegistry.animations) {
							animation.prepare(position.position);
						}

						playbackTimestamp ??= this.scheduler.currentTime;
					}

					this.clock.start(playbackTimestamp);
					this.playbackState = PlaybackState.Playing;

					this.synchronizeCurrentElementAnimations(playbackTimestamp);

					transitions.push({
						playable: this,
						event: "play",
						timestamp: playbackTimestamp
					});
				}
			} else if (this.pausePlayback(timestamp)) {
				transitions.push({
					playable: this,
					event: "pause"
				});
			} else {
				this.playbackState = PlaybackState.Paused;

				this.synchronizeCurrentElementAnimations(timestamp);
			}
		}

		this.reconcileChildrenPlayback(transitions, inheritedPause, timestamp);
	}

	private reconcileChildrenPlayback(
		transitions: PlaybackTransition[],
		inheritedPause: boolean,
		timestamp?: number
	): void {
		const forcedPause: boolean = inheritedPause || this.pauseAllRequested;

		for (const child of this.childPlayables) {
			const childTimestamp: number | undefined = child.scheduler === this.scheduler ? timestamp : undefined;

			child.reconcilePlayback(transitions, forcedPause, childTimestamp);
		}
	}

	private static emitPlaybackTransitions(
		transitions: readonly PlaybackTransition[],
		afterTransitions?: readonly (() => void)[]
	): void {
		const notifications: (() => void)[] = transitions.map((transition: PlaybackTransition): (() => void) =>
			transition.playable.createPlaybackNotification(transition.event)
		);

		if (afterTransitions !== undefined) {
			for (const notification of afterTransitions) {
				notifications.push(notification);
			}
		}

		Playable.dispatchPlaybackNotifications(notifications);
	}

	private static updateStartedPlayables(transitions: readonly PlaybackTransition[]): void {
		for (const transition of transitions) {
			if (transition.event === "play") {
				transition.playable.update(undefined, transition.timestamp);
			}
		}
	}

	private synchronizePlayback(timestamp?: number): void {
		const transitions: PlaybackTransition[] = [];

		this.reconcilePlayback(transitions, this.hasInheritedForcedPause, timestamp);

		Playable.emitPlaybackTransitions(transitions);
		Playable.updateStartedPlayables(transitions);
	}

	private restoreLocalDirection(): void {
		if (!this.clock.isBackward) {
			return;
		}

		const timestamp: number = this.operationTimestamp ?? this.scheduler.currentTime;
		const elapsedTime: number = Math.max(INITIAL_TIME, this.clock.getTimeAt(timestamp));

		this.clock.setBackward(false, timestamp);
		this.clock.seek(elapsedTime, timestamp);

		const position: PlaybackPosition = this.resolvePositionAt(elapsedTime);

		this.positionSnapshot = position;
		this.resetTraversal(position);
		this.synchronizeElementAnimations(position, timestamp);

		this.refreshDeadline();
	}

	private stopPlayback(context: StopPlaybackContext, all: boolean, timestamp: number): void {
		this.initialStatePrepared = true;

		if (all) {
			this.pauseAllRequested = false;
		}

		if (this.playbackIntent !== PlaybackState.Stopped) {
			this.pausePlayback(timestamp);

			this.playbackIntent = PlaybackState.Stopped;

			this.seekPlayback(INITIAL_TIME, timestamp);

			context.transitions.push({
				playable: this,
				event: "stop",
				timestamp
			});

			context.notifications.push(this.createPlaybackNotification("stop"));
		} else if (!context.restore) {
			this.synchronizeCurrentElementAnimations(timestamp);
		}

		if (context.restore) {
			this.elementRegistry?.release();
		}

		this.stopChildrenAt(INITIAL_TIME, context, all, timestamp);
	}

	private stopChildrenAt(position: number, context: StopPlaybackContext, all: boolean, timestamp: number): void {
		for (const child of this.childPlayables) {
			const track: ChildPlaybackTrack | undefined = all ? undefined : this.childTracks.get(child);

			if (track !== undefined) {
				this.reconstructChildTrack(
					child,
					track.resolveAt(position),
					timestamp,
					context.notifications,
					false,
					false,
					context
				);
			} else if (all || !child.independent) {
				const childTimestamp: number =
					child.scheduler === this.scheduler ? timestamp : child.scheduler.currentTime;

				if (all) {
					child.parentInstructionId = null;
				}

				child.stopPlayback(context, all, childTimestamp);
			}
		}
	}

	private clearBranch(
		cascade: boolean,
		transitions: PlaybackTransition[],
		timestamp: number = this.operationTimestamp ?? this.scheduler.currentTime
	): void {
		this.elementRegistry?.clear(Math.min(this.getPlaybackPositionAt(timestamp).position, this.durationTime));

		this.clock.stop();
		this.clock.setBackward(false);
		this.cancelUpdate();

		this.notificationGeneration = Symbol();
		this.events.clear();
		this.timeline.clear();
		this.elementRegistry = null;
		this.elementDurationTime = INITIAL_TIME;
		this.childTracks.clear();
		this.reverseBoundaries = null;
		this.childTrackEndTime = INITIAL_TIME;
		this.parentInstructionId = null;

		this.playbackIntent = PlaybackState.Stopped;
		this.playbackState = PlaybackState.Stopped;
		this.playbackMode = NORMAL_MODE;
		this.independent = DEFAULT_INDEPENDENT;
		this.iterations = SINGLE_ITERATION;
		this.pauseAllRequested = false;
		this.initialStatePrepared = false;

		this.durationTime = INITIAL_TIME;
		this.playbackDurationTime = this.durationTime;

		this.notifiedDurationTime = this.durationTime;
		this.notifiedPlaybackDurationTime = this.playbackDurationTime;

		this.positionSnapshot = null;
		this.resetTraversal({
			position: INITIAL_TIME,
			iterationIndex: FIRST_ITERATION,
			isReversed: false
		});

		for (const child of this.childPlayables) {
			child.parentPlayable = null;
			child.parentInstructionId = null;

			if (cascade) {
				const childTimestamp: number =
					child.scheduler === this.scheduler ? timestamp : child.scheduler.currentTime;

				child.clearBranch(true, transitions, childTimestamp);
			} else {
				child.restoreLocalDirection();
				child.reconcilePlayback(transitions, false, child.operationTimestamp);
			}
		}

		this.childPlayables.clear();
	}

	private static dispatchPlaybackNotifications(notifications: readonly (() => void)[]): void {
		for (const notification of notifications) {
			Playable.pendingNotifications.push(notification);
		}

		if (Playable.isDispatchingNotifications) {
			return;
		}

		Playable.isDispatchingNotifications = true;

		try {
			for (const notification of Playable.pendingNotifications) {
				notification();
			}
		} finally {
			Playable.pendingNotifications = [];
			Playable.isDispatchingNotifications = false;
		}
	}

	private createPlaybackNotification<K extends EventName<PlayableEvents>>(
		event: K,
		...args: PlayableEvents[K]
	): () => void {
		const generation: symbol = this.notificationGeneration;

		return (): void => {
			if (this.notificationGeneration === generation) {
				this.events.emit(event, ...args);
			}
		};
	}

	private createTimelineVisit(position: PlaybackPosition): TimelineVisit {
		return {
			position,
			elapsedTime: this.getElapsedTimeForPosition(position),
			entries: this.timeline.getEntriesAt(position.position)
		};
	}

	private executeTimelineVisit(
		visit: TimelineVisit,
		checkEligibility: boolean = false,
		timestamp: number = this.scheduler.currentTime,
		executeChildCommands: boolean = false
	): boolean {
		const generation: symbol = this.traversalGeneration;
		const previousVisit: TimelineVisit | null = this.activeVisit;
		const previousTimestamp: number | null = this.activeVisitTimestamp;

		const entersIteration: boolean =
			executeChildCommands && visit.position.iterationIndex !== this.traversedPosition.iterationIndex;

		this.activeVisit = visit;
		this.activeVisitTimestamp = timestamp;
		this.traversedPosition = visit.position;

		let preservedChildren: ReadonlySet<Playable> | undefined;

		const executeChild: TimelineChildActionHandler | undefined =
			executeChildCommands && visit.position.isReversed === this.clock.isBackward
				? (action, id): void => {
						if (!preservedChildren?.has(action.child)) {
							this.executeChildAction(action, id, timestamp);
						}
					}
				: undefined;

		try {
			if (entersIteration && this.elementDurationTime > INITIAL_TIME) {
				this.synchronizeElementAnimations(visit.position, timestamp);
			}

			if (entersIteration && this.childTracks.size > EMPTY_SIZE) {
				preservedChildren = this.reconstructIterationBoundary(visit.position, timestamp);

				if (generation !== this.traversalGeneration) {
					return false;
				}
			} else if (
				executeChildCommands &&
				visit.position.isReversed !== this.clock.isBackward &&
				this.childTracks.size > EMPTY_SIZE
			) {
				this.reconstructReverseBoundary(visit.position.position, timestamp);

				if (generation !== this.traversalGeneration) {
					return false;
				}
			}

			for (const entry of visit.entries) {
				if (checkEligibility && !this.isTimelineEntryEligible(entry, visit.position)) {
					continue;
				}

				this.actionExecutor.execute(entry.id, this, executeChild);

				if (generation !== this.traversalGeneration) {
					return false;
				}
			}

			return true;
		} finally {
			if (generation === this.traversalGeneration) {
				this.activeVisit = previousVisit;
				this.activeVisitTimestamp = previousTimestamp;
			}
		}
	}

	private createPointExecution(
		position: PlaybackPosition,
		timestamp?: number,
		triggersOnly: boolean = false
	): () => void {
		const generation: symbol = this.traversalGeneration;
		const visit: TimelineVisit = this.createTimelineVisit(position);

		const executionVisit: TimelineVisit = triggersOnly
			? {
					...visit,
					entries: visit.entries.filter(
						(entry: TimelineEntry): boolean => entry.action.type === TimelineActionType.Trigger
					)
				}
			: visit;

		return (): void => {
			if (generation === this.traversalGeneration) {
				this.executeTimelineVisit(executionVisit, false, timestamp);
			}
		};
	}

	private getElementDurationExcluding(time: number): number {
		if (this.elementRegistry === null || time !== this.elementDurationTime) {
			return this.elementDurationTime;
		}

		let duration: number = INITIAL_TIME;

		for (const animation of this.elementRegistry.animations) {
			if (animation.duration !== time) {
				duration = Math.max(duration, animation.duration);

				continue;
			}

			for (const keyframe of animation.keyframes) {
				if (keyframe.time !== time) {
					duration = Math.max(duration, keyframe.time);
				}
			}
		}

		return duration;
	}

	private getProjectedChildTrackEndTime(changes: ReadonlyMap<Playable, ChildPlaybackTrack | null>): number {
		let maximumTime: number = this.childTrackEndTime;

		for (const [child, track] of changes) {
			const previousTime: number = this.childTracks.get(child)?.endTime ?? INITIAL_TIME;
			const nextTime: number = track?.endTime ?? INITIAL_TIME;

			if (previousTime === this.childTrackEndTime && nextTime < previousTime) {
				maximumTime = INITIAL_TIME;

				for (const [existingChild, existingTrack] of this.childTracks) {
					if (!changes.has(existingChild)) {
						maximumTime = Math.max(maximumTime, existingTrack.endTime);
					}
				}

				break;
			}
		}

		for (const track of changes.values()) {
			maximumTime = Math.max(maximumTime, track?.endTime ?? INITIAL_TIME);
		}

		return maximumTime;
	}

	private static prepareDurationUpdates(
		initialPlayable: Playable,
		timelineDuration: number,
		tracks: ReadonlyMap<Playable, ChildPlaybackTrack | null>,
		elementDuration: number = initialPlayable.elementDurationTime
	): PlayableDurationUpdate[] {
		const updates: PlayableDurationUpdate[] = [];

		let playable: Playable = initialPlayable;

		let localDuration: number = Math.max(timelineDuration, elementDuration);
		let trackChanges: ReadonlyMap<Playable, ChildPlaybackTrack | null> = tracks;

		while (true) {
			const childTrackEndTime: number = playable.getProjectedChildTrackEndTime(trackChanges);
			const duration: number = Math.max(localDuration, childTrackEndTime);

			if (duration === playable.durationTime && trackChanges.size === EMPTY_SIZE) {
				break;
			}

			const playbackDuration: number = getPlaybackDuration(duration, playable.iterations);

			updates.push({
				playable,
				duration,
				playbackDuration,
				childTrackEndTime,
				tracks: trackChanges
			});

			const parent: Playable | null = playable.parentPlayable;

			if (parent === null || duration === playable.durationTime || !parent.childTracks.has(playable)) {
				break;
			}

			const track: ChildPlaybackTrack = new ChildPlaybackTrack(
				duration,
				parent.timeline.getChildEntries(playable)
			);

			trackChanges = new Map([[playable, track]]);
			localDuration = Math.max(parent.timeline.duration, parent.elementDurationTime);
			playable = parent;
		}

		return updates;
	}

	private prepareParentDurationUpdates(duration: number): PlayableDurationUpdate[] {
		const parent: Playable | null = this.parentPlayable;

		if (parent === null || !parent.childTracks.has(this)) {
			return [];
		}

		const track: ChildPlaybackTrack = new ChildPlaybackTrack(duration, parent.timeline.getChildEntries(this));

		return Playable.prepareDurationUpdates(parent, parent.timeline.duration, new Map([[this, track]]));
	}

	private getReverseBoundary(
		time: number,
		includeCurrent: boolean = false
	): readonly [number, readonly Playable[]] | undefined {
		if (this.reverseBoundaries === null) {
			const boundaries: Map<number, Playable[]> = new Map();

			for (const [child, track] of this.childTracks) {
				let boundary: number | null = track.getPreviousBoundary(track.endTime, true);

				while (boundary !== null) {
					let children: Playable[] | undefined = boundaries.get(boundary);

					if (children === undefined) {
						children = [];

						boundaries.set(boundary, children);
					}

					children.push(child);

					boundary = track.getPreviousBoundary(boundary);
				}
			}

			this.reverseBoundaries = Array.from(boundaries.entries()).sort(([left], [right]): number => left - right);
		}

		let start: number = INITIAL_INDEX;
		let end: number = this.reverseBoundaries.length;

		while (start < end) {
			const middle: number = Math.floor((start + end) / BINARY_SEARCH_DIVISOR);
			const [boundaryTime]: readonly [number, readonly Playable[]] = this.reverseBoundaries[middle] as readonly [
				number,
				readonly Playable[]
			];

			if (boundaryTime < time || (includeCurrent && boundaryTime === time)) {
				start = middle + INDEX_INCREMENT;
			} else {
				end = middle;
			}
		}

		return this.reverseBoundaries[start - INDEX_INCREMENT];
	}

	private refreshDeadline(nextTick: boolean = false): void {
		if (this.playbackState !== PlaybackState.Playing || this.isUpdating) {
			return;
		}

		const visitIterationBoundary: boolean =
			this.childTracks.size > EMPTY_SIZE || this.elementDurationTime > INITIAL_TIME;

		let nextTime: number | null;

		if (this.pendingInitialPosition !== null) {
			nextTime = this.getElapsedTimeForPosition(this.pendingInitialPosition);
		} else if (this.pendingReverseBoundary) {
			nextTime = this.getElapsedTimeForPosition(this.traversedPosition);
		} else if (this.clock.isBackward) {
			nextTime = this.traversal.getPreviousDeadline(
				this.traversedPosition,
				this.durationTime,
				this.playbackMode,
				visitIterationBoundary
			);
		} else {
			nextTime = this.traversal.getNextDeadline(
				this.traversedPosition,
				this.durationTime,
				this.iterations,
				this.playbackMode,
				visitIterationBoundary
			);
		}

		if (nextTime === null) {
			this.cancelUpdate();

			return;
		}

		if (
			this.pendingInitialPosition === null &&
			!this.pendingReverseBoundary &&
			this.childTracks.size > EMPTY_SIZE &&
			this.traversedPosition.isReversed !== this.clock.isBackward
		) {
			const boundary: readonly [number, readonly Playable[]] | undefined = this.getReverseBoundary(
				this.traversedPosition.position
			);

			if (boundary !== undefined) {
				const [position]: readonly [number, readonly Playable[]] = boundary;

				const boundaryTime: number = this.getElapsedTimeForPosition({
					...this.traversedPosition,
					position
				});

				nextTime = this.clock.isBackward ? Math.max(nextTime, boundaryTime) : Math.min(nextTime, boundaryTime);
			}
		}

		const timestamp: number = this.scheduler.currentTime;
		const deadline: number = this.clock.getTimestampFor(nextTime, timestamp);

		this.coordinator.schedule(
			this,
			deadline,
			(timestamp): void => {
				this.update(nextTime, timestamp);
			},
			nextTick
		);
	}

	private isTimelineEntryEligible(entry: TimelineEntry, position: PlaybackPosition): boolean {
		const registration: TimelineRegistrationPosition | undefined = this.timelineRegistrationPositions.get(entry);

		if (registration === undefined) {
			return true;
		}

		const backward: boolean = this.clock.isBackward;
		const direction: number = backward ? BACKWARD_DIRECTION : FORWARD_DIRECTION;

		const iterationDelta: number = (position.iterationIndex - registration.position.iterationIndex) * direction;

		if (registration.generation !== this.traversalGeneration || iterationDelta > INITIAL_TIME) {
			this.timelineRegistrationPositions.delete(entry);

			return true;
		}

		if (iterationDelta < INITIAL_TIME) {
			return false;
		}

		const eligible: boolean =
			position.isReversed !== backward
				? position.position < registration.position.position
				: position.position > registration.position.position;

		if (eligible) {
			this.timelineRegistrationPositions.delete(entry);
		}

		return eligible;
	}

	private executeChildAction(action: TimelineChildAction, id: number, timestamp: number): void {
		const child: Playable = action.child;
		const childTimestamp: number | undefined = child.scheduler === this.scheduler ? timestamp : undefined;

		child.parentInstructionId = id;

		child.executePlaybackCommand(action.command, childTimestamp);
	}

	private executePlaybackCommand(command: TimelinePlaybackCommand, timestamp?: number): void {
		switch (command.operation) {
			case TimelinePlaybackOperation.Play:
				this.startPlayback(NORMAL_MODE, SINGLE_ITERATION, { independent: command.independent }, timestamp);

				return;

			case TimelinePlaybackOperation.Reverse:
				this.startPlayback(REVERSE_MODE, SINGLE_ITERATION, { independent: command.independent }, timestamp);

				return;

			case TimelinePlaybackOperation.Loop:
				this.startPlayback(command.mode, command.iterations, { independent: command.independent }, timestamp);

				return;

			case TimelinePlaybackOperation.Pause:
				this.pauseAt(command.all, timestamp);

				return;

			case TimelinePlaybackOperation.Stop:
				this.stopAt(command.all, timestamp);

				return;

			case TimelinePlaybackOperation.Seek:
				this.seekAt(command.time, timestamp);

				return;

			case TimelinePlaybackOperation.Finish:
				this.finishPlayback(timestamp);

				return;
		}
	}
}
