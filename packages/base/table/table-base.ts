import {
    AfterViewChecked,
    afterNextRender,
    afterEveryRender,
    afterRenderEffect,
    DestroyRef,
    Directive,
    effect,
    ElementRef,
    HostAttributeToken,
    Injector,
    Signal,
    TemplateRef,
    booleanAttribute,
    computed,
    inject,
    input,
    model,
    output,
    signal,
    untracked
} from '@angular/core';
import { hasModifierKey, IdGenerator } from '@durusu/base/a11y';
import { getDirection } from '@durusu/base/bidi';
import { SharedResizeObserver } from '@durusu/base/observers';
import { scrollableAncestor } from '@durusu/base/scrolling';
import { clamp, finiteNumberOr } from '@durusu/base/utils';
import { duplicateColumnError, unknownColumnError } from './table-errors';
import { endOffsets, startOffsets, stickyEdges } from './table-sticky';
import {
    CellContext,
    ColumnResizeEvent,
    columnLabel,
    RowClasses,
    TableColumn,
    TableRowDef,
    TableSection
} from './table-types';
import { TableView } from './table-view';

/** Header or footer row to render. */
export interface TableSectionRowView<T> {
    readonly def: TableRowDef<T> | null;
    readonly columns: readonly TableColumn<T>[];
}

/** Data row to render. */
export interface TableRowView<T> {
    readonly context: CellContext<T>;
    readonly template: TemplateRef<CellContext<T>> | null;
    readonly columns: readonly TableColumn<T>[];
}

/** Classes the table puts on a cell, so it removes only its own. */
const STAMPED = new WeakMap<Element, readonly string[]>();

/** Cells whose role the table set. */
const ROLE_STAMPED = new WeakSet<Element>();

/** Cells the table gave an inline offset. */
const OFFSET_STAMPED = new WeakSet<HTMLElement>();

/** Cells the table gave a width. */
const WIDTH_STAMPED = new WeakSet<HTMLElement>();

/** Resize handle the table put in a header cell. */
const HANDLES = new WeakMap<Element, HTMLElement>();

/**
 * Custom property that carries a stuck row's offset from its edge.
 * @docs-private
 */
export const STICKY_OFFSET = '--dub-table-sticky-offset';

/** Default minimum width of a column. */
const DEFAULT_MIN_WIDTH = 48;

/** Width a key resizes by. Shift moves four steps. */
const RESIZE_STEP = 16;

/** Range of a virtual table's rendered rows. */
interface RowWindow {
    readonly start: number;
    readonly end: number;
}

/** No detail rows open. */
const NO_DETAILS = { before: new Map<number, number>(), open: 0 } as const;

/** Rows rendered before the first measure. */
const FIRST_WINDOW = 30;

/** Row height of a virtual table whose `itemSize` is no height. */
const DEFAULT_ROW = 40;

/** Returns a count as a whole number of zero or more, or the fallback when it is no such number. */
function wholeOr(value: number, fallback: number): number {
    return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : fallback;
}

/** Template holder, as a table's own `ng-template` directives are. */
export interface TableTemplate<C = unknown> {
    readonly template: TemplateRef<C>;
}

/**
 * Engine under a table: the column and row model, what renders, row positions for assistive
 * technology, stuck rows and columns, virtual rows and column resizing. It has no selector, no
 * template and no styles: a table extends it, names its `_block` and renders the rows.
 */
@Directive({
    host: {
        '[attr.aria-busy]': 'loading() ? true : null',
        '[attr.aria-rowcount]': '_ariaRowCount()',
        '[attr.role]': '_role'
    }
})
export abstract class TableBase<T> implements AfterViewChecked {
    /** Block name of the table's classes, such as `duc-table`. */
    protected abstract readonly _block: string;

    /** Template shown in place of the rows when there are none, if any. */
    protected abstract readonly _noData: Signal<TableTemplate | undefined>;

    /** Template of the detail under an expanded row, if any. */
    protected abstract readonly _detail: Signal<TableTemplate<CellContext<T>> | undefined>;

    /** Template shown while loading without placeholder rows, if any. */
    protected abstract readonly _loading: Signal<TableTemplate | undefined>;

    /** Total number of body rows, when the table shows some of them. */
    abstract readonly rowCount: Signal<number | undefined>;

    /** Returns the accessible name of a column's resize handle. */
    protected abstract _resizeLabel(column: string): string;

    /** Returns the value text of a resize handle from the width in pixels. */
    protected abstract _widthText(pixels: number): string;

    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly _injector = inject(Injector);

    /** Role of the table: the static one given, or `table`. */
    protected readonly _role =
        inject(new HostAttributeToken('role'), { optional: true }) ?? 'table';

    /** Whether this is a native `<table>`. */
    protected readonly _native = this._element.nativeElement.nodeName === 'TABLE';

    /** Rows to show, in order. */
    readonly data = input<readonly T[] | null | undefined>([]);

    /** View that filters, sorts and pages the rows. Wins over `data`. */
    readonly view = input<TableView<T> | undefined>(undefined);

    /** Rows shown: the view's page, or `data`. */
    readonly rows = computed<readonly T[]>(() => {
        const view = this.view();
        return view ? view.rows() : (this.data() ?? []);
    });

    /** Rows that select-all covers. */
    readonly selectAllRows = computed<readonly T[]>(
        () => this.view()?.selectAllRows() ?? this.rows()
    );

    /** Names of the columns to show, in order. Defaults to every declared column. */
    readonly columns = model<readonly string[]>([]);

