/**
 * Defines an idempotent function that removes an individual subscription.
 *
 * Calling the function after the subscription has already been removed
 * has no effect.
 */
export type Unsubscribe = () => void;
