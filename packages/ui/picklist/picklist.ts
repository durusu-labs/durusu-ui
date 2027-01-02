import { NgTemplateOutlet } from '@angular/common';
import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    ElementRef,
    forwardRef,
    inject,
    input,
    model,
    output,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { LiveAnnouncer } from '@durusu/base/a11y';
import { DragPoint, DragRef, DropContainerRef } from '@durusu/base/drag-drop';
import { optionalBooleanAttribute, valueOr } from '@durusu/base/utils';
import { IconButton } from '@durusu/ui/button';
import { classMap } from '@durusu/ui/common';
import { matches } from '@durusu/ui/option';
import { injectPicklistConfig, injectPicklistLabels } from './picklist-config';
import { PicklistItem } from './picklist-item';
import { PicklistPane } from './picklist-pane';
import {
    DURUSU_PICKLIST,
    PicklistRef,
    PicklistReorder,
    PicklistReorderEvent,
    PicklistSelection,
    PicklistSide,
    PicklistTransfer
} from './picklist-types';

/** A reorder button: where it moves the selection, its name and the path of its icon. */
interface ReorderStep {
    readonly where: PicklistReorder;
    readonly label: string;
    readonly icon: string;
}

/** Component that moves items between a source list and a target list, and puts both in order. */
@Component({
    selector: 'durusu-picklist',
    exportAs: 'durusuPicklist',
    templateUrl: './picklist.html',
    styleUrl: './picklist.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [NgTemplateOutlet, PicklistPane, IconButton],
    providers: [{ provide: DURUSU_PICKLIST, useExisting: forwardRef(() => Picklist) }],
    host: {
        '[class]': '_hostClasses()',
        role: 'group',
        '[attr.aria-label]': 'ariaLabel() || null',
        '[attr.aria-disabled]': 'disabled() || null'
    }
})
export class Picklist<T = unknown> implements PicklistRef {
    /** Classes of the host. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-picklist',
            modifiers: [
                ['disabled', this.disabled()],
                ['draggable', this._dragOn()]
            ]
        })
    );

    private readonly _config = injectPicklistConfig();
    private readonly _announcer = inject(LiveAnnouncer);
    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /**
     * Labels of the picklist.
     * @docs-private
     */
    readonly _labels = injectPicklistLabels();

    /** Items to choose from. Two-way: written back as a new array on every move. */
    readonly source = model<readonly T[]>([]);

    /** Items chosen, in order. Two-way: written back as a new array on every change. */
    readonly target = model<readonly T[]>([]);

    /** Heading and name of the source list. Defaults to the labels'. */
    readonly sourceLabel = input<string>();

    /** Heading and name of the target list. Defaults to the labels'. */
    readonly targetLabel = input<string>();

    /** Function that returns an item's text, for rows, filter and typeahead. */
    readonly displayWith = input(item => String(item ?? ''), {
        transform: valueOr<(item: T) => string>(item => String(item ?? ''))
    });

    /** Function that returns an item's identity, such as an ID, so new copies keep selection. */
    readonly trackBy = input<(item: T) => unknown>();

    /** Function that returns whether an item is disabled: shown, but not selected or moved. */
    readonly itemDisabled = input(() => false, {
        transform: valueOr<(item: T) => boolean>(() => false)
    });

    /** Whether each list has a filter field. Defaults to the config's. */
    readonly showFilter = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Function that returns whether an item matches the filter. Defaults to its text, whatever its case and accents. */
    readonly filterWith = input<(item: T, query: string) => boolean>();

    /** Whether items drag between the lists and within a list that reorders. Defaults to the config's. */
    readonly dragDrop = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /**
     * Which lists have reorder buttons and Alt+arrow keys: both, one or neither. Defaults to
     * the config's.
     */
    readonly reorder = input<
        boolean | PicklistSide | undefined,
        boolean | string | null | undefined
    >(undefined, { transform: reorderAttribute });