    /** Function that returns a row's identity, such as an ID. Defaults to the row itself. */
    readonly trackBy = input<(row: T, index: number) => unknown>();

    /** Classes of the body rows: a value, or a function of the row. */
    readonly rowClass = input<string | readonly string[] | RowClasses<T>>();

    /** Whether the columns use `table-layout: fixed` widths. */
    readonly fixedLayout = input(false, { transform: booleanAttribute });

    /** Whether the table is waiting for its data. */
    readonly loading = input(false, { transform: booleanAttribute });

    /** Function that says which rows show their `tableRowDetail` under them. */
    readonly expanded = input<((row: T, index: number) => boolean) | undefined>(undefined);

    /** Function that says which body rows stick under the header. */
    readonly pinned = input<((row: T, index: number) => boolean) | undefined>(undefined);

    /** Number of placeholder rows shown while loading. Defaults to `0`. */
    readonly placeholderRows = input(0, { transform: finiteNumberOr(0) });

    /** Index of the first row shown among all the rows. */
    readonly rowOffset = input(0, { transform: finiteNumberOr(0) });

    /** Whether every header row sticks to the top as the table scrolls. */
    readonly stickyHeader = input(false, { transform: booleanAttribute });

    /** Whether every footer row sticks to the bottom as the table scrolls. */
    readonly stickyFooter = input(false, { transform: booleanAttribute });

    /** Whether only the rows in view render, for tables of thousands of rows of one height. */
    readonly virtual = input(false, { transform: booleanAttribute });

    /** Row height in pixels before one is measured, in a virtual table. Defaults to `40`. */
    readonly itemSize = input(40, { transform: finiteNumberOr(40) });

    /** Rows rendered beyond each edge of the view, in a virtual table. Defaults to `6`. */
    readonly buffer = input(6, { transform: finiteNumberOr(6) });

    /** Element a virtual table scrolls in. Defaults to the nearest scrolling ancestor. */
    readonly scrollContainer = input<HTMLElement | null | undefined>(undefined);

    /** Whether every column can be resized, unless it says not. */
    readonly resizableColumns = input(false, { transform: booleanAttribute });

    /** Widths of the columns in pixels, by name. Set as columns are resized. */
    readonly columnWidths = model<Readonly<Record<string, number>>>({});

    /** Emits the number of body rows after a set of rows renders. */
    readonly rendered = output<number>();

    /** Emits when a column resize ends. */
    readonly columnResize = output<ColumnResizeEvent>();

    /** Total number of data rows, for assistive technology. */
    private readonly _count = computed<number | undefined>(() => {
        const given = this.rowCount();
        if (given !== undefined) return given;
        const view = this.view();
        if (view && view.pageSize() > 0) return view.total();
        return this.virtual() ? this.rows().length : undefined;
    });

    /** Index of the first row shown among all the rows. */
    private readonly _firstRow = computed(() => this.view()?.offset() ?? this.rowOffset());

    private readonly _registered = signal<readonly TableColumn<T>[]>([]);
    private readonly _registeredRows = signal<readonly TableRowDef<T>[]>([]);

    private readonly _resizeObserver = inject(SharedResizeObserver);

    /** Answers of `pinned` at the last render. */
    private _lastPinned: readonly boolean[] = [];

    /** Whether the last placing wrote any offset. */
    private _placed = false;

    /** Cells measured for stuck columns, with their unobserve callbacks. */
    private readonly _watched = new Map<HTMLElement, () => void>();

    constructor() {
        // Emitted once the rows are in the document.
        effect(() => {
            // Rendered rows, not data: none while placeholders stand in.
            const count = this._bodyViews().length;
            this._shown();
            untracked(() =>
                afterNextRender(() => this.rendered.emit(count), { injector: this._injector })
            );
        });

        // Marks new cells and places stuck ones once a render changes what the table shows.
        afterRenderEffect(
            () => {
                this._structure();
                untracked(() => {
                    this._decorate();
                    this._place();
                });
            },
            { injector: this._injector }
        );

        // `pinned` may read plain state, so its answers are re-checked after each render.
        afterEveryRender(
            () => {
                if (!this.pinned()) return;
                const answers = this._bodyViews().map(view =>
                    this._isPinned(view.context.$implicit, view.context.index)
                );
                const last = this._lastPinned;
                if (
                    answers.length === last.length &&
                    answers.every((answer, index) => answer === last[index])
                ) {
                    return;
                }
                this._lastPinned = answers;
                this._place();
            },
            { injector: this._injector }
        );

        // A virtual table follows its container's scroll, measured after each render.
        afterRenderEffect(
            {
                read: onCleanup => {
                    if (!this._virtual()) return;
                    const container = this._scroller();
                    const target: HTMLElement | Window | null =
                        container ?? this._element.nativeElement.ownerDocument.defaultView;
                    if (!target) return;
                    // One move per frame; a timer where there are no frames.
                    let pending = false;
                    const view = this._element.nativeElement.ownerDocument.defaultView;
                    const later =
                        view?.requestAnimationFrame?.bind(view) ??
                        ((run: () => void) => setTimeout(run, 16));
                    const onScroll = () => {
                        if (pending) return;
                        pending = true;
                        later(() => {
                            pending = false;
                            this._moveWindow();
                        });
                    };
                    target.addEventListener('scroll', onScroll, { passive: true });
                    const stopResize = container
                        ? this._resizeObserver.observe(container, () => this._moveWindow())
                        : () => undefined;
                    onCleanup(() => {
                        target.removeEventListener('scroll', onScroll);
                        stopResize();
                    });
                }
            },
            { injector: this._injector }
        );
        afterRenderEffect(
            {
                read: () => {
                    if (!this._virtual()) return;
                    this._bodyViews();
                    this.rows();
                    untracked(() => {
                        this._measureRows();
                        this._moveWindow();
                    });
                }
            },
            { injector: this._injector }
        );

        // A stuck header takes a shadow once rows scroll under it. Scrolls are captured on the
        // document, so any scrolling ancestor is heard.
        afterRenderEffect(
            {
                read: onCleanup => {
                    if (!this._stickyHeaderRows()) {
                        this._headerStuck.set(false);
                        return;
                    }
                    const host = this._element.nativeElement;
                    const document = host.ownerDocument;
                    const check = () => {
                        const cell = this._ownCell(`.${this._block}__cell--header`);
                        const stuck =
                            cell !== null &&
                            cell.getBoundingClientRect().top - host.getBoundingClientRect().top >
                                0.5;
                        if (stuck !== this._headerStuck()) this._headerStuck.set(stuck);
                    };
                    check();
                    const options = { capture: true, passive: true };
                    document.addEventListener('scroll', check, options);
                    onCleanup(() => document.removeEventListener('scroll', check, options));
                }
            },
            { injector: this._injector }
        );

        // Detail rows are counted afresh each render.
        afterEveryRender({ read: () => (this._detailsMemo = null) }, { injector: this._injector });

        // A resize moves stuck cells, without any render.
        const stopObserving = this._resizeObserver.observe(this._element.nativeElement, () =>
            this._place()
        );
        inject(DestroyRef).onDestroy(() => {
            stopObserving();
            this._watch(new Set());
        });
    }

