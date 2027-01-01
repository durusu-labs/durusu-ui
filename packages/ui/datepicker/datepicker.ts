import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    DestroyRef,
    DOCUMENT,
    effect,
    forwardRef,
    inject,
    Injector,
    input,
    model,
    isDevMode,
    linkedSignal,
    output,
    signal,
    TemplateRef,
    untracked,
    viewChild,
    viewChildren,
    ViewContainerRef,
    ViewEncapsulation
} from '@angular/core';
import { FocusTrap, FocusTrapFactory, IdGenerator, isEscapeDismissal } from '@durusu/base/a11y';
import {
    bindOpen,
    ConnectedPanel,
    OVERLAY_VIEWPORT_MARGIN,
    PanelConfig,
    PanelRef
} from '@durusu/base/overlay';
import { Platform } from '@durusu/base/platform';
import { scrollIntoList } from '@durusu/base/scrolling';
import {
    devWarning,
    normalizeClasses,
    optionalBooleanAttribute,
    optionalIntegerAttribute,
    valueOr
} from '@durusu/base/utils';
import {
    clampPlainDate,
    DateLocale,
    pickerNoInputWarning,
    pickerPositions,
    pickerTimes,
    pickerTwoInputsError,
    PlainDate,
    PlainTime,
    plainTimeSeconds,
    timeFormatOptions,
    TimeClock,
    TimeListItem,
    toPlainDate
} from '@durusu/base/datetime';
import { Button } from '@durusu/ui/button';
import {
    AnyOption,
    DURUSU_OPTION_PARENT,
    ListOption,
    OptionCursor,
    OptionParent
} from '@durusu/ui/option';
import {
    Calendar,
    CalendarDateClass,
    CalendarDateDescription,
    CalendarDateFilter,
    CalendarDay,
    CalendarValue,
    CalendarView,
    fitsSelection,
    isDateRange
} from '@durusu/ui/calendar';
import { DatePreset } from './date-presets';
import { DatepickerActions } from './datepicker-actions';
import {
    DatepickerAlign,
    DatepickerPosition,
    DatepickerPresentation,
    injectDatepickerConfig,
    injectDatepickerLabels
} from './datepicker-config';
import { presetShapeWarning } from './datepicker-errors';
import {
    DatepickerActionsHost,
    DatepickerHost,
    DatepickerInputRef,
    DURUSU_DATEPICKER_ACTIONS_HOST,
    registerFieldDatepicker
} from './datepicker-host';

/** A dialog's margin from the edges of the screen, in pixels. */
const DIALOG_MARGIN = 16;

/** Class of a panel whose presets run over the calendar, which leave it no room beside them. */
const PRESETS_ABOVE = 'duc-datepicker__panel--presets-above';

/** Class of a panel whose times sit under the calendar, with no room beside it. */
const TIMES_BELOW = 'duc-datepicker__panel--times-below';

/** Returns whether two calendar values are the same pick. */
function sameValue(first: CalendarValue, second: CalendarValue): boolean {
    if (isDateRange(first) && isDateRange(second))
        return first.start === second.start && first.end === second.end;
    if (Array.isArray(first) && Array.isArray(second)) {
        return first.length === second.length && first.every((date, at) => date === second[at]);
    }
    return first === second;
}

/** Component that opens a calendar in a panel for a date input. */
@Component({
    selector: 'durusu-datepicker',
    exportAs: 'durusuDatepicker',
    templateUrl: './datepicker.html',
    styleUrl: './datepicker.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [Calendar, ListOption, Button],
    providers: [
        { provide: DURUSU_DATEPICKER_ACTIONS_HOST, useExisting: forwardRef(() => Datepicker) },
        { provide: DURUSU_OPTION_PARENT, useExisting: forwardRef(() => Datepicker) }
    ]
})
export class Datepicker implements DatepickerHost, DatepickerActionsHost, OptionParent {
    private readonly _injector = inject(Injector);
    private readonly _document = inject(DOCUMENT);
    private readonly _platform = inject(Platform);
    private readonly _focusTraps = inject(FocusTrapFactory);
    private readonly _locale = inject(DateLocale);
    private readonly _config = injectDatepickerConfig();
    protected readonly _labels = injectDatepickerLabels();