    /** Whether the picklist is disabled. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Accessible name of the picklist. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** Emits when items move from one list to the other. */
    readonly transferred = output<PicklistTransfer<T>>();

    /** Emits when the order of a list changes. */
    readonly reordered = output<PicklistReorderEvent<T>>();

    /** Emits when the selection in a list changes. */
    readonly selectionChange = output<PicklistSelection<T>>();

    /**
     * Template that draws each item.
     * @docs-private
     */
    readonly _template = contentChild(PicklistItem);

    private readonly _sourcePane = viewChild.required<PicklistPane>('sourcePane');
    private readonly _targetPane = viewChild.required<PicklistPane>('targetPane');

    protected readonly _sourceName = computed(() => this.sourceLabel() || this._labels.source);
    protected readonly _targetName = computed(() => this.targetLabel() || this._labels.target);

    /** @docs-private */
    readonly _filterOn = computed(() => this.showFilter() ?? this._config.showFilter);

    /** @docs-private */
    readonly _dragOn = computed(() => this.dragDrop() ?? this._config.dragDrop);

    /** @docs-private */
    readonly _keyed = computed(() => this.trackBy() !== undefined);

    /** Whether each list's move button would move anything. */
    protected readonly _sourceSelected = computed(() => this._sourcePane().selectedItems().length);
    protected readonly _targetSelected = computed(() => this._targetPane().selectedItems().length);

    /** Whether each list's move-all button would move anything. */
    protected readonly _sourceMovable = computed(() => this._movable('source').length);
    protected readonly _targetMovable = computed(() => this._movable('target').length);

    /** The reorder buttons, in the order drawn. */
    protected readonly _steps: readonly ReorderStep[] = [
        { where: 'up', label: this._labels.moveUp, icon: 'm6 15 6-6 6 6' },
        { where: 'top', label: this._labels.moveTop, icon: 'm7 11 5-5 5 5M7 18l5-5 5 5' },
        { where: 'down', label: this._labels.moveDown, icon: 'm6 9 6 6 6-6' },
        { where: 'bottom', label: this._labels.moveBottom, icon: 'm7 6 5 5 5-5M7 13l5 5 5-5' }
    ];

    /** Steps that would change each list's order. */
    private readonly _open = {
        source: computed(() => this._openSteps('source')),
        target: computed(() => this._openSteps('target'))
    };

    /** Moves a list's selection to the other list. */
    moveSelected(from: PicklistSide): void {
        this._transfer(from);
    }

    /** Moves every enabled item shown in a list to the other list. */
    moveAll(from: PicklistSide): void {
        this._move(from, this._movable(from));
    }

    /** Moves a list's selection a step, or to an end. */
    reorderSelected(side: PicklistSide, where: PicklistReorder): void {
        this._reorder(side, where);
    }

    /** Selects every enabled item shown in a list. */
    selectAll(side: PicklistSide): void {
        const pane = this._pane(side);
        pane.select(pane.visible());
    }

    /** Clears one list's selection, or both. */
    clearSelection(side?: PicklistSide): void {
        if (side !== 'target') this._sourcePane().clearSelection();
        if (side !== 'source') this._targetPane().clearSelection();
    }

    /** @docs-private */
    _display(item: unknown): string {
        return this.displayWith()(item as T);
    }

    /** @docs-private */
    _key(item: unknown): unknown {
        const trackBy = this.trackBy();
        return trackBy ? trackBy(item as T) : item;
    }

    /** @docs-private */
    _isItemDisabled(item: unknown): boolean {
        return this.itemDisabled()(item as T);
    }

    /** @docs-private */
    _matches(item: unknown, query: string): boolean {
        const custom = this.filterWith();
        if (custom) return custom(item as T, query);
        return matches('contains', item, query, this._display(item));
    }

    /** @docs-private */
    _transfer(from: PicklistSide, items?: readonly unknown[]): void {
        this._move(from, (items ?? this._pane(from).selectedItems()) as readonly T[]);
    }

