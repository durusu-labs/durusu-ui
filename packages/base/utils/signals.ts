import { computed, Signal } from '@angular/core';

/**
 * Creates a signal of the first source that is neither `null` nor `undefined`, or of the default.
 * Earlier sources win, as an input wins over its config.
 */
export function coalescedSignal<T>(
    sources: ReadonlyArray<() => T | null | undefined>,
    defaultValue: T | (() => T)
): Signal<T> {
    const fallback =
        typeof defaultValue === 'function' ? (defaultValue as () => T) : () => defaultValue;
    return computed(() => {
        for (const source of sources) {
            const value = source();
            if (value != null) return value;
        }
        return fallback();
    });
}
