import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ElementRef,
    inject,
    input,
    ViewEncapsulation
} from '@angular/core';
import { optionalNumberAttribute } from '@durusu/base/utils';
import { injectRippleMode } from '@durusu/ui/ripple';
import { DURUSU_TAB_BAR } from './tabs-types';

/** A link of a tab nav. A tab group also renders its tabs with it, as buttons. */
@Component({
    // Attribute selector, to keep the native element's semantics.
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'a[tabLink], button[tabLink]',
    exportAs: 'tabLink',
    templateUrl: './tab-link.html',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'duc-tab',
        '[class.duc-tab--active]': 'current()',
        '[class.duc-tab--disabled]': 'disabled()',
        '[attr.aria-current]': '_bar._isNav && _isLink && current() ? "page" : null',
        // Links can't be disabled natively, so clicks are stopped in the constructor.
        '[attr.aria-disabled]': '_isLink && disabled() ? "true" : null',
        '[attr.disabled]': '!_isLink && disabled() ? "" : null',
        '[attr.data-duc-ripple]': '_rippleMode()',
        '[attr.tabindex]': '_isLink && disabled() ? -1 : (tabIndex() ?? null)'
    }
})
export class TabLink {
    /** Ripple mode of the app. */
    protected readonly _rippleMode = injectRippleMode();

    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** @docs-private */
    protected readonly _bar = inject(DURUSU_TAB_BAR);

    /** @docs-private */
    protected readonly _isLink = this._host.tagName === 'A';

    /** Whether the link is the current page. */
    readonly current = input(false, { transform: booleanAttribute });

    /** Whether the link is disabled. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Tab index of the link. */
    readonly tabIndex = input<number | undefined, number | string | null | undefined>(undefined, {
        // eslint-disable-next-line @angular-eslint/no-input-rename
        alias: 'tabindex',
        transform: optionalNumberAttribute
    });

    constructor() {
        // A button would otherwise submit the form it is in.
        if (!this._isLink && !this._host.hasAttribute('type')) {
            this._host.setAttribute('type', 'button');
        }
        // Captured, so it runs before the router's and the consumer's click handlers.
        const stop = (event: Event) => {
            if (!this.disabled()) return;
            event.preventDefault();
            event.stopImmediatePropagation();
        };
        this._host.addEventListener('click', stop, { capture: true });
        inject(DestroyRef).onDestroy(() =>
            this._host.removeEventListener('click', stop, { capture: true })
        );
    }
}
