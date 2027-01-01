import { NgTemplateOutlet } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    isDevMode,
    ViewEncapsulation
} from '@angular/core';
import { optionalBooleanAttribute, devWarning } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { MenuTrigger } from '@durusu/ui/menu';
import { orphanItemWarning } from './breadcrumb-errors';
import { DURUSU_BREADCRUMB } from './breadcrumb-types';

/** Selector for focusable content in a crumb. */
const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Crumb in a breadcrumb. Holds your own link, or plain text for the current page. */
@Component({
    selector: 'durusu-breadcrumb-item',
    exportAs: 'durusuBreadcrumbItem',
    templateUrl: './breadcrumb-item.html',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [NgTemplateOutlet, MenuTrigger],
    host: {
        role: 'listitem',
        '[class]': '_hostClasses()',
        '[attr.aria-current]': "_isCurrent() ? 'page' : null"
    }
})
export class BreadcrumbItem {
    /** Classes applied to the host. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-breadcrumb-item',
            modifiers: [
                ['current', this._isCurrent()],
                ['overflow', this._state() === 'overflow'],
                ['folded', this._state() === 'folded']
            ]
        })
    );

    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Breadcrumb that the crumb belongs to. */
    protected readonly _breadcrumb = inject(DURUSU_BREADCRUMB, { optional: true });

    /** Whether this crumb is the current page. Defaults to the last crumb. */
    readonly current = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    protected readonly _index = computed(() => this._breadcrumb?._indexOf(this) ?? -1);

    /** Whether the crumb is current, falling back to the last one. */
    protected readonly _isCurrent = computed(() => {
        const trail = this._breadcrumb;
        return this.current() ?? (!!trail && !trail._currentMarked() && trail._isLast(this));
    });

    protected readonly _state = computed(
        () => this._breadcrumb?._stateOf(this._index()) ?? 'shown'
    );

    constructor() {
        if (!this._breadcrumb && isDevMode()) {
            devWarning(orphanItemWarning());
        }
    }

    /** Focuses the crumb's link or other focusable content. */
    focus(options?: FocusOptions): void {
        this._host
            .querySelector<HTMLElement>(`.duc-breadcrumb-item__content :is(${FOCUSABLE})`)
            ?.focus(options);
    }

    /** Crumb's own link. */
    private _link(): HTMLAnchorElement | null {
        return this._host.querySelector<HTMLAnchorElement>('.duc-breadcrumb-item__content a[href]');
    }

    /**
     * Gets the crumb's own button, for a crumb that is not a link.
     * @docs-private
     */
    _button(): HTMLElement | null {
        return this._host.querySelector<HTMLElement>(
            '.duc-breadcrumb-item__content button:not([disabled])'
        );
    }

    /**
     * Presses the crumb's own button from the overflow menu.
     * @docs-private
     */
    _press(): void {
        this._button()?.click();
    }

    /**
     * Gets the href of the crumb's link, for the overflow menu.
     * @docs-private
     */
    _href(): string | null {
        return this._link()?.getAttribute('href') ?? null;
    }

    /**
     * Gets the crumb's text for the overflow menu, or its link's `aria-label`.
     * @docs-private
     */
    _text(): string {
        const content = this._host.querySelector('.duc-breadcrumb-item__content');
        const text = content?.textContent?.replace(/\s+/g, ' ').trim();
        if (text) return text;
        return content?.querySelector('[aria-label]')?.getAttribute('aria-label') ?? '';
    }

    /**
     * Follows the crumb from the overflow menu by clicking its own link.
     * @docs-private
     */
    _follow(event: MouseEvent): void {
        if (
            event.button !== 0 ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            event.altKey
        ) {
            return;
        }
        const link = this._link();
        if (!link) return;
        event.preventDefault();
        link.click();
    }
}