    /** Whether the header is stuck with rows scrolled under it. */
    protected readonly _headerStuck = signal(false);

    /** Whether any header row sticks. */
    private readonly _stickyHeaderRows = computed(
        () => this._hasHeader() && this._headerRows().some(row => this._stickyRow(row, 'header'))
    );

    /** First cell of this table matching a selector, outside nested tables. */
    private _ownCell(selector: string): HTMLElement | null {
        const host = this._element.nativeElement;
        for (const cell of Array.from(host.querySelectorAll<HTMLElement>(selector))) {
            if (cell.closest(`.${this._block}`) === host) return cell;
        }
        return null;
    }

    /**
     * Whether the table is a native `<table>`.
     * @docs-private
     */
    isNative(): boolean {
        return this._native;
    }

    /** @docs-private */
    register(column: TableColumn<never>): void {
        this._registered.update(columns => [...columns, column]);
    }

    /** @docs-private */
    unregister(column: TableColumn<never>): void {
        this._registered.update(columns =>
            columns.filter(existing => existing !== (column as TableColumn<T>))
        );
    }

    /** @docs-private */
    registerRow(row: TableRowDef<never>): void {
        this._registeredRows.update(rows => [...rows, row as unknown as TableRowDef<T>]);
    }

    /** @docs-private */
    unregisterRow(row: TableRowDef<never>): void {
        this._registeredRows.update(rows =>
            rows.filter(existing => existing !== (row as unknown as TableRowDef<T>))
        );
    }

    /** Declared columns, by name. */
    private readonly _byName = computed(() => {
        const names = new Map<string, TableColumn<T>>();
        for (const column of this._registered()) {
            const name = column.name();
            if (names.has(name)) throw duplicateColumnError(name);
            names.set(name, column);
        }
        return names;
    });

    /** The names asked for. A model has no transform, so null is taken as none here. */
    private readonly _asked = computed((): readonly string[] => this.columns() ?? []);

    /**
     * The columns to render, in the order asked for. A name with no column yet
     * is skipped; `ngAfterViewChecked` reports the ones that stay unknown.
     */
    protected readonly _shown = computed(() => {
        const declared = this._byName();
        const asked = this._asked();
        return this._resolve(asked.length ? asked : [...declared.keys()]);
    });

    /**
     * Reports any name no column answers to, in the table's list or a row's.
     * After the view, not the content: a column declared inside a wrapper
     * component joins when the wrapper's own view is checked, which comes
     * after the table's content hooks.
     */
    ngAfterViewChecked(): void {
        const declared = this._byName();
        const asked = [this._asked(), ...this._registeredRows().map(row => row.columns() ?? [])];
        for (const name of asked.flat()) {
            if (!declared.has(name)) throw unknownColumnError(name);
        }
    }

    /** Each column's cell template. */
    protected readonly _cellTemplates = computed(
        () => new Map(this._registered().map(column => [column, column.cellTemplate()]))
    );

    /** Resolves names to columns, skipping ones not registered yet. */
    private _resolve(names: readonly string[]): TableColumn<T>[] {
        const declared = this._byName();
        return names
            .map(name => declared.get(name))
            .filter((column): column is TableColumn<T> => column !== undefined);
    }

    /** The columns a row definition shows: its own, or the table's. */
    private _columnsOf(row: TableRowDef<T> | null): readonly TableColumn<T>[] {
        const own = row?.columns();
        return own ? this._resolve(own) : this._shown();
    }

    private readonly _bodyDefs = computed(() =>
        this._registeredRows().filter(row => row.section === 'body')
    );

    /** The header rows to render, each with the columns it shows. */
    protected readonly _headerRows = computed(() => this._sectionRows('header'));

    /** The footer rows to render. */
    protected readonly _footerRows = computed(() => this._sectionRows('footer'));

    private _sectionRows(section: 'header' | 'footer'): TableSectionRowView<T>[] {
        const defs = this._registeredRows().filter(row => row.section === section);
        if (defs.length === 0) {
            return this._shown().length > 0 ? [{ def: null, columns: this._shown() }] : [];
        }
        return defs.map(def => ({ def, columns: this._columnsOf(def) }));
    }

