import { Clock } from "@/core/Clock";
import { EventEmitter } from "@/core/EventEmitter";
import { Scheduler } from "@/core/Scheduler";
import { PlaybackState } from "@/enums/PlaybackState";
import type { LoopOptions } from "@/interfaces/LoopOptions";
import type { PlayableEvents } from "@/interfaces/PlayableEvents";
import type { PlayableOptions } from "@/interfaces/PlayableOptions";
import type { PlaybackPosition } from "@/interfaces/PlaybackPosition";
import type { PlayOptions } from "@/interfaces/PlayOptions";
import type { EventListener } from "@/types/EventListener";
import type { EventName } from "@/types/EventName";
import type { LoopMode } from "@/types/LoopMode";
import type { TimeValue } from "@/types/TimeValue";
import type { Unsubscribe } from "@/types/Unsubscribe";
import {
	getPlaybackDuration,
	normalizeIterations,
	normalizeLoopMode,
	resolvePlaybackPosition
} from "@/utils/playbackPosition";
import { toMillis, toSeconds } from "@/utils/timeConversion";

const INITIAL_TIME: number = 0;
const DEFAULT_DURATION: number = 0;
const DEFAULT_INDEPENDENT: boolean = false;
const SINGLE_ITERATION: number = 1;
const DEFAULT_LOOP_ITERATIONS: number = Infinity;
const FIRST_ITERATION: number = 0;
const ITERATION_INCREMENT: number = 1;

const NORMAL_MODE: LoopMode = "normal";
const REVERSE_MODE: LoopMode = "reverse";

const parseDuration = (value: TimeValue): number => {
	const milliseconds: number = toMillis(value);

	if (milliseconds < INITIAL_TIME) {
		throw new RangeError("Duration cannot be negative.");
	}

	return milliseconds;
};

/**
 * Coordinates the temporal execution of a playable.
 */
