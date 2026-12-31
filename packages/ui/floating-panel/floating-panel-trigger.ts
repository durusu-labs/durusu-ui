import { Directive, input, Signal } from '@angular/core';

/**
 * What a trigger reads of a `<durusu-floating-panel>`.
 * @docs-private
 */
export interface FloatingPanelTriggerTarget {
    /** Opens the panel, or closes it if it is open. */
    toggle(): void;
    /** ID of the open panel's element. */
    readonly _openId: Signal<string | null>;
}

/** Directive that opens a `<durusu-floating-panel>` on click, and closes it on the next. */
@Directive({
    selector: '[floatingPanelTriggerFor]',
    exportAs: 'floatingPanelTrigger',
    host: {
        'aria-haspopup': 'dialog',
        '[attr.aria-expanded]': 'floatingPanelTriggerFor()._openId() !== null',
        '[attr.aria-controls]': 'floatingPanelTriggerFor()._openId()',
        '(click)': 'floatingPanelTriggerFor().toggle()'
    }
})
export class FloatingPanelTrigger {
    /** The floating panel the trigger opens and closes. */
    readonly floatingPanelTriggerFor = input.required<FloatingPanelTriggerTarget>();
}