    /**
     * Each data row, worked out once per change of the data, the columns or
     * the row definitions, rather than on every check: its context, and the
     * definition that matched it. The first matching `when` wins in
     * declaration order; a definition without `when` is the fallback.
     */
    protected readonly _rowViews = computed<readonly TableRowView<T>[]>(() => {
        const rows = this.rows();
        const defs = this._bodyDefs();
        const shown = this._shown();
        const fallback = defs.find(def => def.predicate() === undefined) ?? null;
        const count = rows.length;
        return rows.map((row, index) => {
            const chosen = defs.find(def => def.predicate()?.(index, row)) ?? fallback;
            return {
                context: {
                    $implicit: row,
                    index,
                    count,
                    first: index === 0,
                    last: index === count - 1,
                    even: index % 2 === 0,
                    odd: index % 2 !== 0
                },
                template: chosen?.template ?? null,
                columns: defs.length === 0 ? shown : this._columnsOf(chosen)
            };
        });
    });

    protected readonly _hasHeader = computed(() =>
        this._headerRows().some(row => row.columns.some(column => column.headerTemplate() !== null))
    );

    protected readonly _hasFooter = computed(() =>
        this._footerRows().some(row => row.columns.some(column => column.footerTemplate() !== null))
    );

    /** Placeholder rows to show while loading, in place of the data: their keys. */
    protected readonly _placeholders = computed(() =>
        this.loading()
            ? Array.from({ length: wholeOr(this.placeholderRows(), 0) }, (_, index) => index)
            : []
    );

    /** Whether only the rows in view render. */
    protected readonly _virtual = computed(
        () => this.virtual() && this._placeholders().length === 0
    );

    /** Range of a virtual table's rendered rows. */
    private readonly _window = signal<RowWindow>({ start: 0, end: FIRST_WINDOW });

    /** Measured row height, or `0` until measured. */
    private readonly _measured = signal(0);

    /** Row height: as measured, else `itemSize`. */
    private readonly _rowExtent = computed(() => {
        const given = this.itemSize();
        return this._measured() || (Number.isFinite(given) && given >= 1 ? given : DEFAULT_ROW);
    });

    /** Rendered range, within the rows there are. */
    private readonly _windowIn = computed<RowWindow>(() => {
        const count = this.rows().length;
        const { start, end } = this._window();
        const first = Math.min(start, count);
        return { start: first, end: clamp(end, first, count) };
    });

    /** Index in `rows` of the first body row rendered, past `0` as a virtual table scrolls. */
    readonly firstRendered = computed(() => (this._virtual() ? this._windowIn().start : 0));

    /** Height of the rows above the window. */
    protected readonly _spaceBefore = computed(() => this._windowIn().start * this._rowExtent());

    /** Height of the rows below the window. */
    protected readonly _spaceAfter = computed(
        () => (this.rows().length - this._windowIn().end) * this._rowExtent()
    );

    /** Data rows to render. */
    protected readonly _bodyViews = computed(() => {
        if (this._placeholders().length) return [];
        const views = this._rowViews();
        if (!this.virtual()) return views;
        const { start, end } = this._windowIn();
        return views.slice(start, end);
    });

    protected _showLoading(): boolean {
        return this.loading() && !this._placeholders().length && this._loading() !== undefined;
    }

    protected _showNoData(): boolean {
        return this.rows().length === 0 && !this.loading() && this._noData() !== undefined;
    }

    /** Whether this row shows its detail row. */
    protected _isExpanded(row: T, index: number): boolean {
        return this.expanded()?.(row, index) ?? false;
    }

    /** Whether this data row stays in view under the header. */
    protected _isPinned(row: T, index: number): boolean {
        return this.pinned()?.(row, index) ?? false;
    }

    /** Index of each row in the data. */
    private readonly _indexOf = computed(
        () => new Map(this.rows().map((row, index) => [row, index]))
    );

    private readonly _id = inject(IdGenerator).nextId('dub-table');

    /** ID of the detail row under the row at this index. */
    protected _detailIdAt(index: number): string {
        return `${this._id}-detail-${String(index)}`;
    }

    /** Whether a row shows its detail row. */
    isRowExpanded(row: unknown): boolean {
        const index = this._indexOf().get(row as T);
        return index !== undefined && this._isExpanded(row as T, index);
    }

    /** ID of a row's detail row while it shows, else `null`. */
    detailId(row: unknown): string | null {
        const index = this._indexOf().get(row as T);
        if (index === undefined || !this._detail() || !this._isExpanded(row as T, index))
            return null;
        return this._detailIdAt(index);
    }

    /** Open detail rows before each data row, and in all, for row positions. */
    private _detailsBefore(): { before: ReadonlyMap<number, number>; open: number } {
        // Nothing to count without detail rows.
        if (!this._detail()) return NO_DETAILS;
        // Worked out once per render, as the predicate may read plain state.
        this._detailsMemo ??= this._countDetails();
        return this._detailsMemo;
    }

    private _detailsMemo: { before: ReadonlyMap<number, number>; open: number } | null = null;

    private _countDetails(): { before: ReadonlyMap<number, number>; open: number } {
        const before = new Map<number, number>();
        let open = 0;
        const detail = this._detail();
        for (const view of this._rowViews()) {
            before.set(view.context.index, open);
            if (detail && this._isExpanded(view.context.$implicit, view.context.index)) open++;
        }
        return { before, open };
    }

