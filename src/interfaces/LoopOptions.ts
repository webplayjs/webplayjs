import type { PlayOptions } from "@/interfaces/PlayOptions";
import type { LoopMode } from "@/types/LoopMode";

/**
 * Defines the options for repeated playback.
 */
export interface LoopOptions extends PlayOptions {
	/**
	 * Determines the number of playback iterations.
	 */
	iterations?: number;

	/**
	 * Determines the directional behavior of each iteration.
	 */
	mode?: LoopMode;
}
