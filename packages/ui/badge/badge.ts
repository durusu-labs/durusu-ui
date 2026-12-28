import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    isDevMode,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { devWarning, optionalStringAttribute, StylesRegistry } from '@durusu/base/utils';
import { ColorWithNeutral, classMap, colorWithNeutralAttribute } from '@durusu/ui/common';
import { injectBadgeConfig } from './badge-config';
import { unnamedIconBadgeWarning } from './badge-errors';
import { _BadgeStylesLoader } from './badge-styles-loader';
import { appearanceAttribute, BadgeAppearance } from './badge-types';

/** Selector for elements that name themselves. */
const NAMED = 'img[alt]:not([alt=""]), [aria-label]:not([aria-label=""])';

/** Static label such as "New" or "Paid". Use `durusuBadge` to pin a badge to an element. */
@Component({
    selector: 'durusu-badge',
    exportAs: 'durusuBadge',
    template: `
        @if (dot()) {
            <span class="duc-badge__dot" aria-hidden="true"></span>
        }
        <ng-content select="[badgeIcon]" />
        <span #text class="duc-badge__text"><ng-content /></span>
    `,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class]': '_hostClasses()',
        // An icon-only badge is an image labelled by `aria-label`.
        '[attr.role]': 'ariaLabel() ? "img" : null',
        '[attr.aria-label]': 'ariaLabel() ?? null'
    }
})
export class BadgeComponent {
    private readonly _config = injectBadgeConfig();
    private readonly _element: HTMLElement =
        inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _text = viewChild.required<ElementRef<HTMLElement>>('text');

    /** Appearance of the badge. Defaults to the config's value. */
    readonly appearance = input<BadgeAppearance | undefined, BadgeAppearance | null | undefined>(
        undefined,
        { transform: appearanceAttribute }
    );

    /** Color of the badge. Defaults to the config's value. */
    readonly color = input<ColorWithNeutral | undefined, ColorWithNeutral | null | undefined>(
        undefined,
        { transform: colorWithNeutralAttribute }
    );

    /** Whether to show a status dot before the text. */
    readonly dot = input(false, { transform: booleanAttribute });

    /** Accessible label of an icon-only badge. */
    readonly ariaLabel = input<string | undefined, string | null | undefined>(undefined, {
        alias: 'aria-label',
        transform: optionalStringAttribute
    });

    /** Classes applied to the host. */
    protected readonly _hostClasses = computed(() => {
        const config = this._config;
        return classMap({
            block: 'duc-badge',
            modifiers: [this.appearance() ?? config.appearance, this.color() ?? config.color]
        });
    });

    constructor() {
        inject(StylesRegistry).register(_BadgeStylesLoader);
        if (isDevMode()) {
            afterNextRender({ read: () => this._warnOfMissingName() });
        }
    }

    /** Warns about an icon-only badge without a label. */
    private _warnOfMissingName(): void {
        const text = this._text().nativeElement;
        if (this.ariaLabel() || text.textContent?.trim() || text.querySelector(NAMED)) return;
        // A badge with neither a dot, an icon nor content isn't drawn.
        if (this._element.childElementCount > 1 || text.childElementCount) {
            devWarning(unnamedIconBadgeWarning(), this._element);
        }
    }
}