    /** Total number of rows, header, footer and open details included. */
    protected _ariaRowCount(): number | null {
        const count = this._count();
        if (count === undefined) return null;
        return this._headerRowCount() + count + this._detailsBefore().open + this._footerRowCount();
    }

    /** Position of a row among all the rows, from 1. */
    protected _ariaRowIndex(section: TableSection | 'detail', index: number): number | null {
        const count = this._count();
        if (count === undefined) return null;
        if (section === 'header') return index + 1;
        if (section === 'footer') {
            return this._headerRowCount() + count + this._detailsBefore().open + index + 1;
        }
        const before = this._detailsBefore().before.get(index) ?? 0;
        const position = this._headerRowCount() + this._firstRow() + index + before + 1;
        return section === 'detail' ? position + 1 : position;
    }

    private _headerRowCount(): number {
        return this._hasHeader() ? this._headerRows().length : 0;
    }

    private _footerRowCount(): number {
        return this._hasFooter() ? this._footerRows().length : 0;
    }

    /** Columns that hold rows as selected. */
    private readonly _selecting = computed(() =>
        this._registered().filter(column => column.isRowSelected !== undefined)
    );

    /** Whether a select column holds this row as selected. */
    protected _isSelected(row: T): boolean {
        for (const column of this._selecting()) {
            if (column.isRowSelected?.(row) === true) return true;
        }
        return false;
    }

    /** Whether a header or footer row sticks: all of the section, or this one. */
    private _stickyRow(row: TableSectionRowView<T>, section: 'header' | 'footer'): boolean {
        const all = section === 'header' ? this.stickyHeader() : this.stickyFooter();
        return all || (row.def?.sticky() ?? false);
    }

    /** Classes of a header or footer row, shared by both layouts. */
    protected _sectionRowClasses(
        row: TableSectionRowView<T>,
        section: 'header' | 'footer'
    ): string {
        const base = `${this._block}__row`;
        const classes = `${base} ${base}--${section}`;
        return this._stickyRow(row, section) ? `${classes} ${base}--sticky` : classes;
    }

    /** Classes of a body row, `rowClass` included. */
    protected _bodyRowClasses(view: TableRowView<T>): string {
        const row = view.context.$implicit;
        const index = view.context.index;
        const base = `${this._block}__row`;
        const classes = [base, `${base}--body`];
        // By index, so stripes don't swap as a virtual window moves.
        if (index % 2 === 1) classes.push(`${base}--alternate`);
        if (view.template !== null) classes.push(`${base}--templated`);
        if (this._isSelected(row)) classes.push(`${base}--selected`);
        if (this._isPinned(row, index)) classes.push(`${base}--sticky`, `${base}--pinned`);
        const own = this._rowClasses(row, index);
        if (own) classes.push(own);
        return classes.join(' ');
    }

    /** Detail template of a row showing its detail, else `null`. */
    protected _detailOf(view: TableRowView<T>): TemplateRef<CellContext<T>> | null {
        const detail = this._detail();
        if (!detail) return null;
        return this._isExpanded(view.context.$implicit, view.context.index)
            ? detail.template
            : null;
    }

    protected _trackBy(): (row: T, index: number) => unknown {
        return this.trackBy() ?? (row => row);
    }

    protected _rowClasses(row: T, index: number): string {
        const value = this.rowClass();
        const resolved = typeof value === 'function' ? value(row, index) : value;
        if (!resolved) return '';
        return Array.isArray(resolved) ? resolved.join(' ') : String(resolved);
    }

    /** State the marks and offsets depend on, so the after-render effect reruns on change. */
    private readonly _structure = computed(() => [
        this._bodyViews(),
        this._placeholders(),
        // Each row's answer, as the function may read signals of its own.
        this._bodyViews().map(view => this._isPinned(view.context.$implicit, view.context.index)),
        this._headerRows(),
        this._footerRows(),
        this._registeredRows().map(row => row.sticky()),
        this._hasHeader(),
        this._hasFooter(),
        // Every declared column, as a header row may show one the list leaves out.
        this.columnWidths(),
        this.resizableColumns(),
        this._registered().map(column => [
            column.resizable?.(),
            column.minWidth?.(),
            column.maxWidth?.(),
            columnLabel(column),
            column.sticky(),
            column.stickyEnd(),
            column.align(),
            column.headerTemplate(),
            column.cellTemplate(),
            column.footerTemplate()
        ]),
        this.stickyHeader(),
        this.stickyFooter(),
        this.expanded(),
        this.loading(),
        this._noData(),
        this._detail()
    ]);

    /** Rows the table marks and places, by section, with their columns. */
    private _rowGroups(): (readonly [
        TableSection,
        HTMLElement[],
        (readonly TableColumn<T>[] | null)[]
    ])[] {
        const placeholders = this._rowsOf('placeholder');
        return [
            ...(['header', 'body', 'footer'] as const).map(
                section =>
                    [section, this._rowsOf(section), this._columnsBySection(section)] as const
            ),
            ['body', placeholders, placeholders.map(() => this._shown())] as const
        ];
    }

    /** Rows of this table in a section, outside nested tables. */
    private _rowsOf(section: TableSection | 'placeholder'): HTMLElement[] {
        const element = this._element.nativeElement;
        return Array.from(
            element.querySelectorAll<HTMLElement>(`.${this._block}__row--${section}`)
        ).filter(row => row.closest(`.${this._block}`) === element);
    }

