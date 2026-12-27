import { booleanAttribute, Directive, input, Signal } from '@angular/core';
import { injectRippleMode, RippleMode } from './ripple-service';

/** Directive that adds a ripple to any element while the app's ripples are on. */
@Directive({
    selector: '[durusuRipple]',
    exportAs: 'durusuRipple',
    host: {
        '[attr.data-duc-ripple]': '_mode()'
    }
})
export class Ripple {
    /** Whether the host has no ripple, even while ripples are on. */
    // Named after the directive, since the host may have its own `disabled`.
    readonly disabled = input(false, {
        // eslint-disable-next-line @angular-eslint/no-input-rename
        alias: 'rippleDisabled',
        transform: booleanAttribute
    });

    /** Whether the ripple grows from the host's middle rather than the press. */
    readonly centered = input(false, {
        // eslint-disable-next-line @angular-eslint/no-input-rename
        alias: 'rippleCentered',
        transform: booleanAttribute
    });

    /** Value of the host's ripple attribute, or `null` to leave it off. */
    protected readonly _mode: Signal<RippleMode | null> = injectRippleMode({
        centered: this.centered,
        disabled: this.disabled
    });
}
