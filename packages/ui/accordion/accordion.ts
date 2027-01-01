import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    contentChildren,
    effect,
    forwardRef,
    input,
    InputSignal,
    InputSignalWithTransform,
    isDevMode,
    model,
    ModelSignal,
    Signal,
    TemplateRef,
    untracked,
    ViewEncapsulation
} from '@angular/core';
import { KeyManager } from '@durusu/base/a11y';
import {
    clamp,
    devWarning,
    optionalBooleanAttribute,
    optionalNumberAttribute
} from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { DURUSU_ACCORDION, injectAccordionConfig } from './accordion-config';
import { headingLevelWarning } from './accordion-errors';
import { AccordionItem } from './accordion-item';
import { AccordionToggle } from './accordion-slots';
import {
    AccordionHeadingLevel,
    AccordionParent,
    AccordionToggleContext,
    AccordionTogglePosition
} from './accordion-types';

/** Values accepted by a boolean input. */
type BooleanInput = boolean | string | null | undefined;

/** Values accepted by a heading level input. */
type HeadingLevelInput = number | string | null | undefined;

/**
 * Maximum number of items whose bodies get the `region` role, per the WAI-ARIA accordion pattern:
 * https://www.w3.org/WAI/ARIA/apg/patterns/accordion/
 */
const MAX_REGIONS = 6;

/** Transforms a heading level input to a whole number from 1 to 6, warning when out of range. */
function headingLevelAttribute(value: HeadingLevelInput): AccordionHeadingLevel | undefined {
    const number = optionalNumberAttribute(value);
    if (number === undefined) return undefined;
    const level = clamp(Math.round(number), 1, 6) as AccordionHeadingLevel;
    if (level !== number && isDevMode()) devWarning(headingLevelWarning(value, level));
    return level;
}

/** Stack of expandable sections, each a `<durusu-accordion-item>`. */
@Component({
    selector: 'durusu-accordion',
    exportAs: 'durusuAccordion',
    template: '<ng-content />',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [{ provide: DURUSU_ACCORDION, useExisting: forwardRef(() => Accordion) }],
    host: {
        '[class]': '_hostClasses()',
        '(keydown)': '_onKeydown($event)'
    }
})
export class Accordion implements AccordionParent {
    private readonly _config = injectAccordionConfig();

    /** Whether several items can be expanded at once. Defaults to the config's value. */
    readonly multiple: InputSignalWithTransform<boolean | undefined, BooleanInput> = input<
        boolean | undefined,
        BooleanInput
    >(undefined, { transform: optionalBooleanAttribute });

    /** Position of each item's toggle. Defaults to the config's value. */
    readonly togglePosition: InputSignal<AccordionTogglePosition | undefined> = input<
        AccordionTogglePosition | undefined
    >(undefined);

    /** Level of the heading around each item's header. Defaults to the config's value. */
    readonly headingLevel: InputSignalWithTransform<
        AccordionHeadingLevel | undefined,
        HeadingLevelInput
    > = input<AccordionHeadingLevel | undefined, HeadingLevelInput>(undefined, {
        transform: headingLevelAttribute
    });

    /** Whether items show their toggle. Defaults to the config's value. */
    readonly showToggle: InputSignalWithTransform<boolean | undefined, BooleanInput> = input<
        boolean | undefined,
        BooleanInput
    >(undefined, { transform: optionalBooleanAttribute });

    /**
     * Value of the expanded item, or of each with `multiple`.
     * An item with no value goes by its index.
     */
    readonly value: ModelSignal<unknown> = model<unknown>(undefined);

    /** Whether the last expanded item can be collapsed. */
    readonly collapsible: InputSignalWithTransform<boolean, BooleanInput> = input<
        boolean,
        BooleanInput
    >(true, { transform: booleanAttribute });

    /** Whether every item is disabled. */
    readonly disabled: InputSignalWithTransform<boolean, BooleanInput> = input<
        boolean,
        BooleanInput
    >(false, { transform: booleanAttribute });

    /** All items inside the accordion, including nested ones. */
    private readonly _descendants = contentChildren(AccordionItem, { descendants: true });

    /** Custom toggle declared directly on the accordion. */
    private readonly _toggleDef = contentChild(AccordionToggle, { descendants: false });

    /** Items that belong to this accordion, in order. */
    readonly items: Signal<readonly AccordionItem[]> = computed(() =>
        this._descendants().filter(item => item._accordion === this)
    );

    /** Items that are expanded. */
    readonly expandedItems: Signal<readonly AccordionItem[]> = computed(() =>
        this.items().filter(item => item.expanded())
    );

