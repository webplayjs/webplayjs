/**
 * Defines the scope of a cleanup operation.
 */
export interface ClearOptions {
	/** Indicates whether descendant playables are also cleared. Defaults to true. */
	cascade?: boolean;
}
