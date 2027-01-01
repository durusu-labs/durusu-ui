import { NgTemplateOutlet } from '@angular/common';
import {
    afterEveryRender,
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    contentChildren,
    DestroyRef,
    DOCUMENT,
    effect,
    ElementRef,
    forwardRef,
    inject,
    Injector,
    input,
    isDevMode,
    linkedSignal,
    model,
    output,
    signal,
    TemplateRef,
    untracked,
    viewChild,
    ViewContainerRef,
    ViewEncapsulation
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import {
    hasModifierKey,
    IdGenerator,
    InteractivityChecker,
    isComposingEvent,
    isFocusStranded,
    isHeldPress,
    LiveAnnouncer
} from '@durusu/base/a11y';
import {
    ConnectedPanel,
    connectedFlipChain,
    PanelConfig,
    PanelRef,
    bindOpen
} from '@durusu/base/overlay';
import {
    devWarning,
    normalizeClasses,
    optionalBooleanAttribute,
    textOr,
    valueOr
} from '@durusu/base/utils';
import { FormBinding, ShowErrors } from '@durusu/base/forms';
import { isNoneValue, sameValue, ValueSelection } from '@durusu/base/collections';
import { Checkbox } from '@durusu/ui/checkbox';
import { classMap, Size } from '@durusu/ui/common';
import { BoxedFieldControl, connectToField, FieldContext } from '@durusu/ui/field';
import { connectToInputGroup, InputGroupContext } from '@durusu/ui/input-group';
import {
    AnyOption,
    DURUSU_OPTION_PARENT,
    ListOption,
    OptionCursor,
    OptionParent
} from '@durusu/ui/option';
import { CircularProgress } from '@durusu/ui/circular-progress';
import { injectSelectConfig, injectSelectLabels } from './select-config';
import { unnamedSelectWarning } from './select-errors';
import { SelectFooter, SelectHeader } from './select-slots';
import { SelectTrigger, SelectTriggerContext } from './select-trigger';
import { SelectChange, SelectCloseReason, SelectCompareFn } from './select-types';

/** Duration a choice made with the panel closed stays in the live region. */
const ANNOUNCE_DURATION = 10_000;

/** Keys that reach the list even from the panel's header or footer. */
const HEADER_NAV_KEYS = new Set(['ArrowDown', 'ArrowUp', 'Enter', 'Escape']);

/** Inputs whose Enter does nothing of its own, such as a filter in the panel's header. */
const TEXT_INPUT =
    'input:not([type="button"], [type="checkbox"], [type="image"], [type="radio"], ' +
    '[type="reset"], [type="submit"])';

/** Keys that open a closed select. */
const OPENING_ARROWS = new Set(['ArrowDown', 'ArrowUp', 'Home', 'End']);

/** Whether two lists of names are equal, item by item. */
function sameNames(first: readonly string[], second: readonly string[]): boolean {
    return first.length === second.length && first.every((name, index) => name === second[index]);
}

/** Component that chooses one value, or several, from a list of `durusu-option`s. */
@Component({
    selector: 'durusu-select',
    exportAs: 'durusuSelect',
    templateUrl: './select.html',
    styleUrl: './select.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [NgTemplateOutlet, Checkbox, CircularProgress],
    providers: [
        { provide: DURUSU_OPTION_PARENT, useExisting: forwardRef(() => Select) },
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Select), multi: true }
    ],
    host: {
        '[class]': '_hostClasses()',
        role: 'combobox',
        'aria-haspopup': 'listbox',
        '[id]': 'id()',
        '[attr.tabindex]': 'disabled() ? -1 : 0',
        '[attr.aria-expanded]': 'panelOpen()',
        '[attr.aria-controls]': 'panelOpen() ? _listId : null',
        '[attr.aria-label]': 'ariaLabel() || null',
        '[attr.aria-labelledby]': '_labelledBy()',
        '[attr.aria-describedby]': '_describedBy()',
        '[attr.aria-required]': 'required() || null',
        '[attr.aria-disabled]': 'disabled() || null',
        '[attr.aria-invalid]': 'errorState() || null',
        '[attr.aria-busy]': 'loading() || null',
        '(click)': '_onClick()',
        '(focus)': '_focused.set(true)',
        '(blur)': '_onBlur()',
        '(keydown)': '_onKeydown($event)'
    }
})
export class Select implements BoxedFieldControl, ControlValueAccessor, OptionParent {
    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _injector = inject(Injector);
    private readonly _document = inject(DOCUMENT);
    private readonly _announcer = inject(LiveAnnouncer);
    private readonly _interactivity = inject(InteractivityChecker);
    private readonly _field: FieldContext | null;
    private readonly _group: InputGroupContext | null;
    private readonly _ids = inject(IdGenerator);
    private readonly _config = injectSelectConfig();

