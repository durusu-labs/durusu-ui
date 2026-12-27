import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    ViewEncapsulation
} from '@angular/core';
import { StylesRegistry } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { _FieldStylesLoader } from './field-styles-loader';
import { FieldLabelPosition } from './field-types';

/** Component that stacks fields and field sets into an evenly spaced form. */
@Component({
    selector: 'durusu-field-group',
    exportAs: 'durusuFieldGroup',
    template: '<ng-content />',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: { '[class]': '_hostClasses()' }
})
export class FieldGroup {
    /** Position of the labels of the fields in the group. A field's own wins. */
    readonly labelPosition = input<FieldLabelPosition>();

    /** The host's classes. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-field-group',
            modifiers: [this.labelPosition() === 'start' && 'label-start']
        })
    );

    constructor() {
        inject(StylesRegistry).register(_FieldStylesLoader);
    }
}
