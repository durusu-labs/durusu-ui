import {
    afterNextRender,
    computed,
    Directive,
    ElementRef,
    inject,
    input,
    signal
} from '@angular/core';
import { valueOr } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { InputGroupAddonAlign } from './input-group-types';

/** What a user operates, as against an icon or text that only shows. */
const OPERABLE = 'button, a[href], input, select, textarea, [tabindex]';

/** An icon, text, button or small control in an input group's box, beside or round its control. */
@Directive({
    selector: '[inputGroupAddon]',
    host: {
        '[class]': '_hostClasses()',
        // `align` is also a legacy HTML attribute.
        '[attr.align]': 'null'
    }
})
export class InputGroupAddon {
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /**
     * Whether the addon is, or holds, something the user operates, such as a button.
     * @docs-private
     */
    readonly _operable = signal(this._host.matches(OPERABLE));

    /** Where the addon sits: in the control's row, or in a row of its own above or below. */
    readonly align = input('inline', { transform: valueOr<InputGroupAddonAlign>('inline') });

    /** The host's classes. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-input-group__addon',
            modifiers: [this.align() !== 'inline' && this.align()]
        })
    );

    constructor() {
        // A component as an addon, such as a picker's toggle, renders its button itself.
        afterNextRender(() => {
            this._operable.set(
                this._host.matches(OPERABLE) || !!this._host.querySelector(OPERABLE)
            );
        });
    }
}