    /** Columns of each rendered row of a section, in document order. */
    private _columnsBySection(section: TableSection): (readonly TableColumn<T>[] | null)[] {
        if (section === 'header') return this._headerRows().map(row => row.columns);
        if (section === 'footer') return this._footerRows().map(row => row.columns);
        // A templated row owns its cells.
        return this._bodyViews().map(view => (view.template ? null : view.columns));
    }

    /** Stamps the table's classes and role onto the cells, keeping the consumer's. */
    private _decorate(): void {
        for (const [section, rows, columnsByRow] of this._rowGroups()) {
            rows.forEach((row, position) => {
                const columns = columnsByRow[position];
                if (!columns) {
                    // A templated row's cells belong to no column.
                    for (const cell of Array.from(row.children))
                        this._stamp(cell, [`${this._block}__cell`], section);
                    return;
                }
                const edges = stickyEdges(
                    columns.map(column => column.sticky()),
                    columns.map(column => column.stickyEnd())
                );
                Array.from(row.children).forEach((cell, index) => {
                    const column = columns[index];
                    if (!column) return;
                    this._markCell(cell, column, index, section, edges);
                    this._sizeCell(cell, column, section);
                    if (section === 'header') this._handle(cell, column);
                });
            });
        }
    }

    /** Whether a column can be resized: its own say, else the table's. */
    private _canResize(column: TableColumn<T>): boolean {
        return column.resizable?.() ?? this.resizableColumns();
    }

    private _minWidth(column: TableColumn<T>): number {
        return column.minWidth?.() ?? DEFAULT_MIN_WIDTH;
    }

    private _maxWidth(column: TableColumn<T>): number {
        return column.maxWidth?.() ?? Infinity;
    }

    private _clampWidth(column: TableColumn<T>, width: number): number {
        return Math.round(
            Math.min(Math.max(width, this._minWidth(column)), this._maxWidth(column))
        );
    }

    /** Width set for a column, or `undefined` for none or one that is no length. */
    private _widthOf(column: TableColumn<T>): number | undefined {
        const width = this.columnWidths()[column.name()];
        return Number.isFinite(width) ? width : undefined;
    }

    /** Writes a column's width: on the header cell when native, else on every cell. */
    private _sizeCell(cell: Element, column: TableColumn<T>, section: TableSection): void {
        if (!(cell instanceof HTMLElement)) return;
        const width = this._widthOf(column);
        const sized = width !== undefined && (section === 'header' || !this._native);
        if (!sized) {
            if (WIDTH_STAMPED.has(cell)) {
                cell.style.width = cell.style.minWidth = cell.style.maxWidth = '';
                cell.style.flex = '';
                WIDTH_STAMPED.delete(cell);
            }
            return;
        }
        const length = `${this._clampWidth(column, width)}px`;
        cell.style.width = cell.style.minWidth = cell.style.maxWidth = length;
        if (!this._native) cell.style.flex = `0 0 ${length}`;
        WIDTH_STAMPED.add(cell);
    }

    /** Name of the column being resized by the pointer. */
    protected readonly _resizing = signal<string | null>(null);

    /** Adds, updates or removes a header cell's resize handle. */
    private _handle(cell: Element, column: TableColumn<T>): void {
        let handle = HANDLES.get(cell);
        if (!this._canResize(column)) {
            handle?.remove();
            HANDLES.delete(cell);
            cell.classList.remove(`${this._block}__cell--resizable`);
            return;
        }
        if (!handle) {
            handle = this._makeHandle(cell);
            HANDLES.set(cell, handle);
        }
        // A cell re-rendered by its template has lost it.
        if (handle.parentElement !== cell) cell.appendChild(handle);
        cell.classList.add(`${this._block}__cell--resizable`);
        handle.dataset['column'] = column.name();
        const width = this._widthOf(column);
        const now = Math.round(width ?? (cell as HTMLElement).getBoundingClientRect().width);
        const max = this._maxWidth(column);
        handle.setAttribute('aria-label', this._resizeLabel(columnLabel(column)));
        handle.setAttribute('aria-valuenow', String(now));
        handle.setAttribute('aria-valuemin', String(this._minWidth(column)));
        if (Number.isFinite(max)) handle.setAttribute('aria-valuemax', String(max));
        else handle.removeAttribute('aria-valuemax');
        handle.setAttribute('aria-valuetext', this._widthText(now));
    }

    private _makeHandle(cell: Element): HTMLElement {
        const handle = cell.ownerDocument.createElement('span');
        handle.className = `${this._block}__resize-handle`;
        handle.setAttribute('role', 'separator');
        handle.setAttribute('aria-orientation', 'vertical');
        handle.tabIndex = 0;
        const columnOf = () => this._byName().get(handle.dataset['column'] ?? '') ?? null;
        handle.addEventListener('pointerdown', event => {
            const column = columnOf();
            if (column) this._dragEdge(event, handle, cell as HTMLElement, column);
        });
        handle.addEventListener('keydown', event => {
            const column = columnOf();
            if (column) this._keyEdge(event, cell as HTMLElement, column);
        });
        handle.addEventListener('dblclick', event => {
            const column = columnOf();
            if (!column) return;
            event.preventDefault();
            this._setWidth(column, null);
            this.columnResize.emit({ column: column.name(), width: null });
        });
        // A press on the edge is no press on the header: a sort button under it stays put.
        handle.addEventListener('click', event => event.stopPropagation());
        return handle;
    }

    /** Whether a cell is laid out right to left: its edge is then on the left. */
    private _rtl(cell: HTMLElement): boolean {
        return getDirection(cell) === 'rtl';
    }

