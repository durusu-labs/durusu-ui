import { InjectionToken, Signal, TemplateRef } from '@angular/core';
import { AccordionItem } from './accordion-item';

/** Possible positions of an item's toggle in its header. */
export type AccordionTogglePosition = 'before' | 'after';

/** Context of a custom toggle template, `ng-template[accordionToggle]`. */
export interface AccordionToggleContext {
    /** Whether the item is expanded. Alias of `expanded` for `let-open`. */
    $implicit: boolean;
    /** Whether the item is expanded. */
    expanded: boolean;
    /** Whether the item is disabled. */
    disabled: boolean;
}

/** Possible levels of the heading around each item's header. */
export type AccordionHeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Accordion API used by its items.
 * @docs-private
 */
export interface AccordionParent {
    /** Whether several items can be expanded at once. */
    readonly _multiple: Signal<boolean>;
    /** Position of each item's toggle. */
    readonly _togglePosition: Signal<AccordionTogglePosition>;
    /** Level of the heading around each item's header. */
    readonly _headingLevel: Signal<AccordionHeadingLevel>;
    /** Whether the items show their toggle. */
    readonly _showToggle: Signal<boolean>;
    /** Custom toggle for items without their own. */
    readonly _toggleTemplate: Signal<TemplateRef<AccordionToggleContext> | null>;
    /** Whether every item is disabled. */
    readonly _disabled: Signal<boolean>;
    /** Whether the items' bodies have the `region` role. */
    readonly _regions: Signal<boolean>;
    /** Notifies the accordion that an item was expanded or collapsed. */
    _itemChanged(): void;
    /** Whether an item may be collapsed. */
    _mayClose(item: unknown): boolean;
}

/**
 * Item that a part belongs to.
 * @docs-private
 */
export const DURUSU_ACCORDION_ITEM = new InjectionToken<AccordionItem>('DURUSU_ACCORDION_ITEM');
