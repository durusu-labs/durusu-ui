import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    model,
    numberAttribute,
    Signal,
    signal,
    untracked,
    ViewEncapsulation
} from '@angular/core';
import { devWarning } from '@durusu/base/utils';
import { PseudoCheckbox } from '@durusu/ui/checkbox';
import { classMap } from '@durusu/ui/common';
import { DURUSU_GRID_LIST } from './grid-list-config';
import { linkInSelectableWarning, spanTooWideWarning } from './grid-list-errors';

/** Transforms a span: a whole number of cells, at least one. */
function span(value: number | string | null | undefined): number {
    const cells = Math.round(numberAttribute(value, 1));
    return Number.isFinite(cells) ? Math.max(1, cells) : 1;
}

/** Component for one tile of a grid list. */
@Component({
    selector: 'durusu-grid-tile',
    exportAs: 'durusuGridTile',
    imports: [PseudoCheckbox],
    template: `
        <div class="duc-grid-tile__media"><ng-content select="[gridTileMedia]" /></div>
        <ng-content />
        @if (_selectable()) {
            <durusu-pseudo-checkbox
                class="duc-grid-tile__checkbox"
                [state]="selected() ? 'checked' : 'unchecked'"
            />
        }
    `,
    styleUrl: './grid-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    // A nested list is its own; a tile in this tile's content outside one joins none.
    providers: [{ provide: DURUSU_GRID_LIST, useValue: null }],
    host: {
        '[class]': '_hostClasses()',
        '[attr.role]': '_gridList?._itemRole() ?? null',
        '[attr.aria-selected]': "_selectable() ? (selected() ? 'true' : 'false') : null",
        '[attr.aria-disabled]': '_selectable() && disabled() ? true : null',
        '[attr.tabindex]': '_selectable() ? (_gridList?._tabbable() === this ? 0 : -1) : null',
        '[style.grid-column]': "'span ' + _colspan()",
        '[style.grid-row]': "'span ' + rowspan()",
        '[style.--_rowspan]': 'rowspan()',
        '(click)': '_gridList?._onClick(this, $event)',
        '(focus)': '_gridList?._activate(this)'
    }
})
export class GridTile {
    /**
     * The list this tile is in.
     * @docs-private
     */
    readonly _gridList = inject(DURUSU_GRID_LIST, { optional: true, skipSelf: true });

    /** @docs-private */
    readonly _element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Number of columns the tile spans, capped at the list's. Defaults to `1`. */
    readonly colspan = input(1, { transform: span });

    /** Number of rows the tile spans. Defaults to `1`. */
    readonly rowspan = input(1, { transform: span });

    /** Whether it is selected, in a selectable list. Two-way: `[(selected)]`. */
    readonly selected = model(false);

    /** Whether the tile can't be selected. It stays in the arrow keys' path. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** The value it stands for, given back in the list's `selectionChange`. */
    readonly value = input<unknown>(undefined);

    /** @docs-private */
    readonly _selectable: Signal<boolean> = computed(() => this._gridList?._selectable() ?? false);

    /**
     * The columns it spans, no more than the list has now.
     * @docs-private
     */
    readonly _colspan: Signal<number> = computed(() => {
        const columns = this._gridList?.columns();
        return columns ? Math.min(this.colspan(), columns) : this.colspan();
    });

    private readonly _media = signal(0);
    private readonly _links = signal(0);

    protected readonly _hostClasses: Signal<Record<string, boolean>> = computed(() =>
        classMap({
            block: 'duc-grid-tile',
            modifiers: [
                ['media', this._media() > 0],
                ['link', this._links() > 0 && !this._selectable()],
                ['option', this._selectable()],
                ['selected', this._selectable() && this.selected()],
                ['disabled', this._selectable() && this.disabled()],
                ['tall', this.rowspan() > 1]
            ]
        })
    );

    constructor() {
        if (isDevMode()) {
            // Collapsing on a narrow screen is expected; spanning more than `cols` is a mistake.
            effect(() => {
                const cols = this._gridList?._fixedColumns();
                const colspan = this.colspan();
                if (cols !== undefined && colspan > cols) {
                    untracked(() => devWarning(spanTooWideWarning(colspan, cols)));
                }
            });
            effect(() => {
                if (this._links() > 0 && this._selectable()) {
                    untracked(() => devWarning(linkInSelectableWarning()));
                }
            });
        }
    }

    /**
     * Registers a media part or a link, and returns its unregister function.
     * @docs-private
     */
    _register(part: 'media' | 'link'): () => void {
        const count = part === 'media' ? this._media : this._links;
        count.update(current => current + 1);
        return () => count.update(current => current - 1);
    }
}
