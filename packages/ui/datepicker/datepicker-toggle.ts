import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    ViewEncapsulation
} from '@angular/core';
import { optionalBooleanAttribute } from '@durusu/base/utils';
import { IconButton } from '@durusu/ui/button';
import { injectDatepickerLabels } from './datepicker-config';
import { DatepickerHost, injectFieldDatepicker } from './datepicker-host';

/** Component that is a field's calendar button, which opens and closes the datepicker. */
@Component({
    selector: 'durusu-datepicker-toggle',
    exportAs: 'durusuDatepickerToggle',
    template: `
        <button
            durusuIconButton
            size="small"
            type="button"
            class="duc-datepicker-toggle__button"
            aria-haspopup="dialog"
            [disabled]="_disabled()"
            [attr.aria-label]="ariaLabel() ?? _labels.toggle"
            [attr.aria-expanded]="_picker()?.panelOpen() ?? false"
            [attr.aria-controls]="_picker()?.panelOpen() ? _picker()?.id : null"
            (click)="_toggle($event)"
        >
            <ng-content select="[datepickerToggleIcon]">
                <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    focusable="false"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                >
                    <path
                        d="M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M8 2v4M16 2v4"
                    />
                </svg>
            </ng-content>
        </button>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [IconButton],
    host: { class: 'duc-datepicker-toggle' }
})
export class DatepickerToggle {
    protected readonly _labels = injectDatepickerLabels();
    private readonly _fieldPicker = injectFieldDatepicker();

    /** The picker the toggle opens. Defaults to its field's. */
    readonly for = input<DatepickerHost | undefined>(undefined);

    /** Whether the toggle is disabled. Defaults to its picker's state. */
    readonly disabled = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Name of the button. Defaults to the labels' `toggle`. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** The picker it opens: the one named, or its field's. */
    protected readonly _picker = computed(() => this.for() ?? this._fieldPicker());

    protected readonly _disabled = computed(
        () => this.disabled() ?? this._picker()?.disabled() ?? true
    );

    /** @docs-private */
    protected _toggle(event: MouseEvent): void {
        // The field's box focuses its control on a click. This one is the toggle's.
        event.stopPropagation();
        this._picker()?.toggle();
    }
}
