import { Clock } from "@/core/Clock";
import { EventEmitter } from "@/core/EventEmitter";
import { Scheduler } from "@/core/Scheduler";
import { PlaybackState } from "@/enums/PlaybackState";
import type { PlayableEvents } from "@/interfaces/PlayableEvents";
import type { PlayableOptions } from "@/interfaces/PlayableOptions";
import type { PlayOptions } from "@/interfaces/PlayOptions";
import type { EventListener } from "@/types/EventListener";
import type { EventName } from "@/types/EventName";
import type { LoopMode } from "@/types/LoopMode";
import type { TimeValue } from "@/types/TimeValue";
import type { Unsubscribe } from "@/types/Unsubscribe";
import { resolvePlaybackPosition } from "@/utils/playbackPosition";
import { toMillis, toSeconds } from "@/utils/timeConversion";

const INITIAL_TIME: number = 0;
const DEFAULT_DURATION: number = 0;
const DEFAULT_INDEPENDENT: boolean = false;
const SINGLE_ITERATION: number = 1;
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
	 * Returns the current playback position in seconds.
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
	 * Updates the duration without restarting playback.
	 *
	 * The current position is preserved whenever possible and clamped
	 * when it exceeds the new duration.
	 *
	 * @param value - The new duration in seconds or a supported textual format.
	 * @throws {TypeError} If the value has an unsupported type.
	 * @throws {RangeError} If the duration is invalid, negative or not finite.
	 */
	public set duration(value: TimeValue) {
		const milliseconds: number = parseDuration(value);

		if (milliseconds === this.durationTime) {
			return;
		}

		const previousPosition: number = this.positionMillis;

		this.durationTime = milliseconds;

		const position: number = Math.min(previousPosition, this.durationTime);

		this.clock.seek(this.getElapsedTimeForPosition(position, this.playbackMode));

		this.events.emit("durationChange", this.duration, this.totalDuration);

		this.update();
	}

	/**
	 * Returns the total playback duration in seconds.
	 */
	public get totalDuration(): number {
		return this.duration;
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
		this.startPlayback(NORMAL_MODE, options);
	}

	/**
	 * Starts or resumes reverse playback.
	 *
	 * A stopped or finished playable starts reverse playback from its final position.
	 *
	 * @param options - The options applied to the requested playback.
	 */
	public reverse(options: PlayOptions = {}): void {
		this.startPlayback(REVERSE_MODE, options);
	}

	/**
	 * Suspends playback while preserving its current position.
	 */
	public pause(): void {
		if (this.playbackState !== PlaybackState.Playing) {
			return;
		}

		this.clock.pause();
		this.clock.seek(Math.min(this.clock.currentTime, this.durationTime));

		this.cancelUpdate();

		this.playbackState = PlaybackState.Paused;

		this.events.emit("pause");
	}

	/**
	 * Completes playback immediately at its final position.
	 */
	public finish(): void {
		if (this.playbackState === PlaybackState.Finished && this.clock.currentTime === this.durationTime) {
			return;
		}

		this.clock.pause();
		this.clock.seek(this.durationTime);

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
	private independent: boolean = DEFAULT_INDEPENDENT;
	private durationTime: number;
	private subscriptionId: number | null = null;
	private playbackMode: LoopMode = NORMAL_MODE;

	private get positionMillis(): number {
		return resolvePlaybackPosition(this.clock.currentTime, this.durationTime, SINGLE_ITERATION, this.playbackMode)
			.position;
	}

	private update(): void {
		if (this.playbackState === PlaybackState.Playing && this.clock.currentTime >= this.durationTime) {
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

	private getElapsedTimeForPosition(position: number, mode: LoopMode): number {
		return mode === REVERSE_MODE ? this.durationTime - position : position;
	}

	private startPlayback(mode: LoopMode, options: PlayOptions): void {
		this.independent = options.independent ?? DEFAULT_INDEPENDENT;

		if (this.playbackState === PlaybackState.Playing && this.playbackMode === mode) {
			return;
		}

		if (this.playbackState === PlaybackState.Stopped || this.playbackState === PlaybackState.Finished) {
			this.clock.reset();
		} else if (this.playbackMode !== mode) {
			this.clock.seek(this.getElapsedTimeForPosition(this.positionMillis, mode));
		}

		this.playbackMode = mode;

		if (this.playbackState === PlaybackState.Playing) {
			this.update();
			return;
		}

		this.subscriptionId = this.scheduler.subscribe((): void => {
			this.update();
		});

		this.clock.start();
		this.playbackState = PlaybackState.Playing;

		this.events.emit("play");

		this.update();
	}
}
