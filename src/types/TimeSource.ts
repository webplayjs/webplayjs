/**
 * Provides a finite, monotonic, non-decreasing temporal reference
 * in milliseconds.
 *
 * Fractional milliseconds are supported.
 *
 * Custom implementations are responsible for preserving
 * the temporal guarantees of this contract.
 *
 * @returns The current timestamp in milliseconds.
 */
export type TimeSource = () => number;
