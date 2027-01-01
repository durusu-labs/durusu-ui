import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    forwardRef,
    input,
    model,
    output,
    viewChildren,
    ViewEncapsulation
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { hasModifierKey, isHeldPress } from '@durusu/base/a11y';
import { valueOr } from '@durusu/base/utils';
import { ValueSelection, sameValue } from '@durusu/base/collections';
import { controlForm, ShowErrors } from '@durusu/base/forms';
import { optionalBooleanAttribute, optionalNumberAttribute } from '@durusu/base/utils';
import { OptionAccessor, toOptionRows } from '@durusu/ui/option';
import { Chip } from './chip';
import { ChipContainerBase } from './chip-container';
import { ChipCompareFn, ChipListboxChange, DURUSU_CHIP_CONTAINER } from './chips-types';

/** Component for a set of selectable chips, as a listbox. */
@Component({
    selector: 'durusu-chip-listbox',
    exportAs: 'durusuChipListbox',
    imports: [Chip],
    template: `
        <div
            class="duc-chip-listbox__list"
            role="listbox"
            aria-orientation="horizontal"
            [id]="_listId"
            [attr.aria-label]="ariaLabel() ?? null"
            [attr.aria-labelledby]="ariaLabelledby() ?? null"
            [attr.aria-multiselectable]="multiple()"
            [attr.aria-disabled]="disabled() || null"
            [attr.aria-required]="required() || null"
            [attr.aria-invalid]="errorState() || null"
        >
            <ng-content />
            @for (row of _rows(); track row.key) {
                <durusu-chip [value]="row.value" [disabled]="row.disabled">{{
                    row.label
                }}</durusu-chip>
            }
        </div>
        @if (_collapsible()) {
            <!-- Outside the listbox, whose children must be options. -->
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
        class: 'duc-chip-listbox',
        '[class.duc-chip-listbox--disabled]': 'disabled()',
        '[class.duc-chip-listbox--invalid]': 'errorState()',
        // The inner listbox carries the names.
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null',
        '(focusout)': '_onFocusout($event)'
    },
    providers: [
        {
            provide: NG_VALUE_ACCESSOR,
            useExisting: forwardRef(() => ChipListbox),
            multi: true
        },
        { provide: DURUSU_CHIP_CONTAINER, useExisting: forwardRef(() => ChipListbox) }
    ]
})
export class ChipListbox<V = unknown, T = unknown>
    extends ChipContainerBase
    implements ControlValueAccessor
{
    readonly type = 'listbox';

    /** Selected value, or `null`; with `multiple`, the selected values in pick order. Two-way. */
    readonly value = model<V>(null as V);

    /** Whether several chips can be selected. Set once, since the value changes shape. */
    readonly multiple = input(false, { transform: booleanAttribute });

    /** Maximum number of chips selected with `multiple`; the rest disable when reached. */
    readonly maxLength = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalNumberAttribute
    });

    /** Function that compares two values. Defaults to `===`. */
    readonly compareWith = input(sameValue, { transform: valueOr<ChipCompareFn>(sameValue) });

    /** Whether a choice is required. A required single listbox keeps its choice. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly requiredInput = input(false, { alias: 'required', transform: booleanAttribute });

    /** Whether selected chips show a checkmark. Defaults to the config's value. */
    readonly showCheckmark = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** When an invalid listbox shows its errors. Defaults to the config's value. */
    readonly showErrors = input<ShowErrors>();

    /** Overrides whether the invalid state shows. */
    readonly errorStateInput = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            // eslint-disable-next-line @angular-eslint/no-input-rename
            alias: 'errorState',
            transform: optionalBooleanAttribute
        }
    );

    /** Accessible name of the listbox. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** IDs of the elements that name the listbox. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Items to make chips from, after the projected chips. */
    readonly options = input<readonly T[] | null>(null);

    /** Key or function that gives an item's chip text. Defaults to the item as text. */
    readonly optionLabel = input<OptionAccessor<string> | null>(null);

    /** Key or function that gives an item's chip value. Defaults to the item. */
    readonly optionValue = input<OptionAccessor<unknown> | null>(null);

    /** Key or function that gives whether an item's chip is disabled. */
    readonly optionDisabled = input<OptionAccessor<boolean> | null>(null);

    /** Emits when the user selects or deselects a chip. */
    readonly selectionChange = output<ChipListboxChange<V>>();

    /** Emits when focus leaves the listbox, so a signal form marks it touched. */
    readonly touch = output<void>();

    private readonly _form = controlForm({
        showErrors: () => this.showErrors() ?? this._config.showErrors,
        errorState: this.errorStateInput,
        required: this.requiredInput,
        disabled: this.disabledInput
    });

    readonly disabled = this._form.disabled;

    readonly required = this._form.required;

    readonly errorState = this._form.errorState;

    private readonly _viewChips = viewChildren(Chip);

    /** Rows made from `options`. */
    protected readonly _rows = computed(() =>
        toOptionRows(
            this.options() ?? [],
            this.optionLabel(),
            this.optionValue(),
            this.optionDisabled()
        )
    );

    /** Chip pressed and whether it became selected, for `selectionChange`. */
    private _pressed: { chip: Chip; selected: boolean } | null = null;

    private readonly _selection = new ValueSelection({
        value: this.value,
        multiple: this.multiple,
        compareWith: this.compareWith,
        limit: this.maxLength,
        commit: value => this._commit(value as V)
    });

    private _onChange: (value: V) => void = () => undefined;
    private _onTouched: () => void = () => undefined;

    writeValue(value: V): void {
        this.value.set(value);
    }

    registerOnChange(callback: (value: V) => void): void {
        this._onChange = callback;
    }

    registerOnTouched(callback: () => void): void {
        this._onTouched = callback;
    }

    /** @docs-private */
    _chipRole(): string {
        return 'option';
    }

    /** @docs-private */
    override _isSelected(chip: Chip): boolean {
        return this._selection.has(chip._value());
    }

    /**
     * At `maxLength`, unselected chips are disabled.
     * @docs-private
     */
    override _isChipDisabled(chip: Chip): boolean {
        return this._selection.atLimit() && !this._selection.has(chip._value());
    }

    /** @docs-private */
    override _showsCheckmark(): boolean {
        return this.showCheckmark() ?? this._config.showCheckmark;
    }

    /** @docs-private */
    override _chipClicked(chip: Chip): void {
        this._toggle(chip);
    }

    protected override _ownChips(): readonly Chip[] {
        return this._viewChips();
    }

    /** Space and Enter select; Ctrl+A with `multiple` selects all or none. */
    protected override _onChipKey(chip: Chip, event: KeyboardEvent): boolean {
        if ((event.key === ' ' || event.key === 'Enter') && !hasModifierKey(event)) {
            event.preventDefault();
            // Held down, it would choose and clear in turn.
            if (!isHeldPress(event)) this._toggle(chip);
            return true;
        }
        const selectAll =
            event.key.toLowerCase() === 'a' &&
            (event.ctrlKey || event.metaKey) &&
            !event.altKey &&
            !event.shiftKey;
        if (selectAll && this.multiple()) {
            event.preventDefault();
            this._selectAll();
            return true;
        }
        return false;
    }

    /** Every chip takes focus. */
    protected _takesFocus(): boolean {
        return true;
    }

    /** The first selected chip is the tab stop, as in a native `<select>`. */
    protected override _preferredTabStop(reachable: readonly Chip[]): Chip | undefined {
        return reachable.find(chip => chip.selected());
    }

    /** Marks touched when focus leaves the listbox, not between chips. */
    protected _onFocusout(event: FocusEvent): void {
        if (this._host.contains(event.relatedTarget as Node | null)) return;
        this._onTouched();
        this.touch.emit();
    }

    private _toggle(chip: Chip): void {
        if (chip._disabled()) return;
        const value = chip._value();
        const selected = chip.selected();
        this._pressed = { chip, selected: !selected };
        try {
            if (this.multiple()) {
                this._selection.pick(value);
            } else if (selected) {
                // A required choice stays made.
                if (!this.required()) this._selection.clear();
            } else {
                this._selection.pick(value);
            }
        } finally {
            this._pressed = null;
        }
    }

    /** Selects all enabled chips, or none when all are; disabled chips keep their state. */
    private _selectAll(): void {
        // Only chips disabled by their own input; `maxLength` is applied below.
        const enabled = this._chips().filter(chip => !chip.disabled());
        const first = enabled[0];
        if (!first) return;
        const all = enabled.every(chip => chip.selected());
        const compare = this.compareWith();
        const kept = this._selection
            .values()
            .filter(each => !enabled.some(chip => compare(each, chip._value())));
        // All, in page order, up to `maxLength`; or none.
        const wanted = [...kept, ...enabled.map(chip => chip._value())];
        const max = this.maxLength();
        const next = all
            ? kept
            : max === undefined
              ? wanted
              : wanted.slice(0, Math.max(max, kept.length));
        this._pressed = { chip: first, selected: !all };
        try {
            this._commit(next as V);
        } finally {
            this._pressed = null;
        }
    }

    private _commit(value: V): void {
        this.value.set(value);
        this._onChange(value);
        const pressed = this._pressed;
        if (pressed)
            this.selectionChange.emit({ source: pressed.chip, selected: pressed.selected, value });
    }
}
