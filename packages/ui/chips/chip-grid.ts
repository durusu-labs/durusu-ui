import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    forwardRef,
    inject,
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
import {
    AbstractControl,
    ControlValueAccessor,
    NG_VALIDATORS,
    NG_VALUE_ACCESSOR,
    ValidationErrors,
    Validator
} from '@angular/forms';
import { hasModifierKey, IdGenerator, LiveAnnouncer } from '@durusu/base/a11y';
import { sameValue } from '@durusu/base/collections';
import { controlForm, ShowErrors } from '@durusu/base/forms';
import { ConnectedPanel, connectedFlipChain, PanelConfig, PanelRef } from '@durusu/base/overlay';
import {
    optionalBooleanAttribute,
    optionalNumberAttribute,
    clamp,
    devWarning,
    valueOr
} from '@durusu/base/utils';
import { classMap, Size } from '@durusu/ui/common';
import { BoxedFieldControl, connectToField, FieldContext } from '@durusu/ui/field';
import { connectToInputGroup, InputGroupContext } from '@durusu/ui/input-group';
import {
    AnyOption,
    DURUSU_OPTION_PARENT,
    ListOption,
    matches,
    OptionCursor,
    OptionParent,
    OptionRow,
    segments,
    toOptionRows
} from '@durusu/ui/option';
import { Chip } from './chip';
import { ChipContainerBase } from './chip-container';
import { ChipInput } from './chip-input';
import { unnamedChipGridWarning } from './chips-errors';
import {
    ChipCompareFn,
    ChipEntryErrors,
    ChipGridRef,
    ChipRefusal,
    DURUSU_CHIP_CONTAINER,
    DURUSU_CHIP_GRID
} from './chips-types';

/** Distance a press moves, in pixels, before it drags a chip. */
const DRAG_THRESHOLD = 5;

