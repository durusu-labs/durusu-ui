import { computed, Directive, inject, InjectionToken, input } from '@angular/core';
import { valueOr } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { AlertActionsPosition } from './alert-types';

/**
 * Alert API used by its parts.
 * @docs-private
 */
export abstract class _AlertHost {
    /** Requests that the alert be removed. */
    abstract dismiss(): void;
}

/**
 * Injection token that marks a surface, such as a toast, that animates and announces its alerts.
 * @docs-private
 */
export const DURUSU_EMBEDDED_ALERT = new InjectionToken<boolean>('DURUSU_EMBEDDED_ALERT', {
    factory: () => false
});

/** Title of an alert. Use the heading level the page's outline calls for. */
@Directive({
    selector: '[alertTitle]',
    host: {
        class: 'duc-alert__title'
    }
})
export class AlertTitle {}

/** Custom icon that replaces the color's default icon. */
@Directive({ selector: '[alertIcon]' })
export class AlertIcon {}

/** Container for an alert's buttons and links. */
@Directive({
    selector: '[alertActions]',
    host: { '[class]': '_hostClasses()' }
})
export class AlertActions {
    /** Position of the actions relative to the content. Defaults to `'below'`. */
    readonly position = input('below', { transform: valueOr<AlertActionsPosition>('below') });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-alert',
            element: 'actions',
            modifiers: [this.position() === 'end' && 'end']
        })
    );
}

/** Dismisses the alert when the host is clicked. */
@Directive({
    selector: '[alertDismiss]',
    // Prevent form submission.
    host: {
        type: 'button',
        '(click)': '_alert.dismiss()'
    }
})
export class AlertDismiss {
    protected readonly _alert = inject(_AlertHost);
}
