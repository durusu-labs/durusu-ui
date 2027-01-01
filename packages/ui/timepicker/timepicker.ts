import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    DOCUMENT,
    effect,
    forwardRef,
    inject,
    Injector,
    input,
    model,
    isDevMode,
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
    hasModifierKey,
    IdGenerator,
    isComposingEvent,
    isEscapeDismissal,
    KeyManager
} from '@durusu/base/a11y';
import { bindOpen, ConnectedPanel, PanelConfig, PanelRef } from '@durusu/base/overlay';
import { Platform } from '@durusu/base/platform';
import { scrollIntoList } from '@durusu/base/scrolling';
import { clamp, devWarning, normalizeClasses, optionalBooleanAttribute } from '@durusu/base/utils';
import {
    DateLocale,
    pickerNoInputWarning,
    pickerPositions,
    pickerTimes,
    pickerTwoInputsError,
    PlainTime,
    plainTimeSeconds,
    TimeClock,
    timeFormatOptions,
    TimeListItem,
    toPlainTime
} from '@durusu/base/datetime';
import { AnyOption, DURUSU_OPTION_PARENT, ListOption, OptionParent } from '@durusu/ui/option';
import {
    injectTimepickerConfig,
    injectTimepickerLabels,
    TimepickerAlign,
    TimepickerPosition
} from './timepicker-config';
import {
    registerFieldTimepicker,
    TimepickerHost,
    TimepickerInputRef,
    TimepickerTime
} from './timepicker-host';

/** Minimum width of the list. */
const PANEL_MIN_WIDTH = 128;

/** Number of times that Page Up and Page Down move. */
const PAGE_STEP = 4;

/** List of times for a time input, opened from the input or a toggle. */
@Component({
    selector: 'durusu-timepicker',
    exportAs: 'durusuTimepicker',
    templateUrl: './timepicker.html',
    styleUrl: './timepicker.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [ListOption],
    providers: [{ provide: DURUSU_OPTION_PARENT, useExisting: forwardRef(() => Timepicker) }]
})
export class Timepicker implements TimepickerHost, OptionParent {
    private readonly _injector = inject(Injector);
    private readonly _document = inject(DOCUMENT);
    private readonly _platform = inject(Platform);
    private readonly _locale = inject(DateLocale);
    private readonly _config = injectTimepickerConfig();
    protected readonly _labels = injectTimepickerLabels();

    /** Interval between listed times, such as `'1h30m'`. Defaults to the config's. */
    readonly interval = input<number | string | undefined>(undefined);

    /** Times to list instead of every interval. */
    readonly times = input<readonly TimepickerTime[] | null>(null);

    /** Clock that times are written on. Defaults to the config's. */
    readonly clock = input<TimeClock | undefined>(undefined);

    /** Whether times include seconds. Defaults to the config's. */
    readonly showSeconds = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Side of the field that the list opens on. Defaults to the config's. */
    readonly position = input<TimepickerPosition | undefined>(undefined);

    /** Edge of the field that the list lines up with. Defaults to the config's. */
    readonly align = input<TimepickerAlign | undefined>(undefined);

    /** Classes added to the overlay pane. Defaults to the config's. */
    readonly panelClass = input<string | readonly string[] | undefined>(undefined);

