import { computed, DestroyRef, inject, InjectionToken, Signal } from '@angular/core';
import { ControlError } from '@durusu/base/forms';
import { Size } from '@durusu/ui/common';

/** What a control with no box of its own, such as a checkbox, reports to its field. */
export interface FieldControl {
    /** ID of the element that takes focus, or `null` when it isn't labelable. */
    readonly id: Signal<string | null>;

    /** Whether the element that takes focus is labelable, so a `<label for>` can name it. */
    readonly labelable: boolean;

    /** Whether the control is disabled. */
    readonly disabled: Signal<boolean>;

    /** Whether the control is required. */
    readonly required: Signal<boolean>;

    /** Whether the control shows its errors now: it is invalid, and its form says to. */
    readonly errorState: Signal<boolean>;

    /** Validation errors of the control, which the field words when no error is given. */
    readonly errors?: Signal<readonly ControlError[]>;

    /** Whether the control draws a box. Left out, it doesn't. */
    readonly boxed?: false;

    /** Focuses the control when its label is clicked and it isn't labelable. */
    focus?(): void;
}

/** Character count of a control, shown at the end of the line under its box. */
export interface FieldCharacterCount {
    /** Number of characters the control holds. */
    readonly length: number;
    /** Most characters the control takes, or `null` with no limit. */
    readonly max: number | null;
}

/** What a control that draws a box, such as a text input, reports to its field. */
export interface BoxedFieldControl extends Omit<FieldControl, 'boxed' | 'focus'> {
    /** Says that the control draws a box. */
    readonly boxed: true;

    /** Whether the control has nothing to show. A label in its box rests over an empty control. */
    readonly empty: Signal<boolean>;

    /** Whether the control has focus. */
    readonly focused: Signal<boolean>;

    /** Whether the control is read-only. */
    readonly readonly?: Signal<boolean>;

    /** Character count of the control, or `null` to show none. */
    readonly characterCount?: Signal<FieldCharacterCount | null>;

    /** Name of the control's kind, which an input group round it adds to its classes. */
    readonly controlType: string;

    /** Size of the control's box, which the field lines its label up with. */
    readonly size?: Signal<Size>;

    /** The control's box, which the field hands to what opens a panel against it. */
    readonly boxElement?: HTMLElement;

    /** Focuses the control when its label is clicked. */
    focus(options?: FocusOptions): void;
}

/** What a field gives back to the control it holds, and to the parts in it. */
export interface FieldContext {
    /** ID of the field's label, or `null`. Controls that aren't labelable use it. */
    readonly labelId: Signal<string | null>;

    /** IDs of the hints, or of the errors while they show, for `aria-describedby`. */
    readonly describedBy: Signal<string | null>;

    /** The box of the field's control, which a panel opens against, or `null`. */
    readonly box: Signal<HTMLElement | null>;

    /** Size the field asks of a box, or `undefined` when it leaves the box its own. */
    readonly size: Signal<Size | undefined>;
}

/** A box that holds its own label, such as an input group, as the label sees it. */
export interface FieldLabelBox {
    /** ID of the labelable control that the label's `for` points at, or `null`. */
    readonly labelFor: Signal<string | null>;
    /** Whether a control in the box has focus. */
    readonly focused: Signal<boolean>;
    /** Focuses the box's control, when the label's `for` can't point at it. */
    focusControl(): void;
    /** What the box gives the directives in it, as a field does, when no field is round it. */
    readonly context: FieldContext;
}

/**
 * Injection token that provides a box to the label written in it.
 * @docs-private
 */
export const DURUSU_FIELD_LABEL_BOX = new InjectionToken<FieldLabelBox>('DURUSU_FIELD_LABEL_BOX');

/**
 * Field that controls connect to.
 * @docs-private
 */
export interface FieldHost extends FieldContext {
    /** The control the field labels: its box control, or else the first that connected. */
    readonly control: Signal<FieldControl | BoxedFieldControl | undefined>;
    /** ID of the labelable control that the label's `for` points at, or `null`. */
    readonly labelFor: Signal<string | null>;
    /** Size the field asks of the box in it: its `size`, or else its config's. */
    readonly boxSize: Signal<Size>;
    /** Takes a control that the field may label and describe. */
    connect(control: FieldControl | BoxedFieldControl): void;
    /** Lets go of a control that is going away. */
    disconnect(control: FieldControl | BoxedFieldControl): void;
    /** Focuses a control that is not labelable, when the user clicks its label. */
    focusControl(): void;
}

/**
 * Injection token that provides a field to the controls and parts in it.
 * @docs-private
 */
export const DURUSU_FIELD = new InjectionToken<FieldHost>('DURUSU_FIELD');

/**
 * Connects a control to its field, which labels and describes it.
 * Returns the field's context, or `null` outside a field.
 * Only the control the field labels gets a context with values.
 */
export function connectToField(control: FieldControl | BoxedFieldControl): FieldContext | null {
    const field = inject(DURUSU_FIELD, { optional: true });
    if (!field) return null;
    field.connect(control);
    inject(DestroyRef).onDestroy(() => {
        field.disconnect(control);
    });
    const labelled = computed(() => field.control() === control);
    return {
        labelId: computed(() => (labelled() ? field.labelId() : null)),
        describedBy: computed(() => (labelled() ? field.describedBy() : null)),
        box: computed(() => (labelled() ? field.box() : null)),
        size: field.boxSize
    };
}

/**
 * Injects the context of the field that holds the caller. With no field,
 * a box that holds its own label, such as an input group, stands in for one.
 * Returns `null` outside both.
 */
export function injectFieldContext(): FieldContext | null {
    return (
        inject(DURUSU_FIELD, { optional: true }) ??
        inject(DURUSU_FIELD_LABEL_BOX, { optional: true })?.context ??
        null
    );
}

/**
 * Joins ID references into one attribute value, or `null` when there are none.
 * @docs-private
 */
export function joinIds(...ids: (string | null | undefined)[]): string | null {
    return ids.filter(Boolean).join(' ') || null;
}
