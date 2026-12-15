import { Clock } from "@/core/Clock";
import { Scheduler } from "@/core/Scheduler";
import { BrowserSchedulerEnvironment } from "@/environments/BrowserSchedulerEnvironment";

declare global {
	interface Window {
		temporalCore: {
			clockClass: typeof Clock;
			schedulerClass: typeof Scheduler;
			environmentClass: typeof BrowserSchedulerEnvironment;
		};
	}
}

window.temporalCore = {
	clockClass: Clock,
	schedulerClass: Scheduler,
	environmentClass: BrowserSchedulerEnvironment
};

document.documentElement.dataset.ready = "true";
