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
    DestroyRef,
    effect,
    ElementRef,
    forwardRef,
    inject,
    Injector,
    input,
    isDevMode,
    model,
    output,
    signal,
    TemplateRef,
    untracked,
    viewChild,
    viewChildren,
    ViewContainerRef,
    ViewEncapsulation
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { hasModifierKey, IdGenerator, isComposingEvent, LiveAnnouncer } from '@durusu/base/a11y';
import {
    ConnectedPanel,
    connectedFlipChain,
    PanelConfig,
    PanelRef,
    bindOpen
} from '@durusu/base/overlay';
import {
    devWarning,
    fold,
    ManagedTimeout,
    normalizeClasses,
    optionalBooleanAttribute,
    textOr,
    valueOr
} from '@durusu/base/utils';
import { FormBinding, ShowErrors } from '@durusu/base/forms';
import { isNoneValue, sameValue, ValueSelection } from '@durusu/base/collections';
import { getDirection } from '@durusu/base/bidi';
import { Chip, ChipContainer, DURUSU_CHIP_CONTAINER } from '@durusu/ui/chips';
import { classMap, Size } from '@durusu/ui/common';
import { BoxedFieldControl, connectToField, FieldContext } from '@durusu/ui/field';
import { connectToInputGroup, InputGroupContext } from '@durusu/ui/input-group';
import {
    AnyOption,
    DURUSU_OPTION_PARENT,
    groupOptionRows,
    labelOf,
    ListOption,
    matches,
    OptionCursor,
    OptionGroup,
    OptionAccessor,
    OptionFilter,
    OptionParent,
    OptionRow,
    OptionRowGroup,
    readItemProperty,
    segments,
    toOptionRows
} from '@durusu/ui/option';
import { CircularProgress } from '@durusu/ui/circular-progress';
import { injectComboboxConfig, injectComboboxLabels } from './combobox-config';
import { unnamedComboboxWarning } from './combobox-errors';
import { ComboboxOption } from './combobox-option';
import {
    ComboboxChange,
    ComboboxCloseReason,
    ComboboxCompareFn,
    ComboboxCreated,
    ComboboxCreateFn
} from './combobox-types';

/** Time typing must rest before the match count is announced. */
const ANNOUNCE_DELAY = 500;

/** Value of the create row; matches no item, so it's never chosen. */
const CREATE = Object.freeze({ durusuComboboxCreate: true });

/** Selector for elements in the field's box that handle clicks themselves. */
const INTERACTIVE = 'a, button, input, select, textarea, [tabindex]';

/** No appearance or colour of its own, so the chips take their defaults. */
const NO_CHIP_STYLE = signal(undefined).asReadonly();

/** Chosen value shown as a chip, with its label. */
interface ChosenChip {
    readonly value: unknown;
    readonly label: string;
}

/** Component for a text input that filters a list of options and chooses one or several. */
@Component({
    selector: 'durusu-combobox',
    exportAs: 'durusuCombobox',
    templateUrl: './combobox.html',
    styleUrl: './combobox.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [NgTemplateOutlet, Chip, ListOption, OptionGroup, CircularProgress],
    providers: [
        { provide: DURUSU_OPTION_PARENT, useExisting: forwardRef(() => Combobox) },
        // The chips form a grid: a row each, a focusable cell, and keys handed back here.
        { provide: DURUSU_CHIP_CONTAINER, useFactory: () => inject(Combobox)._chipContainer },
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Combobox), multi: true }
    ],
    host: {
        '[class]': '_hostClasses()',
        // The input carries the combobox's ID, name and description.
        '[attr.id]': 'null',
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null',
        '[attr.aria-describedby]': 'null',
        '(focusin)': '_focused.set(true)',
        '(focusout)': '_onFocusOut($event)'
    }
})
export class Combobox implements BoxedFieldControl, ControlValueAccessor, OptionParent {
    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _injector = inject(Injector);
    private readonly _announcer = inject(LiveAnnouncer);
    private readonly _field: FieldContext | null;
    private readonly _group: InputGroupContext | null;
    private readonly _ids = inject(IdGenerator);
    private readonly _config = injectComboboxConfig();

    /** Text used by the combobox. */
    protected readonly _labels = injectComboboxLabels();