    /** @docs-private */
    readonly _multiple: Signal<boolean> = computed(() => this.multiple() ?? this._config.multiple);
    /** @docs-private */
    readonly _togglePosition: Signal<AccordionTogglePosition> = computed(
        () => this.togglePosition() ?? this._config.togglePosition
    );
    /** @docs-private */
    readonly _headingLevel: Signal<AccordionHeadingLevel> = computed(
        () => this.headingLevel() ?? this._config.headingLevel
    );
    /** @docs-private */
    readonly _showToggle: Signal<boolean> = computed(
        () => this.showToggle() ?? this._config.showToggle
    );
    /** @docs-private */
    readonly _toggleTemplate: Signal<TemplateRef<AccordionToggleContext> | null> = computed(
        () => this._toggleDef()?.template ?? null
    );
    /** @docs-private */
    readonly _disabled: Signal<boolean> = this.disabled;
    /** @docs-private */
    readonly _regions: Signal<boolean> = computed(() => this.items().length <= MAX_REGIONS);

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-accordion',
            modifiers: [
                ['multiple', this._multiple()],
                ['disabled', this.disabled()]
            ]
        })
    );

    /** Moves focus between the headers. */
    private readonly _keys = new KeyManager<AccordionItem>({
        items: this.items,
        onActivate: item => item.focus(),
        // Disabled headers stay reachable, as the WAI-ARIA accordion pattern allows.
        skip: () => false,
        wrap: true,
        homeAndEnd: true
    });

    /** Items and their keys as last applied, to tell what changed. */
    private _applied: AppliedState | null = null;

    /** Items known to be expanded, to tell which one is new. */
    private _known: readonly AccordionItem[] = [];

    /** Whether the accordion is writing to its items, whose changes it then ignores. */
    private _writing = false;

    constructor() {
        // Follows `value`, and everything else that opens an item:
        // its `expanded` input, find in page, or arriving expanded.
        effect(() => {
            const state: AppliedState = {
                value: this.value(),
                multiple: this._multiple(),
                items: this.items(),
                keys: this.items().map((item, index) => this._keyOf(item, index))
            };
            this.expandedItems();
            untracked(() => this._reconcile(state));
        });
    }

    /** Expands every item. Only works in a `multiple` accordion. */
    openAll(): void {
        if (!this._multiple()) return;
        for (const item of this.items()) item.open();
    }

    /** Collapses every item that can be collapsed. */
    closeAll(): void {
        for (const item of this.items()) item.close();
    }

    /**
     * Collapses the other items in a single accordion and updates `value`.
     * @docs-private
     */
    _itemChanged(): void {
        if (!this._writing) this._settle();
    }

    /**
     * Whether an item may be collapsed.
     * @docs-private
     */
    _mayClose(item: unknown): boolean {
        if (this.collapsible()) return true;
        const open = this.expandedItems();
        return !(open.length === 1 && open[0] === item);
    }

    /** Gets an item's key in `value`. */
    private _keyOf(item: AccordionItem, index: number): unknown {
        return item.value() ?? index;
    }

    /** Applies a changed `value` or list of items, or else settles what the items changed. */
    private _reconcile(state: AppliedState): void {
        const last = this._applied;
        this._applied = state;
        const { value, multiple, items, keys } = state;
        const same =
            !!last &&
            Object.is(value, last.value) &&
            multiple === last.multiple &&
            sameList(items, last.items) &&
            sameList(keys, last.keys);
        if (value === undefined || same) {
            this._settle();
            return;
        }
        // An index follows its item when others are added or removed.
        const moved = !!last && Object.is(value, last.value) && !sameList(items, last.items);
        const bound = keys.includes(value) ? [value] : keysOf(value);
        const wanted = bound.map(key => {
            const item = moved ? last.items[last.keys.indexOf(key)] : undefined;
            if (!item || item.value() !== undefined) return key;
            const index = items.indexOf(item);
            return index < 0 ? undefined : index;
        });
        const open = items.filter((_item, index) => wanted.includes(keys[index]));
        this._expandOnly(multiple ? open : open.slice(0, 1));
        // A key whose item isn't here yet is kept for it.
        const waiting = wanted.some(key => key !== undefined && !keys.includes(key));
        if (!waiting) this._writeValue();
    }

    /** Leaves one item open in a single accordion, the one opened last, and updates `value`. */
    private _settle(): void {
        const open = this.expandedItems();
        if (sameList(open, this._known) && (this._multiple() || open.length < 2)) return;
        const kept = open.find(item => !this._known.includes(item)) ?? open[0];
        this._expandOnly(this._multiple() || !kept ? open : [kept]);
        this._writeValue();
    }

    /** Expands these items and collapses the others. */
    private _expandOnly(open: readonly AccordionItem[]): void {
        this._writing = true;
        try {
            for (const item of this.items()) item._write(open.includes(item));
        } finally {
            this._writing = false;
        }
        this._known = this.expandedItems();
    }

    /** Updates `value` from the items, if it's bound. */
    private _writeValue(): void {
        const now = this.value();
        if (now === undefined) return;
        const items = this.items();
        const open = this.expandedItems().map(item => this._keyOf(item, items.indexOf(item)));
        const next = this._multiple() ? open : (open[0] ?? null);
        const same =
            Array.isArray(next) && Array.isArray(now) ? sameList(next, now) : Object.is(next, now);
        if (!same) this.value.set(next);
    }

    protected _onKeydown(event: KeyboardEvent): void {
        // Only handle keys from this accordion's own headers.
        const index = this.items().findIndex(item => item._isHeader(event.target));
        if (index < 0) return;
        this._keys.updateActiveItem(index);
        this._keys.onKeydown(event);
    }
}

/** What an accordion last matched its items to. */
interface AppliedState {
    readonly value: unknown;
    readonly multiple: boolean;
    readonly items: readonly AccordionItem[];
    readonly keys: readonly unknown[];
}

/** Lists the keys in a `value`, whether it was written for one item or several. */
function keysOf(value: unknown): readonly unknown[] {
    if (value === null || value === undefined) return [];
    return Array.isArray(value) ? (value as readonly unknown[]) : [value];
}

/** Whether two lists hold the same entries in the same order. */
function sameList(first: readonly unknown[], second: readonly unknown[]): boolean {
    return (
        first.length === second.length &&
        first.every((entry, index) => Object.is(entry, second[index]))
    );
}
