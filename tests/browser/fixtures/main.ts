import { Clock } from "@/core/Clock";
import { EventEmitter } from "@/core/EventEmitter";
import { Playable } from "@/core/Playable";
import { Scheduler } from "@/core/Scheduler";
import { PlaybackState } from "@/enums/PlaybackState";
import { BrowserSchedulerEnvironment } from "@/environments/BrowserSchedulerEnvironment";

const waitForFrames = async (frameCount: number = 3): Promise<void> => {
	for (let index: number = 0; index < frameCount; index++) {
		await new Promise<void>((resolve): void => {
			window.requestAnimationFrame((): void => {
				resolve();
			});
		});
	}
};

declare global {
	interface Window {
		temporalCore: {
			clockClass: typeof Clock;
			schedulerClass: typeof Scheduler;
			environmentClass: typeof BrowserSchedulerEnvironment;
			eventEmitterClass: typeof EventEmitter;
			playableClass: typeof Playable;
			playbackState: typeof PlaybackState;
			waitForFrames: typeof waitForFrames;
		};
	}
}

window.temporalCore = {
	clockClass: Clock,
	schedulerClass: Scheduler,
	environmentClass: BrowserSchedulerEnvironment,
	eventEmitterClass: EventEmitter,
	playableClass: Playable,
	playbackState: PlaybackState,
	waitForFrames
};

document.documentElement.dataset.ready = "true";
