import { booleanAttribute, computed, Directive, inject, input } from '@angular/core';
import { StylesRegistry } from '@durusu/base/utils';
import { DISABLED_GROUP } from '@durusu/base/forms';
import { _FieldStylesLoader } from './field-styles-loader';

/** Directive that styles a native `<fieldset>`, which gathers the fields of one question. */
@Directive({
    selector: 'fieldset[fieldSet]',
    exportAs: 'fieldSet',
    host: {
        class: 'duc-field-set',
        '[disabled]': 'disabled()'
    },
    providers: [
        {
            provide: DISABLED_GROUP,
            // A field set inside a disabled one is disabled too, as natively.
            useFactory: () => {
                const outer = inject(DISABLED_GROUP, { optional: true, skipSelf: true });
                const set = inject(FieldSet);
                return computed(() => set.disabled() || !!outer?.());
            }
        }
    ]
})
export class FieldSet {
    /** Whether the field set, and every control in it, is disabled. */
    readonly disabled = input(false, { transform: booleanAttribute });

    constructor() {
        inject(StylesRegistry).register(_FieldStylesLoader);
    }
}

/** The legend of a field set, which names its group. Its first child. */
@Directive({
    selector: 'legend[fieldLegend]',
    host: { class: 'duc-field-legend' }
})
export class FieldLegend {}