    private readonly _generatedId = this._ids.nextId('duc-combobox');

    /** ID of the input, which the field's label is `for`. Generated when not given. */
    readonly id = input(this._generatedId, { transform: textOr(this._generatedId) });

    /** Items to choose from. */
    readonly options = input([], { transform: valueOr<readonly unknown[]>([]) });

    /** Key or function that gives an item's label. Defaults to the item as text. */
    readonly optionLabel = input<OptionAccessor<string> | null>(null);

    /** Key or function that gives an item's value. Defaults to the item. */
    readonly optionValue = input<OptionAccessor<unknown> | null>(null);

    /** Key or function that gives whether an item is disabled. */
    readonly optionDisabled = input<OptionAccessor<boolean> | null>(null);

    /** Key or function that gives an item's second line, such as an email address. */
    readonly optionDescription = input<OptionAccessor<string> | null>(null);

    /** Key or function that gives an item's group heading. */
    readonly groupBy = input<OptionAccessor<string> | null>(null);

    /** Chosen value, or an array of values when `multiple`. Supports two-way binding. */
    readonly value = model<unknown>(null);

    /** Whether several items can be chosen, as chips. Set once, since the value changes shape. */
    readonly multiple = input(false, { transform: booleanAttribute });

    /** Placeholder of the empty input. */
    readonly placeholder = input('', { transform: valueOr('') });

    /** How items match the typed text. Defaults to the config's value. */
    readonly filter = input<OptionFilter | undefined>(undefined);

    /** Whether items are loading: a spinner replaces the chevron and the panel says so. */
    readonly loading = input(false, { transform: booleanAttribute });

    /** Function that makes an item from unmatched typed text, offered as an "Add" row. */
    readonly createWith = input<ComboboxCreateFn | null>(null);

    /** Function that compares two values. Defaults to `===`. */
    readonly compareWith = input(sameValue, { transform: valueOr<ComboboxCompareFn>(sameValue) });

    /** Whether a button clears the choice and the typed text. Defaults to the config's value. */
    readonly showClear = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Whether a click in the input opens the panel. Defaults to the config's value. */
    readonly openOnClick = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Whether the combobox is disabled. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly disabledInput = input(false, { alias: 'disabled', transform: booleanAttribute });

    /** Whether the combobox is required. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly requiredInput = input(false, { alias: 'required', transform: booleanAttribute });

    /** When an invalid combobox shows its errors. Defaults to the config's value. */
    readonly showErrors = input<ShowErrors>();

    /** Classes added to the overlay pane, for scoped theming. Defaults to the config's value. */
    readonly panelClass = input<string | readonly string[] | undefined>(undefined);

    /** Width of the panel in pixels, never narrower than the field. */
    readonly panelWidth = input<number | undefined>(undefined);

    /** Accessible name of a combobox outside a field. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** IDs of the elements that name the combobox, read before the field's label. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** IDs of the combobox's descriptions, read before the field's hints or errors. */
    readonly ariaDescribedby = input<string | undefined>(undefined, {
        alias: 'aria-describedby'
    });

    /** Emits when the user chooses, removes, creates or clears. */
    readonly selectionChange = output<ComboboxChange>();

    /** Emits the typed text once typing rests, for server-side filtering. */
    readonly queryChange = output<string>();

    /** Emits when an item made by `createWith` is chosen. */
    readonly created = output<ComboboxCreated>();

    /** Whether the panel is open. Two-way. An open it refuses, as while disabled, sets this back to `false`. */
    readonly openState = model(false, { alias: 'open' });

    /** Emits once the panel has finished entering. */
    readonly opened = output<void>();

    /** Emits once the panel has finished leaving, with the reason it closed. */
    readonly closed = output<ComboboxCloseReason>();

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
     * Size of the combobox's own box: its field's, or else the config's.
     * @docs-private
     */
    readonly size = computed<Size>(() => this._field?.size() ?? this._config.size);

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly labelable = true;

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly controlType = 'combobox';

    /**
     * Implemented as part of `OptionParent`. Rows take no focus.
     * @docs-private
     */
    readonly useActiveDescendant = true;

    /** Template that draws each row's content. */
    protected readonly _optionTemplate = contentChild(ComboboxOption);

