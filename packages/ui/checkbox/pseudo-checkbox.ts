import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    input,
    ViewEncapsulation
} from '@angular/core';
import { valueOr } from '@durusu/base/utils';
import { PseudoCheckboxState } from './checkbox-types';

/** Component that draws a checkbox's look without a control, for rows that are the control. */
@Component({
    selector: 'durusu-pseudo-checkbox',
    // Same drawing as checkbox.html; keep them in sync.
    template: `
        <span class="duc-checkbox__visual">
            <svg class="duc-checkbox__marks" viewBox="0 0 16 16" focusable="false">
                <path class="duc-checkbox__check" pathLength="1" d="M12.5 5 6.5 11 3.5 8" />
                <path class="duc-checkbox__dash" d="M4 8h8" />
            </svg>
        </span>
    `,
    // Shares the checkbox's stylesheet.
    styleUrl: './checkbox.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'duc-checkbox duc-pseudo-checkbox',
        'aria-hidden': 'true',
        '[class.duc-checkbox--checked]': 'state() === "checked"',
        '[class.duc-checkbox--indeterminate]': 'state() === "indeterminate"',
        '[class.duc-checkbox--disabled]': 'disabled()'
    }
})
export class PseudoCheckbox {
    /** State shown by the pseudo checkbox. */
    readonly state = input('unchecked', { transform: valueOr<PseudoCheckboxState>('unchecked') });

    /** Whether the box uses disabled colours. Leave off when the whole row fades. */
    readonly disabled = input(false, { transform: booleanAttribute });
}