/** Component for a field control whose value is a list of entries, one chip each. */
@Component({
    selector: 'durusu-chip-grid',
    exportAs: 'durusuChipGrid',
    imports: [ListOption],
    template: `
        <!-- Grid of chips, named by the field's label, flowing in line with the input. -->
        <div
            class="duc-chip-grid__rows"
            [id]="_listId"
            [attr.role]="_chips().length ? 'grid' : null"
            [attr.aria-labelledby]="_chips().length ? _labelledBy() : null"
            [attr.aria-label]="_chips().length ? (ariaLabel() ?? null) : null"
        >
            <ng-content select="durusu-chip" />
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
        <ng-content />

        <!-- Suggestions panel, rendered in the overlay; presses keep focus in the input. -->
        <ng-template #suggestionsPanel>
            <div
                class="duc-chip-grid__panel"
                [class.duc-chip-grid__panel--open]="_phase() === 'opening' || _phase() === 'open'"
                [class.duc-chip-grid__panel--leaving]="_phase() === 'closing'"
                [class.duc-chip-grid__panel--above]="_placement() === 'above'"
                (mousedown)="$event.preventDefault()"
            >
                <div class="duc-chip-grid__surface">
                    <div
                        class="duc-chip-grid__list"
                        role="listbox"
                        [id]="_suggestionsId"
                        [attr.aria-labelledby]="_labelledBy()"
                        [attr.aria-label]="_labelledBy() ? null : (ariaLabel() ?? null)"
                    >
                        @for (row of _suggestionRows(); track row.key) {
                            <!-- One line, since white space between the runs would show. -->
                            <!-- prettier-ignore -->
                            <durusu-option [value]="row.value" [disabled]="row.disabled">@for (segment of _segments(row.label); track $index) {@if (segment.match) {<mark class="duc-chip-grid__match">{{ segment.text }}</mark>} @else {<ng-container>{{ segment.text }}</ng-container>}}</durusu-option>
                        }
                    </div>
                </div>
            </div>
        </ng-template>
    `,
    styleUrl: './chip-grid.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ChipGrid), multi: true },
        { provide: NG_VALIDATORS, useExisting: forwardRef(() => ChipGrid), multi: true },
        { provide: DURUSU_CHIP_CONTAINER, useExisting: forwardRef(() => ChipGrid) },
        { provide: DURUSU_CHIP_GRID, useExisting: forwardRef(() => ChipGrid) },
        { provide: DURUSU_OPTION_PARENT, useExisting: forwardRef(() => ChipGrid) }
    ],
    host: {
        '[class]': '_hostClasses()',
        // The inner grid and the input carry the names.
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null',
        '(focusin)': '_focused.set(true)',
        '(focusout)': '_onFocusout($event)',
        '(pointerdown)': '_onPointerDown($event)',
        '(click)': '_onBoxClick($event)'
    }
})
export class ChipGrid<T = unknown>
    extends ChipContainerBase
    implements BoxedFieldControl, ControlValueAccessor, Validator, ChipGridRef, OptionParent
{
    private readonly _field: FieldContext | null;
    private readonly _group: InputGroupContext | null;
    private readonly _ids = inject(IdGenerator);
    private readonly _ownId = this._ids.nextId('duc-chip-grid');
    private readonly _announcer = inject(LiveAnnouncer);

    readonly type = 'grid';

    /** Entries shown by the chips, in order. Supports two-way binding. */
    readonly value = model<readonly T[]>([]);

    /** Whether an existing entry can be added again. */
    readonly allowDuplicates = input(false, { transform: booleanAttribute });

    /** Function that compares two entries, for duplicates and removal. Defaults to `===`. */
    readonly compareWith = input(sameValue, { transform: valueOr<ChipCompareFn<T>>(sameValue) });

    /** Whether an entry is required. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly requiredInput = input(false, { alias: 'required', transform: booleanAttribute });

    /** When an invalid grid shows its errors. Defaults to the config's value. */
    readonly showErrors = input<ShowErrors>();

    /** Overrides whether the invalid state shows. */
    readonly errorStateInput = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        // eslint-disable-next-line @angular-eslint/no-input-rename
        { alias: 'errorState', transform: optionalBooleanAttribute }
    );

    /** Whether chips can be edited by double-click, Enter or F2. A chip's own `editable` wins. */
    readonly editable = input(false, { transform: booleanAttribute });

    /** Whether chips can be reordered by dragging or Alt with an arrow key. */
    readonly reorderable = input(false, { transform: booleanAttribute });

    /** Maximum number of entries. */
    readonly maxLength = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalNumberAttribute
    });

    /** Function that returns an entry's error, or `null`. Faulted entries invalidate the grid. */
    readonly entryError = input<((value: T) => string | null) | null>(null);

    /** Accessible name of the chips, when no field label names them. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** IDs of the elements that name the chips, read before the field's label. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Emits when focus leaves the grid, so a signal form marks it touched. */
    readonly touch = output<void>();

    /** Entries that `entryError` faults, with their messages. */
    readonly invalidEntries = computed(() => {
        const check = this.entryError();
        if (!check) return [];
        return this.value()
            .map(value => ({ value, error: check(value) }))
            .filter((entry): entry is { value: T; error: string } => entry.error !== null);
    });

    /** Whether the grid holds `maxLength` entries. */
    readonly atLimit = computed(() => {
        const max = this.maxLength();
        return max !== undefined && this.value().length >= max;
    });

    private readonly _form = controlForm({
        showErrors: () => this.showErrors() ?? this._config.showErrors,
        // Without a form, a faulted entry is an error.
        errorState: () => {
            const own = this.errorStateInput();
            if (own !== undefined) return own;
            // Read so that a form bound later is followed.
            this._form.binding.errorState();
            if (this._form.binding.bound) return undefined;
            return this.invalidEntries().length > 0 || undefined;
        },
        required: this.requiredInput,
        disabled: this.disabledInput
    });

    /**
     * Input inside the grid, once built.
     * @docs-private
     */
    readonly _input = signal<ChipInput | null>(null);

    /**
     * Whether focus is in the grid.
     * @docs-private
     */
    readonly _focused = signal(false);

    private readonly _panelOpen = signal(false);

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
     * Size of the grid's own box: its field's, or else medium.
     * @docs-private
     */
    readonly size = computed<Size>(() => this._field?.size() ?? 'medium');

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly controlType = 'chip-grid';

    /**
     * Implemented as part of `BoxedFieldControl`. The field's label is `for` the input.
     * @docs-private
     */
    readonly labelable = true;

    /**
     * Implemented as part of `BoxedFieldControl`. ID of the input.
     * @docs-private
     */
    readonly id = computed(() => this._input()?.id() ?? this._ownId);

    /**
     * Implemented as part of `BoxedFieldControl`. Stays focused while suggestions are open.
     * @docs-private
     */
    readonly focused = computed(() => this._focused() || this._panelOpen());

    /** Whether the grid is disabled, by its input or its form. */
    readonly disabled = this._form.disabled;

    /** Whether an entry is required, by its input or its form. */
    readonly required = this._form.required;

    /** Whether the grid shows its errors. */
    readonly errorState = this._form.errorState;

    /**
     * Implemented as part of `BoxedFieldControl`. Whether there are no entries or text.
     * @docs-private
     */
    readonly empty = computed(() => this.value().length === 0 && !this._input()?._text());

    /**
     * IDs of the field's hints or errors, for the input's `aria-describedby`.
     * @docs-private
     */
    readonly _describedBy = computed(
        () => this._field?.describedBy() ?? this._group?.describedBy() ?? null
    );

    protected readonly _labelledBy = computed(
        () => this.ariaLabelledby() ?? this._field?.labelId() ?? this._group?.labelId() ?? null
    );

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-chip-grid',
            modifiers: [
                this._group ? 'bare' : 'boxed',
                !this._group && this.size(),
                this.errorState() && 'invalid',
                this.disabled() && 'disabled',
                this.focused() && 'focused',
                this.reorderable() && !this.disabled() && 'reorderable',
                this._dragged() && 'dragging'
            ]
        })
    );

    private _onChange: (value: readonly T[]) => void = () => undefined;
    private _onTouched: () => void = () => undefined;
    private _onValidatorChange: () => void = () => undefined;

    /**
     * ID of the suggestions' listbox, for the input's `aria-controls`.
     * @docs-private
     */
    readonly _suggestionsId = this._ids.nextId('duc-chip-suggestions');

    /**
     * Whether the input has suggestions, which makes it a combobox.
     * @docs-private
     */
    readonly _suggesting = computed(() => this._input()?.suggestions() != null);

    private readonly _query = signal('');

    /**
     * Whether the suggestions are open.
     * @docs-private
     */
    readonly _suggestionsOpen = this._panelOpen.asReadonly();

    /** Side of the field the suggestions opened on. */
    protected readonly _placement = signal<'below' | 'above'>('below');

    /** Suggestions for the typed text, minus existing entries. */
    protected readonly _suggestionRows = computed<readonly OptionRow[]>(() => {
        const input = this._input();
        const items = input?.suggestions();
        if (!input || !items) return [];
        const rows = toOptionRows(items, input.suggestionLabel(), input.suggestionValue(), null);
        const query = this._query();
        const filter = this._filter();
        const compare = this.compareWith() as ChipCompareFn;
        const current = this.allowDuplicates() ? [] : this.value();
        return rows.filter(
            row =>
                matches(filter, row.item, query, row.label) &&
                !current.some(each => compare(each, row.value))
        );
    });

    private readonly _panelTemplate = viewChild.required<TemplateRef<unknown>>('suggestionsPanel');
    private readonly _options = viewChildren(ListOption);

    /** Arrow keys only, since typing goes to the input. */
    private readonly _cursor = new OptionCursor({
        options: this._options,
        shown: this._panelOpen,
        focus: 'input',
        typeahead: false,
        wrap: true
    });

    /**
     * Implemented as part of `OptionParent`. One suggestion is picked at a time.
     * @docs-private
     */
    readonly multiple = signal(false).asReadonly();

    /**
     * Implemented as part of `OptionParent`. Focus stays in the input.
     * @docs-private
     */
    readonly useActiveDescendant = true;

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    readonly activeOption = this._cursor.rowActive;

    /**
     * ID of the active suggestion, for `aria-activedescendant`.
     * @docs-private
     */
    readonly _activeSuggestionId = this._cursor.activeId;

    private readonly _panel = new ConnectedPanel({
        injector: this._injector,
        // Reduced motion keeps the fade and drops the rise.
        panelSelector: '.duc-chip-grid__panel',
        content: { template: () => this._panelTemplate(), viewContainer: inject(ViewContainerRef) },
        buildConfig: () => this._buildPanelConfig(),
        lightDismiss: {
            outsidePointer: true,
            // A press in the field belongs to the grid.
            exclude: () => [this._origin()],
            onDismiss: () => this._closeSuggestions()
        },
        onCreate: (panelRef, onStop) => this._onPanelCreated(panelRef, onStop),
        onClosed: () => {
            // The overlay may close the panel itself, as when the field scrolls away.
            if (this._panelOpen()) {
                this._panelOpen.set(false);
                this._cursor.mark(null);
            }
        }
    });

    /** Animation phase of the panel. */
    protected readonly _phase = this._panel.animationState;

    private readonly _dragged = signal<Chip | null>(null);

    /** Ends the drag under way, for a grid destroyed in the middle of one. */
    private _stopDrag: (() => void) | null = null;

    constructor() {
        super();
        this._group = connectToInputGroup(this);
        this._field = this._group ? null : connectToField(this);
        if (isDevMode()) {
            afterNextRender(() => {
                if (!this._labelledBy() && !this.ariaLabel()) devWarning(unnamedChipGridWarning());
            });
        }
        // Revalidates on a new `entryError` or `maxLength`, skipping the first run.
        let limitsRead = false;
        effect(() => {
            this.entryError();
            this.maxLength();
            if (!limitsRead) {
                limitsRead = true;
                return;
            }
            untracked(() => this._onValidatorChange());
        });
        // Closes the panel when no rows are left or the grid is disabled.
        effect(() => {
            const empty = this._suggestionRows().length === 0;
            if (empty || this.disabled()) untracked(() => this._closeSuggestions());
        });
        inject(DestroyRef).onDestroy(() => {
            this._stopDrag?.();
            this._cursor.destroy();
            this._panel.dispose();
        });
    }

    /**
     * Adds an entry, unless disabled, full, or a disallowed duplicate.
     * @returns Whether the entry was added.
     */
    add(value: T): boolean {
        return this._add(value, '') === null;
    }

    /**
     * Removes the first entry equal to `value`.
     * @returns Whether an entry was removed.
     */
    remove(value: T): boolean {
        const index = this._indexOf(value);
        if (index < 0) return false;
        this._commit(this.value().filter((_each, at) => at !== index));
        return true;
    }

    /**
     * Moves an entry to another index.
     * @returns Whether it moved.
     */
    move(value: T, to: number): boolean {
        const from = this._indexOf(value);
        const current = this.value();
        const target = clamp(to, 0, current.length - 1);
        if (from < 0 || from === target) return false;
        const next = [...current];
        const moved = next.splice(from, 1);
        next.splice(target, 0, ...moved);
        this._commit(next);
        return true;
    }

    /** Implemented as part of `BoxedFieldControl`. Focuses the input. */
    focus(options?: FocusOptions): void {
        if (!this.disabled()) this._input()?.focus(options);
    }

    writeValue(value: readonly T[] | null): void {
        this.value.set(Array.isArray(value) ? value : []);
    }

    registerOnChange(callback: (value: readonly T[]) => void): void {
        this._onChange = callback;
    }

    registerOnTouched(callback: () => void): void {
        this._onTouched = callback;
    }

    /** Implemented as part of `Validator`. Reports `chipEntries` and `maxEntries` errors. */
    validate(control: AbstractControl): ValidationErrors | null {
        const value: unknown = control.value;
        const entries = Array.isArray(value) ? (value as T[]) : [];
        const errors: ValidationErrors = {};
        const check = this.entryError();
        if (check) {
            const faulted: ChipEntryErrors['chipEntries'] = entries
                .map(each => ({ value: each, error: check(each) }))
                .filter((entry): entry is { value: T; error: string } => entry.error !== null);
            if (faulted.length) errors['chipEntries'] = faulted;
        }
        const max = this.maxLength();
        if (max !== undefined && entries.length > max) {
            errors['maxEntries'] = { max, actual: entries.length };
        }
        return Object.keys(errors).length ? errors : null;
    }

    registerOnValidatorChange(callback: () => void): void {
        this._onValidatorChange = callback;
    }

    /** @docs-private */
    _registerInput(input: ChipInput): void {
        this._input.set(input);
    }

    /** @docs-private */
    _unregisterInput(input: ChipInput): void {
        if (this._input() === input) this._input.set(null);
    }

    /**
     * Adds an entry or announces why not. `text` names it.
     * @docs-private
     */
    _add(value: unknown, text: string): ChipRefusal | null {
        if (this.disabled()) return 'disabled';
        const entry = value as T;
        const current = this.value();
        if (!this.allowDuplicates() && this._indexOf(entry) >= 0) return 'duplicate';
        const max = this.maxLength();
        if (max !== undefined && current.length >= max) {
            void this._announcer.announce(this._labels.limit(max), 'polite');
            return 'limit';
        }
        this._commit([...current, entry]);
        const error = this.entryError()?.(entry) ?? null;
        if (error !== null) {
            void this._announcer.announce(
                this._labels.invalid(text || String(entry), error),
                'polite'
            );
        }
        return null;
    }

    /**
     * Handles the input's keys for the suggestions, first.
     * @docs-private
     */
    _suggestionKey(event: KeyboardEvent): boolean {
        if (!this._suggesting() || hasModifierKey(event, 'altKey', 'ctrlKey', 'metaKey'))
            return false;
        const open = this._panelOpen();
        const key = event.key;
        if (key === 'Escape' && open) {
            // Keeps Escape from reaching a dialog.
            event.preventDefault();
            event.stopPropagation();
            this._closeSuggestions();
            return true;
        }
        if (key === 'ArrowDown' || key === 'ArrowUp') {
            event.preventDefault();
            if (!open) {
                this._openSuggestions(key === 'ArrowDown' ? 'first' : 'last');
                return true;
            }
            this._cursor.onKeydown(event);
            return true;
        }
        if (key === 'Enter' && open) {
            const active = this._cursor.active();
            if (!active) return false;
            event.preventDefault();
            this._pick(active.value());
            return true;
        }
        if (key === 'Tab' && open) this._closeSuggestions();
        return false;
    }

    /** @docs-private */
    _typed(text: string): void {
        this._query.set(text);
        if (!this._suggesting()) return;
        if (!text.trim()) {
            this._closeSuggestions();
            return;
        }
        if (!this._panelOpen()) this._openSuggestions(null);
        else afterNextRender(() => this._cursor.moveToFirst(), { injector: this._injector });
    }

    /** @docs-private */
    _inputBlurred(): void {
        this._closeSuggestions();
    }

    /**
     * Serves the chips and the suggestions alike: neither is ever selected.
     * @docs-private
     */
    override _isSelected(): boolean {
        return false;
    }

    /** Every chip is reachable by arrow keys, though none is a tab stop. */
    protected _takesFocus(): boolean {
        return true;
    }

    /** @docs-private */
    _optionPicked(option: AnyOption): void {
        this._pick(option.value());
    }

    /**
     * Makes the row under the pointer active.
     * @docs-private
     */
    _optionHovered(option: AnyOption): void {
        if (this._panelOpen()) this._cursor.mark(option);
    }

    /** @docs-private */
    _isEditable(): boolean {
        return this.editable();
    }

    /**
     * Applies an edited chip's text, replacing or removing its entry.
     * @docs-private
     */
    _chipEdited(chip: Chip, text: string): boolean {
        const index = this._indexOf(chip._value() as T);
        if (index < 0) return false;
        if (!text) {
            this._chipRemoving(chip, 'Delete');
            void this._announcer.announce(this._labels.removed(chip._text()), 'polite');
            return true;
        }
        const input = this._input();
        const parsed = input ? input._parse(text) : text;
        if (parsed === null || parsed === undefined) return false;
        const entry = parsed as T;
        const compare = this.compareWith();
        const current = this.value();
        const duplicated = current.some((each, at) => at !== index && compare(each, entry));
        if (duplicated && !this.allowDuplicates()) return false;
        this._commit(current.map((each, at) => (at === index ? entry : each)));
        const error = this.entryError()?.(entry) ?? null;
        if (error !== null) {
            void this._announcer.announce(this._labels.invalid(text, error), 'polite');
        }
        this._focusChipAt(index);
        return true;
    }

    /** @docs-private */
    _entryError(chip: Chip): string | null {
        return this.entryError()?.(chip._value() as T) ?? null;
    }

    /** Removes a removed chip's entry. */
    protected override _removed(chip: Chip): void {
        this.remove(chip._value() as T);
    }

    /** Focuses the input once the last chip is gone. */
    protected override _focusFallback(): void {
        this._input()?.focus();
    }

    /** Right arrow past the last chip focuses the input; Alt with an arrow moves the chip. */
    protected override _onChipKey(chip: Chip, event: KeyboardEvent): boolean {
        const rtl = this._direction() === 'rtl';
        if (this.reorderable() && hasModifierKey(event, 'altKey') && !this.disabled()) {
            const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
            const back = rtl ? 'ArrowRight' : 'ArrowLeft';
            const step =
                event.key === forward || event.key === 'ArrowDown'
                    ? 1
                    : event.key === back || event.key === 'ArrowUp'
                      ? -1
                      : 0;
            if (step !== 0) {
                event.preventDefault();
                this._moveChip(chip, this._indexOf(chip._value() as T) + step);
                return true;
            }
        }
        const onward = rtl ? 'ArrowLeft' : 'ArrowRight';
        const reachable = this._chips().filter(each => !each._disabled() && !each._host.hidden);
        if (event.key === onward && reachable.slice(-1)[0] === chip) {
            const input = this._input();
            if (!input) return false;
            event.preventDefault();
            input.focus();
            return true;
        }
        return false;
    }

    /** @docs-private */
    _chipRole(): string {
        return 'row';
    }

    /** Never a tab stop; focus starts in the input. */
    override _tabIndex(): null {
        return null;
    }

    protected _onFocusout(event: FocusEvent): void {
        const next = event.relatedTarget as Node | null;
        if (this._host.contains(next)) return;
        // Into the suggestions, which belong to the input.
        if (next && this._panel.panelElement?.contains(next)) return;
        this._focused.set(false);
        this._onTouched();
        this.touch.emit();
    }

    /** Focuses the grid on a click in its box beside the chips and the input. */
    protected _onBoxClick(event: MouseEvent): void {
        if (event.target === this._host && !this.disabled()) this.focus();
    }

    /** Drags a chip among the others once a press moves a few pixels. */
    protected _onPointerDown(event: PointerEvent): void {
        if (!this.reorderable() || this.disabled() || event.button !== 0) return;
        const target = event.target instanceof Element ? event.target : null;
        if (!target || target.closest('.duc-chip__remove, .duc-chip__editor')) return;
        const chip = this._chips().find(each => each._host.contains(target));
        if (!chip || chip._disabled() || chip._editing()) return;
        const startX = event.clientX;
        const startY = event.clientY;
        const host = chip._host;
        // Listens on the page, since the pointer leaves the chip at once.
        const page = this._document;
        let dragging = false;
        let drop: { chip: Chip; side: 'before' | 'after' } | null = null;

        const move = (moved: PointerEvent) => {
            if (moved.pointerId !== event.pointerId) return;
            if (!dragging) {
                const travelled = Math.hypot(moved.clientX - startX, moved.clientY - startY);
                if (travelled < DRAG_THRESHOLD) return;
                dragging = true;
                chip._dragging.set(true);
                this._dragged.set(chip);
                page.getSelection?.()?.removeAllRanges();
            }
            moved.preventDefault();
            drop?.chip._dropSide.set(null);
            drop = this._dropAt(chip, moved.clientX, moved.clientY);
            drop?.chip._dropSide.set(drop.side);
        };
        const stop = () => {
            page.removeEventListener('pointermove', move);
            page.removeEventListener('pointerup', end);
            page.removeEventListener('pointercancel', end);
            drop?.chip._dropSide.set(null);
            chip._dragging.set(false);
            this._dragged.set(null);
            this._stopDrag = null;
        };
        const end = (ended: PointerEvent) => {
            if (ended.pointerId !== event.pointerId) return;
            stop();
            if (!dragging || ended.type === 'pointercancel' || !drop) return;
            // The click that ends a drag isn't a press on the chip. It comes in this turn or
            // not at all, as when the pointer is let go over another chip.
            const swallow = (click: Event) => click.stopPropagation();
            host.addEventListener('click', swallow, { capture: true });
            setTimeout(() => host.removeEventListener('click', swallow, { capture: true }));
            const order = this._chips();
            const from = order.indexOf(chip);
            let to = order.indexOf(drop.chip) + (drop.side === 'after' ? 1 : 0);
            if (from < to) to -= 1;
            this._moveChip(chip, to);
        };
        page.addEventListener('pointermove', move);
        page.addEventListener('pointerup', end);
        page.addEventListener('pointercancel', end);
        this._stopDrag = stop;
    }

    /** Returns the chip under the pointer on its line, and which half: where the drag lands. */
    private _dropAt(
        dragged: Chip,
        x: number,
        y: number
    ): { chip: Chip; side: 'before' | 'after' } | null {
        const rtl = this._direction() === 'rtl';
        const others = this._chips().filter(chip => chip !== dragged && !chip._host.hidden);
        const rects = others.map(chip => ({ chip, rect: chip._host.getBoundingClientRect() }));
        const line = rects.filter(({ rect }) => y >= rect.top && y <= rect.bottom);
        const candidates = line.length ? line : rects;
        let best: { chip: Chip; rect: DOMRect } | null = null;
        let distance = Infinity;
        for (const each of candidates) {
            const center = each.rect.left + each.rect.width / 2;
            const middle = each.rect.top + each.rect.height / 2;
            const travelled = Math.hypot(x - center, line.length ? 0 : y - middle);
            if (travelled < distance) {
                distance = travelled;
                best = each;
            }
        }
        if (!best) return null;
        const before = x < best.rect.left + best.rect.width / 2;
        return { chip: best.chip, side: before !== rtl ? 'before' : 'after' };
    }

    /** Moves a chip's entry, with focus, and announces where. */
    private _moveChip(chip: Chip, to: number): void {
        const total = this.value().length;
        const target = clamp(to, 0, total - 1);
        if (!this.move(chip._value() as T, target)) return;
        void this._announcer.announce(
            this._labels.moved(chip._text(), target + 1, total),
            'assertive'
        );
        this._focusChipAt(target);
    }

    private _indexOf(value: T): number {
        const compare = this.compareWith();
        return this.value().findIndex(each => compare(each, value));
    }

    /** Returns the chip at `index` once rendered, since an edited or moved chip may be new. */
    private _focusChipAt(index: number): void {
        afterNextRender(() => this._chips()[index]?.focus(), { injector: this._injector });
    }

    private _commit(value: readonly T[]): void {
        this.value.set(value);
        this._onChange(value);
    }

    private _filter() {
        return this._input()?.suggestionFilter() ?? this._config.suggestionFilter;
    }

    /**
     * Splits the label where it matches the typed text.
     * @docs-private
     */
    protected _segments(label: string) {
        return segments(label, this._query(), this._filter());
    }

    private _pick(value: unknown): void {
        const row = this._suggestionRows().find(each => each.value === value);
        this._input()?._addSuggestion(value, row?.label ?? String(value));
        this._closeSuggestions();
    }

    private _openSuggestions(intent: 'first' | 'last' | null): void {
        if (this._panelOpen() || this.disabled() || !this._suggestionRows().length) return;
        this._panelOpen.set(true);
        this._panel.open({
            // Measured on each open, since the field may have changed width.
            width: this._origin().getBoundingClientRect().width,
            afterRender: () => {
                if (intent === 'last') this._cursor.moveToLast();
                else this._cursor.moveToFirst();
            }
        });
    }

    private _closeSuggestions(): void {
        if (!this._panelOpen()) return;
        this._cursor.mark(null);
        this._panelOpen.set(false);
        this._panel.close();
    }

    /** Returns the element the suggestions open against: the input group's box, or the grid's. */
    private _origin(): HTMLElement {
        return this._group?.box ?? this._host;
    }

    private _buildPanelConfig(): PanelConfig {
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
            panelClass: []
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
}
