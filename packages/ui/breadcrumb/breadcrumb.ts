import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    contentChildren,
    forwardRef,
    input,
    isDevMode,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { optionalNumberAttribute, devWarning } from '@durusu/base/utils';
import { Menu, MenuContent, MenuItem } from '@durusu/ui/menu';
import { injectBreadcrumbConfig, injectBreadcrumbLabels } from './breadcrumb-config';
import { countWarning } from './breadcrumb-errors';
import { BreadcrumbItem } from './breadcrumb-item';
import { BreadcrumbSeparator } from './breadcrumb-slots';
import { BreadcrumbItemState, BreadcrumbParent, DURUSU_BREADCRUMB } from './breadcrumb-types';

/** Creates a transform to a whole number of at least `min`. Invalid values warn and fall back. */
function countAttribute(name: string, min: number) {
    return (value: number | string | null | undefined): number | undefined => {
        const count = optionalNumberAttribute(value);
        if (count !== undefined && Number.isInteger(count) && count >= min) return count;
        const given = value != null && String(value).trim() !== '';
        if (given && isDevMode()) {
            devWarning(countWarning(name, value, min));
        }
        return undefined;
    };
}

const maxVisibleCount = countAttribute('maxVisible', 1);

/** Keeps `null` so a breadcrumb can opt out of collapsing. */
function maxVisibleAttribute(value: number | string | null | undefined): number | null | undefined {
    return value === null ? null : maxVisibleCount(value);
}

/** Navigation trail to the current page. Collapses the middle into a menu past `maxVisible`. */
@Component({
    selector: 'durusu-breadcrumb',
    exportAs: 'durusuBreadcrumb',
    template: `
        <div class="duc-breadcrumb__list" role="list">
            <ng-content select="durusu-breadcrumb-item" />
        </div>
        <durusu-menu [aria-label]="_labels.overflowMenu">
            <ng-template menuContent>
                @for (item of _foldedItems(); track item) {
                    @let href = item._href();
                    @if (href !== null) {
                        <a menuItem [attr.href]="href" (click)="item._follow($event)">{{
                            item._text()
                        }}</a>
                    } @else {
                        <button menuItem [disabled]="!item._button()" (click)="item._press()">
                            {{ item._text() }}
                        </button>
                    }
                }
            </ng-template>
        </durusu-menu>
    `,
    styleUrl: './breadcrumb.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Menu, MenuContent, MenuItem],
    providers: [{ provide: DURUSU_BREADCRUMB, useExisting: forwardRef(() => Breadcrumb) }],
    host: {
        class: 'duc-breadcrumb',
        role: 'navigation',
        '[attr.aria-label]': '_navigationLabel()'
    }
})
export class Breadcrumb implements BreadcrumbParent {
    private readonly _config = injectBreadcrumbConfig();

    /** @docs-private */
    readonly _labels = injectBreadcrumbLabels();

    /** Accessible label of the landmark. Defaults to the labels' value. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** Text separator, such as `'/'`. Defaults to the config's value. */
    readonly separator = input<string | undefined>(undefined);

    /** Number of crumbs above which the middle collapses. `null` never collapses. */
    readonly maxVisible = input<number | null | undefined, number | string | null | undefined>(
        undefined,
        { transform: maxVisibleAttribute }
    );

    /** Number of crumbs kept before the overflow button. Defaults to the config's value. */
    readonly itemsBeforeCollapse = input<number | undefined, number | string | null | undefined>(
        undefined,
        { transform: countAttribute('itemsBeforeCollapse', 0) }
    );

    /** Number of crumbs kept after the overflow button. Defaults to the config's value. */
    readonly itemsAfterCollapse = input<number | undefined, number | string | null | undefined>(
        undefined,
        { transform: countAttribute('itemsAfterCollapse', 1) }
    );

    private readonly _items = contentChildren(BreadcrumbItem);
    private readonly _separatorPart = contentChild(BreadcrumbSeparator);

    /** @docs-private */
    readonly _overflowMenu = viewChild(Menu);

    /** @docs-private */
    readonly _separator = computed(() => this.separator() ?? this._config.separator);

    /** @docs-private */
    readonly _separatorTemplate = computed(() => this._separatorPart()?.template);

    protected readonly _navigationLabel = computed(
        () => this.ariaLabel() || this._labels.navigation
    );

    private readonly _maxVisible = computed(() => {
        const max = this.maxVisible();
        return max === undefined ? this._config.maxVisible : max;
    });

    private readonly _before = computed(
        () => this.itemsBeforeCollapse() ?? this._config.itemsBeforeCollapse
    );

    private readonly _after = computed(() =>
        Math.max(1, this.itemsAfterCollapse() ?? this._config.itemsAfterCollapse)
    );

    /** Whether the middle is collapsed. Only when at least one crumb is hidden. */
    readonly folded = computed(() => {
        const max = this._maxVisible();
        if (max === null) return false;
        const total = this._items().length;
        return total > max && total > this._before() + this._after();
    });

    /** Crumbs in the overflow menu, in order. */
    protected readonly _foldedItems = computed(() =>
        this.folded()
            ? this._items().slice(this._before(), this._items().length - this._after())
            : []
    );

    /** @docs-private */
    readonly _foldedCount = computed(() => this._foldedItems().length);

    /** @docs-private */
    readonly _currentMarked = computed(() => this._items().some(item => item.current() === true));

    /** @docs-private */
    _indexOf(item: unknown): number {
        return this._items().indexOf(item as BreadcrumbItem);
    }

    /** @docs-private */
    _isLast(item: unknown): boolean {
        return this._items().slice(-1)[0] === item;
    }

    /** @docs-private */
    _stateOf(index: number): BreadcrumbItemState {
        if (index < 0 || !this.folded()) return 'shown';
        const before = this._before();
        if (index < before || index >= this._items().length - this._after()) return 'shown';
        return index === before ? 'overflow' : 'folded';
    }
}
