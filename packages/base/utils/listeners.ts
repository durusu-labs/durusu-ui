/** A set of callbacks, each called with every value the set emits. */
export class Listeners<T> {
    /** Callbacks that are registered, in the order they were registered. */
    private readonly _callbacks = new Set<(value: T) => void>();

    /** Registers a callback, and returns an object whose `unsubscribe` removes it. */
    subscribe(callback: (value: T) => void): { unsubscribe(): void } {
        return { unsubscribe: this.listen(callback) };
    }

    /** Registers a callback. */
    listen(callback: (value: T) => void): () => void {
        this._callbacks.add(callback);
        return () => {
            this._callbacks.delete(callback);
        };
    }

    /** Registers a callback for the next emission only. */
    once(callback: (value: T) => void): () => void {
        const stop = this.listen(value => {
            stop();
            callback(value);
        });
        return stop;
    }

    /** Calls every registered callback with a value. */
    emit(value: T): void {
        if (this._callbacks.size === 0) {
            return;
        }

        // We call back from a copy, so that a callback added during the emission waits 
        // for the next one.
        for (const callback of [...this._callbacks]) {
            if (this._callbacks.has(callback)) {
                callback(value);
            }
        }
    }

    /** Whether any callbacks are registered. */
    get hasListeners(): boolean {
        return this._callbacks.size > 0;
    }

    /** Removes every registered callback. Callbacks can still be registered afterwards. */
    clear(): void {
        this._callbacks.clear();
    }
}
