import { computed, DestroyRef, inject, signal, Signal, WritableSignal } from '@angular/core';

/** A place for one occupant per field, which the rest of the field finds, as an input finds its picker. */
export interface FieldSlot<T> {
    /**
     * Puts an occupant in its field's slot, until the occupant is destroyed. 
     * Does nothing outside a field. Must be called in an injection context.
     */
    register(occupant: T): void;
    /**
     * Gets the occupant of the caller's field, or `null` outside a field or before one registers.
     * Must be called in an injection context.
     */
    inject(): Signal<T | null>;
}

/**
 * Defines a slot that holds one occupant per field, keyed by the field's context. 
 * The directives of a field find each other through it, with no registry on the field itself.
 * @param injectField Injects the context of the field that holds the caller, or `null` outside one.
 * @docs-private
 */
export function defineFieldSlot<T>(injectField: () => object | null): FieldSlot<T> {
    const slots = new WeakMap<object, WritableSignal<T | null>>();

    /** Gets a field's slot, made at first use. */
    const slotOf = (field: object): WritableSignal<T | null> => {
        let slot = slots.get(field);
        if (!slot) {
            slot = signal<T | null>(null);
            slots.set(field, slot);
        }
        return slot;
    };

    return {
        register(occupant: T): void {
            const field = injectField();
            if (!field) return;
            const slot = slotOf(field);
            slot.set(occupant);
            inject(DestroyRef).onDestroy(() => {
                if (slot() === occupant) slot.set(null);
            });
        },
        inject(): Signal<T | null> {
            const field = injectField();
            if (!field) return signal<T | null>(null).asReadonly();
            const slot = slotOf(field);
            return computed(() => slot());
        }
    };
}