    /** View the calendar opens on, such as `'years'` for a birthday. Defaults to `'days'`. */
    readonly startView = input('days', { transform: valueOr<CalendarView>('days') });

    /** Day the calendar opens on when the input is empty. Defaults to today. */
    readonly startAt = input<PlainDate | Date | null>(null);

    /** Number of months shown side by side, or as many of them as fit. Two by default for a range. */
    readonly months = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalIntegerAttribute
    });

    /** Choices beside the calendar, each picked with one press, as `datePresets` makes. */
    readonly presets = input([], { transform: valueOr<readonly DatePreset[]>([]) });

    /** Presentation of the panel. Defaults to the config's, `'auto'`. */
    readonly presentation = input<DatepickerPresentation | undefined>(undefined);

    /** Side of the field a dropdown opens on. Defaults to the config's. */
    readonly position = input<DatepickerPosition | undefined>(undefined);

    /** Edge of the field a dropdown lines up with. Defaults to the config's. */
    readonly align = input<DatepickerAlign | undefined>(undefined);

    /** Classes on the overlay pane, for scoped theming. Defaults to the config's. */
    readonly panelClass = input<string | readonly string[] | undefined>(undefined);

    /** Whether focus goes back to the input as the panel closes. Defaults to the config's. */
    readonly restoreFocus = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Function that gives the calendar's days classes of your own, such as holidays. */
    readonly dateClass = input<CalendarDateClass | null>(null);

    /** Function that returns what a day's own content says, read after the day's name. */
    readonly dateDescription = input<CalendarDateDescription | null>(null);

    /** Days marked in the calendar with a dot. */
    readonly events = input([], { transform: valueOr<readonly (PlainDate | Date)[]>([]) });

    /** Interval between a date-time's times. Defaults to the config's. */
    readonly timeInterval = input<number | string | undefined>(undefined);

    /** A date-time's times to list instead, such as free slots. */
    readonly times = input<readonly (PlainTime | Date)[] | null>(null);

    /** Clock of a date-time's times. Defaults to the config's, the locale's clock. */
    readonly clock = input<TimeClock | undefined>(undefined);

    /** Whether a date-time carries seconds. Defaults to the config's. */
    readonly showSeconds = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Whether the picker is disabled. Defaults to its input's state. */
    readonly disabledInput = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            // eslint-disable-next-line @angular-eslint/no-input-rename
            alias: 'disabled',
            transform: optionalBooleanAttribute
        }
    );

    /** Whether the panel is open. Two-way. An open it refuses, as while disabled, sets this back to `false`. */
    readonly openState = model(false, { alias: 'open' });

    /** Emits once the panel has entered. */
    readonly opened = output<void>();

    /** Emits once the panel has left. */
    readonly closed = output<void>();

    /** Emits the first day of a month picked in the months grid. */
    readonly monthSelected = output<PlainDate>();

    /** Emits the first day of a year picked in the years grid. */
    readonly yearSelected = output<PlainDate>();

    /** ID of the dialog: the toggle's `aria-controls` while it is open. */
    readonly id = inject(IdGenerator).nextId('duc-datepicker-');

    private readonly _panelOpen = signal(false);

    /** Whether the panel is open, from the start of its entry to the start of its exit. */
    readonly panelOpen = this._panelOpen.asReadonly();

    /** The input the picker opens for, which registers itself. */
    private readonly _input = signal<DatepickerInputRef | null>(null);

    /** What the calendar shows: the value, then each pick, until either changes. */
    protected readonly _pending = linkedSignal<CalendarValue>(
        () => this._input()?.calendarValue() ?? null,
        { equal: sameValue }
    );

    /** A date-time's time: the value's, then each pick. */
    protected readonly _pendingTime = linkedSignal<PlainTime | null>(
        () => this._input()?.timeValue() ?? null
    );

    /** Whether a time was picked since the panel opened, so a date-time is whole. */
    private _timePicked = false;

    /** View of the calendar, from `startView` at each open. */
    protected readonly _view = signal<CalendarView>('days');

    /** Whether the panel is a dialog, decided at each open. */
    protected readonly _dialog = signal(false);

    /** Whether the presets run over the calendar, as in a dialog and where they do not fit. */
    protected readonly _presetsAbove = signal(false);

    /** Whether the times sit under the calendar, where they do not fit beside it. */
    protected readonly _timesBelow = signal(false);

    /** Number of months that fit side by side, or `undefined` before it is known. */
    protected readonly _monthsThatFit = signal<number | undefined>(undefined);

    /** Side of the field the dropdown landed on, which it rises from as it enters. */
    protected readonly _placement = signal<'below' | 'above'>('below');

    /** The actions bar, with which a pick waits for Apply. */
    private readonly _actions = contentChild(DatepickerActions);

    private readonly _daySlot = contentChild(CalendarDay);

    /** Day template written in the datepicker, handed on to its calendar. */
    protected readonly _dayTemplate = computed(() => this._daySlot()?.template ?? null);

    protected readonly _selection = computed(() => this._input()?.selectionMode() ?? 'single');
    protected readonly _withTime = computed(() => !!this._input()?.withTime());
    protected readonly _min = computed(() => this._input()?.min() ?? null);
    protected readonly _max = computed(() => this._input()?.max() ?? null);
    protected readonly _filter = computed<CalendarDateFilter | null>(
        () => this._input()?.dateFilter() ?? null
    );

    /** Day the calendar opens on: the input's, or `startAt`. */
    protected readonly _startAt = linkedSignal(
        () => this._input()?.startValue() ?? toPlainDate(this.startAt())
    );

    /** Whether the picker cannot open: as it is told, or as its input is. */
    readonly disabled = computed(() => this.disabledInput() ?? this._input()?.disabled() ?? false);

    /** @docs-private */
    readonly _showSeconds = computed(() => this.showSeconds() ?? this._config.showSeconds);

    /**
     * How a date-time's time is written: in the input and in the list alike.
     * @docs-private
     */
    readonly _timeFormat = computed(() =>
        timeFormatOptions(
            this.clock() ?? this._config.clock,
            this._showSeconds(),
            this._locale.locale()
        )
    );

    /** Name of the panel, by what it picks. */
    protected readonly _panelLabel = computed(() => {
        if (this._withTime()) return this._labels.dateTimePanel;
        switch (this._selection()) {
            case 'range':
                return this._labels.rangePanel;
            case 'multiple':
                return this._labels.multiplePanel;
            default:
                return this._labels.panel;
        }
    });

    /** The presets that fit what the picker picks: a day for a date, a range for a range. */
    protected readonly _presets = computed(() => {
        const selection = this._selection();
        return this.presets().filter(preset => {
            const fits = fitsSelection(this._presetValue(preset), selection);
            if (!fits && isDevMode()) devWarning(presetShapeWarning(preset.label, selection));
            return fits;
        });
    });

    /**
     * The times listed beside the calendar.
     * @docs-private
     */
    protected readonly _times = computed<readonly TimeListItem[]>(() => {
        if (!this._withTime()) return [];
        const options = {
            interval: this.timeInterval() ?? this._config.timeInterval,
            times: this.times(),
            format: this._timeFormat(),
            seconds: this._showSeconds(),
            locale: this._locale
        };
        return pickerTimes('durusu-datepicker', options, this._config.timeInterval);
    });

    private readonly _timeRows = viewChildren(ListOption);

    /** The keys in the list of times: focus on its rows, one tab stop. */
    private readonly _timeCursor = new OptionCursor<AnyOption>({
        options: this._timeRows,
        shown: this._panelOpen,
        focus: 'rows',
        homeAndEnd: true,
        typeahead: false,
        reveal: option => {
            option.focus({ preventScroll: true });
            this._scrollTime(option, false);
        }
    });

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    readonly multiple = signal(false).asReadonly();

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    readonly useActiveDescendant = false;

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    readonly activeOption = this._timeCursor.rowActive;

    /** The calendar in the panel, while it is open. */
    private readonly _calendar = viewChild(Calendar);

    /** The panel's template. */
    private readonly _panelTemplate = viewChild.required<TemplateRef<unknown>>('panel');

    /** Whether focus goes back to the input once a dialog has gone. */
    private _restoreAfterExit = false;

    /** What the cached pane was built with. A change builds it again. */
    private _builtKey = '';

    private readonly _panel = new ConnectedPanel({
        injector: this._injector,
        // Reduced motion keeps the fade, which the engine shortens, and drops the rise.
        panelSelector: '.duc-datepicker__panel',
        content: { template: () => this._panelTemplate(), viewContainer: inject(ViewContainerRef) },
        // A fresh calendar at each open, on the value's page, as if nothing moved.
        recreateOnOpen: true,
        buildConfig: () => this._buildPanelConfig(),
        isStale: () => this._panelKey() !== this._builtKey,
        lightDismiss: {
            backdrop: true,
            outsidePointer: true,
            // The field and its toggle are not outside: the toggle toggles.
            exclude: () => {
                const origin = this._input()?.origin();
                return origin ? [origin] : [];
            },
            onDismiss: () => this.close()
        },
        // Before the panel is placed, since the side it opens on depends on its size.
        onAttach: () => this._fitRoom(),
        onCreate: (panelRef, onStop) => this._onPanelCreated(panelRef, onStop),
        onOpened: () => this.opened.emit(),
        onClosed: () => {
            this.closed.emit();
            if (this._restoreAfterExit) this._input()?.focusAtEnd();
            this._restoreAfterExit = false;
        }
    });

    /**
     * The panel's animation phase, which its classes follow.
     * @docs-private
     */
    protected readonly _phase = this._panel.animationState;

    constructor() {
        // In a field, the field's input and toggle find the picker.
        registerFieldDatepicker(this);
        effect(() => {
            if (this.disabled()) untracked(() => this.close());
        });
        // A panel that opened on the months or the years has no month to measure until its days show.
        afterRenderEffect(() => {
            if (this._panelOpen() && this._view() === 'days') untracked(() => this._fitRoom());
        });
        inject(DestroyRef).onDestroy(() => {
            this._timeCursor.destroy();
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
     * Called by the input that binds to the picker. A picker has one input.
     * @docs-private
     */
    _register(input: DatepickerInputRef): void {
        const current = this._input();
        if (current && current !== input && isDevMode())
            throw pickerTwoInputsError('durusu-datepicker');
        this._input.set(input);
    }

    /**
     * Called by an input that is destroyed, or bound to another picker.
     * @docs-private
     */
    _unregister(input: DatepickerInputRef): void {
        if (this._input() !== input) return;
        this.close();
        this._input.set(null);
    }

    /** Opens the panel. */
    open(): void {
        untracked(() => {
            if (this._panelOpen() || this.disabled()) return;
            const input = this._input();
            if (!input) {
                devWarning(pickerNoInputWarning('durusu-datepicker'));
                return;
            }
            this._pending.set(input.calendarValue());
            this._pendingTime.set(input.timeValue());
            this._timePicked = false;
            this._startAt.set(input.startValue() ?? toPlainDate(this.startAt()));
            this._view.set(this.startView());
            this._dialog.set(this._wantsDialog());
            this._presetsAbove.set(this._dialog());
            this._timesBelow.set(false);
            this._monthsThatFit.set(undefined);
            this._panelOpen.set(true);
            this._panel.open({ afterRender: () => this._afterOpen() });
        });
    }

    /** Closes the panel. */
    close(): void {
        // Focus returns only from the panel or the field.
        this._close(this._focusInPanelOrField());
    }

    /** Opens the panel when it is closed, and closes it when it is open. */
    toggle(): void {
        if (this._panelOpen()) this.close();
        else this.open();
    }

    /**
     * Implemented as part of `DatepickerActionsHost`: writes the pick, and closes.
     * @docs-private
     */
    _apply(): void {
        this._writeHoldingPlace();
        this.close();
    }

    /**
     * A pick in the calendar: written at once, unless an actions bar holds it.
     * @docs-private
     */
    protected _onPick(value: CalendarValue): void {
        this._pending.set(value);
        // A day before a time takes the time it had, or the first listed.
        if (this._withTime() && this._pendingTime() === null)
            this._pendingTime.set(this._firstTime());
        this._afterPick();
    }

    /**
     * A preset pressed: what it says, now.
     * @docs-private
     */
    protected _pickPreset(preset: DatePreset): void {
        const value = this._presetValue(preset);
        this._pending.set(value);
        const start = isDateRange(value) ? value.start : typeof value === 'string' ? value : null;
        if (start) this._calendar()?.goTo(start);
        this._afterPick();
    }

    /**
     * Whether a preset is what is picked, so its button is pressed.
     * @docs-private
     */
    protected _presetChosen(preset: DatePreset): boolean {
        return sameValue(this._presetValue(preset), this._pending());
    }

    /**
     * Whether a preset picks only days that can be picked.
     * @docs-private
     */
    protected _presetAllowed(preset: DatePreset): boolean {
        const value = this._presetValue(preset);
        const days = isDateRange(value) ? [value.start, value.end] : [value].flat();
        return days.every(day => day === null || this._dayAllowed(day));
    }

    /** Whether a day can be picked: within the limits, and one the filter allows. */
    private _dayAllowed(day: PlainDate): boolean {
        if (clampPlainDate(day, this._min(), this._max()) !== day) return false;
        return this._filter()?.(day) ?? true;
    }

    private _afterPick(): void {
        if (this._actions()) return;
        this._writeHoldingPlace();
        if (this._complete() && this._config.closeOnSelect) this.close();
    }

    /** Whether the pick is whole: a day, a whole range, or a day and a time picked. */
    private _complete(): boolean {
        const value = this._pending();
        switch (this._selection()) {
            case 'range':
                return isDateRange(value) && !!value.start && !!value.end;
            case 'multiple':
                return false;
            default:
                return typeof value === 'string' && (!this._withTime() || this._timePicked);
        }
    }

    /** Writes a pick to the input, and leaves the calendar where the keyboard is. */
    private _writeHoldingPlace(): void {
        const startAt = this._startAt();
        this._input()?.write(this._pending(), this._pendingTime());
        this._startAt.set(startAt);
    }

    private _presetValue(preset: DatePreset): CalendarValue {
        return typeof preset.value === 'function' ? preset.value(this._locale) : preset.value;
    }

    /** @docs-private */
    _isSelected(option: AnyOption): boolean {
        const time = this._pendingTime();
        return time !== null && plainTimeSeconds(option.value()) === plainTimeSeconds(time);
    }

    /** @docs-private */
    _optionPicked(option: AnyOption): void {
        if (option.disabled()) return;
        this._timeCursor.mark(option);
        this._pendingTime.set(option.value() as PlainTime);
        this._timePicked = true;
        // A time before a day takes the day the calendar is on, or waits for one where that day
        // cannot be picked.
        if (typeof this._pending() !== 'string') {
            const day = this._calendar()?.activeDate();
            if (!day || !this._dayAllowed(day)) return;
            this._pending.set(day);
        }
        this._afterPick();
    }

    /**
     * The arrows, Home, End, Enter and Space in the list of times.
     * @docs-private
     */
    protected _onTimesKeydown(event: KeyboardEvent): void {
        if (event.key === 'Enter' || event.key === ' ') {
            const active = this._timeCursor.active();
            if (active && !active.disabled()) {
                event.preventDefault();
                if (!event.repeat) this._optionPicked(active);
            }
            return;
        }
        if (this._timeCursor.onKeydown(event)) event.preventDefault();
    }

    private _firstTime(): PlainTime | null {
        return this._times().find(time => !time.disabled)?.value ?? null;
    }

    /** Marks the row of the time held, or the first allowed: the list's one tab stop. */
    private _markTime(): void {
        const rows = this._timeRows();
        const held = this._pendingTime();
        const index =
            held === null
                ? -1
                : rows.findIndex(row => plainTimeSeconds(row.value()) === plainTimeSeconds(held));
        const row = rows[index] ?? rows.find(each => !each.disabled()) ?? null;
        this._timeCursor.mark(row);
        if (row) this._scrollTime(row, true);
    }

    /** Scrolls a time into view in its list alone, never the page under the panel. */
    private _scrollTime(option: AnyOption, center: boolean): void {
        const row = this._document.getElementById(option.id());
        const list = row?.closest<HTMLElement>('.duc-datepicker__times');
        if (row && list) scrollIntoList(row, list, { center });
    }

    private _afterOpen(): void {
        if (this._withTime()) this._markTime();
        this._calendar()?.focusActiveCell();
    }

    /**
     * Measures what fits side by side in the window: the presets move over the calendar first,
     * then the times under it, and the months are as many as are left room.
     */
    private _fitRoom(): void {
        const find = (selector: string) =>
            this._panel.panelElement?.querySelector<HTMLElement>(selector);
        const panel = find('.duc-datepicker__panel');
        const surface = find('.duc-datepicker__surface');
        const body = find('.duc-datepicker__body');
        const month = find('.duc-calendar__month');
        const view = this._document.defaultView;
        if (!panel || !surface || !body || !month?.parentElement || !view) return;

        const widthOf = (element: HTMLElement | null | undefined): number =>
            element?.getBoundingClientRect().width ?? 0;
        const lengthOf = (element: HTMLElement, property: string): number =>
            parseFloat(view.getComputedStyle(element).getPropertyValue(property)) || 0;
        // Each at its own width, side by side, whatever fits now.
        panel.classList.remove(PRESETS_ABOVE, TIMES_BELOW);
        month.style.setProperty('min-inline-size', 'max-content');
        const monthWidth = widthOf(month);
        const monthsGap = lengthOf(month.parentElement, 'column-gap');
        const gap = lengthOf(body, 'column-gap');
        const presets = this._presets().length
            ? widthOf(find('.duc-datepicker__presets')) + gap
            : 0;
        const times = this._withTime() ? widthOf(find('.duc-datepicker__times-column')) + gap : 0;
        month.style.removeProperty('min-inline-size');

        // An element with no layout, as on a page that does not show, says nothing.
        if (monthWidth > 0) {
            const margin = this._dialog() ? DIALOG_MARGIN : OVERLAY_VIEWPORT_MARGIN;
            const room =
                this._document.documentElement.clientWidth -
                2 * margin -
                (surface.offsetWidth - body.clientWidth) -
                lengthOf(body, 'padding-inline-start') -
                lengthOf(body, 'padding-inline-end');
            const presetsAbove = this._dialog() || presets + monthWidth + times > room;
            const timesBelow = monthWidth + times > room;
            const beside = (presetsAbove ? 0 : presets) + (timesBelow ? 0 : times);
            const fitting = Math.floor((room - beside + monthsGap) / (monthWidth + monthsGap));
            this._presetsAbove.set(presetsAbove);
            this._timesBelow.set(timesBelow);
            this._monthsThatFit.set(Math.max(fitting, 1));
        }
        panel.classList.toggle(PRESETS_ABOVE, this._presetsAbove());
        panel.classList.toggle(TIMES_BELOW, this._timesBelow());
    }

    /** Wires a newly created pane: the side it lands on, the focus trap, and Tab out. */
    private _onPanelCreated(panelRef: PanelRef, onStop: (stop: () => void) => void): void {
        onStop(
            panelRef.positionChanges.listen(position =>
                this._placement.set(position.overlayY === 'bottom' ? 'above' : 'below')
            )
        );
        const view = this._document.defaultView;
        const onResize = (): void => this._fitRoom();
        view?.addEventListener('resize', onResize);
        onStop(() => view?.removeEventListener('resize', onResize));
        const pane = panelRef.panelElement;
        // On the pane, not the page: the page's own listeners never see an Escape the panel took.
        const onKeydown = (event: KeyboardEvent): void => this._onPanelKeydown(event);
        pane.addEventListener('keydown', onKeydown);
        onStop(() => pane.removeEventListener('keydown', onKeydown));
        // A dialog keeps Tab inside it, since the panel is at the end of the page.
        const trap: FocusTrap = this._focusTraps.create(pane);
        onStop(() => trap.destroy());
        if (this._dialog()) return;
        // A dropdown closes once focus leaves the panel and its field.
        const onFocusIn = (event: FocusEvent): void => {
            const target = event.target as Node | null;
            if (!target || pane.contains(target)) return;
            if (this._input()?.origin().contains(target)) return;
            this._close(false);
        };
        this._document.addEventListener('focusin', onFocusIn, true);
        onStop(() => this._document.removeEventListener('focusin', onFocusIn, true));
    }

    /** Closes on Escape, stopping it from reaching a parent dialog or the page. */
    private _onPanelKeydown(event: KeyboardEvent): void {
        if (!isEscapeDismissal(event)) return;
        event.preventDefault();
        event.stopPropagation();
        this.close();
    }

    /** Whether `auto` shows a dialog: where the config's media query holds, as the panel opens. */
    private _wantsDialog(): boolean {
        const presentation = this.presentation() ?? this._config.presentation;
        if (presentation !== 'auto') return presentation === 'dialog';
        return this._matches(this._config.dialogMedia);
    }

    private _matches(query: string): boolean {
        return !!this._document.defaultView?.matchMedia?.(query).matches;
    }

    private _close(focusWasInside: boolean): void {
        if (!this._panelOpen()) return;
        const restore = (this.restoreFocus() ?? this._config.restoreFocus) && focusWasInside;
        // A modal returns focus once gone, since the page behind is inert until then.
        this._restoreAfterExit = restore && this._dialog();
        this._panelOpen.set(false);
        this._panel.close();
        // A dropdown returns it at once, so no keystroke is lost to a closing panel.
        if (restore && !this._dialog()) this._input()?.focusAtEnd();
    }

    private _focusInPanelOrField(): boolean {
        if (!this._platform.isBrowser) return false;
        const active = this._document.activeElement;
        return (
            !!active &&
            (!!this._panel.panelElement?.contains(active) ||
                !!this._input()?.origin().contains(active))
        );
    }

    private _panelClasses(): string[] {
        return normalizeClasses(this.panelClass() ?? this._config.panelClass);
    }

    private _panelKey(): string {
        return [
            this._dialog(),
            this._panelClasses().join(' '),
            this.position() ?? this._config.position,
            this.align() ?? this._config.align
        ].join('|');
    }

    private _buildPanelConfig(): PanelConfig {
        this._builtKey = this._panelKey();
        const panelClass = this._panelClasses();

        if (this._dialog()) {
            return {
                positioning: { global: 'center' },
                scroll: 'block',
                backdrop: 'dim',
                backdropClass: 'duc-datepicker__backdrop',
                // A scrim and a dialog: the page behind is inert.
                modal: true,
                maxWidth: `calc(100vw - ${2 * DIALOG_MARGIN}px)`,
                panelClass
            };
        }

        const origin = this._input()?.origin() ?? this._document.body;
        return {
            positioning: {
                connectedTo: origin,
                positions: pickerPositions(
                    this.position() ?? this._config.position,
                    this.align() ?? this._config.align
                ),
                // Where it opened, it stays: no flip as the page scrolls room into view.
                lockPosition: true
            },
            scroll: 'reposition',
            closeWhenAnchorHidden: true,
            panelClass
        };
    }
}
