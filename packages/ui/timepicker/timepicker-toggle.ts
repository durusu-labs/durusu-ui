import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    ViewEncapsulation
} from '@angular/core';
import { optionalBooleanAttribute } from '@durusu/base/utils';
import { IconButton } from '@durusu/ui/button';
import { injectTimepickerLabels } from './timepicker-config';
import { injectFieldTimepicker, TimepickerHost } from './timepicker-host';

/** Button that opens and closes a timepicker. */
@Component({
    selector: 'durusu-timepicker-toggle',
    exportAs: 'durusuTimepickerToggle',
    template: `
        <button
            durusuIconButton
            size="small"
            type="button"
            class="duc-timepicker-toggle__button"
            aria-haspopup="listbox"
            [disabled]="_disabled()"
            [attr.aria-label]="ariaLabel() ?? _labels.toggle"
            [attr.aria-expanded]="_picker()?.panelOpen() ?? false"
            [attr.aria-controls]="_picker()?._shownListId() ?? null"
            (mousedown)="$event.preventDefault()"
            (click)="_toggle($event)"
        >
            <ng-content select="[timepickerToggleIcon]">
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
                    <path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2" />
                </svg>
            </ng-content>
        </button>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [IconButton],
    host: { class: 'duc-timepicker-toggle' }
})
export class TimepickerToggle {
    protected readonly _labels = injectTimepickerLabels();
    private readonly _fieldPicker = injectFieldTimepicker();

    /** Timepicker that the toggle opens. Defaults to its field's. */
    readonly for = input<TimepickerHost | undefined>(undefined);

    /** Whether the toggle is disabled. Defaults to its picker's state. */
    readonly disabled = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Accessible name of the button. Defaults to the labels' `toggle`. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** Timepicker that the toggle opens. */
    protected readonly _picker = computed(() => this.for() ?? this._fieldPicker());

    protected readonly _disabled = computed(
        () => this.disabled() ?? this._picker()?.disabled() ?? true
    );

    /** @docs-private */
    protected _toggle(event: MouseEvent): void {
        // Stops the field from focusing its control.
        event.stopPropagation();
        this._picker()?.toggle();
    }
}