    /** Labels of the select. */
    protected readonly _labels = injectSelectLabels();

    private readonly _generatedId = this._ids.nextId('duc-select');

    /** ID of the select. Generated when not given. */
    readonly id = input(this._generatedId, { transform: textOr(this._generatedId) });

    /** Value of the select: an option's value, or an array when `multiple`. Two-way. */
    readonly value = model<unknown>(null);

    /** Whether several options may be chosen, as an array value. Set it once. */
    readonly multiple = input(false, { transform: booleanAttribute });

    /** Text shown while nothing is chosen. */
    readonly placeholder = input('', { transform: valueOr('') });

    /** Classes added to the overlay pane, for scoped theming. Defaults to the config's. */
    readonly panelClass = input<string | readonly string[] | undefined>(undefined);

    /** Whether a button in the field clears the choice. Defaults to the config's. */
    readonly showClear = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Whether a multiple select's panel starts with a select-all box. Ctrl+A does the same. */
    readonly showSelectAll = input(false, { transform: booleanAttribute });

    /** Whether options are loading: a spinner replaces the chevron, and the panel says so. */
    readonly loading = input(false, { transform: booleanAttribute });

    /** Whether the select is disabled, when no form says so. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly disabledInput = input(false, { alias: 'disabled', transform: booleanAttribute });

    /** Whether the select is required, besides any validator of its form. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly requiredInput = input(false, { alias: 'required', transform: booleanAttribute });

    /** When an invalid select shows its errors. Defaults to the config's. */
    readonly showErrors = input<ShowErrors>();

    /** Function that returns whether two values are the same choice. Defaults to `===`. */
    readonly compareWith = input(sameValue, { transform: valueOr<SelectCompareFn>(sameValue) });

    /** Accessible name of a select outside a field. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** IDs of elements that name the select, read before the field's label. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** IDs of the select's own descriptions, read before the field's hints or errors. */
    readonly ariaDescribedby = input<string | undefined>(undefined, {
        alias: 'aria-describedby'
    });

    /** Emits when the user chooses or clears. */
    readonly selectionChange = output<SelectChange>();

    /** Whether the panel is open. Two-way. An open it refuses, as while disabled, sets this back to `false`. */
    readonly openState = model(false, { alias: 'open' });

    /** Emits once the panel has finished entering. */
    readonly opened = output<void>();

    /** Emits once the panel has finished leaving, with the reason it closed. */
    readonly closed = output<SelectCloseReason>();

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
     * Size of the select's own box: its field's, or else the config's.
     * @docs-private
     */
    readonly size = computed<Size>(() => this._field?.size() ?? this._config.size);

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly controlType = 'select';

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly labelable = false;

    /** Projected options, in listed order. */
    protected readonly _options = contentChildren(ListOption, { descendants: true });

    /** Template that replaces the chosen names in the field. */
    protected readonly _triggerTemplate = contentChild(SelectTrigger);

    private readonly _header = contentChild(SelectHeader);
    private readonly _footer = contentChild(SelectFooter);

    /** Panel template, found by reference since the trigger's comes first. */
    private readonly _panelTemplate = viewChild.required<TemplateRef<unknown>>('panel');

    /** Element holding the chosen names, measured for fit. */
    private readonly _valueElement = viewChild.required<ElementRef<HTMLElement>>('valueBox');

    /** Form bound to the select, of any kind. */
    private readonly _form = new FormBinding(
        this._host,
        () => this.showErrors() ?? this._config.showErrors
    );

    /** ID of the panel's list. */
    protected readonly _listId: string = this._ids.nextId('duc-select-list');

    private readonly _panelOpen = signal(false);

    /** Whether the panel is open. */
    readonly panelOpen = this._panelOpen.asReadonly();

    /**
     * Whether the select itself has focus.
     * @docs-private
     */
    readonly _focused = signal(false);

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly focused = computed(() => this._focused() || this._panelOpen());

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

