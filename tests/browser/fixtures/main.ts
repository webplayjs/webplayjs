import { Clock } from "@/core/Clock";
import { EventEmitter } from "@/core/EventEmitter";
import { Scheduler } from "@/core/Scheduler";
import { BrowserSchedulerEnvironment } from "@/environments/BrowserSchedulerEnvironment";

declare global {
	interface Window {
		temporalCore: {
			clockClass: typeof Clock;
			schedulerClass: typeof Scheduler;
			environmentClass: typeof BrowserSchedulerEnvironment;
			eventEmitterClass: typeof EventEmitter;
		};
	}
}

window.temporalCore = {
	clockClass: Clock,
	schedulerClass: Scheduler,
	environmentClass: BrowserSchedulerEnvironment,
	eventEmitterClass: EventEmitter
};

document.documentElement.dataset.ready = "true";