    /** @docs-private */
    _reorders(side: PicklistSide): boolean {
        const reorder = this.reorder() ?? this._config.reorder;
        return reorder === true || reorder === side;
    }

    /** @docs-private */
    _reorder(side: PicklistSide, where: PicklistReorder): void {
        if (this.disabled() || !this._reorders(side)) return;
        const pane = this._pane(side);
        const moving = pane.selectedItems() as readonly T[];
        if (!moving.length) return;
        const items = this._items(side);
        const next = this._stepped(side, moving, where);
        if (next.every((item, index) => item === items[index])) return;
        // The focused row redraws with another item, so focus follows its own.
        const focused = pane.focusedItem();
        this._setReordered(side, next);
        if (focused !== undefined) pane.focusItem(focused);
    }

    /** @docs-private */
    _dropped(from: PicklistSide, to: PicklistSide, item: unknown, index: number): void {
        // The list may have changed as the row was dragged: a new copy, or no such item now.
        const key = this._key(item);
        const dragged = this._items(from).find(each => this._key(each) === key);
        if (this.disabled() || dragged === undefined || this._isItemDisabled(dragged)) return;
        // A selected row brings the rest of its selection with it.
        const selected = this._pane(from).selectedItems() as readonly T[];
        const moving = selected.includes(dragged) ? selected : [dragged];

        // The index skips the dragged row. Anchor on the first row from there that stays.
        const set = new Set(moving);
        const shown = this._pane(to)
            .visible()
            .filter(row => row !== dragged) as readonly T[];
        const before = shown.slice(index).find(row => !set.has(row));

        if (from !== to) {
            this._move(from, moving, before);
            return;
        }
        if (!this._reorders(to)) return;
        const items = this._items(to);
        const rest = items.filter(row => !set.has(row));
        const at = before === undefined ? rest.length : rest.indexOf(before);
        const next = [
            ...rest.slice(0, at),
            ...items.filter(row => set.has(row)),
            ...rest.slice(at)
        ];
        if (next.every((row, position) => row === items[position])) return;
        this._setReordered(to, next);
    }

    /** @docs-private */
    _dragMoved(item: DragRef, over: DropContainerRef | null, point: DragPoint): void {
        for (const pane of [this._sourcePane(), this._targetPane()]) {
            pane.markDrop(over && over === pane.container ? over.targetAt(point) : null, item);
        }
    }

    /** @docs-private */
    _selectionChanged(side: PicklistSide, items: readonly unknown[]): void {
        this.selectionChange.emit({ side, items: items as readonly T[] });
    }

    /**
     * Wires both drop containers to each other.
     * @docs-private
     */
    _containerReady(): void {
        const source = this._sourcePane().container;
        const target = this._targetPane().container;
        if (!source || !target) return;
        source.connectedTo = [target];
        target.connectedTo = [source];
    }

    /** Moves items to the other list, at the end or before an item. They arrive selected. */
    private _move(from: PicklistSide, items: readonly T[], before?: T): void {
        if (this.disabled()) return;
        const moving = items.filter(item => !this._isItemDisabled(item));
        const first = moving[0];
        if (first === undefined) return;
        const to = other(from);
        const set = new Set(moving);
        const destination = this._items(to);
        const at = before === undefined ? -1 : destination.indexOf(before);
        const position = at < 0 ? destination.length : at;
        const focused = this._host.contains(this._host.ownerDocument.activeElement);

        this._setItems(
            from,
            this._items(from).filter(item => !set.has(item))
        );
        this._setItems(to, [
            ...destination.slice(0, position),
            ...moving,
            ...destination.slice(position)
        ]);

        this._pane(from).clearSelection();
        this._pane(to).select(moving);
        if (focused) this._pane(to).focusItem(first);
        this.transferred.emit({ items: moving, from, to });
        this._announce(this._labels.moved(moving.length, this._name(to)));
    }

