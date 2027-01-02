import { InjectionToken, Signal } from '@angular/core';
import { DragPoint, DragRef, DropContainerRef } from '@durusu/base/drag-drop';
import { PicklistLabels } from './picklist-config';
import { PicklistItem } from './picklist-item';

/** One of the two lists: `'source'` to choose from, or `'target'` of those chosen. */
export type PicklistSide = 'source' | 'target';

/** Where `reorderSelected()` moves a list's selection. */
export type PicklistReorder = 'up' | 'down' | 'top' | 'bottom';

/** Event emitted by `transferred` when items move from one list to the other. */
export interface PicklistTransfer<T = unknown> {
    /** The items that moved, in their order. */
    readonly items: readonly T[];
    /** The list they left. */
    readonly from: PicklistSide;
    /** The list they joined. */
    readonly to: PicklistSide;
}

/** Event emitted by `reordered` when the order of a list changes. */
export interface PicklistReorderEvent<T = unknown> {
    /** The list whose order changed. */
    readonly side: PicklistSide;
    /** All of its items, in their new order. */
    readonly items: readonly T[];
}

/** Event emitted by `selectionChange` when the selection of a list changes. */
export interface PicklistSelection<T = unknown> {
    /** The list whose selection changed. */
    readonly side: PicklistSide;
    /** The items selected in it now, in the list's order. */
    readonly items: readonly T[];
}

/** Context of a `picklistItem` template. */
export interface PicklistItemContext<T = unknown> {
    /** The item. */
    readonly $implicit: T;
    /** Its text, as `displayWith` gives it. */
    readonly label: string;
    /** The list it is in. */
    readonly side: PicklistSide;
    /** Whether it is selected. */
    readonly selected: boolean;
    /** Whether it stays where it is, as `itemDisabled` says. */
    readonly disabled: boolean;
}

/**
 * Picklist API the panes reach through `DURUSU_PICKLIST`.
 * @docs-private
 */
export interface PicklistRef {
    readonly disabled: Signal<boolean>;
    readonly _filterOn: Signal<boolean>;
    readonly _dragOn: Signal<boolean>;
    readonly _template: Signal<PicklistItem | undefined>;
    readonly _labels: PicklistLabels;
    /** Whether items are compared by `trackBy` key rather than identity. */
    readonly _keyed: Signal<boolean>;
    _display(item: unknown): string;
    _key(item: unknown): unknown;
    _isItemDisabled(item: unknown): boolean;
    _matches(item: unknown, query: string): boolean;
    /** Moves the selection, or these items, to the other list. */
    _transfer(from: PicklistSide, items?: readonly unknown[]): void;
    /** Whether a list can be put in order. */
    _reorders(side: PicklistSide): boolean;
    /** Moves a list's selection a step, or to an end. */
    _reorder(side: PicklistSide, where: PicklistReorder): void;
    /** Handles a drop over a list. */
    _dropped(from: PicklistSide, to: PicklistSide, item: unknown, index: number): void;
    /** Shows or hides each list's drop line as a drag moves. */
    _dragMoved(item: DragRef, over: DropContainerRef | null, point: DragPoint): void;
    _selectionChanged(side: PicklistSide, items: readonly unknown[]): void;
    _containerReady(): void;
}

/**
 * Token through which a picklist's lists reach it.
 * @docs-private
 */
export const DURUSU_PICKLIST = new InjectionToken<PicklistRef>('DurusuPicklist');