export class Playable {
	/**
	 * Creates a playable with the provided playback configuration.
	 *
	 * @param options - The initial playback configuration.
	 */
	public constructor(options: PlayableOptions = {}) {
		const { duration = DEFAULT_DURATION, scheduler = Scheduler.shared, timeSource }: PlayableOptions = options;

		this.durationTime = parseDuration(duration);
		this.playbackDurationTime = this.durationTime;

		this.notifiedDurationTime = this.durationTime;
		this.notifiedPlaybackDurationTime = this.playbackDurationTime;

		this.scheduler = scheduler;
		this.clock = new Clock(timeSource);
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
	 * Returns the duration of the playable in seconds.
	 */
	public get duration(): number {
		return toSeconds(this.durationTime);
	}

	/**
	 * Updates the duration while preserving the effective playback position
	 * and current iteration whenever possible.
	 *
	 * @param value - The new duration in seconds or a supported textual format.
	 * @throws {TypeError} If the value has an unsupported type.
	 * @throws {RangeError} If the duration is invalid or exceeds the supported range.
	 */
	public set duration(value: TimeValue) {
		const milliseconds: number = parseDuration(value);

		if (milliseconds === this.durationTime) {
			return;
		}

		const playbackDuration: number = getPlaybackDuration(milliseconds, this.iterations);
		const previousPosition: PlaybackPosition = this.playbackPosition;

		this.durationTime = milliseconds;
		this.playbackDurationTime = playbackDuration;

		const position: PlaybackPosition = {
			...previousPosition,
			position: Math.min(previousPosition.position, this.durationTime)
		};

		this.clock.seek(Math.min(this.getElapsedTimeForPosition(position), this.playbackDurationTime));

		if (this.restingPosition !== null) {
			this.restingPosition = position;
		}

		this.notifyDurationChange();
		this.update();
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
	 *
	 * @param options - The options applied to the requested playback.
	 */
	public play(options: PlayOptions = {}): void {
		this.startPlayback(NORMAL_MODE, SINGLE_ITERATION, options);
	}

	/**
	 * Starts or resumes reverse playback.
	 *
	 * A stopped or finished playable starts reverse playback from its final position.
	 *
	 * @param options - The options applied to the requested playback.
	 */
	public reverse(options: PlayOptions = {}): void {
		this.startPlayback(REVERSE_MODE, SINGLE_ITERATION, options);
	}

	/**
	 * Starts or resumes repeated playback.
	 *
	 * An equivalent playback configuration preserves the current iteration.
	 * Changing the configuration starts a new sequence of iterations while
	 * preserving the effective timeline position.
	 *
	 * @param options - The options defining the repeated playback.
	 * @throws {TypeError} If a playback option has an unsupported type.
	 * @throws {RangeError} If the mode, number of iterations or playback duration is invalid.
	 */
	public loop(options: LoopOptions = {}): void {
		const iterations: number = normalizeIterations(options.iterations ?? DEFAULT_LOOP_ITERATIONS);

		const mode: LoopMode = normalizeLoopMode(options.mode ?? NORMAL_MODE);

		this.startPlayback(mode, iterations, options);
	}

	/**
	 * Suspends playback while preserving its current position and iteration.
	 */
	public pause(): void {
		if (this.playbackState !== PlaybackState.Playing) {
			return;
		}

		this.clock.pause();

		this.clock.seek(Math.min(this.clock.currentTime, this.playbackDurationTime));

		this.restingPosition = this.playbackPosition;

		this.cancelUpdate();

		this.playbackState = PlaybackState.Paused;

		this.events.emit("pause");
	}

	/**
	 * Completes playback immediately at its final position.
	 *
	 * Infinite playback completes at the end of its current iteration.
	 */
	public finish(): void {
		const finalIterations: number =
			this.iterations === Infinity ? this.playbackPosition.iterationIndex + ITERATION_INCREMENT : this.iterations;

		const finalTime: number = getPlaybackDuration(this.durationTime, finalIterations);

		if (this.playbackState === PlaybackState.Finished && this.clock.currentTime === finalTime) {
			return;
		}

		const finalPosition: PlaybackPosition = resolvePlaybackPosition(
			finalTime,
			this.durationTime,
			finalIterations,
			this.playbackMode
		);

		this.clock.pause();
		this.clock.seek(finalTime);

		this.restingPosition = finalPosition;

		this.cancelUpdate();

		this.playbackState = PlaybackState.Finished;

		this.events.emit("finish");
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

	private readonly clock: Clock;
	private readonly scheduler: Scheduler;
	private readonly events: EventEmitter<PlayableEvents> = new EventEmitter<PlayableEvents>();

	private playbackState: PlaybackState = PlaybackState.Stopped;
	private playbackMode: LoopMode = NORMAL_MODE;
	private independent: boolean = DEFAULT_INDEPENDENT;
	private iterations: number = SINGLE_ITERATION;

	private durationTime: number;
	private playbackDurationTime: number;
	private notifiedDurationTime: number;
	private notifiedPlaybackDurationTime: number;

	private restingPosition: PlaybackPosition | null = null;
	private subscriptionId: number | null = null;

	private get positionMillis(): number {
		return this.playbackPosition.position;
	}

	private get playbackPosition(): PlaybackPosition {
		return (
			this.restingPosition ??
			resolvePlaybackPosition(this.clock.currentTime, this.durationTime, this.iterations, this.playbackMode)
		);
	}

	private getElapsedTimeForPosition(position: PlaybackPosition): number {
		const iterationTime: number = position.isReversed ? this.durationTime - position.position : position.position;

		return position.iterationIndex * this.durationTime + iterationTime;
	}

	private startPlayback(mode: LoopMode, iterations: number, options: PlayOptions): void {
		const playbackDuration: number = getPlaybackDuration(this.durationTime, iterations);

		const configurationChanged: boolean = this.playbackMode !== mode || this.iterations !== iterations;

		this.independent = options.independent ?? DEFAULT_INDEPENDENT;

		if (this.playbackState === PlaybackState.Playing && !configurationChanged) {
			return;
		}

		if (this.playbackState === PlaybackState.Stopped || this.playbackState === PlaybackState.Finished) {
			this.clock.reset();
		} else if (configurationChanged) {
			this.clock.seek(
				this.getElapsedTimeForPosition({
					position: this.positionMillis,
					iterationIndex: FIRST_ITERATION,
					isReversed: mode === REVERSE_MODE
				})
			);
		}

		this.playbackMode = mode;
		this.iterations = iterations;
		this.playbackDurationTime = playbackDuration;
		this.restingPosition = null;

		if (this.playbackState !== PlaybackState.Playing) {
			this.subscriptionId = this.scheduler.subscribe((): void => {
				this.update();
			});

			this.clock.start();
			this.playbackState = PlaybackState.Playing;

			this.events.emit("play");
		}

		this.notifyDurationChange();
		this.update();
	}

	private notifyDurationChange(): void {
		if (
			this.notifiedDurationTime === this.durationTime &&
			this.notifiedPlaybackDurationTime === this.playbackDurationTime
		) {
			return;
		}

		this.notifiedDurationTime = this.durationTime;
		this.notifiedPlaybackDurationTime = this.playbackDurationTime;

		this.events.emit("durationChange", this.duration, this.playbackDuration);
	}

	private update(): void {
		if (this.playbackState === PlaybackState.Playing && this.clock.currentTime >= this.playbackDurationTime) {
			this.finish();
		}
	}

	private cancelUpdate(): void {
		if (this.subscriptionId === null) {
			return;
		}

		this.scheduler.cancel(this.subscriptionId);
		this.subscriptionId = null;
	}
}
