import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    InputSignal,
    InputSignalWithTransform,
    ViewEncapsulation
} from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import { classMap } from '@durusu/ui/common';

/** Component that groups options under a heading. Disabling it disables every option in it. */
@Component({
    selector: 'durusu-optgroup',
    exportAs: 'durusuOptgroup',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    // Everything is projected, so options from wrapper components aren't dropped.
    template: `
        <span class="duc-optgroup__label" [id]="_labelId">{{ label() }}</span>
        <ng-content />
    `,
    host: {
        '[class]': '_hostClasses()',
        role: 'group',
        '[attr.aria-labelledby]': '_labelId',
        '[attr.aria-disabled]': 'disabled() || null'
    }
})
export class OptionGroup {
    /** The host's classes. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-optgroup',
            modifiers: [['disabled', this.disabled()]]
        })
    );

    /** The heading, which also names the group. */
    readonly label: InputSignal<string> = input.required<string>();

    /** Whether every option in the group is disabled. */
    readonly disabled: InputSignalWithTransform<boolean, unknown> = input(false, {
        transform: booleanAttribute
    });

    /** ID of the heading, which names the group. */
    protected readonly _labelId: string = inject(IdGenerator).nextId('duc-optgroup-label');
}