    /** Choice compared by `compareWith`; a multiple one in the options' order. */
    private readonly _selection = new ValueSelection({
        value: this.value,
        multiple: this.multiple,
        compareWith: this.compareWith,
        listed: computed(() => this._options().map(option => option.value())),
        commit: value => this._commit(value)
    });

    /** Chosen options, in listed order. */
    readonly selected = computed(() => this._options().filter(option => option.selected()));

    /**
     * Implemented as part of `BoxedFieldControl`. A value no option has yet shows nothing.
     * @docs-private
     */
    readonly empty = computed(() => this.selected().length === 0);

    /** Whether the select-all box is drawn. */
    protected readonly _showSelectAll = computed(() => this.multiple() && this.showSelectAll());

    /** Options a select-all takes: enabled, with a value. */
    protected readonly _choosable = computed(() =>
        this._options().filter(option => !option.disabled() && !isNoneValue(option.value()))
    );

    protected readonly _allChosen = computed(() =>
        this._selection.allSelected(this._choosable().map(option => option.value()))
    );
    protected readonly _someChosen = computed(() =>
        this._selection.someSelected(this._choosable().map(option => option.value()))
    );

    /** Names of the chosen options, read after each render since option text can change. */
    protected readonly _names = linkedSignal(() => this._readNames(), { equal: sameNames });

    /** Every chosen name, comma-joined. */
    protected readonly _allNamesText = computed(() => this._names().join(', '));

    /** Number of chosen values counted as "+n more", as last measured. */
    private readonly _hidden = signal(0);

    /** Count after the names that fit, `0` when all fit. Values without an option count too. */
    protected readonly _count = computed(() => (this.multiple() ? this._hidden() : 0));

    /** Names that fit, comma-joined, before the count. */
    protected readonly _namesText = computed(() => {
        const names = this._names();
        const shown = Math.max(1, this._selection.values().length - this._count());
        return names.slice(0, shown).join(', ');
    });

    /** Every chosen name, as the field's tooltip while some are counted. */
    protected readonly _title = computed(() => (this._count() ? this._allNamesText() : null));

    /** Canvas context for measuring names, made on first use. */
    private _ruler: CanvasRenderingContext2D | null = null;

    /** Context of the `selectTrigger` template. */
    protected readonly _triggerContext = computed<SelectTriggerContext>(() => ({
        $implicit: this.value(),
        options: this.selected(),
        empty: this.empty()
    }));

    /** Whether the clear button shows. */
    protected readonly _showClear = computed(
        () =>
            (this.showClear() ?? this._config.showClear) &&
            !this.empty() &&
            !this.disabled() &&
            !this.loading()
    );

    /** Own descriptions, then the field's. */
    protected readonly _describedBy = computed(
        () =>
            [this.ariaDescribedby(), this._field?.describedBy(), this._group?.describedBy()]
                .filter(Boolean)
                .join(' ') || null
    );

    /** Own labels, then the field's. */
    protected readonly _labelledBy = computed(
        () =>
            [this.ariaLabelledby(), this._field?.labelId(), this._group?.labelId()]
                .filter(Boolean)
                .join(' ') || null
    );

    /** Classes of the host. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-select',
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

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    readonly useActiveDescendant = false;

    /** Row the keys are on. Closed, typing skips disabled rows; open, they stay reachable. */
    private readonly _cursor = new OptionCursor<AnyOption>({
        options: this._options,
        shown: this._panelOpen,
        focus: 'rows',
        wrap: true,
        homeAndEnd: true,
        allowedModifiers: ['shiftKey'],
        skip: option => !this._panelOpen() && option.disabled(),
        onTabOut: () => this._onTabOut()
    });

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    readonly activeOption = this._cursor.rowActive;

    /** Side of the field the panel landed on. */
    protected readonly _placement = signal<'below' | 'above'>('below');

    /** Reason the panel is closing, held until `closed` emits it. */
    private _closeReason: SelectCloseReason = undefined;

    /** Whether choosing a row closes the panel. Tab chooses and leaves by Tab instead. */
    private _pickCloses = true;

    private _onChange: (value: unknown) => void = () => undefined;
    private _onTouched: () => void = () => undefined;