    /** Whether the timepicker is disabled. Defaults to its input's state. */
    readonly disabledInput = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            // eslint-disable-next-line @angular-eslint/no-input-rename
            alias: 'disabled',
            transform: optionalBooleanAttribute
        }
    );

    /** Accessible name of the list. Defaults to the field's label. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** Emits a time picked in the list. */
    readonly timeSelected = output<PlainTime>();

    /** Whether the list is open. Two-way. An open it refuses, as while disabled, sets this back to `false`. */
    readonly openState = model(false, { alias: 'open' });

    /** Emits when the list has opened. */
    readonly opened = output<void>();

    /** Emits when the list has closed. */
    readonly closed = output<void>();

    /** Id of the listbox. */
    readonly listId = inject(IdGenerator).nextId('duc-timepicker-');

    private readonly _panelOpen = signal(false);

    /** Whether the list is open. */
    readonly panelOpen = this._panelOpen.asReadonly();

    /** Input that the timepicker lists times for. */
    private readonly _input = signal<TimepickerInputRef | null>(null);

    /** Side of the field that the list opened on. */
    protected readonly _placement = signal<'below' | 'above'>('below');

    /** Whether the timepicker or its input is disabled. */
    readonly disabled = computed(() => this.disabledInput() ?? this._input()?.disabled() ?? false);

    /** @docs-private */
    readonly _showSeconds = computed(() => this.showSeconds() ?? this._config.showSeconds);

    /**
     * Format of the times.
     * @docs-private
     */
    readonly _format = computed(() =>
        timeFormatOptions(
            this.clock() ?? this._config.clock,
            this._showSeconds(),
            this._locale.locale()
        )
    );

    /**
     * Times listed.
     * @docs-private
     */
    protected readonly _options = computed<readonly TimeListItem[]>(() => {
        const input = this._input();
        const options = {
            interval: this.interval() ?? this._config.interval,
            times: this.times(),
            min: input?.min() ?? null,
            max: input?.max() ?? null,
            filter: input?.timeFilter() ?? null,
            format: this._format(),
            seconds: this._showSeconds(),
            locale: this._locale
        };
        return pickerTimes('durusu-timepicker', options, this._config.interval);
    });

    /**
     * Id of the listbox while it is on the page. A list with no times is a status instead.
     * @docs-private
     */
    readonly _shownListId = computed(() =>
        this._panelOpen() && this._options().length ? this.listId : null
    );

    /** Rendered rows, in list order. */
    private readonly _rows = viewChildren(ListOption);

    /** Arrow-key navigation over the times. The input keeps its own typing. */
    private readonly _keys = new KeyManager<TimeListItem>({
        items: this._options,
        wrap: true,
        skip: option => option.disabled,
        onActivate: option => this._scrollTo(option, false)
    });

    /** Whether the arrows have moved since the list opened or the last keystroke. */
    private _navigated = false;

    private readonly _active = computed(() => (this._panelOpen() ? this._keys.activeItem() : null));

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    readonly multiple = signal(false).asReadonly();

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    readonly useActiveDescendant = true;

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    readonly activeOption = computed<AnyOption | null>(() => {
        const active = this._active();
        const index = active ? this._options().indexOf(active) : -1;
        return index >= 0 ? (this._rows()[index] ?? null) : null;
    });

    /**
     * Id of the active row.
     * @docs-private
     */
    readonly _activeId = computed(() => {
        const active = this._active();
        return active ? this._optionId(active) : null;
    });

    /** Accessible name of the list. */
    protected readonly _labelledBy = computed(() =>
        this.ariaLabel() ? null : (this._input()?.fieldLabelId() ?? null)
    );

    protected readonly _listLabel = computed(
        () => this.ariaLabel() ?? (this._labelledBy() ? null : this._labels.panel)
    );

    /** Template of the panel. */
    private readonly _panelTemplate = viewChild.required<TemplateRef<unknown>>('panel');

    /** Settings the cached pane was built with. */
    private _builtKey = '';

    private readonly _panel = new ConnectedPanel({
        injector: this._injector,
        // Reduced motion drops the rise.
        panelSelector: '.duc-timepicker__panel',
        content: { template: () => this._panelTemplate(), viewContainer: inject(ViewContainerRef) },
        buildConfig: () => this._buildPanelConfig(),
        isStale: () => this._panelKey() !== this._builtKey,
        lightDismiss: {
            backdrop: true,
            outsidePointer: true,
            // Clicks in the field don't dismiss.
            exclude: () => {
                const origin = this._input()?.origin();
                return origin ? [origin] : [];
            },
            onDismiss: () => this.close()
        },
        onCreate: (panelRef, onStop) => this._onPanelCreated(panelRef, onStop),
        onOpened: () => this.opened.emit(),
        onClosed: () => this.closed.emit()
    });

    /**
     * Animation phase of the panel.
     * @docs-private
     */
    protected readonly _phase = this._panel.animationState;

    constructor() {
        registerFieldTimepicker(this);
        effect(() => {
            if (this.disabled()) untracked(() => this.close());
        });
        inject(DestroyRef).onDestroy(() => {
            this._keys.destroy();
            this._panel.dispose();
        });
        bindOpen({
            open: this.openState,
            shown: this._panelOpen,
            show: () => this.open(),
            hide: () => this.close()
        });
    }

    /**
     * Registers the input bound to the timepicker.
     * @docs-private
     */
    _register(input: TimepickerInputRef): void {
        const current = this._input();
        if (current && current !== input && isDevMode())
            throw pickerTwoInputsError('durusu-timepicker');
        this._input.set(input);
    }

    /**
     * Unregisters an input.
     * @docs-private
     */
    _unregister(input: TimepickerInputRef): void {
        if (this._input() !== input) return;
        this.close();
        this._input.set(null);
    }

    /** Opens the list. */
    open(): void {
        untracked(() => this._open(null));
    }

    /** Closes the list. */
    close(): void {
        if (!this._panelOpen()) return;
        this._panelOpen.set(false);
        this._keys.updateActiveItem(-1);
        this._panel.close();
    }

    /** Toggles the list. */
    toggle(): void {
        if (this._panelOpen()) {
            this.close();
            return;
        }
        this.open();
        if (this._panelOpen()) this._input()?.focusAtEnd();
    }

    /** Opens the list, moving on from the held time when an arrow opened it. */
    private _open(intent: 'next' | 'previous' | null): void {
        if (this._panelOpen() || this.disabled()) return;
        const input = this._input();
        if (!input) {
            devWarning(pickerNoInputWarning('durusu-timepicker'));
            return;
        }
        this._panelOpen.set(true);
        this._navigated = false;
        const held = input.time();
        const listed = held ? this._indexOf(held) : -1;
        const near = this._nearestIndex(held ?? this._now());
        if (intent) {
            // The held time, else the next one in the arrow's direction.
            this._activateFrom(
                listed >= 0 ? listed : near,
                intent === 'next' ? 1 : -1,
                listed >= 0
            );
        } else {
            this._keys.updateActiveItem(listed);
        }
        this._panel.open({
            // Measured at each open, as the field may have resized.
            width: Math.max(input.origin().getBoundingClientRect().width, PANEL_MIN_WIDTH),
            afterRender: () => {
                // Centres the held or nearest time.
                const shown = this._keys.activeItem() ?? this._options()[near];
                if (shown) this._scrollTo(shown, true);
            }
        });
    }

    /**
     * Handles keys in the input.
     * @docs-private
     */
    _onInputKeydown(event: KeyboardEvent): void {
        if (this.disabled()) return;
        // Leaves keys to an input method editor while it composes.
        if (isComposingEvent(event)) return;
        const open = this._panelOpen();
        switch (event.key) {
            case 'ArrowDown':
            case 'ArrowUp': {
                if (event.ctrlKey || event.metaKey || event.shiftKey) return;
                const down = event.key === 'ArrowDown';
                event.preventDefault();
                if (event.altKey) {
                    if (down && !open) this._open(null);
                    else if (!down && open) this.close();
                    return;
                }
                if (!open) this._open(down ? 'next' : 'previous');
                else this._step(down ? 1 : -1);
                return;
            }
            case 'PageDown':
            case 'PageUp':
                if (!open || hasModifierKey(event)) return;
                event.preventDefault();
                this._step(event.key === 'PageDown' ? PAGE_STEP : -PAGE_STEP);
                return;
            case 'Enter': {
                if (!open || hasModifierKey(event)) return;
                // Picks without submitting the form; otherwise keeps the typed text.
                event.preventDefault();
                const active = this._active();
                if (this._navigated && active && !active.disabled) {
                    this._pickTime(active);
                } else {
                    this.close();
                    // The key, still held, submits nothing either.
                    this._input()?.focusAtEnd();
                }
                return;
            }
            case 'Escape':
                if (!open || !isEscapeDismissal(event)) return;
                event.preventDefault();
                // Stops a surrounding dialog from closing too.
                event.stopPropagation();
                this.close();
                return;
            case 'Tab':
                if (open) this.close();
                return;
        }
    }

    /**
     * Marks a listed time, else shows the nearest.
     * @docs-private
     */
    _onTyped(time: PlainTime | null): void {
        if (!this._panelOpen()) return;
        this._navigated = false;
        const listed = time ? this._indexOf(time) : -1;
        this._keys.updateActiveItem(listed);
        const shown = this._options()[listed >= 0 ? listed : time ? this._nearestIndex(time) : -1];
        if (shown) this._scrollTo(shown, false);
    }

    /** @docs-private */
    _isSelected(option: AnyOption): boolean {
        const held = plainTimeSeconds(this._input()?.time() ?? null);
        return held !== null && held === plainTimeSeconds(option.value());
    }

    /** @docs-private */
    _optionPicked(option: AnyOption): void {
        const key = plainTimeSeconds(option.value());
        const picked = this._options().find(each => each.key === key);
        if (picked) this._pickTime(picked);
    }

    private _pickTime(option: TimeListItem): void {
        const input = this._input();
        if (!input || option.disabled) return;
        input._pick(option.value);
        this.timeSelected.emit(option.value);
        this.close();
        input.focusAtEnd();
    }

    /**
     * Id of a row, stable across opens.
     * @docs-private
     */
    protected _optionId(option: TimeListItem): string {
        return `${this.listId}-${option.key}`;
    }

    /** Activates the time at `index`, else the next allowed one in `direction`. */
    private _activateFrom(index: number, direction: 1 | -1, exact: boolean): void {
        const options = this._options();
        if (index < 0 || !options.length) return;
        this._navigated = true;
        let at = exact || direction > 0 ? index : this._wrap(index - 1);
        for (let tried = 0; options[at]?.disabled && tried < options.length; tried++)
            at = this._wrap(at + direction);
        if (!options[at]?.disabled) this._keys.setActiveItem(at);
    }

    private _step(delta: number): void {
        const options = this._options();
        if (!options.length) return;
        this._navigated = true;
        const from = this._keys.activeIndex();
        if (from < 0) {
            this._activateFrom(
                this._nearestIndex(this._input()?.time() ?? this._now()),
                delta > 0 ? 1 : -1,
                false
            );
            return;
        }
        if (Math.abs(delta) === 1) {
            if (delta > 0) this._keys.setNextItemActive();
            else this._keys.setPreviousItemActive();
            return;
        }
        // Pages without wrapping, onto an allowed time.
        let index = clamp(from + delta, 0, options.length - 1);
        const back = delta > 0 ? -1 : 1;
        while (options[index]?.disabled && index !== from) index += back;
        this._keys.setActiveItem(index);
    }

    /** Index of a listed time, or -1. */
    private _indexOf(time: PlainTime): number {
        const key = plainTimeSeconds(time);
        return this._options().findIndex(option => option.key === key);
    }

    /** First listed time at or after the given one, else the first. */
    private _nearestIndex(time: PlainTime): number {
        const options = this._options();
        if (!options.length) return -1;
        const key = plainTimeSeconds(time) ?? 0;
        const index = options.findIndex(option => option.key >= key);
        return index >= 0 ? index : 0;
    }

    /** Current time of day. */
    private _now(): PlainTime {
        return toPlainTime(new Date(), true) ?? '00:00';
    }

    private _wrap(index: number): number {
        const count = this._options().length;
        return ((index % count) + count) % count;
    }

    /** Scrolls the list to a time, without scrolling the page. */
    private _scrollTo(option: TimeListItem, center: boolean): void {
        if (!this._platform.isBrowser) return;
        const row = this._document.getElementById(this._optionId(option));
        const list = row?.closest<HTMLElement>('.duc-timepicker__list');
        if (row && list) scrollIntoList(row, list, { center });
    }

    /** Wires a newly created pane. */
    private _onPanelCreated(panelRef: PanelRef, onStop: (stop: () => void) => void): void {
        onStop(
            panelRef.positionChanges.listen(position =>
                this._placement.set(position.overlayY === 'bottom' ? 'above' : 'below')
            )
        );
        const pane = panelRef.panelElement;
        // Closes once focus moves to another control.
        const onFocusIn = (event: FocusEvent): void => {
            const target = event.target as Node | null;
            if (!target || pane.contains(target)) return;
            if (this._input()?.origin().contains(target)) return;
            this.close();
        };
        this._document.addEventListener('focusin', onFocusIn, true);
        onStop(() => this._document.removeEventListener('focusin', onFocusIn, true));
    }

    private _panelClasses(): string[] {
        return normalizeClasses(this.panelClass() ?? this._config.panelClass);
    }

    private _panelKey(): string {
        return [
            this._panelClasses().join(' '),
            this.position() ?? this._config.position,
            this.align() ?? this._config.align
        ].join('|');
    }

    private _buildPanelConfig(): PanelConfig {
        this._builtKey = this._panelKey();
        const origin = this._input()?.origin() ?? this._document.body;
        return {
            positioning: {
                connectedTo: origin,
                positions: pickerPositions(
                    this.position() ?? this._config.position,
                    this.align() ?? this._config.align
                ),
                // The list scrolls rather than cover the field.
                shrinkToFit: true,
                // Never flips after opening.
                lockPosition: true
            },
            scroll: 'reposition',
            closeWhenAnchorHidden: true,
            panelClass: this._panelClasses()
        };
    }
}
