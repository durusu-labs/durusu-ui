import { computed, Directive, input } from '@angular/core';
import { IconPosition, classMap } from '@durusu/ui/common';

/** Decorative icon in a `<durusu-badge>`. An icon-only badge needs an `aria-label`. */
@Directive({
    selector: '[badgeIcon]',
    host: {
        '[class]': '_hostClasses()',
        'aria-hidden': 'true'
    }
})
export class BadgeIcon {
    /** Classes applied to the host. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-badge',
            element: 'icon',
            modifiers: [this.position()]
        })
    );

    /** Side of the text that the icon sits on. Defaults to `'start'`. */
    readonly position = input<IconPosition, IconPosition | '' | null | undefined>('start', {
        alias: 'badgeIcon',
        transform: value => value || 'start'
    });
}