    private readonly _input = viewChild.required<ElementRef<HTMLInputElement>>('input');
    private readonly _panelTemplate = viewChild.required<TemplateRef<unknown>>('panel');

    /** Rows in the panel, including the create row. */
    private readonly _optionRefs = viewChildren(ListOption);

    /** Chips, in order. */
    private readonly _chipViews = viewChildren(Chip);

    /** Form bound to the combobox. */
    private readonly _form = new FormBinding(
        this._host,
        () => this.showErrors() ?? this._config.showErrors
    );

    /** ID of the panel's list. */
    protected readonly _listId: string = this._ids.nextId('duc-combobox-list');

    /** Value of the create row. */
    protected readonly _create = CREATE;

    private readonly _panelOpen = signal(false);

    /** Whether the panel is open. */
    readonly panelOpen = this._panelOpen.asReadonly();

    /**
     * Whether focus is in the input or on a chip.
     * @docs-private
     */
    readonly _focused = signal(false);

    /**
     * Implemented as part of `BoxedFieldControl`. Stays focused while the panel is open.
     * @docs-private
     */
    readonly focused = computed(() => this._focused() || this._panelOpen());

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly disabled = computed(() => this._form.disabled() ?? this.disabledInput());

    /**
     * Chip container: a grid whose chips are never tab stops.
     * @docs-private
     */
    readonly _chipContainer: ChipContainer = {
        type: 'grid',
        disabled: this.disabled,
        appearance: NO_CHIP_STYLE,
        color: NO_CHIP_STYLE,
        _chipRole: () => 'row',
        _tabIndex: () => null,
        _isSelected: () => false,
        _isChipDisabled: () => false,
        _showsCheckmark: () => false,
        _chipClicked: () => undefined,
        _chipFocused: () => undefined,
        _chipKeydown: (chip, event) => {
            this._onChipKeydown(event, chip);
        },
        _chipRemoving: (chip, key) => {
            this._chipRemoving(chip, key);
        }
    };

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

    private readonly _query = signal('');

    /** Typed filter text; `''` while the input shows the choice. */
    readonly query = this._query.asReadonly();

    private readonly _filter = computed(() => this.filter() ?? this._config.filter);

    /** Chosen values, in the order chosen. */
    private readonly _selection = new ValueSelection({
        value: this.value,
        multiple: this.multiple,
        compareWith: this.compareWith,
        commit: value => this._commit(value)
    });

    /** Every item as a row. */
    private readonly _rows = computed<readonly OptionRow[]>(() =>
        toOptionRows(this.options(), this.optionLabel(), this.optionValue(), this.optionDisabled())
    );

    /** Rows that match the typed text. */
    private readonly _matching = computed(() => {
        const filter = this._filter();
        const query = this._query();
        return this._rows().filter(row => matches(filter, row.item, query, row.label));
    });

    /** Matching items, as the panel lists them. */
    readonly filtered = computed<readonly unknown[]>(() => this._matching().map(row => row.item));

    /** Matching rows under their headings. */
    protected readonly _groups = computed<readonly OptionRowGroup[]>(() =>
        groupOptionRows(this._matching(), this.groupBy())
    );

    /** Text the create row offers, when typed text matches no label exactly. */
    protected readonly _createText = computed(() => {
        const text = this._query().trim();
        if (!this.createWith() || text === '' || this.loading()) return null;
        const wanted = fold(text);
        const listed = [...this._rows(), ...this._chips()];
        return listed.some(each => fold(each.label) === wanted) ? null : text;
    });

    /** Whether the list has a match or a create row. */
    protected readonly _hasRows = computed(
        () => this._matching().length > 0 || !!this._createText()
    );

    /** Status shown in place of the rows: loading, or no match. */
    protected readonly _status = computed<'loading' | 'empty' | null>(() => {
        if (this.loading()) return 'loading';
        return this._matching().length === 0 && !this._createText() ? 'empty' : null;
    });

    /** Labels kept from picks, for values whose items left `options`. */
    private readonly _known = signal<readonly ChosenChip[]>([]);

