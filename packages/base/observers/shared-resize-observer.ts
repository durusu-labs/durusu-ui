import { DestroyRef, ErrorHandler, inject, Service } from '@angular/core';

/** Function called with the resize entry of one observed element. */
export type ResizeCallback = (entry: ResizeObserverEntry) => void;

/** One shared observer, with the callbacks registered for each element it watches. */
interface BoxObserver {
    /** Observer that watches every element for one box option. */
    readonly observer: ResizeObserver;

    /** Callbacks registered for each element the observer watches. */
    readonly callbacks: Map<Element, Set<ResizeCallback>>;
}

/** Service that watches elements for size changes, with one `ResizeObserver` per box option. */
@Service()
export class SharedResizeObserver {
    /** The shared observer for each box option, while it watches anything. */
    private readonly _byBox = new Map<ResizeObserverBoxOptions, BoxObserver>();

    private readonly _errorHandler = inject(ErrorHandler);

    constructor() {
        inject(DestroyRef).onDestroy(() => this.destroy());
    }

    /** Calls a function whenever an element changes size. */
    observe(
        element: Element,
        callback: ResizeCallback,
        box: ResizeObserverBoxOptions = 'content-box'
    ): () => void {
        if (typeof ResizeObserver === 'undefined') return () => undefined;

        let entry = this._byBox.get(box);
        if (!entry) {
            const callbacks = new Map<Element, Set<ResizeCallback>>();
            const observer = new ResizeObserver(entries => {
                for (const observerEntry of entries) {
                    const listeners = callbacks.get(observerEntry.target);
                    if (!listeners) continue;
                    // We call back from a copy, so that a callback added during delivery waits for the next batch,
                    // and check each is still registered, so that one removed during delivery is not called.
                    for (const listener of Array.from(listeners)) {
                        if (!listeners.has(listener)) continue;
                        // The observer is shared by the whole application, so one callback that
                        // throws must not stop the others.
                        try {
                            listener(observerEntry);
                        } catch (error) {
                            this._errorHandler.handleError(error);
                        }
                    }
                }
            });
            entry = { observer, callbacks };
            this._byBox.set(box, entry);
        }

        let listeners = entry.callbacks.get(element);
        if (!listeners) {
            listeners = new Set();
            entry.callbacks.set(element, listeners);
            entry.observer.observe(element, { box });
        }
        listeners.add(callback);

        const registered = entry;
        const registeredIn = listeners;
        let stopped = false;
        return () => {
            // A stop ends its own registration and no other: called again, or after the observer
            // it registered with has gone, it must not take away one made since.
            if (stopped) return;
            stopped = true;
            if (this._byBox.get(box) !== registered) return;
            if (registered.callbacks.get(element) !== registeredIn) return;
            registeredIn.delete(callback);
            if (registeredIn.size === 0) {
                registered.callbacks.delete(element);
                registered.observer.unobserve(element);
            }
            if (registered.callbacks.size === 0) {
                registered.observer.disconnect();
                this._byBox.delete(box);
            }
        };
    }

    /** Disconnects every observer. It runs when the service's injector is destroyed. */
    destroy(): void {
        for (const { observer } of this._byBox.values()) observer.disconnect();
        this._byBox.clear();
    }
}
