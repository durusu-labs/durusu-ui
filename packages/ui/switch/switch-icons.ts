import { afterNextRender, Directive, input, isDevMode } from '@angular/core';
import { devWarning, valueOr } from '@durusu/base/utils';
import { invalidSwitchIconStateWarning } from './switch-errors';
import { SwitchIconState } from './switch-types';

/** States that an icon can show in. */
const ICON_STATES = Object.keys({
    checked: true,
    unchecked: true
} satisfies Record<SwitchIconState, true>);

/** Warns in dev mode when an icon's state is invalid. */
function warnOnInvalidState(
    selector: string,
    state: () => unknown,
    allowed: readonly unknown[]
): void {
    if (!isDevMode()) return;
    afterNextRender(() => {
        const value = state();
        if (!allowed.includes(value)) {
            devWarning(invalidSwitchIconStateWarning(selector, value));
        }
    });
}

/** Icon drawn in the switch's thumb. Hidden from assistive technology. */
@Directive({
    selector: '[switchThumbIcon]',
    host: {
        class: 'duc-switch__thumb-icon',
        '[class.duc-switch__thumb-icon--checked]': "state() === 'checked'",
        '[class.duc-switch__thumb-icon--unchecked]': "state() === 'unchecked'",
        'aria-hidden': 'true'
    }
})
export class SwitchThumbIcon {
    /** State that the icon shows in. Empty for both. */
    readonly state = input('', {
        transform: valueOr<SwitchIconState | ''>(''),
        alias: 'switchThumbIcon'
    });

    constructor() {
        warnOnInvalidState('switchThumbIcon', this.state, [...ICON_STATES, '']);
    }
}

/** Icon drawn in the track, on the side the thumb leaves. Hidden from assistive technology. */
@Directive({
    selector: '[switchTrackIcon]',
    host: {
        class: 'duc-switch__track-icon',
        '[class.duc-switch__track-icon--checked]': "state() === 'checked'",
        '[class.duc-switch__track-icon--unchecked]': "state() === 'unchecked'",
        'aria-hidden': 'true'
    }
})
export class SwitchTrackIcon {
    /** State that the icon shows in, which sets its side. */
    readonly state = input.required<SwitchIconState>({ alias: 'switchTrackIcon' });

    constructor() {
        warnOnInvalidState('switchTrackIcon', this.state, ICON_STATES);
    }
}