    /** Returns a value's label: its item's, one kept from a pick, or the value as text. */
    private readonly _labelFor = (value: unknown): string => {
        const compare = this.compareWith();
        const row = this._rows().find(
            each => !isNoneValue(each.value) && compare(each.value, value)
        );
        if (row) return row.label;
        const known = this._known().find(each => compare(each.value, value));
        if (known) return known.label;
        return this.optionValue() === null ? labelOf(value, this.optionLabel()) : String(value);
    };

    /** Chosen values as chips, when `multiple`. */
    protected readonly _chips = computed<readonly ChosenChip[]>(() =>
        this.multiple()
            ? this._selection.values().map(value => ({ value, label: this._labelFor(value) }))
            : []
    );

    /** Text of the input while nothing is typed: the choice's label. */
    private readonly _displayText = computed(() => {
        if (this.multiple()) return '';
        const value = this._selection.values()[0];
        return value === undefined ? '' : this._labelFor(value);
    });

    /** Implemented as part of `BoxedFieldControl`. Whether nothing is chosen or typed. */
    readonly empty = computed(() => this._selection.empty() && this._query() === '');

    /** Whether the clear button shows. */
    protected readonly _showClear = computed(
        () =>
            (this.showClear() ?? this._config.showClear) &&
            (!this._selection.empty() || this._query() !== '') &&
            !this.disabled()
    );

    /** IDs of the combobox's descriptions, then the field's. */
    protected readonly _describedBy = computed(
        () =>
            [this.ariaDescribedby(), this._field?.describedBy(), this._group?.describedBy()]
                .filter(Boolean)
                .join(' ') || null
    );

    /** IDs that label the input; custom labels come before the field's. */
    protected readonly _labelledBy = computed(() => {
        const own = this.ariaLabelledby();
        if (!own) return null;
        return [own, this._field?.labelId(), this._group?.labelId()].filter(Boolean).join(' ');
    });

    /** IDs that label the listbox. */
    protected readonly _listLabelledBy = computed(
        () =>
            [this.ariaLabelledby(), this._field?.labelId(), this._group?.labelId()]
                .filter(Boolean)
                .join(' ') || null
    );

    /** Classes on the host. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-combobox',
            modifiers: [
                this._group ? 'bare' : 'boxed',
                !this._group && this.size(),
                this.focused() && 'focused',
                this.disabled() && 'disabled',
                this.errorState() && 'invalid',
                this.empty() && 'empty',
                this.multiple() && 'multiple',
                this.loading() && 'loading',
                this._panelOpen() && 'open'
            ]
        })
    );

    /** Row the arrow keys are on; skips disabled rows and has no typeahead. */
    private readonly _cursor = new OptionCursor<AnyOption>({
        options: this._optionRefs,
        shown: this._panelOpen,
        focus: 'input',
        typeahead: false,
        wrap: true
    });

    /**
     * Implemented as part of `OptionParent`. Row painted as active.
     * @docs-private
     */
    readonly activeOption = this._cursor.rowActive;

    /** ID of the active row, for `aria-activedescendant`. */
    protected readonly _activeId = this._cursor.activeId;

    /** Side of the field the panel opened on. */
    protected readonly _placement = signal<'below' | 'above'>('below');

    /** Whether text was typed since the last choice. */
    private _typing = false;

    /** Text `queryChange` last emitted. */
    private _searched = '';

    /** Whether the arrow keys moved since the last keystroke. */
    private _navigated = false;

    /** Where the arrow keys put the active row when they open the panel. */
    private _openAt: 'first' | 'last' | null = null;

    /** Reason the panel is closing, emitted by `closed`. */
    private _closeReason: ComboboxCloseReason = undefined;

    private readonly _searchTimer = new ManagedTimeout();
    private readonly _announceTimer = new ManagedTimeout();

    private _onChange: (value: unknown) => void = () => undefined;
    private _onTouched: () => void = () => undefined;

    private readonly _panel = new ConnectedPanel({
        injector: this._injector,
        // Reduced motion keeps the fade and drops the rise.
        panelSelector: '.duc-combobox__panel',
        content: {
            template: () => this._panelTemplate(),
            viewContainer: inject(ViewContainerRef)
        },
        buildConfig: () => this._buildPanelConfig(),
        isStale: () => this._panelClasses() !== this._builtClasses,
        lightDismiss: {
            outsidePointer: true,
            // A press in the field belongs to the combobox.
            exclude: () => [this._origin()],
            onDismiss: () => this._close('click')
        },
        onCreate: (panelRef, onStop) => this._onPanelCreated(panelRef, onStop),
        onOpened: () => {
            if (!this._destroyed) this.opened.emit();
        },
        onClosed: () => this._onPanelClosed()
    });