    private _dragEdge(
        event: PointerEvent,
        handle: HTMLElement,
        cell: HTMLElement,
        column: TableColumn<T>
    ): void {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        try {
            handle.setPointerCapture(event.pointerId);
        } catch {
            // No such pointer to capture, as a synthetic event has: the moves come to it anyway.
        }
        const from = event.clientX;
        const start = cell.getBoundingClientRect().width;
        const sign = this._rtl(cell) ? -1 : 1;
        this._resizing.set(column.name());
        const move = (moved: PointerEvent) => {
            this._setWidth(column, start + sign * (moved.clientX - from));
        };
        const end = () => {
            handle.removeEventListener('pointermove', move);
            handle.removeEventListener('pointerup', end);
            handle.removeEventListener('pointercancel', end);
            if (handle.hasPointerCapture?.(event.pointerId)) {
                handle.releasePointerCapture(event.pointerId);
            }
            this._resizing.set(null);
            this.columnResize.emit({
                column: column.name(),
                width: this.columnWidths()[column.name()] ?? null
            });
        };
        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', end);
        handle.addEventListener('pointercancel', end);
    }

    private _keyEdge(event: KeyboardEvent, cell: HTMLElement, column: TableColumn<T>): void {
        // Keys with a modifier are the browser's, such as Alt and Left to go back.
        if (hasModifierKey(event, 'ctrlKey', 'altKey', 'metaKey')) return;
        const now = this._widthOf(column) ?? cell.getBoundingClientRect().width;
        const step = event.shiftKey ? RESIZE_STEP * 4 : RESIZE_STEP;
        // Right to left, the edge is on the left: ← widens.
        const wider = this._rtl(cell) ? 'ArrowLeft' : 'ArrowRight';
        const narrower = this._rtl(cell) ? 'ArrowRight' : 'ArrowLeft';
        let next: number | null;
        switch (event.key) {
            case wider:
                next = now + step;
                break;
            case narrower:
                next = now - step;
                break;
            case 'Home':
                next = this._minWidth(column);
                break;
            case 'End':
                if (!Number.isFinite(this._maxWidth(column))) return;
                next = this._maxWidth(column);
                break;
            case 'Delete':
            case 'Backspace':
                next = null;
                break;
            default:
                return;
        }
        event.preventDefault();
        event.stopPropagation();
        this._setWidth(column, next);
        this.columnResize.emit({
            column: column.name(),
            width: this.columnWidths()[column.name()] ?? null
        });
    }

    /** Sets a column's width within its limits. `null` resets it. */
    private _setWidth(column: TableColumn<T>, width: number | null): void {
        const name = column.name();
        const widths = { ...this.columnWidths() };
        if (width === null) delete widths[name];
        else widths[name] = this._clampWidth(column, width);
        this.columnWidths.set(widths);
    }

    /** Declared columns, in the order they joined. */
    readonly declaredColumns = computed<readonly TableColumn<T>[]>(() => this._registered());

    /** Names of the columns shown, in order. */
    readonly shownColumns = computed<readonly string[]>(() =>
        this._shown().map(column => column.name())
    );

    /** Scroll container of a virtual table, or `null` for the page. */
    private _scroller(): HTMLElement | null {
        return (
            this.scrollContainer() ??
            scrollableAncestor(this._element.nativeElement, { axis: 'block' })
        );
    }

    /** Spacer above the rows, at the window's top edge. */
    private _spacer(): HTMLElement | null {
        const element = this._element.nativeElement;
        const found = element.querySelector<HTMLElement>(`.${this._block}__spacer--before`);
        return found && found.closest(`.${this._block}`) === element ? found : null;
    }

    /** Average height of the rendered rows, detail rows aside. */
    private _measureRows(): void {
        const rows = this._rowsOf('body');
        if (!rows.length) return;
        const total = rows.reduce((sum, row) => sum + row.getBoundingClientRect().height, 0);
        const average = total / rows.length;
        if (average > 0 && Math.abs(average - this._measured()) > 0.5) this._measured.set(average);
    }

    /** Window of rows in view, plus `buffer` either side. */
    private _moveWindow(): void {
        const spacer = this._spacer();
        if (!spacer) return;
        const container = this._scroller();
        const view = this._element.nativeElement.ownerDocument.defaultView;
        const top = container ? container.getBoundingClientRect().top : 0;
        const height = container ? container.clientHeight : (view?.innerHeight ?? 0);
        const extent = this._rowExtent();
        const count = this.rows().length;
        const buffer = wholeOr(this.buffer(), 0);
        // Distance the rows' top is above the view's.
        const scrolled = top - spacer.getBoundingClientRect().top;
        const first = clamp(Math.floor(scrolled / extent) - buffer, 0, count);
        const end = Math.min(count, first + Math.ceil(height / extent) + 2 * buffer);
        const current = this._window();
        if (current.start !== first || current.end !== end) this._window.set({ start: first, end });
    }

    /** Marks one cell, keeping the consumer's classes. */
    private _markCell(
        cell: Element,
        column: TableColumn<T>,
        index: number,
        section: TableSection,
        edges: { lastStart: number; firstEnd: number }
    ): void {
        const base = `${this._block}__cell`;
        const classes = [base, this._columnClass(column), `${base}--align-${column.align()}`];
        if (section !== 'body') classes.push(`${base}--${section}`);
        if (column.sticky()) {
            classes.push(`${base}--sticky`);
            if (index === edges.lastStart) classes.push(`${base}--sticky-edge-start`);
        }
        if (column.stickyEnd()) {
            classes.push(`${base}--sticky-end`);
            if (index === edges.firstEnd) classes.push(`${base}--sticky-edge-end`);
        }
        this._stamp(cell, classes, section);
    }