    private _setReordered(side: PicklistSide, items: readonly T[]): void {
        this._setItems(side, items);
        this.reordered.emit({ side, items });
        this._announce(this._labels.reordered(this._name(side)));
    }

    private _movable(side: PicklistSide): readonly T[] {
        if (this.disabled()) return [];
        return (this._pane(side).visible() as readonly T[]).filter(
            item => !this._isItemDisabled(item)
        );
    }

    /** Whether a step would change a list's order. */
    protected _canStep(side: PicklistSide, where: PicklistReorder): boolean {
        return this._open[side]().has(where);
    }

    private _openSteps(side: PicklistSide): ReadonlySet<PicklistReorder> {
        const steps = this._steps.map(step => step.where);
        return new Set(steps.filter(where => this._canReorder(side, where)));
    }

    private _canReorder(side: PicklistSide, where: PicklistReorder): boolean {
        if (this.disabled()) return false;
        const moving = this._pane(side).selectedItems() as readonly T[];
        if (!moving.length) return false;
        const items = this._items(side);
        return this._stepped(side, moving, where).some((item, index) => item !== items[index]);
    }

    /** A list with these items a step or an end along. Items filtered out keep their places. */
    private _stepped(
        side: PicklistSide,
        moving: readonly T[],
        where: PicklistReorder
    ): readonly T[] {
        const items = this._items(side);
        const visible = this._pane(side).visible() as readonly T[];
        const stepped = reorderItems(visible, new Set(moving), where);
        if (visible.length === items.length) return stepped;
        const shown = new Set(visible);
        let place = 0;
        return items.map(item => (shown.has(item) ? (stepped[place++] as T) : item));
    }

    protected _name(side: PicklistSide): string {
        return side === 'source' ? this._sourceName() : this._targetName();
    }

    private _pane(side: PicklistSide): PicklistPane {
        return side === 'source' ? this._sourcePane() : this._targetPane();
    }

    /**
     * Items of a side. A model has no transform, so null is taken as none here.
     * @docs-private
     */
    protected _items(side: PicklistSide): readonly T[] {
        return (side === 'source' ? this.source() : this.target()) ?? [];
    }

    private _setItems(side: PicklistSide, items: readonly T[]): void {
        if (side === 'source') this.source.set(items);
        else this.target.set(items);
    }

    private _announce(message: string): void {
        void this._announcer.announce(message, 'polite');
    }
}

/** Transforms the `reorder` input: one list's name as it is, anything else as a boolean. */
function reorderAttribute(
    value: boolean | string | null | undefined
): boolean | PicklistSide | undefined {
    return value === 'source' || value === 'target' ? value : optionalBooleanAttribute(value);
}

function other(side: PicklistSide): PicklistSide {
    return side === 'source' ? 'target' : 'source';
}

/** Returns the list with the moving items a step up or down, or at an end. Blocks keep shape. */
export function reorderItems<T>(
    items: readonly T[],
    moving: ReadonlySet<T>,
    where: PicklistReorder
): T[] {
    const chosen = items.filter(item => moving.has(item));
    const rest = items.filter(item => !moving.has(item));
    if (where === 'top') return [...chosen, ...rest];
    if (where === 'bottom') return [...rest, ...chosen];

    const next = [...items];
    const chosenAt = (index: number) => {
        const item = next[index];
        return item !== undefined && moving.has(item);
    };
    const swap = (first: number, second: number) => {
        const held = next[first];
        const swapped = next[second];
        if (held === undefined || swapped === undefined) return;
        next[first] = swapped;
        next[second] = held;
    };
    if (where === 'up') {
        for (let index = 1; index < next.length; index++) {
            if (chosenAt(index) && !chosenAt(index - 1)) swap(index - 1, index);
        }
    } else {
        for (let index = next.length - 2; index >= 0; index--) {
            if (chosenAt(index) && !chosenAt(index + 1)) swap(index, index + 1);
        }
    }
    return next;
}
