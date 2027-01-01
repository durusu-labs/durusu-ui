import {
    afterNextRender,
    afterRenderEffect,
    ApplicationRef,
    booleanAttribute,
    ComponentRef,
    computed,
    createComponent,
    DestroyRef,
    Directive,
    effect,
    ElementRef,
    EnvironmentInjector,
    forwardRef,
    inject,
    Injector,
    input,
    model,
    isDevMode,
    Renderer2,
    signal,
    untracked,
    ViewContainerRef
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { devWarning, ManagedTimeout } from '@durusu/base/utils';
import { hasModifierKey, isComposingEvent, LiveAnnouncer } from '@durusu/base/a11y';
import {
    ConnectedPanel,
    connectedFlipChain,
    PanelConfig,
    PanelRef,
    bindOpen
} from '@durusu/base/overlay';
import { Platform } from '@durusu/base/platform';
import { DURUSU_CHIP_INPUT } from '@durusu/ui/chips';
import { injectFieldContext } from '@durusu/ui/field';
import { TextInput } from '@durusu/ui/input';
import { AnyOption, OptionCursor } from '@durusu/ui/option';
import { CircularProgress } from '@durusu/ui/circular-progress';
import { Autocomplete } from './autocomplete';
import { injectAutocompleteConfig, injectAutocompleteLabels } from './autocomplete-config';
import { unnamedAutocompleteWarning } from './autocomplete-errors';
import { AutocompleteOrigin } from './autocomplete-origin';
import { AutocompleteCloseReason } from './autocomplete-types';

/** Delay before the number of suggestions is announced. */
const ANNOUNCE_DELAY = 500;

/** Input group whose box may hold the input. */
const INPUT_GROUP = '.duc-input-group';

/** Makes an `<input>` or `<textarea>` the combobox of a `durusu-autocomplete`. */
@Directive({
    selector: 'input[autocompleteTriggerFor], textarea[autocompleteTriggerFor]',
    exportAs: 'autocompleteTrigger',
    providers: [
        {
            provide: NG_VALUE_ACCESSOR,
            useExisting: forwardRef(() => AutocompleteTrigger),
            multi: true
        }
    ],
    host: {
        '[attr.role]': 'autocompleteDisabled() ? null : "combobox"',
        '[attr.autocomplete]': 'autocompleteDisabled() ? null : "off"',
        '[attr.aria-autocomplete]': 'autocompleteDisabled() ? null : "list"',
        '[attr.aria-haspopup]': 'autocompleteDisabled() ? null : "listbox"',
        '[attr.aria-expanded]': 'autocompleteDisabled() ? null : panelOpen()',
        '[attr.aria-controls]': 'panelOpen() ? autocomplete().id() : null',
        '[attr.aria-activedescendant]': '_activeId()',
        '[attr.aria-busy]': '_loading() || null',
        '(input)': '_onInput()',
        '(click)': '_onClick()',
        '(blur)': '_onBlur()'
    }
})
export class AutocompleteTrigger implements ControlValueAccessor {
    private readonly _element: HTMLInputElement | HTMLTextAreaElement =
        inject<ElementRef<HTMLInputElement | HTMLTextAreaElement>>(ElementRef).nativeElement;
    private readonly _injector = inject(Injector);
    private readonly _environment = inject(EnvironmentInjector);
    private readonly _appRef = inject(ApplicationRef);
    private readonly _announcer = inject(LiveAnnouncer);
    private readonly _isBrowser = inject(Platform).isBrowser;
    private readonly _field = injectFieldContext();
    private readonly _config = injectAutocompleteConfig();
    private readonly _labels = injectAutocompleteLabels();

    /** `durusuInput` on the same element, which handles the form's `disabled`. */
    private readonly _control = inject(TextInput, { self: true, optional: true });

    /** Chip grid input on the same element, which turns selections into chips. */
    private readonly _chipInput = inject(DURUSU_CHIP_INPUT, { self: true, optional: true });

    /** Autocomplete whose suggestions the input opens. */
    readonly autocomplete = input.required<Autocomplete>({ alias: 'autocompleteTriggerFor' });

    /** Element that the panel aligns with, instead of the field. */
    readonly autocompleteConnectedTo = input<AutocompleteOrigin | null>(null);

    /** Whether the suggestions are open. Two-way. Set to `true`, it waits for suggestions to show. */
    readonly autocompleteOpen = model(false);

    /** Whether the autocomplete is turned off, leaving a plain input. */
    readonly autocompleteDisabled = input(false, { transform: booleanAttribute });

    private readonly _panelOpen = signal(false);

    /** Whether the panel is open, from the start of its entry to the start of its exit. */
    readonly panelOpen = this._panelOpen.asReadonly();

    /** Whether the user requested suggestions since the panel last closed. */
    private readonly _wanted = signal(false);

    /** Suggestions the input would show. */
    private readonly _options = computed<readonly AnyOption[]>(() => this.autocomplete().options());

    private readonly _typed = signal('');

    /**
     * Text typed since the last selection. Empty while the input shows the selection.
     * @docs-private
     */
    readonly _query = this._typed.asReadonly();

    /**
     * Last selected or written value. Wrapped in a new object so rewrites are detected,
     * and `null` until there is one, which leaves the element's own text alone.
     */
    private readonly _commit = signal<{ readonly value: unknown } | null>(null);

    /**
     * Selected value, for the suggestions' check mark.
     * @docs-private
     */
    readonly _chosenValue = computed(() => {
        const commit = this._commit();
        return commit ? commit.value : null;
    });

    /** Whether suggestions are loading. */
    protected readonly _loading = computed(() => this.autocomplete().loading());

    /** Manages the active suggestion. Skips disabled suggestions and has no typeahead. */
    private readonly _cursor = new OptionCursor<AnyOption>({
        options: this._options,
        shown: this._panelOpen,
        focus: 'input',
        typeahead: false,
        wrap: true
    });

    /**
     * Active suggestion.
     * @docs-private
     */
    readonly _active = this._cursor.rowActive;

    /** ID of the active suggestion, for `aria-activedescendant`. */
    protected readonly _activeId = this._cursor.activeId;

    /**
     * Side of the field that the panel opened on.
     * @docs-private
     */
    readonly _placement = signal<'below' | 'above'>('below');

    /**
     * ID of the field's label, used to label the listbox.
     * @docs-private
     */
    readonly _fieldLabelId = computed(() => this._field?.labelId() ?? null);

    /** Whether text has been typed since the last selection. */
    private _typing = false;

    /** Whether the arrows moved since the last keystroke, so Enter selects the active row. */
    private _navigated = false;

    /** Whether the last Enter took a suggestion. */
    private _tookByEnter = false;

    /** Suggestion written into the input by `autoSelectActiveOption`, but not yet selected. */
    private _pending: AnyOption | null = null;

    /** Where to put the active suggestion when the arrows open the panel. */
    private _openAt: 'first' | 'last' | null = null;

    /** Reason the panel is closing, emitted by `closed` once the exit ends. */
    private _closeReason: AutocompleteCloseReason = undefined;

    /** Autocomplete the panel was opened with, until its exit ends. */
    private readonly _attached = signal<Autocomplete | null>(null);

    private readonly _searchTimer = new ManagedTimeout();
    private readonly _announceTimer = new ManagedTimeout();
    private _spinner: ComponentRef<CircularProgress> | null = null;
    private _destroyed = false;

    private _onChange: (value: unknown) => void = () => undefined;
    private _onTouched: () => void = () => undefined;

    private readonly _panel = new ConnectedPanel({
        injector: this._injector,
        // Reduced motion keeps the shortened fade but drops the rise.
        panelSelector: '.duc-autocomplete__panel',
        content: {
            template: () => this.autocomplete()._panelTemplate(),
            viewContainer: inject(ViewContainerRef)
        },
        buildConfig: () => this._buildPanelConfig(),
        isStale: () => this._panelKey() !== this._builtKey,
        lightDismiss: {
            outsidePointer: true,
            // Presses on the input or its field don't count as outside.
            exclude: () => [this._element, this._origin()],
            onDismiss: () => this._close('click')
        },
        onCreate: (panelRef, onStop) => this._onPanelCreated(panelRef, onStop),
        onOpened: () => {
            if (!this._destroyed) this._attached()?.opened.emit();
        },
        onClosed: () => this._onPanelClosed()
    });

    /**
     * Animation phase of the panel.
     * @docs-private
     */
    readonly _phase = this._panel.animationState;

    /** Inputs the cached pane was built for. Rebuilt when they change. */
    private _builtKey = '';

    constructor() {
        // Registered first, so Enter selects the active suggestion before a chip input adds text.
        const unlisten = inject(Renderer2).listen(
            this._element,
            'keydown',
            (event: KeyboardEvent) => this._onKeydown(event)
        );

        // Show the panel only while suggestions are requested and available. No empty state.
        afterRenderEffect({
            write: () => {
                const wanted = this._wanted();
                const count = this._options().length;
                // Another autocomplete's panel leaves before this one's opens.
                const attached = this._attached();
                const free = !attached || attached === this.autocomplete();
                untracked(() => {
                    if (wanted && count > 0 && free && !this._panelOpen()) this._show();
                    else if (this._panelOpen() && count === 0) this._hide('empty');
                });
            }
        });

        // Turned off, disabled or bound to another autocomplete while open: the panel goes.
        effect(() => {
            const autocomplete = this.autocomplete();
            const off = this.autocompleteDisabled() || !!this._control?.disabled();
            untracked(() => {
                const attached = this._attached();
                if (off || (attached && attached !== autocomplete)) this._close(undefined);
            });
        });

        // A chip input that made a chip of the text emptied itself, and the suggestions go with it.
        effect(() => {
            if (this._chipInput?._text() !== '') return;
            untracked(() => {
                if (this._typed() === '') return;
                this._searchTimer.cancel();
                this._typing = false;
                this._typed.set('');
                this._close(undefined);
            });
        });

        // Reset the active suggestion when the list changes, unless the arrows moved since.
        effect(() => {
            this._options();
            untracked(() => {
                if (this._panelOpen() && !this._navigated) this._cursor.mark(null);
            });
        });

        // Announce the number of suggestions, since focus stays in the input.
        effect(() => {
            const count = this._options().length;
            const query = this._typed();
            const loading = this._loading();
            untracked(() => {
                this._announceTimer.cancel();
                if (!this._wanted() || query.trim() === '' || loading) return;
                this._announceTimer.schedule(
                    () => this._announcer.announce(this._labels.results(count)),
                    ANNOUNCE_DELAY
                );
            });
        });

        // Written after render so `displayWith` is bound. Never overwrites typed text.
        afterRenderEffect({
            write: () => {
                if (this._chipInput) return;
                const commit = this._commit();
                if (!commit) return;
                const text = this.autocomplete()._display(commit.value);
                untracked(() => {
                    if (this._typing) return;
                    if (this._element.value !== text) this._element.value = text;
                });
            }
        });

        // A spinner stands in for the addons after the input while loading.
        afterRenderEffect({
            write: () => {
                const loading = this._loading() && !this.autocompleteDisabled();
                untracked(() => this._toggleSpinner(loading));
            }
        });

        // A chip input clears the combobox attributes when it has no suggestions, so rewrite them.
        if (this._chipInput) afterNextRender({ write: () => this._writeAria() });

        if (isDevMode()) {
            afterNextRender(() => {
                const element = this._element;
                if (
                    !this._field?.labelId() &&
                    !element.labels?.length &&
                    !element.getAttribute('aria-label') &&
                    !element.getAttribute('aria-labelledby')
                ) {
                    devWarning(unnamedAutocompleteWarning());
                }
            });
        }

        inject(DestroyRef).onDestroy(() => {
            this._destroyed = true;
            unlisten();
            this._searchTimer.cancel();
            this._announceTimer.cancel();
            this._toggleSpinner(false);
            this._cursor.destroy();
            this._panel.dispose();
            this._release(this.autocomplete());
            const attached = this._attached();
            if (attached) this._release(attached);
        });
        bindOpen({
            open: this.autocompleteOpen,
            shown: this._panelOpen,
            waiting: this._wanted,
            show: () => this.open(),
            hide: () => this.close()
        });
    }

    /** Opens the panel, like Alt+↓. It shows once there are suggestions. */
    open(): void {
        untracked(() => {
            if (!this._canOpen()) return;
            this._claim();
            this._wanted.set(true);
        });
    }

    /** Closes the panel. */
    close(): void {
        this._close(undefined);
    }

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    writeValue(value: unknown): void {
        this._typing = false;
        this._pending = null;
        this._typed.set('');
        this._commit.set({ value });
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
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    setDisabledState(disabled: boolean): void {
        // `durusuInput` applies it.
        if (!this._control) this._element.disabled = disabled;
        if (disabled) this._close(undefined);
    }

    /**
     * Selects a suggestion.
     * @docs-private
     */
    _pick(option: AnyOption): void {
        if (option.disabled()) return;
        const panel = this._attached() ?? this.autocomplete();
        const value: unknown = option.value();
        const text = panel._display(value);
        this._searchTimer.cancel();
        this._typing = false;
        this._pending = null;
        this._typed.set('');
        if (this._chipInput) {
            // The chip grid adds it as a chip and clears the input.
            this._chipInput._addSuggestion(value, text);
        } else {
            this._commit.set({ value });
            this._element.value = text;
            this._onChange(value);
        }
        panel.optionSelected.emit({ source: panel, option, value });
        this._close('select');
    }

    protected _onInput(): void {
        const text = this._element.value;
        this._typing = true;
        this._pending = null;
        this._navigated = false;
        this._typed.set(text);
        this._cursor.mark(null);
        // While typing, the value is the free text, with the suggestions turned off too.
        if (!this._chipInput) this._onChange(text);
        if (this.autocompleteDisabled()) return;
        this._scheduleSearch(text);
        if (this._canOpen()) {
            this._claim();
            this._wanted.set(true);
        }
    }

    protected _onClick(): void {
        if (this.autocompleteDisabled() || this._panelOpen()) return;
        if (this.autocomplete()._openOnClick()) this.open();
    }

    protected _onBlur(): void {
        this._onTouched();
        // Presses in the panel keep focus, so a blur means focus left the field.
        this._close('blur');
    }

    private _onKeydown(event: KeyboardEvent): void {
        if (this.autocompleteDisabled() || isComposingEvent(event)) return;
        const open = this._panelOpen();

        switch (event.key) {
            case 'ArrowDown':
            case 'ArrowUp': {
                if (hasModifierKey(event, 'ctrlKey', 'metaKey', 'shiftKey')) return;
                const down = event.key === 'ArrowDown';
                if (event.altKey) {
                    if (down && !open && this._canOpen()) {
                        event.preventDefault();
                        this.open();
                    } else if (!down && open) {
                        event.preventDefault();
                        this._close(undefined);
                    }
                    return;
                }
                if (open) {
                    event.preventDefault();
                    this._navigate(down ? 1 : -1);
                    return;
                }
                if (!this._canOpen() || this._options().length === 0) return;
                event.preventDefault();
                this._openAt = down ? 'first' : 'last';
                this.open();
                return;
            }

            case 'Enter': {
                // Enter still held after it took a suggestion submits nothing.
                if (event.repeat && this._tookByEnter) {
                    event.preventDefault();
                    return;
                }
                this._tookByEnter = false;
                if (!open || hasModifierKey(event)) return;
                // Only select an arrowed-to suggestion. Otherwise the typed text stands, and the
                // key goes on to the form.
                const active = this._cursor.active();
                if (!active || !this._navigated) {
                    this._close('enter');
                    return;
                }
                event.preventDefault();
                this._tookByEnter = true;
                this._pick(active);
                return;
            }

            case 'Tab': {
                if (!open) return;
                const active = this._cursor.active();
                if (active && this._navigated) this._pick(active);
                else this._close('tab');
                return;
            }

            case 'Escape': {
                if (hasModifierKey(event)) return;
                if (!open) {
                    // Nothing to close, so let the key through.
                    this._wanted.set(false);
                    return;
                }
                event.preventDefault();
                // Keep the key from also closing a surrounding dialog.
                event.stopPropagation();
                this._close('escape');
                return;
            }
        }
    }

    /** Moves the active suggestion and writes its text if `autoSelectActiveOption` is on. */
    private _navigate(delta: 1 | -1): void {
        if (!this._options().length) return;
        this._navigated = true;
        if (!this._cursor.active()) {
            if (delta > 0) this._cursor.moveToFirst();
            else this._cursor.moveToLast();
        } else if (delta > 0) {
            this._cursor.keys.setNextItemActive();
        } else {
            this._cursor.keys.setPreviousItemActive();
        }
        const active = this._cursor.active();
        if (active && this.autocomplete()._autoSelectActive()) {
            this._pending = active;
            this._element.value = this.autocomplete()._display(active.value());
        }
    }

    /** Takes the panel over from another input, closing it there first. */
    private _claim(): void {
        const panel = this.autocomplete();
        const other = panel._trigger();
        if (other && other !== this) other.close();
        panel._trigger.set(this);
    }

    /** Gives up an autocomplete's panel, if this input has it. */
    private _release(panel: Autocomplete): void {
        if (panel._trigger() === this) panel._trigger.set(null);
    }

    /** Opens the overlay once there are suggestions to show. */
    private _show(): void {
        const panel = this.autocomplete();
        this._claim();
        this._attached.set(panel);
        this._panelOpen.set(true);
        this._closeReason = undefined;
        const start = this._openAt;
        this._openAt = null;
        this._panel.open({
            // Measured on every open, since the field may have resized.
            width: Math.max(panel.panelWidth() ?? 0, this._origin().getBoundingClientRect().width),
            afterRender: () => {
                if (start) this._navigate(start === 'first' ? 1 : -1);
            }
        });
    }

    /** Stops requesting suggestions and closes the overlay. */
    private _close(reason: AutocompleteCloseReason): void {
        this._wanted.set(false);
        this._openAt = null;
        if (!this._panelOpen()) return;

        // Leaving keeps a suggestion written by the arrows. Escape restores the typed text.
        const pending = this._pending;
        if (pending && reason !== 'select') {
            this._pending = null;
            if (reason !== 'escape' && !pending.disabled()) {
                this._pick(pending);
                return;
            }
            this._element.value = this._typed();
        }
        this._hide(reason);
    }

    /** Closes the overlay. It reopens if suggestions are still requested and arrive. */
    private _hide(reason: AutocompleteCloseReason): void {
        if (reason === 'empty' && this._pending) {
            this._element.value = this._typed();
            this._pending = null;
        }
        this._panelOpen.set(false);
        this._navigated = false;
        this._cursor.mark(null);
        this._closeReason = reason;
        this._panel.close();
    }

    /** Handles the end of the panel's exit, including closes triggered by the overlay. */
    private _onPanelClosed(): void {
        const reason = this._closeReason;
        this._closeReason = undefined;
        if (this._panelOpen()) {
            this._panelOpen.set(false);
            this._wanted.set(false);
            this._cursor.mark(null);
        }
        const panel = this._attached();
        this._attached.set(null);
        // Another autocomplete was bound while this one's panel was open.
        if (panel && panel !== this.autocomplete()) this._release(panel);
        if (!this._destroyed) panel?.closed.emit(reason);
    }

    private _scheduleSearch(text: string): void {
        this._searchTimer.cancel();
        const panel = this.autocomplete();
        this._searchTimer.schedule(() => {
            if (!this._destroyed) panel.queryChange.emit(text);
        }, this._config.searchDebounce);
    }

    private _canOpen(): boolean {
        const element = this._element;
        return !this.autocompleteDisabled() && !element.readOnly && !element.disabled;
    }

    /** Element that the panel aligns with: the origin, the field or the input. */
    private _origin(): HTMLElement {
        return (
            this.autocompleteConnectedTo()?.elementRef.nativeElement ??
            this._field?.box() ??
            this._element
        );
    }

    /** Inputs the pane is built from. */
    private _panelKey(): string {
        return `${this.autocomplete().id()} ${this.autocomplete()._panelClasses()}`;
    }

    private _buildPanelConfig(): PanelConfig {
        this._builtKey = this._panelKey();
        const classes = this.autocomplete()._panelClasses();
        return {
            positioning: {
                connectedTo: this._origin(),
                positions: connectedFlipChain({
                    originX: 'start',
                    overlayX: 'start',
                    originY: 'bottom',
                    overlayY: 'top'
                }),
                // Shrink and scroll rather than covering the field when there's no room.
                shrinkToFit: true
            },
            scroll: 'reposition',
            closeWhenAnchorHidden: true,
            panelClass: classes ? classes.split(' ') : []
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

    /** Adds or removes the loading spinner. */
    private _toggleSpinner(show: boolean): void {
        if (!show) {
            const spinner = this._spinner;
            this._spinner = null;
            if (!spinner) return;
            this._appRef.detachView(spinner.hostView);
            spinner.location.nativeElement.remove();
            spinner.destroy();
            return;
        }
        if (this._spinner || !this._isBrowser) return;
        // In an input group the spinner is an addon after the input, in place of those that follow.
        // An input on its own has no room for one.
        const group = this._element.closest(INPUT_GROUP);
        if (!group || group !== this._element.parentElement) return;
        const host = this._element.ownerDocument.createElement('durusu-circular-progress');
        host.classList.add('duc-autocomplete__spinner', 'duc-input-group__addon');
        this._element.after(host);
        const spinner = createComponent(CircularProgress, {
            environmentInjector: this._environment,
            elementInjector: this._injector,
            hostElement: host
        });
        spinner.setInput('size', 'small');
        spinner.setInput('color', 'current');
        spinner.setInput('aria-label', this._labels.loading);
        this._appRef.attachView(spinner.hostView);
        this._spinner = spinner;
    }

    /** Writes the combobox attributes. */
    private _writeAria(): void {
        const element = this._element;
        const set = (name: string, value: string | null): void => {
            if (value === null) element.removeAttribute(name);
            else element.setAttribute(name, value);
        };
        const on = !this.autocompleteDisabled();
        set('role', on ? 'combobox' : null);
        set('autocomplete', on ? 'off' : null);
        set('aria-autocomplete', on ? 'list' : null);
        set('aria-haspopup', on ? 'listbox' : null);
        set('aria-expanded', on ? String(this._panelOpen()) : null);
        set('aria-controls', this._panelOpen() ? this.autocomplete().id() : null);
        set('aria-activedescendant', this._activeId());
    }
}