    /** Animation phase of the panel. */
    protected readonly _phase = this._panel.animationState;

    /** Panel classes the cached pane was built with; a change rebuilds it. */
    private _builtClasses = '';

    /** Whether the combobox is destroyed, since the panel may still be leaving. */
    private _destroyed = false;

    constructor() {
        this._group = connectToInputGroup(this);
        this._field = this._group ? null : connectToField(this);
        afterEveryRender({ read: () => this._form.sync() });

        // Shows the choice's label while nothing is typed.
        afterRenderEffect({
            write: () => {
                const text = this._displayText();
                untracked(() => {
                    if (this._typing) return;
                    const element = this._input().nativeElement;
                    if (element.value !== text) element.value = text;
                });
            }
        });

        // Activates the first match of a new list, unless the arrow keys moved.
        effect(() => {
            this._optionRefs();
            untracked(() => {
                if (this._panelOpen() && this._typing && !this._navigated)
                    this._cursor.moveToFirst();
            });
        });

        // Closes the panel when there's nothing to list, load or type.
        effect(() => {
            if (this._panelOpen() && !this._hasContent()) untracked(() => this._close('empty'));
        });

        // Announces the match count once typing rests, since focus stays in the input.
        effect(() => {
            const count = this._matching().length + (this._createText() ? 1 : 0);
            const query = this._query();
            const status = this._status();
            untracked(() => {
                this._announceTimer.cancel();
                if (!this._panelOpen() || query.trim() === '' || status === 'loading') return;
                this._announceTimer.schedule(
                    () => this._announcer.announce(this._labels.results(count)),
                    ANNOUNCE_DELAY
                );
            });
        });

        // Closes the panel when disabled while open.
        effect(() => {
            if (this.disabled()) untracked(() => this._close(undefined));
        });

        afterNextRender(() => this._wireBox());

        if (isDevMode()) {
            afterNextRender(() => {
                if (
                    !this._field?.labelId() &&
                    !this._group?.labelId() &&
                    !this.ariaLabel() &&
                    !this.ariaLabelledby()
                ) {
                    devWarning(unnamedComboboxWarning());
                }
            });
        }

        inject(DestroyRef).onDestroy(() => {
            this._destroyed = true;
            this._searchTimer.cancel();
            this._announceTimer.cancel();
            this._cursor.destroy();
            this._panel.dispose();
        });
        bindOpen({
            open: this.openState,
            shown: this._panelOpen,
            show: () => this.open(),
            hide: () => this.close()
        });
    }

    /** Opens the panel, unless disabled or empty. */
    open(): void {
        untracked(() => {
            if (this._panelOpen() || this.disabled() || !this._hasContent()) return;
            this._panelOpen.set(true);
            this._navigated = false;
            const start = this._openAt;
            this._openAt = null;
            this._panel.open({
                // Measured on each open, since the field may have changed width.
                width: Math.max(
                    this.panelWidth() ?? 0,
                    this._origin().getBoundingClientRect().width
                ),
                afterRender: () => {
                    if (start) {
                        this._navigate(start === 'first' ? 1 : -1);
                        return;
                    }
                    const chosen = this._chosenOption();
                    if (chosen) this._cursor.moveTo(chosen);
                    else if (this._typing) this._cursor.moveToFirst();
                }
            });
        });
    }

    /** Closes the panel. */
    close(): void {
        this._close(undefined);
    }

    /** Toggles the panel. */
    toggle(): void {
        if (this._panelOpen()) this._close('click');
        else this.open();
    }

    /**
     * Focuses the input.
     * @param options Focus options, such as `{ preventScroll: true }`.
     */
    focus(options?: FocusOptions): void {
        this._input().nativeElement.focus(options);
    }

