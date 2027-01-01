import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    effect,
    ElementRef,
    forwardRef,
    inject,
    input,
    isDevMode,
    output,
    Signal,
    signal,
    untracked,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { hasModifierKey, isHeldPress, trackLostFocus } from '@durusu/base/a11y';
import { SharedResizeObserver } from '@durusu/base/observers';
import {
    cssLengthAttribute,
    optionalBooleanAttribute,
    optionalIntegerAttribute,
    parseRatio,
    clamp,
    devWarning
} from '@durusu/base/utils';
import { getDirection } from '@durusu/base/bidi';
import { classMap } from '@durusu/ui/common';
import { DURUSU_GRID_LIST, injectGridListConfig } from './grid-list-config';
import { invalidMediaRatioWarning } from './grid-list-errors';
import {
    GridListMediaRatio,
    GridListParent,
    GridListRole,
    GridListSelectionChange
} from './grid-list-types';
import { GridTile } from './grid-tile';

/** Controls that a tile may hold, whose presses are their own. */
const CONTROLS = 'a, button, input, select, textarea, label, [tabindex]';

/** Columns of a list given neither `cols` nor `minColumnWidth`. */
const DEFAULT_COLUMNS = 4;

/** Gap between tiles, as the stylesheet writes it. */
export const GRID_LIST_GAP = 'var(--duc-grid-list-gap, 16px)';

/** Transforms a column count: a whole number, at least one. Unset stays unset. */
function columnCount(value: number | string | null | undefined): number | undefined {
    const count = optionalIntegerAttribute(value);
    return count === undefined ? undefined : Math.max(1, count);
}

/** Component that lays out tiles of equal weight in rows and columns. */
@Component({
    selector: 'durusu-grid-list',
    exportAs: 'durusuGridList',
    template: `
        <div
            class="duc-grid-list__tiles"
            [attr.role]="_containerRole()"
            [attr.aria-multiselectable]="_selectable() || null"
            [attr.aria-label]="ariaLabel() || null"
            [attr.aria-labelledby]="ariaLabelledby() || null"
        >
            <ng-content />
        </div>
        <!-- Empty tracks for the list to count, without the implicit ones spans add. -->
        <div #probe class="duc-grid-list__probe" aria-hidden="true"></div>
    `,
    styleUrl: './grid-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [{ provide: DURUSU_GRID_LIST, useExisting: forwardRef(() => GridList) }],
    host: {
        '[class]': '_hostClasses()',
        '[style.--_cols]': '_cap()',
        '[style.--_cols-narrow]': '_narrowCap()',
        '[style.--_columns]': 'columns()',
        // The input overrides the token on the list itself.
        '[style.--duc-grid-list-gap]': 'gap() ?? null',
        '[style.--_track-min]': '_trackMin()',
        '[style.--_media-ratio]': '_mediaRatio()',
        '(keydown)': '_onKeydown($event)',
        // The role and name go on the element that holds the tiles, not the host.
        '[attr.role]': 'null',
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null'
    }
})
export class GridList implements GridListParent {
    private readonly _config = injectGridListConfig();

