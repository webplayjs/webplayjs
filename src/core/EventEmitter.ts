import type { EventEmitterOptions } from "@/interfaces/EventEmitterOptions";
import type { EventSubscription } from "@/interfaces/EventSubscription";
import type { EventErrorHandler } from "@/types/EventErrorHandler";
import type { EventListener } from "@/types/EventListener";
import type { EventName } from "@/types/EventName";
import type { Unsubscribe } from "@/types/Unsubscribe";

const EMPTY_SUBSCRIPTION_COUNT: number = 0;
const INITIAL_SUBSCRIPTION_ID: number = 1;

export class EventEmitter<T extends { [K in keyof T]: unknown[] }> {
	public constructor(options: EventEmitterOptions<T> = {}) {
		if (options.onError !== undefined && typeof options.onError !== "function") {
			throw new TypeError("Error handler must be a function");
		}

		this.onError =
			options.onError ??
			((error: unknown, event: EventName<T>): void => {
				console.error(`Unhandled listener error for event "${event}"`, error);
			});
	}

	public get size(): number {
		return this.subscriptionCount;
	}

	public on<K extends EventName<T>>(event: K, listener: EventListener<T[K]>): Unsubscribe {
		return this.register(event, listener, false);
	}

	public once<K extends EventName<T>>(event: K, listener: EventListener<T[K]>): Unsubscribe {
		return this.register(event, listener, true);
	}

	public emit<K extends EventName<T>>(event: K, ...args: T[K]): void {
		this.validateEvent(event);

		const subscriptions: Map<number, EventSubscription<T[EventName<T>]>> | undefined = this.listeners.get(event);

		if (subscriptions === undefined) {
			return;
		}

		const subscriptionIds: number[] = Array.from(subscriptions.keys());

		for (const id of subscriptionIds) {
			const subscription: EventSubscription<T[EventName<T>]> | undefined = this.listeners.get(event)?.get(id);

			if (subscription === undefined) {
				continue;
			}

			if (subscription.once) {
				this.unsubscribe(event, id);
			}

			this.invokeListener(event, subscription.listener, args);
		}
	}

	public clear(): void {
		this.listeners.clear();
		this.subscriptionCount = EMPTY_SUBSCRIPTION_COUNT;
	}

	public listenerCount(event: EventName<T>): number {
		this.validateEvent(event);

		return this.listeners.get(event)?.size ?? EMPTY_SUBSCRIPTION_COUNT;
	}

	public hasListeners(event: EventName<T>): boolean {
		this.validateEvent(event);

		return this.listeners.has(event);
	}

	private readonly listeners: Map<EventName<T>, Map<number, EventSubscription<T[EventName<T>]>>> = new Map();

	private subscriptionCount: number = EMPTY_SUBSCRIPTION_COUNT;
	private nextSubscriptionId: number = INITIAL_SUBSCRIPTION_ID;
	private readonly onError: EventErrorHandler<T>;

	private register<K extends EventName<T>>(event: K, listener: EventListener<T[K]>, once: boolean): Unsubscribe {
		this.validateEvent(event);

		if (typeof listener !== "function") {
			throw new TypeError("Listener must be a function");
		}

		if (!Number.isSafeInteger(this.nextSubscriptionId)) {
			throw new RangeError("Subscription identifier limit exceeded");
		}

		const id: number = this.nextSubscriptionId++;

		let subscriptions: Map<number, EventSubscription<T[EventName<T>]>> | undefined = this.listeners.get(event);

		if (subscriptions === undefined) {
			subscriptions = new Map();

			this.listeners.set(event, subscriptions);
		}

		const subscription: EventSubscription<T[EventName<T>]> = {
			listener: listener as EventListener<T[EventName<T>]>,
			once
		};

		subscriptions.set(id, subscription);

		this.subscriptionCount++;

		return this.createUnsubscribe(event, id);
	}

	private createUnsubscribe(event: EventName<T>, id: number): Unsubscribe {
		return (): void => {
			this.unsubscribe(event, id);
		};
	}

	private unsubscribe(event: EventName<T>, id: number): void {
		const subscriptions: Map<number, EventSubscription<T[EventName<T>]>> | undefined = this.listeners.get(event);

		if (subscriptions === undefined || !subscriptions.delete(id)) {
			return;
		}

		this.subscriptionCount--;

		if (subscriptions.size === EMPTY_SUBSCRIPTION_COUNT) {
			this.listeners.delete(event);
		}
	}

	private invokeListener(event: EventName<T>, listener: EventListener<T[EventName<T>]>, args: T[EventName<T>]): void {
		try {
			const result: void | Promise<void> = listener(...args);

			if (result !== undefined) {
				void Promise.resolve(result).catch((error: unknown): void => {
					this.reportError(error, event);
				});
			}
		} catch (error) {
			this.reportError(error, event);
		}
	}

	private reportError(error: unknown, event: EventName<T>): void {
		try {
			const result: void | Promise<void> = this.onError(error, event);

			if (result !== undefined) {
				void Promise.resolve(result).catch((): void => {});
			}
		} catch {
			return;
		}
	}

	private validateEvent(event: EventName<T>): void {
		if (typeof event !== "string" || event === "") {
			throw new TypeError("Event name must be a non-empty string");
		}
	}
}