    /** Clears the choice and the typed text. */
    clear(): void {
        this._resetText('');
        this._selection.clear();
    }

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    writeValue(value: unknown): void {
        this._typing = false;
        this._query.set('');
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
     * Implemented as part of `OptionParent`. Whether an option's value is chosen.
     * @docs-private
     */
    _isSelected(option: AnyOption): boolean {
        return this._isValueSelected(option.value());
    }

    /**
     * Implemented as part of `OptionParent`. Handles a picked row.
     * @docs-private
     */
    _optionPicked(option: AnyOption): void {
        const value: unknown = option.value();
        if (value === CREATE) {
            this._createFromQuery();
            return;
        }
        const row = this._rows().find(each => each.value === value);
        this._choose(value, row?.label ?? option.viewValue);
    }

    /**
     * Implemented as part of `OptionParent`. Activates the hovered row without scrolling.
     * @docs-private
     */
    _optionHovered(option: AnyOption): void {
        if (this._panelOpen()) this._cursor.mark(option);
    }

    /** Whether a value is chosen. */
    protected _isValueSelected(value: unknown): boolean {
        return value !== CREATE && this._selection.has(value);
    }

    /** Returns an item's second line, or `''`. */
    protected _descriptionOf(item: unknown): string {
        const accessor = this.optionDescription();
        return accessor === null ? '' : String(readItemProperty(item, accessor, '') ?? '');
    }

    /** Splits the label where it matches the query. */
    protected _segments(label: string) {
        return segments(label, this._query(), this._filter());
    }

    /** Chooses a value; a single choice closes the panel. */
    private _choose(value: unknown, label: string): void {
        this._remember(value, label);
        if (this.multiple()) {
            this._resetText('');
            this._selection.pick(value);
            return;
        }
        this._resetText(label);
        this._selection.pick(value);
        this._close('select');
    }

    private _createFromQuery(): void {
        const text = this._createText();
        const create = this.createWith();
        if (!text || !create) return;
        const item: unknown = create(text);
        const value = readItemProperty(item, this.optionValue(), item);
        this.created.emit({ text, item });
        // An item made again is chosen already, and picking it would remove it.
        if (this._selection.has(value)) this._resetText(this._displayText());
        else this._choose(value, labelOf(item, this.optionLabel()));
    }

    /** Removes a chosen value from its chip. */
    protected _remove(value: unknown): void {
        if (this.disabled()) return;
        this._selection.remove([value]);
    }

    /** Keeps a value's label in case its item leaves `options`. */
    private _remember(value: unknown, label: string): void {
        const compare = this.compareWith();
        this._known.update(known => [
            ...known.filter(each => !compare(each.value, value)),
            { value, label }
        ]);
    }

    /** Applies a user's change to the value, the form and `selectionChange`. */
    private _commit(value: unknown): void {
        this.value.set(value);
        this._onChange(value);
        this.selectionChange.emit({ source: this, value });
    }

    /** Ends typing and sets the input's text. */
    private _resetText(text: string): void {
        this._searchTimer.cancel();
        // A server that filtered by the typed text lists everything again.
        if (this._searched !== '') this._scheduleSearch('');
        this._typing = false;
        this._query.set('');
        this._input().nativeElement.value = text;
    }

    private _close(reason: ComboboxCloseReason): void {
        if (!this._panelOpen()) return;
        if (reason !== 'select' && this._typing) this._settleTyped();
        this._panelOpen.set(false);
        this._cursor.mark(null);
        this._closeReason = reason;
        this._panel.close();
        this._announceTimer.cancel();
    }

    /** Handles the end of the panel's exit, including when the overlay closed it. */
    private _onPanelClosed(): void {
        const reason = this._closeReason;
        this._closeReason = undefined;
        if (this._panelOpen()) {
            this._panelOpen.set(false);
            this._cursor.mark(null);
            if (this._typing) this._settleTyped();
        }
        if (!this._destroyed) this.closed.emit(reason);
    }

    /** Settles unchosen typed text: an exact label chooses its option; other text reverts. */
    private _settleTyped(): void {
        const text = this._input().nativeElement.value.trim();
        const wanted = fold(text);
        const exact = wanted
            ? this._rows().filter(row => !row.disabled && fold(row.label) === wanted)
            : [];
        if (exact.length === 1 && !this._isValueSelected(exact[0]?.value)) {
            const [row] = exact;
            if (row) {
                this._choose(row.value, row.label);
                return;
            }
        }
        if (!this.multiple() && text === '' && !this._selection.empty()) {
            this._resetText('');
            this._selection.clear();
            return;
        }
        this._resetText(this._displayText());
    }

    protected _onInput(): void {
        const text = this._input().nativeElement.value;
        this._typing = true;
        this._navigated = false;
        this._query.set(text);
        this._scheduleSearch(text);
        if (!this._panelOpen()) this.open();
        else this._cursor.moveToFirst();
    }

    protected _onInputFocus(): void {
        // Selects the whole label so typing replaces it.
        const element = this._input().nativeElement;
        if (!this._typing && element.value !== '') element.select();
    }

    protected _onInputBlur(): void {
        // Focus went to a chip or out of the combobox.
        this._close('blur');
        // Typed text with no panel to close, as with no options to list.
        if (this._typing) this._settleTyped();
    }

    /** Marks the combobox touched when focus leaves it. */
    protected _onFocusOut(event: FocusEvent): void {
        const next = event.relatedTarget;
        if (next instanceof Node && this._host.contains(next)) return;
        this._focused.set(false);
        this._onTouched();
    }

    protected _onInputClick(): void {
        if (!this._panelOpen() && (this.openOnClick() ?? this._config.openOnClick)) this.open();
    }

    protected _onToggleClick(): void {
        if (this.disabled()) return;
        this.focus();
        this.toggle();
    }

    protected _onClearClick(): void {
        this.clear();
        this.focus();
    }

    protected _onKeydown(event: KeyboardEvent): void {
        if (this.disabled()) return;
        // Leaves keys to an active input method composition.
        if (isComposingEvent(event)) return;
        const open = this._panelOpen();
        const element = this._input().nativeElement;

        switch (event.key) {
            case 'ArrowDown':
            case 'ArrowUp': {
                if (hasModifierKey(event, 'ctrlKey', 'metaKey', 'shiftKey')) return;
                const down = event.key === 'ArrowDown';
                event.preventDefault();
                if (event.altKey) {
                    if (down && !open) this.open();
                    else if (!down && open) this._close(undefined);
                    return;
                }
                if (open) {
                    this._navigate(down ? 1 : -1);
                } else {
                    this._openAt = down ? 'first' : 'last';
                    this.open();
                    this._openAt = null;
                }
                return;
            }

            case 'Enter': {
                // Held down, it would choose again, or submit the form once the panel closed.
                if (event.repeat) {
                    event.preventDefault();
                    return;
                }
                const active = this._cursor.active();
                if (!open || !active || hasModifierKey(event)) return;
                // Chooses the row without submitting a form.
                event.preventDefault();
                active._pick();
                return;
            }

            case 'Escape': {
                if (hasModifierKey(event)) return;
                const typed = this._typing;
                if (!open && !typed) return;
                event.preventDefault();
                // Keeps Escape from reaching a dialog.
                event.stopPropagation();
                // The first Escape clears the typed text and shows the full list.
                if (typed) this._resetText(this._displayText());
                else this._close('escape');
                return;
            }

            case 'Tab':
                if (open) this._close('tab');
                return;

            case 'Backspace':
            case 'ArrowLeft':
            case 'ArrowRight': {
                // Backspace or the back arrow at the start goes to the last chip.
                if (
                    !this._chipViews().length ||
                    element.selectionStart !== 0 ||
                    element.selectionEnd !== 0
                ) {
                    return;
                }
                const back =
                    event.key === 'Backspace' ||
                    event.key === (this._isRtl() ? 'ArrowRight' : 'ArrowLeft');
                // A key held to delete the text stops at its start.
                if (!back || event.repeat || hasModifierKey(event)) return;
                event.preventDefault();
                this._focusChip(this._chipViews().length - 1);
                return;
            }
        }
    }

    /** Handles chip keys left to the container: arrows move between chips and to the input. */
    private _onChipKeydown(event: KeyboardEvent, chip: Chip): void {
        if (hasModifierKey(event)) return;
        const index = this._chipViews().indexOf(chip);
        const count = this._chipViews().length;
        const forward = this._isRtl() ? 'ArrowLeft' : 'ArrowRight';
        const backward = this._isRtl() ? 'ArrowRight' : 'ArrowLeft';
        let handled = true;
        switch (event.key) {
            case backward:
                this._focusChip(Math.max(index - 1, 0));
                break;
            case forward:
                if (index + 1 < count) this._focusChip(index + 1);
                else this.focus();
                break;
            case 'Home':
                this._focusChip(0);
                break;
            case 'End':
            case 'Escape':
                this.focus();
                break;
            default:
                handled = false;
        }
        if (handled) event.preventDefault();
    }

    /** Moves focus as a chip goes: back for Backspace, else forward, else to the input. */
    private _chipRemoving(chip: Chip, key: 'Delete' | 'Backspace' | null): void {
        const index = this._chipViews().indexOf(chip);
        if (index < 0 || !chip._host.contains(chip._host.ownerDocument.activeElement)) return;
        const next = key === 'Backspace' ? index - 1 : index;
        afterNextRender(
            () => {
                if (next >= 0 && next < this._chipViews().length) this._focusChip(next);
                else this.focus();
            },
            { injector: this._injector }
        );
    }

    private _focusChip(index: number): void {
        this._chipViews()[index]?.focus();
    }

    private _isRtl(): boolean {
        return getDirection(this._host) === 'rtl';
    }

    private _navigate(delta: 1 | -1): void {
        if (!this._optionRefs().length) return;
        this._navigated = true;
        if (!this._cursor.active()) {
            if (delta > 0) this._cursor.moveToFirst();
            else this._cursor.moveToLast();
        } else if (delta > 0) {
            this._cursor.keys.setNextItemActive();
        } else {
            this._cursor.keys.setPreviousItemActive();
        }
    }

    /** Returns the chosen row, for a single combobox to open on. */
    private _chosenOption(): AnyOption | undefined {
        if (this.multiple() || this._typing) return undefined;
        return this._optionRefs().find(option => option.selected());
    }

    private _scheduleSearch(text: string): void {
        this._searchTimer.cancel();
        this._searchTimer.schedule(() => {
            this._searched = text;
            this.queryChange.emit(text);
        }, this._config.searchDebounce);
    }

    /** Whether there is anything to show. */
    private _hasContent(): boolean {
        return (
            this._rows().length > 0 ||
            this.loading() ||
            this._createText() !== null ||
            this._query().trim() !== ''
        );
    }

    /** Returns the element the panel aligns with: the field's box, or the combobox. */
    private _origin(): HTMLElement {
        return this._group?.box ?? this._host;
    }

    private _panelClasses(): string {
        return normalizeClasses(this.panelClass() ?? this._config.panelClass).join(' ');
    }

    private _buildPanelConfig(): PanelConfig {
        this._builtClasses = this._panelClasses();
        return {
            positioning: {
                connectedTo: this._origin(),
                positions: connectedFlipChain({
                    originX: 'start',
                    overlayX: 'start',
                    originY: 'bottom',
                    overlayY: 'top'
                }),
                // Too tall for either side, the panel shrinks beside the field and scrolls.
                shrinkToFit: true
            },
            scroll: 'reposition',
            closeWhenAnchorHidden: true,
            panelClass: this._builtClasses ? this._builtClasses.split(' ') : []
        };
    }

    /** Sets up a newly created pane. */
    private _onPanelCreated(panelRef: PanelRef, onStop: (stop: () => void) => void): void {
        onStop(
            panelRef.positionChanges.listen(position =>
                this._placement.set(position.overlayY === 'bottom' ? 'above' : 'below')
            )
        );
    }

    /** Focuses the input from a click elsewhere in the field's box, opening the panel. */
    private _wireBox(): void {
        const box = this._host;
        const onBoxClick = (event: MouseEvent): void => {
            const target = event.target;
            if (!(target instanceof Element) || this.disabled()) return;
            // The input, a chip and the buttons take their own clicks.
            if (target.closest(INTERACTIVE)) return;
            this.focus();
            this._onInputClick();
        };
        box.addEventListener('click', onBoxClick);
        this._injector
            .get(DestroyRef)
            .onDestroy(() => box.removeEventListener('click', onBoxClick));
    }
}