    /** Returns the class every cell of a column carries. */
    protected _columnClass(column: TableColumn<T>): string {
        return `${this._block}__cell--column-${column.cssName()}`;
    }

    /** Swaps a cell's marks, and gives it a role unless it has its own. */
    private _stamp(cell: Element, classes: readonly string[], section: TableSection): void {
        const previous = STAMPED.get(cell) ?? [];
        const stale = previous.filter(name => !classes.includes(name));
        if (stale.length) cell.classList.remove(...stale);
        cell.classList.add(...classes);
        STAMPED.set(cell, classes);

        // A `<th>` among the rows is a row header: its own role says so.
        if (cell.tagName === 'TH' && section !== 'header') return;
        if (!cell.hasAttribute('role') || ROLE_STAMPED.has(cell)) {
            cell.setAttribute('role', this._cellRole(section));
            ROLE_STAMPED.add(cell);
        }
    }

    /** Role of a cell, which follows the table's role. */
    private _cellRole(section: TableSection): string {
        if (section === 'header') return 'columnheader';
        return this._role === 'grid' || this._role === 'treegrid' ? 'gridcell' : 'cell';
    }

    /** Places stuck cells at the running size of the stuck cells before them. */
    private _place(): void {
        const shown = this._shown();
        const stickyColumns = shown.some(column => column.sticky() || column.stickyEnd());
        const header = this._rowsOf('header');
        const footer = this._rowsOf('footer');
        const pinned = this._rowsOf('body').filter(row =>
            row.classList.contains(`${this._block}__row--pinned`)
        );
        const stickyRows =
            pinned.length > 0 ||
            [...header, ...footer].some(row =>
                row.classList.contains(`${this._block}__row--sticky`)
            );
        // Nothing stuck, and nothing to take away.
        if (!stickyColumns && !stickyRows && !this._placed) return;
        this._placed = stickyColumns || stickyRows;

        // Reads first, then writes, so layout is computed once. Skips nested tables.
        const sections = this._rowGroups().map(
            ([, rows, columnsByRow]) => [rows, columnsByRow] as const
        );
        const measured = new Map<string, HTMLElement>();
        if (stickyColumns) {
            for (const [rows, columnsByRow] of sections) {
                rows.forEach((row, position) => {
                    columnsByRow[position]?.forEach((column, index) => {
                        const cell = row.children[index];
                        const name = column.cssName();
                        // A spanning cell is wider than its column; another row measures it.
                        const spans = cell instanceof HTMLTableCellElement && cell.colSpan > 1;
                        if (cell instanceof HTMLElement && !spans && !measured.has(name)) {
                            measured.set(name, cell);
                        }
                    });
                });
            }
        }
        const widths = new Map(
            [...measured].map(([name, cell]) => [name, cell.getBoundingClientRect().width])
        );
        const heights = new Map<HTMLElement, number>();
        if (stickyRows) {
            for (const row of [...header, ...pinned, ...footer]) {
                heights.set(row, row.getBoundingClientRect().height);
            }
        }

        for (const [rows, columnsByRow] of sections) {
            rows.forEach((row, position) => {
                const columns = columnsByRow[position];
                if (!columns) return;
                const rowWidths = columns.map(column => widths.get(column.cssName()) ?? 0);
                const start = startOffsets(
                    rowWidths,
                    columns.map(column => column.sticky())
                );
                const end = endOffsets(
                    rowWidths,
                    columns.map(column => column.stickyEnd())
                );
                Array.from(row.children).forEach((cell, index) => {
                    this._offset(cell as HTMLElement, start[index] ?? null, end[index] ?? null);
                });
            });
        }

        // Pinned rows stack on under the stuck header rows.
        const underHeader = this._stackRows(header, heights);
        this._stackRows(this._rowsOf('body'), heights, underHeader);
        this._stackRows([...footer].reverse(), heights);
        this._watch(new Set(measured.values()));
    }

    /** Watches the measured cells, so a column that changes width moves the stuck ones after. */
    private _watch(cells: ReadonlySet<HTMLElement>): void {
        for (const [cell, stop] of this._watched) {
            if (cells.has(cell)) continue;
            stop();
            this._watched.delete(cell);
        }
        for (const cell of cells) {
            if (this._watched.has(cell)) continue;
            this._watched.set(
                cell,
                this._resizeObserver.observe(cell, () => this._place())
            );
        }
    }

    /** Writes a cell's inline offsets, or takes away the ones the table wrote. */
    private _offset(cell: HTMLElement, start: number | null, end: number | null): void {
        if (start === null && end === null) {
            if (OFFSET_STAMPED.has(cell)) {
                cell.style.insetInlineStart = '';
                cell.style.insetInlineEnd = '';
                OFFSET_STAMPED.delete(cell);
            }
            return;
        }
        cell.style.insetInlineStart = start === null ? '' : `${start}px`;
        cell.style.insetInlineEnd = end === null ? '' : `${end}px`;
        OFFSET_STAMPED.add(cell);
    }

    /** Stacks the stuck rows of a section from its outer edge in. */
    private _stackRows(
        rows: readonly HTMLElement[],
        heights: ReadonlyMap<HTMLElement, number>,
        start = 0
    ): number {
        let running = start;
        for (const row of rows) {
            const sticky = row.classList.contains(`${this._block}__row--sticky`);
            if (sticky) {
                row.style.setProperty(STICKY_OFFSET, `${running}px`);
                running += heights.get(row) ?? 0;
            } else {
                row.style.removeProperty(STICKY_OFFSET);
            }
        }
        return running;
    }
}
