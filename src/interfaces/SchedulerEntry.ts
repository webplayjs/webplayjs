import type { SchedulerCallback } from "@/types/SchedulerCallback";

/**
 * Represents an internal scheduler registration.
 */
export interface SchedulerEntry {
	readonly id: number;
	readonly callback: SchedulerCallback;
	readonly priority: number;
	readonly interval: number | null;

	lastExecutionTime: number;
	nextExecutionTime: number;
}
