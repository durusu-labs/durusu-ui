import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    forwardRef,
    input,
    output,
    viewChildren,
    ViewEncapsulation
} from '@angular/core';
import { OptionAccessor, toOptionRows } from '@durusu/ui/option';
import { Chip } from './chip';
import { ChipContainerBase } from './chip-container';
import { DURUSU_CHIP_CONTAINER } from './chips-types';

/** Component for a list of chips that display information, such as tags. */
@Component({
    selector: 'durusu-chip-set',
    exportAs: 'durusuChipSet',
    imports: [Chip],
    template: `
        <div
            class="duc-chip-set__list"
            [id]="_listId"
            [attr.role]="_role()"
            [attr.aria-label]="ariaLabel() ?? null"
            [attr.aria-labelledby]="ariaLabelledby() ?? null"
            [attr.aria-disabled]="disabled() || null"
        >
            <ng-content />
            @for (row of _rows(); track row.key) {
                <durusu-chip
                    [value]="row.value"
                    [disabled]="row.disabled"
                    [removable]="removable()"
                    (removed)="removed.emit(row.item)"
                    >{{ row.label }}</durusu-chip
                >
            }
        </div>
        @if (_collapsible()) {
            <button
                type="button"
                [class]="_moreClasses()"
                [attr.aria-expanded]="expanded()"
                [attr.aria-controls]="_listId"
                [disabled]="disabled()"
                (click)="_toggleExpanded()"
            >
                <span class="duc-chip__action">
                    <span class="duc-chip__label">{{
                        expanded() ? _labels.less : _labels.more(_hiddenCount())
                    }}</span>
                </span>
            </button>
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'duc-chip-set',
        '[class.duc-chip-set--disabled]': 'disabled()',
        // The inner list carries the names.
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null'
    },
    providers: [{ provide: DURUSU_CHIP_CONTAINER, useExisting: forwardRef(() => ChipSet) }]
})
export class ChipSet<T = unknown> extends ChipContainerBase {
    readonly type = 'set';

    /** Whether every chip is disabled. */
    readonly disabled = this.disabledInput;

    /** Accessible name of the list. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** IDs of the elements that name the list. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Items to make chips from, after the projected chips. */
    readonly items = input<readonly T[] | null>(null);

    /** Key or function that gives an item's chip text. Defaults to the item as text. */
    readonly itemLabel = input<OptionAccessor<string> | null>(null);

    /** Key or function that gives an item's chip value. Defaults to the item. */
    readonly itemValue = input<OptionAccessor<unknown> | null>(null);

    /** Key or function that gives whether an item's chip is disabled. */
    readonly itemDisabled = input<OptionAccessor<boolean> | null>(null);

    /** Whether chips made from `items` are removable. */
    readonly removable = input(false, { transform: booleanAttribute });

    /** Emits the item whose chip was removed. */
    readonly removed = output<T>();

    private readonly _viewChips = viewChildren(Chip);

    /** Rows made from `items`. */
    protected readonly _rows = computed(() =>
        toOptionRows(
            this.items() ?? [],
            this.itemLabel(),
            this.itemValue(),
            this.itemDisabled()
        ).map(row => ({ ...row, item: row.item as T }))
    );

    /** Role of the set: a list, or a group when it holds buttons or links. */
    protected readonly _role = computed(() =>
        this._chips().some(chip => chip._isAction) ? 'group' : 'list'
    );

    /**
     * Role of each chip; buttons and links keep their own.
     * @docs-private
     */
    _chipRole(chip: Chip): string | null {
        return chip._isAction || this._role() === 'group' ? null : 'listitem';
    }

    protected override _ownChips(): readonly Chip[] {
        return this._viewChips();
    }

    /** Only chips that act take focus: removable ones, buttons and links. */
    protected override _takesFocus(chip: Chip): boolean {
        return chip.removable() || chip._isAction;
    }
}