    /** Number of columns. Defaults to `4`, collapsing on narrow lists. */
    readonly cols = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: columnCount
    });

    /** Narrowest width of a column; the list then has as many as fit. Defaults to the config's. */
    readonly minColumnWidth = input<string | undefined, number | string | null | undefined>(
        undefined,
        { transform: cssLengthAttribute }
    );

    /** Ratio of every tile's media, width to height. Defaults to the config's, else the token. */
    readonly mediaRatio = input<GridListMediaRatio | undefined>(undefined);

    /** The space between tiles, as a CSS length or pixels. Defaults to the `gap` token. */
    readonly gap = input<string | undefined, number | string | null | undefined>(undefined, {
        transform: cssLengthAttribute
    });

    /** Whether later tiles fill gaps that spans leave earlier on. Defaults to the config's. */
    readonly dense = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Whether the tiles are options a click selects, each with a checkbox. */
    readonly selectable = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Role of the list. Defaults to the config's. */
    readonly role = input<GridListRole | undefined>(undefined);

    /** The list's name, put on the element that holds the tiles. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** ID of the element that names the list, put on the element that holds the tiles. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Event emitted when a person selects or deselects a tile. */
    readonly selectionChange = output<GridListSelectionChange>();

    private readonly _all = contentChildren(GridTile, { descendants: true });

    /** Its tiles, in order, excluding those of nested lists. */
    readonly tiles: Signal<readonly GridTile[]> = computed(() =>
        this._all().filter(tile => tile._gridList === this)
    );

    /** Its selected tiles, in order. */
    readonly selectedTiles: Signal<readonly GridTile[]> = computed(() =>
        this.tiles().filter(tile => tile.selected())
    );

    private readonly _minColumnWidth = computed(
        () => this.minColumnWidth() ?? cssLengthAttribute(this._config.minColumnWidth)
    );

    /** @docs-private */
    readonly _fixedColumns: Signal<number | undefined> = computed(() =>
        this._minColumnWidth() === undefined ? (this.cols() ?? DEFAULT_COLUMNS) : undefined
    );

    /** @docs-private */
    readonly _selectable: Signal<boolean> = computed(
        () => this.selectable() ?? this._config.selectable
    );

    private readonly _role = computed(() => this.role() ?? this._config.role);

    protected readonly _containerRole = computed(() =>
        this._selectable() ? 'listbox' : this._role() === 'list' ? 'list' : null
    );

    /** @docs-private */
    readonly _itemRole: Signal<'listitem' | 'option' | null> = computed(() =>
        this._selectable() ? 'option' : this._role() === 'list' ? 'listitem' : null
    );

    /** The columns the browser laid out, or `undefined` until it has. */
    private readonly _measured = signal<number | undefined>(undefined);

    /** The columns the list has now, or before layout its `cols`. */
    readonly columns: Signal<number> = computed(
        () => this._measured() ?? this._fixedColumns() ?? 1
    );

    /** The cap the columns collapse from: `cols` when fixed. */
    protected readonly _cap = computed(() => this._fixedColumns() ?? null);

    /** Two at most, for a narrow list of fixed columns. */
    protected readonly _narrowCap = computed(() => {
        const cap = this._fixedColumns();
        return cap === undefined ? null : Math.min(cap, 2);
    });

    /** Narrowest width of a track: the column width, or wider so no more than `cols` fit. */
    protected readonly _trackMin = computed(() => {
        const min = this._minColumnWidth();
        if (min === undefined) return null;
        const most = this.cols();
        if (!most) return min;
        return `max(${min}, (100% - ${most - 1} * ${GRID_LIST_GAP}) / ${most})`;
    });

    private readonly _givenRatio = computed(() => this.mediaRatio() ?? this._config.mediaRatio);

    protected readonly _mediaRatio = computed(() => {
        const given = this._givenRatio();
        return given == null || given === '' ? null : parseRatio(given);
    });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-grid-list',
            modifiers: [
                ['auto-fill', this._fixedColumns() === undefined],
                ['dense', this.dense() ?? this._config.dense],
                ['selectable', this._selectable()]
            ]
        })
    );

    /** The tile that a person last moved to or clicked, in a selectable list. */
    private readonly _active = signal<GridTile | null>(null);

    /**
     * The tile that takes Tab: the active one, else the first selected or first.
     * @docs-private
     */
    readonly _tabbable: Signal<GridTile | null> = computed(() => {
        if (!this._selectable()) return null;
        const tiles = this.tiles();
        const active = this._active();
        if (active && tiles.includes(active)) return active;
        return tiles.find(tile => tile.selected()) ?? tiles[0] ?? null;
    });

    /** Place of the active tile, where focus goes on when the tile leaves the list. */
    private _activeIndex = 0;

    private readonly _focusLost = trackLostFocus(
        inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    );

    private readonly _probe = viewChild.required<ElementRef<HTMLElement>>('probe');

    constructor() {
        // Columns are counted after layout, on resize, and when their inputs change.
        const resizes = inject(SharedResizeObserver);
        effect(onCleanup => {
            const probe = this._probe().nativeElement;
            onCleanup(resizes.observe(probe, () => this._measure(probe)));
        });
        afterRenderEffect(() => {
            const probe = this._probe().nativeElement;
            this._trackMin();
            this._fixedColumns();
            this.gap();
            untracked(() => this._measure(probe));
        });

        // A render that takes the tile with focus passes it to the tile in its place, or the last.
        afterRenderEffect(() => {
            const tiles = this.tiles();
            const active = this._active();
            untracked(() => {
                const index = active ? tiles.indexOf(active) : -1;
                if (index >= 0) this._activeIndex = index;
                if (!this._selectable() || !this._focusLost()) return;
                tiles[Math.min(this._activeIndex, tiles.length - 1)]?._element.focus();
            });
        });

        if (isDevMode()) {
            effect(() => {
                const given = this._givenRatio();
                if (given != null && given !== '' && this._mediaRatio() === null) {
                    untracked(() => devWarning(invalidMediaRatioWarning(given)));
                }
            });
        }
    }

    /** Selects every tile that is not disabled. */
    selectAll(): void {
        for (const tile of this.tiles()) {
            if (!tile.disabled() && !tile.selected()) this._setSelected(tile, true);
        }
    }

    /** Deselects every tile that is not disabled. */
    deselectAll(): void {
        for (const tile of this.tiles()) {
            if (!tile.disabled() && tile.selected()) this._setSelected(tile, false);
        }
    }

    /** @docs-private */
    _onClick(tile: GridTile, event: Event): void {
        // A control in the tile, or its label, has its own press.
        const pressed = event.target instanceof Element ? event.target.closest(CONTROLS) : null;
        if (!pressed || pressed === tile._element || !tile._element.contains(pressed)) {
            this._toggle(tile);
        }
    }

    private _toggle(tile: GridTile): void {
        if (!this._selectable() || tile.disabled()) return;
        this._setSelected(tile, !tile.selected());
    }

    /** @docs-private */
    _activate(tile: GridTile): void {
        if (this._selectable()) this._active.set(tile);
    }

    private _setSelected(tile: GridTile, selected: boolean): void {
        tile.selected.set(selected);
        this.selectionChange.emit({ value: tile.value(), selected });
    }

    /** Moves through a selectable list as a grid, and selects with Space, Enter or Ctrl+A. */
    protected _onKeydown(event: KeyboardEvent): void {
        if (!this._selectable()) return;
        const tiles = this.tiles();
        const index = tiles.findIndex(tile => tile._element === event.target);
        // Only on a tile itself; keys in a field or button inside it are theirs.
        if (index < 0) return;
        const tile = tiles[index];
        if (!tile) return;

        const command = event.ctrlKey || event.metaKey;
        if (event.key.toLowerCase() === 'a' && command && !event.altKey && !event.shiftKey) {
            event.preventDefault();
            const every = tiles.every(each => each.disabled() || each.selected());
            if (every) this.deselectAll();
            else this.selectAll();
            return;
        }

        // Any other key with a modifier is the browser's, such as Alt and Left to go back.
        if (hasModifierKey(event)) return;
        if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            if (!isHeldPress(event)) this._toggle(tile);
            return;
        }

        const rtl = getDirection(tile._element) === 'rtl';
        const columns = this.columns();
        const moves: Record<string, number> = {
            ArrowRight: rtl ? -1 : 1,
            ArrowLeft: rtl ? 1 : -1,
            ArrowDown: columns,
            ArrowUp: -columns,
            Home: -index,
            End: tiles.length - 1 - index
        };
        const move = moves[event.key];
        if (move === undefined) return;
        event.preventDefault();
        // Up and Down stay in the column: none above the first row, and only a shorter row below
        // takes them to its end.
        const last = tiles.length - 1;
        const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown';
        const rowOf = (place: number) => Math.floor(place / columns);
        if (vertical && (index + move < 0 || rowOf(index + move) > rowOf(last))) return;
        const next = tiles[clamp(index + move, 0, last)];
        if (!next || next === tile) return;
        this._active.set(next);
        next._element.focus();
    }

    /** Counts the probe's tracks, which exclude the implicit ones a span adds. */
    private _measure(probe: HTMLElement): void {
        const tracks = getComputedStyle(probe).gridTemplateColumns;
        this._measured.set(
            tracks && tracks !== 'none' ? Math.max(1, tracks.trim().split(/\s+/).length) : undefined
        );
    }
}
