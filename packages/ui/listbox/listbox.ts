import { NgTemplateOutlet } from '@angular/common';
import {
    afterEveryRender,
    afterNextRender,
    afterRenderEffect,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    contentChildren,
    DestroyRef,
    effect,
    ElementRef,
    forwardRef,
    inject,
    input,
    isDevMode,
    model,
    output,
    signal,
    untracked,
    viewChild,
    viewChildren,
    ViewEncapsulation
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { IdGenerator, isHeldPress, LiveAnnouncer, trackLostFocus } from '@durusu/base/a11y';
import { FormBinding, ShowErrors } from '@durusu/base/forms';
import {
    optionalBooleanAttribute,
    optionalNumberAttribute,
    devWarning,
    textOr,
    valueOr
} from '@durusu/base/utils';
import { isNoneValue, sameValue, ValueSelection } from '@durusu/base/collections';
import { scrollIntoList } from '@durusu/base/scrolling';
import { Checkbox } from '@durusu/ui/checkbox';
import { classMap } from '@durusu/ui/common';
import { BoxedFieldControl, connectToField, FieldContext } from '@durusu/ui/field';
import {
    AnyOption,
    DURUSU_OPTION_PARENT,
    groupOptionRows,
    ListOption,
    OptionCursor,
    OptionAccessor,
    OptionGroup,
    OptionParent,
    OptionRow,
    OptionRowGroup,
    readItemProperty,
    toOptionRows
} from '@durusu/ui/option';
import { injectListboxConfig, injectListboxLabels } from './listbox-config';
import { ListboxEmpty } from './listbox-empty';
import { unnamedListboxWarning } from './listbox-errors';
import { ListboxOption, ListboxOptionContext } from './listbox-option';
import { ListboxChange, ListboxCompareFn } from './listbox-types';

/** Keys that move the active row, which Shift turns into a range. */
const MOVES = new Set(['ArrowUp', 'ArrowDown', 'Home', 'End']);

/** The row the keys are on, and what it held. */
interface ReachedRow {
    readonly option: AnyOption;
    readonly value: unknown;
    readonly index: number;
}

/** Component that lists options on the page, for one choice or several. */
@Component({
    selector: 'durusu-listbox',
    exportAs: 'durusuListbox',
    templateUrl: './listbox.html',
    styleUrl: './listbox.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [NgTemplateOutlet, Checkbox, ListOption, OptionGroup],
    providers: [
        { provide: DURUSU_OPTION_PARENT, useExisting: forwardRef(() => Listbox) },
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Listbox), multi: true }
    ],
    host: {
        '[class]': '_hostClasses()',
        // Name, description and ID go on the inner list, so the host isn't named twice.
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null',
        '[attr.aria-describedby]': 'null',
        '[attr.id]': 'null',
        '(focusin)': '_onFocusin($event)',
        '(focusout)': '_onFocusout($event)'
    }
})
export class Listbox implements BoxedFieldControl, ControlValueAccessor, OptionParent {
    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _announcer = inject(LiveAnnouncer);
    private readonly _field: FieldContext | null;
    private readonly _ids = inject(IdGenerator);
    private readonly _config = injectListboxConfig();

    /** The words the listbox says. */
    protected readonly _labels = injectListboxLabels();

    private readonly _generatedId = this._ids.nextId('duc-listbox');

    /** ID of the list, whose role is `listbox`. Generated when not given. */
    readonly id = input(this._generatedId, { transform: textOr(this._generatedId) });

    /** Items drawn as rows. When `null`, the rows are the `durusu-option`s written inside. */
    readonly options = input<readonly unknown[] | null>(null);

    /** How an item gives its label: a key or a function. Defaults to the item as text. */
    readonly optionLabel = input<OptionAccessor<string> | null>(null);

    /** How an item gives its value: a key or a function. Defaults to the item itself. */
    readonly optionValue = input<OptionAccessor<unknown> | null>(null);

    /** How an item says it can't be chosen: a key or a function. */
    readonly optionDisabled = input<OptionAccessor<boolean> | null>(null);

    /** How an item gives a second line under its label: a key or a function. */
    readonly optionDescription = input<OptionAccessor<string> | null>(null);

    /** How an item gives its group heading: a key or a function. */
    readonly groupBy = input<OptionAccessor<string> | null>(null);

    /** The choice: an option's value, or an array of values when `multiple`. Two-way. */
    readonly value = model<unknown>(null);

    /** Whether several options may be chosen. The value is then an array. */
    readonly multiple = input(false, { transform: booleanAttribute });

