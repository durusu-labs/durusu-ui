import { Directive, HostAttributeToken, inject, isDevMode } from '@angular/core';
import { devWarning } from '@durusu/base/utils';
import { IconPosition } from '@durusu/ui/common';

/** Directive that marks a decorative avatar or initials at the start of a chip. */
@Directive({
    selector: '[chipAvatar]',
    host: {
        class: 'duc-chip__avatar',
        'aria-hidden': 'true'
    }
})
export class ChipAvatar {}

/** Directive that marks a decorative icon in a chip. `chipIcon="end"` places it after the label. */
@Directive({
    selector: '[chipIcon]',
    host: {
        class: 'duc-chip__icon',
        '[class.duc-chip__icon--end]': 'side === "end"',
        'aria-hidden': 'true'
    }
})
export class ChipIcon {
    /** Side of the label the icon sits on, read from the attribute. */
    readonly side: IconPosition = (() => {
        const written = inject(new HostAttributeToken('chipIcon'), { optional: true }) ?? '';
        if (written !== '' && written !== 'start' && written !== 'end' && isDevMode()) {
            devWarning(
                `[chipIcon] "${written}" is not a side. Write chipIcon for the start, or ` +
                    'chipIcon="end" for the end.'
            );
        }
        return written === 'end' ? 'end' : 'start';
    })();
}

/** Directive that marks a custom icon for a removable chip's remove button. */
@Directive({
    selector: '[chipRemoveIcon]',
    host: {
        class: 'duc-chip__remove-icon',
        'aria-hidden': 'true'
    }
})
export class ChipRemoveIcon {}