    private readonly _panel = new ConnectedPanel({
        injector: this._injector,
        // Reduced motion keeps the fade, which the engine shortens, and drops the rise.
        panelSelector: '.duc-select__panel',
        content: {
            template: () => this._panelTemplate(),
            viewContainer: inject(ViewContainerRef)
        },
        buildConfig: () => this._buildPanelConfig(),
        isStale: () => this._panelClasses() !== this._builtClasses,
        lightDismiss: {
            outsidePointer: true,
            // A press on the field toggles the panel.
            exclude: () => [this._origin()],
            onDismiss: () => this._close('click')
        },
        onCreate: (panelRef, onStop) => this._onPanelCreated(panelRef, onStop),
        onOpened: () => this.opened.emit(),
        onClosed: () => this._onPanelClosed()
    });

    /** Animation phase of the panel. */
    protected readonly _phase = this._panel.animationState;

    /** Panel classes the cached pane was built with. A change rebuilds it. */
    private _builtClasses = '';

    constructor() {
        this._group = connectToInputGroup(this);
        this._field = this._group ? null : connectToField(this);
        afterEveryRender({
            read: () => {
                this._form.sync();
                this._names.set(this._readNames());
                this._measure();
            }
        });

        // Disabled while open, by an input or a form: the panel goes.
        effect(() => {
            if (this.disabled()) untracked(() => this._close(undefined));
        });

        // New options can take the focused row away, and the keys with it.
        effect(() => {
            this._options();
            if (!untracked(this._panelOpen)) return;
            afterNextRender(() => this._restoreFocus(), { injector: this._injector });
        });

        if (isDevMode()) {
            afterNextRender(() => {
                if (
                    !this._field?.labelId() &&
                    !this._group?.labelId() &&
                    !this.ariaLabel() &&
                    !this.ariaLabelledby()
                ) {
                    devWarning(unnamedSelectWarning());
                }
            });
        }

        inject(DestroyRef).onDestroy(() => {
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

    /** Opens the panel, unless the select is disabled or has nothing to show. */
    open(): void {
        untracked(() => this._open(null));
    }

    /** Opens the panel on the chosen row, or the first or last row per `start`. */
    private _open(start: 'first' | 'last' | null): void {
        if (this._panelOpen() || this.disabled()) return;
        // With nothing to show there's no panel, unless options are loading.
        if (!this._options().length && !this.loading()) return;

        this._panelOpen.set(true);
        this._panel.open({
            // Measured at each open, since the field may have resized.
            width: this._origin().getBoundingClientRect().width,
            afterRender: () => {
                const chosen = this.selected()[0];
                if (start === 'last') this._cursor.moveToLast();
                else if (chosen && start === null) this._cursor.moveTo(chosen);
                else this._cursor.moveToFirst();
            }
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
     * Focuses the select.
     * @param options Focus options, such as `{ preventScroll: true }`.
     */
    focus(options?: FocusOptions): void {
        this._host.focus(options);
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
    _optionPicked(option: AnyOption): void {
        this._selection.pick(option.value());
        if (this.multiple() || !this._pickCloses || !this._panelOpen()) return;
        this._close('select');
        this.focus();
    }

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    _optionHovered(option: AnyOption): void {
        if (!this._panelOpen()) return;
        this._cursor.mark(option);
        // Not scrolled to, which would move a cut-off row from under the pointer.
        if (!this._inHeaderOrFooter(this._document.activeElement)) {
            option.focus({ preventScroll: true });
        }
    }

    /** Puts focus back on a row, or on the select when no row is left. */
    private _restoreFocus(): void {
        if (!this._panelOpen() || !isFocusStranded(this._document)) return;
        const chosen = this.selected()[0];
        if (chosen) this._cursor.moveTo(chosen);
        else this._cursor.moveToFirst();
        if (isFocusStranded(this._document)) this.focus();
    }

    /** Writes the user's change to the value, the form and `selectionChange`. */
    private _commit(value: unknown): void {
        this.value.set(value);
        this._onChange(value);
        this.selectionChange.emit({ source: this, value });
    }

    private _close(reason: SelectCloseReason): void {
        if (!this._panelOpen()) return;
        this._panelOpen.set(false);
        this._cursor.mark(null);
        this._closeReason = reason;
        this._panel.close();
        // The panel was open, so the select was visited.
        this._onTouched();
    }

    /** Handles the end of the panel's exit, including closes the overlay made itself. */
    private _onPanelClosed(): void {
        const reason = this._closeReason;
        this._closeReason = undefined;
        if (this._panelOpen()) {
            this._panelOpen.set(false);
            this._cursor.mark(null);
            this._onTouched();
        }
        this.closed.emit(reason);
    }

    private _readNames(): readonly string[] {
        return this.selected().map(option => option.viewValue);
    }

    /** Measures how many chosen names fit before "+n more", at least the first. */
    private _measure(): void {
        const box = this._valueElement().nativeElement;
        const names = box.querySelector<HTMLElement>('.duc-select__names');
        const total = this._selection.values().length;
        // Not laid out, as when hidden: every name stays.
        if (!names || !this.multiple() || total < 2 || box.clientWidth === 0) {
            this._hidden.set(0);
            return;
        }
        this._ruler ??= box.ownerDocument.createElement('canvas').getContext('2d');
        const ruler = this._ruler;
        if (!ruler) return;
        const style = getComputedStyle(names);
        ruler.font = style.font;
        const spacing = parseFloat(style.letterSpacing) || 0;
        const width = (text: string) => ruler.measureText(text).width + spacing * text.length;
        const gap = parseFloat(getComputedStyle(box).columnGap) || 0;
        const room = box.clientWidth;
        const all = this._names();
        let shown = all.length;
        while (shown > 1) {
            const rest = total - shown;
            const text = all.slice(0, shown).join(', ');
            const need = width(text) + (rest > 0 ? gap + width(this._labels.more(rest)) : 0);
            if (need <= room) break;
            shown--;
        }
        this._hidden.set(total - shown);
    }

    /** Element the panel lines up with: the input group's box, or the select's own. */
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
                // Too tall for either side, it shrinks and scrolls rather than cover the field.
                shrinkToFit: true
            },
            scroll: 'reposition',
            closeWhenAnchorHidden: true,
            panelClass: this._builtClasses ? this._builtClasses.split(' ') : []
        };
    }

    /** Wires a new pane: its side, keys and focus leaving it. */
    private _onPanelCreated(panelRef: PanelRef, onStop: (stop: () => void) => void): void {
        onStop(
            panelRef.positionChanges.listen(position =>
                this._placement.set(position.overlayY === 'bottom' ? 'above' : 'below')
            )
        );
        onStop(panelRef.keydowns.listen(event => this._onPanelKeydown(event)));

        // With a header or footer, Tab moves within the panel, and focus leaving it ends the visit.
        const pane = panelRef.panelElement;
        const onFocusOut = (event: FocusEvent): void => {
            const next = event.relatedTarget as Node | null;
            // No target means a click or blur, which light dismiss handles.
            if (!next || !this._hasHeaderOrFooter()) return;
            if (!pane.contains(next) && !this._origin().contains(next)) this._close('tab');
        };
        pane.addEventListener('focusout', onFocusOut);
        onStop(() => pane.removeEventListener('focusout', onFocusOut));
    }

    private _hasHeaderOrFooter(): boolean {
        return !!this._header() || !!this._footer() || this._showSelectAll();
    }

    /** Whether an element is in the panel's header or footer. */
    private _inHeaderOrFooter(target: EventTarget | null): boolean {
        if (!(target instanceof Element)) return false;
        const pane = this._panel.panelRef?.panelElement;
        return (
            !!pane?.contains(target) && !!target.closest('.duc-select__header, .duc-select__footer')
        );
    }

    /** Toggles every choosable option, from the select-all box. */
    protected _onSelectAll(): void {
        if (!this.disabled()) this._toggleAll();
    }

    /** Chooses the active row and closes, as native Tab does. A header or footer keeps Tab. */
    private _onTabOut(): void {
        if (!this._panelOpen() || this._hasHeaderOrFooter()) return;
        const active = this._cursor.active();
        if (!this.multiple() && active && !active.disabled()) {
            this._pickCloses = false;
            active._pick();
            this._pickCloses = true;
        }
        this._leave();
    }

    /** Closes on Tab, which goes on from the select rather than from the overlay. */
    private _leave(): void {
        this._close('tab');
        this.focus({ preventScroll: true });
    }

    /** Whether Tab would take focus out of the panel, past its first or last tab stop. */
    private _tabLeavesPanel(event: KeyboardEvent): boolean {
        const pane = this._panel.panelRef?.panelElement;
        if (!pane) return false;
        const stops = this._interactivity.tabbables(pane);
        return event.target === (event.shiftKey ? stops[0] : stops[stops.length - 1]);
    }

    protected _onClick(): void {
        if (this.disabled()) return;
        this.focus();
        this.toggle();
    }

    protected _onClear(event: Event): void {
        // The select's own click would open it.
        event.stopPropagation();
        this._selection.clear();
        this.focus();
    }

    protected _onBlur(): void {
        this._focused.set(false);
        if (!this._panelOpen()) this._onTouched();
    }

    /** Handles the select's own keys. The panel's reach it through the overlay. */
    protected _onKeydown(event: KeyboardEvent): void {
        // Keys on the clear button are its own.
        if (this.disabled() || event.target !== this._host) return;
        if (this._panelOpen()) this._onOpenKeydown(event);
        else this._onClosedKeydown(event);
    }

    /** Handles keydowns the overlay passes from this panel; a header or footer gets list keys. */
    private _onPanelKeydown(event: KeyboardEvent): void {
        // Keys composing in an input method editor belong to a header filter.
        if (isComposingEvent(event)) return;
        const target = event.target as Node | null;
        if (!this._panel.panelRef?.contains(target)) return;
        if (event.key === 'Tab' && this._hasHeaderOrFooter()) {
            if (this._tabLeavesPanel(event)) this._leave();
            return;
        }
        if (this._inHeaderOrFooter(target)) {
            if (!HEADER_NAV_KEYS.has(event.key)) return;
            // Enter on a button or a link of yours presses it.
            if (event.key === 'Enter' && !(target as Element).matches(TEXT_INPUT)) return;
        }
        this._onOpenKeydown(event);
    }

    private _onClosedKeydown(event: KeyboardEvent): void {
        const { key } = event;
        if (isHeldPress(event)) {
            event.preventDefault();
            return;
        }
        if (key === 'Delete' && this._showClear() && !hasModifierKey(event)) {
            event.preventDefault();
            this._selection.clear();
            return;
        }
        const opens =
            ((key === 'Enter' || (key === ' ' && !this._cursor.isTyping())) &&
                !hasModifierKey(event)) ||
            OPENING_ARROWS.has(key);
        if (opens) {
            event.preventDefault();
            this._open(key === 'Home' ? 'first' : key === 'End' ? 'last' : null);
            return;
        }
        if (
            this.multiple() ||
            key.length !== 1 ||
            hasModifierKey(event, 'ctrlKey', 'metaKey', 'altKey')
        ) {
            return;
        }

        // Typing chooses by name with the panel shut, as a native select does.
        const chosen = this.selected()[0];
        if (chosen) this._cursor.mark(chosen);
        const before = this._cursor.keys.activeItem();
        this._cursor.onKeydown(event);
        const after = this._cursor.keys.activeItem();
        if (after && after !== before && !after.disabled()) {
            after._pick();
            // Nothing moved on screen, so announce it, briefly.
            this._announcer.announce(after.viewValue, ANNOUNCE_DURATION);
        }
    }

    private _onOpenKeydown(event: KeyboardEvent): void {
        const { key } = event;
        const vertical = key === 'ArrowDown' || key === 'ArrowUp';
        const typing = this._cursor.isTyping();

        if (isHeldPress(event)) {
            event.preventDefault();
            return;
        }

        if ((key === 'Escape' && !hasModifierKey(event)) || (vertical && event.altKey)) {
            event.preventDefault();
            event.stopPropagation();
            this._close('escape');
            this.focus();
            return;
        }

        // While a name is typed Space is part of it, but Enter still chooses.
        if ((key === 'Enter' || (key === ' ' && !typing)) && !hasModifierKey(event)) {
            event.preventDefault();
            this._cursor.active()?._pick();
            return;
        }

        if (
            this.multiple() &&
            (key === 'a' || key === 'A') &&
            !typing &&
            hasModifierKey(event, 'ctrlKey', 'metaKey')
        ) {
            event.preventDefault();
            this._toggleAll();
            return;
        }

        // The list runs down, so left and right move nothing.
        if (key === 'ArrowLeft' || key === 'ArrowRight') return;

        const before = this._cursor.keys.activeIndex();
        this._cursor.onKeydown(event);
        const active = this._cursor.active();
        // As `<select multiple>`, Shift+arrow chooses as it moves.
        if (
            this.multiple() &&
            vertical &&
            event.shiftKey &&
            active &&
            before !== this._cursor.keys.activeIndex()
        ) {
            active._pick();
        }
    }

    /** Chooses every choosable option, or none if all are chosen. */
    private _toggleAll(): void {
        this._selection.toggleAll(this._choosable().map(option => option.value() as unknown));
    }
}