    /** Whether a multiple listbox shows a select-all box. Not drawn while `maxLength` is set. */
    readonly showSelectAll = input(false, { transform: booleanAttribute });

    /** Most values a multiple listbox may hold, after which other rows are disabled. */
    readonly maxLength = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalNumberAttribute
    });

    /** Whether a single listbox chooses the row the keys move to. Defaults to the config's. */
    readonly selectionFollowsFocus = input<
        boolean | undefined,
        boolean | string | null | undefined
    >(undefined, { transform: optionalBooleanAttribute });

    /** Whether options are loading: a status line shows under the rows. */
    readonly loading = input(false, { transform: booleanAttribute });

    /** Whether the listbox is disabled, when no form says so. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly disabledInput = input(false, { alias: 'disabled', transform: booleanAttribute });

    /** Whether the listbox is required, besides any validator of its form. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly requiredInput = input(false, { alias: 'required', transform: booleanAttribute });

    /** When an invalid listbox shows its errors. Defaults to the config's value. */
    readonly showErrors = input<ShowErrors>();

    /** Function that compares two values. Defaults to `===`. */
    readonly compareWith = input(sameValue, { transform: valueOr<ListboxCompareFn>(sameValue) });

    /** Accessible name of a listbox outside a field. Inside one, the field's label names it. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** IDs of elements that name the listbox, read before the field's label. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** IDs of the listbox's own descriptions, read before the field's hints or errors. */
    readonly ariaDescribedby = input<string | undefined>(undefined, {
        alias: 'aria-describedby'
    });

    /** Emits when the user chooses, removes or clears. Programmatic writes don't emit. */
    readonly selectionChange = output<ListboxChange>();

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly boxed = true;

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly boxElement = this._host;

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly controlType = 'listbox';

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly labelable = false;

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    readonly useActiveDescendant = false;

    /** The template that draws each row's content, for rows drawn from `options`. */
    protected readonly _optionTemplate = contentChild(ListboxOption);

    /** The template shown in place of the rows when there are none. */
    protected readonly _emptyTemplate = contentChild(ListboxEmpty);

    private readonly _contentOptions = contentChildren(ListOption, { descendants: true });
    private readonly _viewOptions = viewChildren(ListOption);

    /** The element whose role is `listbox`, which also scrolls. */
    private readonly _list = viewChild.required<ElementRef<HTMLElement>>('list');

    /** Form bound to the listbox, whichever kind it is. */
    private readonly _form = new FormBinding(
        this._host,
        () => this.showErrors() ?? this._config.showErrors
    );

    /** ID of the status line, which describes the list while it shows. */
    protected readonly _statusId: string = this._ids.nextId('duc-listbox-status');

    /** Whether the rows are drawn from `options`, rather than written inside. */
    protected readonly _fromData = computed(() => this.options() !== null);

    /** The rows, in the order they are listed: drawn from `options`, or written inside. */
    readonly optionList = computed<readonly AnyOption[]>(() =>
        this._fromData() ? this._viewOptions() : this._contentOptions()
    );

    private readonly _focused = signal(false);

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly focused = this._focused.asReadonly();

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly disabled = computed(() => this._form.disabled() ?? this.disabledInput());

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly required = computed(() => this.requiredInput() || this._form.required());

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly errorState = this._form.errorState;

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly errors = this._form.errors;

    /**
     * Implemented as part of `BoxedFieldControl`. Always false, as rows always show.
     * @docs-private
     */
    readonly empty = signal(false).asReadonly();

    /** Whether a single listbox chooses the row the keys reach. */
    private readonly _followsFocus = computed(
        () =>
            !this.multiple() && (this.selectionFollowsFocus() ?? this._config.selectionFollowsFocus)
    );

    /** The choice, compared, capped at `maxLength` and in row order. */
    private readonly _selection = new ValueSelection({
        value: this.value,
        multiple: this.multiple,
        compareWith: this.compareWith,
        listed: computed(() => this.optionList().map(option => option.value())),
        limit: this.maxLength,
        noneShowsChosen: true,
        commit: value => this._commit(value)
    });

    /** The chosen rows, in the order they are listed. */
    readonly selected = computed(() => this.optionList().filter(option => option.selected()));

    /** The items as rows: their value, label and whether they can be chosen. */
    private readonly _rows = computed<readonly OptionRow[]>(() =>
        toOptionRows(
            this.options() ?? [],
            this.optionLabel(),
            this.optionValue(),
            this.optionDisabled()
        )
    );

    /** The rows under their headings, in the order the headings first come. */
    protected readonly _groups = computed<readonly OptionRowGroup[]>(() =>
        groupOptionRows(this._rows(), this.groupBy())
    );

    /** What stands in for the rows: options on their way, or none at all. */
    protected readonly _status = computed<'loading' | 'empty' | null>(() => {
        if (this.loading()) return 'loading';
        return this.optionList().length > 0 ? null : 'empty';
    });

    /** Rows a select-all takes: those with a value, not disabled by themselves. */
    protected readonly _choosable = computed(() =>
        this.optionList().filter(
            option => !this._disabledItself(option) && !isNoneValue(option.value())
        )
    );

    protected readonly _allChosen = computed(() =>
        this._selection.allSelected(this._choosable().map(option => option.value()))
    );
    protected readonly _someChosen = computed(() =>
        this._selection.someSelected(this._choosable().map(option => option.value()))
    );

    /** Whether the select-all box is drawn: a multiple listbox that asks for it, with no limit. */
    protected readonly _showSelectAll = computed(
        () => this.multiple() && this.showSelectAll() && this.maxLength() === undefined
    );

    /** The listbox's own descriptions, then the field's, then the status line while it shows. */
    protected readonly _describedBy = computed(
        () =>
            [
                this.ariaDescribedby(),
                this._field?.describedBy(),
                this._status() !== null ? this._statusId : null
            ]
                .filter(Boolean)
                .join(' ') || null
    );

    /** The listbox's own labels, followed by the field's. */
    protected readonly _labelledBy = computed(
        () => [this.ariaLabelledby(), this._field?.labelId()].filter(Boolean).join(' ') || null
    );

    /** Tab index of the list, which is the tab stop when no row can take focus. */
    protected readonly _listTabIndex = computed(() =>
        !this.disabled() && this.optionList().length === 0 ? 0 : -1
    );

    /** Classes of the host. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-listbox',
            modifiers: [
                this._focused() && 'focused',
                this.disabled() && 'disabled',
                this.errorState() && 'invalid',
                this.multiple() && 'multiple',
                this.loading() && 'loading'
            ]
        })
    );

    /** Whether the listbox is enabled. No row is active while it is disabled. */
    private readonly _enabled = computed(() => !this.disabled());

    /** The row the keys are on. Disabled rows are skipped, except those the limit disables. */
    private readonly _cursor = new OptionCursor<AnyOption>({
        options: this.optionList,
        shown: this._enabled,
        focus: 'rows',
        homeAndEnd: true,
        allowedModifiers: ['shiftKey'],
        skip: option => this._disabledItself(option),
        reveal: option => this._reveal(option)
    });

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    readonly activeOption = this._cursor.rowActive;

    /** Value of the row a Shift range starts from: the last one chosen on its own. */
    private _anchor: { readonly value: unknown } | null = null;

    /** The row the keys were on when the rows were last drawn, to follow its item. */
    private _reached: ReachedRow | null = null;

    /** Whether a render took the row that had focus. */
    private readonly _focusLost = trackLostFocus(this._host);

    /** Whether Shift was held as a row was pressed, so that the click extends a range. */
    private _shiftPress = false;

    private _onChange: (value: unknown) => void = () => undefined;
    private _onTouched: () => void = () => undefined;

    constructor() {
        this._field = connectToField(this);
        afterEveryRender({ read: () => this._form.sync() });

        // One row is the tab stop: the first chosen, else the last the keys reached, else the
        // first reachable. In the list, it's the row the keys are on, and follows its item.
        effect(() => {
            const options = this.optionList();
            const active = this._cursor.keys.activeItem();
            const focused = this._focused();
            // Tracked, so the effect runs again as values and the choice change.
            const chosen = options.findIndex(option => option.selected());
            const value: unknown = active?.value();
            untracked(() => {
                if (options.length === 0) return;
                const inRows = focused || this._focusLost();
                const to = chosen >= 0 && !inRows ? chosen : this._placeOf(active, value);
                const row = options[to];
                if (row && row !== active) this._cursor.mark(row);
                this._reached = row ? { option: row, value: row.value(), index: to } : null;
            });
        });

        // Focus goes with the row the keys are on, when a render took its row or moved its item.
        afterRenderEffect(() => {
            this.optionList();
            const active = this.activeOption();
            untracked(() => {
                const focused = this._optionOf(this._host.ownerDocument.activeElement);
                if (this._focusLost() || (active && focused && focused !== active)) {
                    this.focus({ preventScroll: true });
                }
            });
        });

        if (isDevMode()) {
            afterNextRender(() => {
                if (!this._field?.labelId() && !this.ariaLabel() && !this.ariaLabelledby()) {
                    devWarning(unnamedListboxWarning());
                }
            });
        }

        inject(DestroyRef).onDestroy(() => this._cursor.destroy());
    }

    /**
     * Focuses the tab-stop row, or the list when it has none.
     * @param options Options for focusing, such as `{ preventScroll: true }`.
     */
    focus(options?: FocusOptions): void {
        const active = this.disabled() ? null : this._cursor.keys.activeItem();
        if (active) active.focus(options);
        else this._list().nativeElement.focus(options);
    }

    /** Chooses every row that can be chosen, in a multiple listbox, up to `maxLength`. */
    selectAll(): void {
        if (!this.multiple() || this.disabled()) return;
        this._addAll(this._choosable());
    }

    /** Clears the choice. */
    clear(): void {
        this._selection.clear();
    }

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    writeValue(value: unknown): void {
        this.value.set(value);
    }

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    registerOnChange(callback: (value: unknown) => void): void {
        this._onChange = callback;
    }

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    registerOnTouched(callback: () => void): void {
        this._onTouched = callback;
    }

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    _isSelected(option: AnyOption): boolean {
        return this._selection.has(option.value());
    }

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    _isOptionDisabled(option: AnyOption): boolean {
        return this.disabled() || (this._selection.atLimit() && !this._isSelected(option));
    }

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    _optionPicked(option: AnyOption): void {
        const index = this.optionList().indexOf(option);
        if (index < 0) return;
        const anchor = this._anchorIndex();
        if (this.multiple() && this._shiftPress && anchor >= 0) {
            this._selectRange(anchor, index);
        } else {
            this._choose(option);
            this._anchor = { value: option.value() };
        }
        this._shiftPress = false;
        this._cursor.mark(option);
    }

    /** Toggles every row that can be chosen, from the select-all box or Ctrl+A. */
    protected _onSelectAll(): void {
        if (this.disabled()) return;
        this._selection.toggleAll(this._choosable().map(option => option.value() as unknown));
    }

    protected _onFocusin(event: FocusEvent): void {
        this._focused.set(true);
        const option = this._optionOf(event.target);
        if (option) this._cursor.mark(option);
    }

    protected _onFocusout(event: FocusEvent): void {
        const next = event.relatedTarget;
        if (next instanceof Node && this._host.contains(next)) return;
        this._focused.set(false);
        this._onTouched();
    }

    protected _onMousedown(event: MouseEvent): void {
        this._shiftPress = event.shiftKey;
        // Shift and a click choose a range, rather than the text under the pointer.
        if (event.shiftKey && this.multiple()) event.preventDefault();
    }

    protected _onKeydown(event: KeyboardEvent): void {
        if (this.disabled()) return;
        const { key } = event;
        const options = this.optionList();
        const active = this._cursor.keys.activeIndex();
        const command = event.ctrlKey || event.metaKey;
        const multiple = this.multiple();

        if ((key === ' ' && !this._cursor.isTyping()) || key === 'Enter') {
            if (command || event.altKey) return;
            // Keeps the page from scrolling on Space.
            event.preventDefault();
            const option = options[active];
            if (!option || isHeldPress(event)) return;
            const anchor = this._anchorIndex();
            if (multiple && event.shiftKey && anchor >= 0) {
                this._selectRange(anchor, active);
            } else {
                this._choose(option);
                this._anchor = { value: option.value() };
            }
            return;
        }

        if (multiple && command && !event.altKey && !event.shiftKey && key.toLowerCase() === 'a') {
            event.preventDefault();
            if (this.maxLength() === undefined) this._onSelectAll();
            return;
        }

        // Ctrl+Shift+Home and End choose the range to the first or last row, per the ARIA pattern.
        if (multiple && command && event.shiftKey && (key === 'Home' || key === 'End')) {
            event.preventDefault();
            const to = key === 'Home' ? 0 : options.length - 1;
            if (to < 0) return;
            this._selectRange(active < 0 ? to : active, to);
            this._cursor.moveTo(to);
            return;
        }

        if (!this._cursor.onKeydown(event)) return;
        const now = this._cursor.keys.activeIndex();
        const moved = MOVES.has(key);
        if (multiple && event.shiftKey && moved) {
            let anchor = this._anchorIndex();
            if (anchor < 0) {
                anchor = active < 0 ? now : active;
                this._anchor = { value: options[anchor]?.value() };
            }
            this._selectRange(anchor, now);
            return;
        }
        if (moved || !event.shiftKey) {
            const option = options[now];
            this._anchor = option ? { value: option.value() } : null;
            if (this._followsFocus() && option && !option.disabled()) this._choose(option);
        }
    }

    /** Context of the `listboxOption` template, for a row drawn from `options`. */
    protected _contextFor(row: OptionRow): ListboxOptionContext {
        return {
            $implicit: row.item,
            label: row.label,
            selected: this._selection.has(row.value),
            disabled: row.disabled
        };
    }

    /** An item's second line, or `''` with none. */
    protected _descriptionOf(item: unknown): string {
        const accessor = this.optionDescription();
        return accessor === null ? '' : String(readItemProperty(item, accessor, '') ?? '');
    }

    /** Chooses a row on its own: the single choice, or one more, or one less, of several. */
    private _choose(option: AnyOption): void {
        if (option.disabled()) return;
        const value: unknown = option.value();
        if (!this.multiple() || isNoneValue(value) || this._selection.has(value)) {
            this._selection.pick(value);
            return;
        }
        this._sayLimit(this._selection.add([value]));
    }

    /** Index of the row a Shift range starts from, or `-1` with none listed now. */
    private _anchorIndex(): number {
        return this._anchor ? this._indexOf(this._anchor.value) : -1;
    }

    /** Index of the row that holds a value, or `-1`. */
    private _indexOf(value: unknown): number {
        const compare = this.compareWith();
        return this.optionList().findIndex(option => {
            const own: unknown = option.value();
            return isNoneValue(value) || isNoneValue(own) ? own === value : compare(own, value);
        });
    }

    /** Index of the row the keys belong on once the rows changed: their item's, else its place's. */
    private _placeOf(active: AnyOption | null, value: unknown): number {
        const options = this.optionList();
        const before = this._reached;
        if (active && (before?.option !== active || before.value === value)) {
            return options.indexOf(active);
        }
        // Data's rows are kept by place, so another item may be in the row by now.
        const moved = before ? this._indexOf(before.value) : -1;
        if (moved >= 0) return moved;
        const from = Math.min(before?.index ?? 0, options.length - 1);
        const free = (option: AnyOption) => !this._disabledItself(option);
        const after = options.findIndex((option, index) => index >= from && free(option));
        return after >= 0 ? after : Math.max(options.findIndex(free), 0);
    }

    /** Adds the rows between two, those that can be chosen, to the choice. */
    private _selectRange(from: number, to: number): void {
        const [low, high] = from <= to ? [from, to] : [to, from];
        this._addAll(this.optionList().slice(low, high + 1));
    }

    private _addAll(options: readonly AnyOption[]): void {
        const values = options
            .filter(option => !this._disabledItself(option))
            .map((option): unknown => option.value());
        this._sayLimit(this._selection.add(values));
    }

    /** Announces that a multiple choice has reached its limit. */
    private _sayLimit(result: 'added' | 'limited' | 'unchanged'): void {
        const limit = this.maxLength();
        if (result === 'limited' && limit !== undefined) {
            this._announcer.announce(this._labels.limit(limit));
        }
    }

    /** Writes the user's change: the value, the form and `selectionChange`. */
    private _commit(value: unknown): void {
        this.value.set(value);
        this._onChange(value);
        this.selectionChange.emit({ source: this, value });
    }

    /** Whether a row is disabled by itself or its group, rather than by the listbox or limit. */
    private _disabledItself(option: AnyOption): boolean {
        return option.disabledInput() || (option.disabled() && !this._isOptionDisabled(option));
    }

    /** Scrolls a row into view within the list only, then focuses it. */
    private _reveal(option: AnyOption): void {
        const list = this._list().nativeElement;
        const row = list.ownerDocument.getElementById(option.id());
        if (row && list.contains(row)) {
            // Keeps the list's padding clear, so an end row shows with its inset.
            const inset = parseFloat(getComputedStyle(list).paddingTop) || 0;
            scrollIntoList(row, list, { inset });
        }
        option.focus({ preventScroll: true });
    }

    /** The row an event happened in, if any. */
    private _optionOf(target: EventTarget | null): AnyOption | undefined {
        const row = target instanceof Element ? target.closest('durusu-option') : null;
        return row ? this.optionList().find(option => option.id() === row.id) : undefined;
    }
}
