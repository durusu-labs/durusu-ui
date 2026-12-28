import { DestroyRef, ElementRef, inject, InjectionToken, Signal } from '@angular/core';
import { Size } from '@durusu/ui/common';
import { BoxedFieldControl } from '@durusu/ui/field';

/** What a control reports to the input group whose box it sits in. */
export type InputGroupControl = BoxedFieldControl;

/** What an input group gives back to the controls in its box. */
export interface InputGroupContext {
    /** Size of the group's box. */
    readonly size: Signal<Size>;

    /** ID of the label that names the group's first control from outside it, or `null`. */
    readonly labelId: Signal<string | null>;

    /** IDs of the hints, or of the errors while they show, of the field round the group. */
    readonly describedBy: Signal<string | null>;

    /** The group's box, which a control's panel opens against. */
    readonly box: HTMLElement;
}

/**
 * Input group that controls connect to.
 * @docs-private
 */
export interface InputGroupHost extends InputGroupContext {
    /** Takes a control that sits in the group's box. */
    connect(control: InputGroupControl): void;
    /** Lets go of a control that is going away. */
    disconnect(control: InputGroupControl): void;
}

/**
 * Injection token that provides an input group to the controls in it.
 * @docs-private
 */
export const DURUSU_INPUT_GROUP = new InjectionToken<InputGroupHost>('DURUSU_INPUT_GROUP');

/**
 * Connects a control to the input group round it, which draws the box in its place. 
 * Returns the group's context, or `null` outside a group, where the control draws its own box. 
 * The control's host gets the class the group's stylesheet lays every control out by.
 */
export function connectToInputGroup(control: InputGroupControl): InputGroupContext | null {
    const group = inject(DURUSU_INPUT_GROUP, { optional: true });
    if (!group) return null;
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.classList.add(
        'duc-input-group__control'
    );
    group.connect(control);
    inject(DestroyRef).onDestroy(() => {
        group.disconnect(control);
    });
    return group;
}
