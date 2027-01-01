import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    effect,
    ElementRef,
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
    ViewEncapsulation
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { IdGenerator, moveFocus } from '@durusu/base/a11y';
import { getDirection } from '@durusu/base/bidi';
import {
    addPlainDays,
    clampPlainDate,
    DateLocale,
    PlainDate,
    plainDaysAround,
    plainWeekColumn,
    todayPlainDate,
    toPlainDate
} from '@durusu/base/datetime';
import { optionalIntegerAttribute, clamp, devWarning, valueOr } from '@durusu/base/utils';
import { Button, IconButton } from '@durusu/ui/button';
import { classMap } from '@durusu/ui/common';
import { injectRippleMode } from '@durusu/ui/ripple';
import { injectCalendarConfig, injectCalendarLabels } from './calendar-config';
import { calendarValueShapeWarning } from './calendar-errors';
import { CalendarDay } from './calendar-slots';
import {
    CalendarCell,
    CalendarChange,
    CalendarDateClass,
    CalendarDateDescription,
    CalendarDateFilter,
    CalendarDayContext,
    CalendarChoice,
    CalendarGrid,
    CalendarSelectionMode,
    CalendarValue,
    CalendarView,
    CalendarWeekday,
    CalendarWeekdayFormat,
    DateRange,
    fitsSelection,
    isDateRange
} from './calendar-types';
import { PageSlide, slideClass, turnPage } from './page-slide';

/** Number of columns in the days grid. */
const DAYS_PER_WEEK = 7;

/** Number of rows in the days grid; always six, so the height stays put. */
const WEEKS_PER_PAGE = 6;

/** Maximum number of months shown side by side. */
const MAX_MONTHS = 3;

/** Number of columns in the months grid. */
const MONTHS_PER_ROW = 3;

/** Number of columns in the years grid. */
const YEARS_PER_ROW = 4;

/** Number of years on a page of the years grid: six rows, as the days grid has. */
const YEARS_PER_PAGE = YEARS_PER_ROW * WEEKS_PER_PAGE;

const NO_RANGE: DateRange = { start: null, end: null };

/** Day cell before selection and keyboard state, made once per page. */
interface BaseCell {
    readonly date: PlainDate;
    readonly label: string;
    readonly ariaLabel: string;
    readonly enabled: boolean;
    readonly outside: boolean;
    readonly hidden: boolean;
    readonly event: boolean;
    readonly description: string | null;
    readonly extra: readonly string[];
}

/** Month grid before its cells' state. */
interface BaseGrid {
    readonly id: PlainDate;
    readonly label: string;
    readonly labelId: string;
    readonly end: PlainDate;
    readonly cells: readonly BaseCell[];
}

/** Day state that changes as the user moves and picks. */
interface CellState {
    active: boolean;
    today: boolean;
    selected: boolean;
    rangeStart: boolean;
    rangeEnd: boolean;
    inRange: boolean;
    previewStart: boolean;
    previewEnd: boolean;
    inPreview: boolean;
}

/**
 * Returns the first month shown, moving no further than needed to include the active day,
 * and leaving room for the others before the last month there is.
 */
function fitMonths(
    locale: DateLocale,
    active: PlainDate,
    first: PlainDate | null,
    count: number
): PlainDate {
    const activeMonth = locale.startOfMonth(active);
    const firstMonth = first === null ? null : locale.startOfMonth(first);
    let fitted = firstMonth;
    if (fitted === null || activeMonth < fitted) fitted = activeMonth;
    else if (activeMonth > locale.addMonths(fitted, count - 1)) {
        fitted = locale.addMonths(activeMonth, 1 - count);
    }
    const last = locale.startOfMonth(locale.addMonths(fitted, count - 1));
    return locale.addMonths(last, 1 - count);
}

/** Whether a day's column carries a range band or its preview. */
const inBand = (cell: CalendarCell | undefined): boolean =>
    !!cell &&
    !cell.hidden &&
    /--(in-range|range-start|range-end|in-preview|preview-start|preview-end)\b/.test(cell.band);

/** Marks where a week's band starts and ends, so it takes the days' rounded ends there. */
function roundBand(week: CalendarCell[]): CalendarCell[] {
    return week.map((cell, column) => {
        if (!inBand(cell)) return cell;
        const extra = [
            !inBand(week[column - 1]) && 'duc-calendar__column--band-start',
            !inBand(week[column + 1]) && 'duc-calendar__column--band-end'
        ].filter(Boolean);
        return extra.length ? { ...cell, band: [cell.band, ...extra].join(' ') } : cell;
    });
}

/** Returns `dateClass`'s result as a list, splitting space-separated strings. */
function classesOf(value: string | readonly string[] | null | undefined): readonly string[] {
    if (!value) return [];
    return typeof value === 'string' ? value.split(' ').filter(Boolean) : value;
}

/** Component that picks a day, a range or several days from a month grid. */
@Component({
    selector: 'durusu-calendar',
    exportAs: 'durusuCalendar',
    templateUrl: './calendar.html',
    styleUrl: './calendar.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [Button, IconButton, NgTemplateOutlet],
    host: {
        '[class]': '_hostClasses()',
        '[style.--_duc-calendar-months]': '_shownMonths()'
    }
})
export class Calendar {
    /** Ripple of the cells, from the middle of each, when ripples are on. */
    protected readonly _rippleMode = injectRippleMode({ centered: true });

    private readonly _locale = inject(DateLocale);
    private readonly _config = injectCalendarConfig();
    protected readonly _labels = injectCalendarLabels();
    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _injector = inject(Injector);

    /** Picked value: a plain date, a range or several days, by selection mode. Two-way. */
    readonly value = model<CalendarValue>(null);

    /** Selection mode. Defaults to the config's value. */
    readonly selectionMode = input<CalendarSelectionMode | undefined>(undefined);

    /** View shown. Supports two-way binding; starts on the config's `startView`. */
    readonly view = model<CalendarView>(this._config.startView);

    /** View drawn. A model has no transform, so null is taken as the start view here. */
    protected readonly _view = computed((): CalendarView => this.view() ?? this._config.startView);

    /** Number of months shown, one to three. Defaults to the config's value. */
    readonly months = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalIntegerAttribute
    });

    /** Day shown before the user moves. Defaults to the value, then today. */
    readonly startAt = input<PlainDate | Date | null | undefined>(null);

    /** Earliest day that can be picked: a plain date or a `Date`. */
    readonly min = input<PlainDate | Date | null | undefined>(null);

    /** Latest day that can be picked. */
    readonly max = input<PlainDate | Date | null | undefined>(null);

    /** Function that decides which days can be picked. Others are faded but reachable. */
    readonly dateFilter = input<CalendarDateFilter | null>(null);

    /** Function that returns custom classes for a day. */
    readonly dateClass = input<CalendarDateClass | null>(null);

    /** Function that returns what a day's own content says, read after the day's name. */
    readonly dateDescription = input<CalendarDateDescription | null>(null);

    /**
     * Day template handed on by a picker around the calendar.
     * @docs-private
     */
    readonly dayTemplate = input<TemplateRef<CalendarDayContext> | null>(null);

    /**
     * Most months that fit side by side, which a picker around the calendar measures.
     * @docs-private
     */
    readonly monthsThatFit = input<number | undefined>(undefined);

    /** Days with events, marked with a dot and announced. */
    readonly events = input([], { transform: valueOr<readonly (PlainDate | Date)[]>([]) });

    /** First day of the week, 0 for Sunday. Defaults to the config's, then the locale's. */
    readonly firstDayOfWeek = input<number | undefined, number | string | null | undefined>(
        undefined,
        {
            transform: optionalIntegerAttribute
        }
    );

    /** Length of the weekday names. Defaults to the config's value. */
    readonly weekdayFormat = input<CalendarWeekdayFormat | undefined>(undefined);

    /** Whether the calendar is disabled. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Emits when the user picks a day. Binding writes don't emit. */
    readonly selectionChange = output<CalendarChange>();

    /** Emits the first day of a month picked in the months grid. */
    readonly monthSelected = output<PlainDate>();

    /** Emits the first day of a year picked in the years grid. */
    readonly yearSelected = output<PlainDate>();

    private readonly _daySlot = contentChild(CalendarDay);

    /** Template that draws each day, when the app gave one. */
    protected readonly _dayTemplate = computed(
        () => this._daySlot()?.template ?? this.dayTemplate()
    );

    /** ID of the title, which names a single grid and the lists. */
    protected readonly _periodId = inject(IdGenerator).nextId('duc-calendar-period-');

    /** @docs-private */
    readonly _selection = computed(() => this.selectionMode() ?? this._config.selectionMode);

    private readonly _firstDay = computed(() => {
        const day = this.firstDayOfWeek() ?? this._config.firstDayOfWeek;
        return day !== null && day >= 0 && day <= 6 ? day : this._locale.firstDayOfWeek();
    });

    private readonly _min = computed(() => toPlainDate(this.min()));
    private readonly _max = computed(() => toPlainDate(this.max()));
    private readonly _startAt = computed(() => toPlainDate(this.startAt()));

    /** Number of months the days view shows, one to three. */
    protected readonly _shownMonths = computed(() => {
        const asked = this.months() ?? this._config.months;
        const count = asked ?? (this._selection() === 'range' ? 2 : 1);
        return clamp(count, 1, Math.min(this.monthsThatFit() ?? MAX_MONTHS, MAX_MONTHS));
    });

    /** Number of grids drawn; none in a list view. */
    private readonly _monthCount = computed(() =>
        this._view() === 'days' ? this._shownMonths() : 1
    );

    private readonly _date = computed<PlainDate | null>(() => {
        const value = this.value();
        return typeof value === 'string' ? toPlainDate(value) : null;
    });

    private readonly _range = computed<DateRange>(() => {
        const value = this.value();
        return isDateRange(value)
            ? { start: toPlainDate(value.start), end: toPlainDate(value.end) }
            : NO_RANGE;
    });

    private readonly _dates = computed<readonly PlainDate[]>(() => {
        const value = this.value();
        if (!Array.isArray(value)) return [];
        return (value as readonly unknown[])
            .map(toPlainDate)
            .filter((date): date is PlainDate => date !== null);
    });

    private readonly _dateSet = computed(() => new Set(this._dates()));

    /** Every picked day, for the months and years grids. */
    private readonly _picked = computed<readonly PlainDate[]>(() => {
        const date = this._date();
        if (date) return [date];
        const { start, end } = this._range();
        if (start || end) return [start, end].filter((day): day is PlainDate => day !== null);
        return this._dates();
    });

    /** Position of the month whose title opened the months grid; the picked month takes it. */
    private readonly _titleSlot = linkedSignal<CalendarView, number>({
        source: () => this._view(),
        computation: (view, previous) => (view === 'days' ? 0 : (previous?.value ?? 0))
    });

    /** Months that were side by side when a title opened the months grid. */
    private _titleMonths: readonly PlainDate[] = [];

    /**
     * First month a later month's title can take: the one after the month before it,
     * so months side by side stay in order.
     */
    private readonly _titleFloor = computed<PlainDate | null>(() => {
        const slot = this._titleSlot();
        const before = this._titleMonths[slot - 1];
        return slot > 0 && before ? this._locale.addMonths(before, 1) : null;
    });

    /**
     * Earliest day that can be picked or moved to: `min`, or the first month a later month's
     * title can take where that is later.
     */
    private readonly _floor = computed<PlainDate | null>(() => {
        const min = this._min();
        const after = this._titleFloor();
        return after !== null && (min === null || after > min) ? after : min;
    });

    /** Keyboard position. User moves set it; a new value or `startAt` releases it. */
    private readonly _activeDate = linkedSignal<unknown, PlainDate | null>({
        source: () => [this.value(), this._startAt()],
        computation: () => null
    });

    /** Day the pointer or keyboard is on while a range waits for its end. */
    private readonly _preview = signal<PlainDate | null>(null);

    /** First day of the first month shown, as the user paged to it. */
    private readonly _firstMonthChosen = signal<PlainDate | null>(null);

    /** Active day, clamped to the limits. Its page is shown. */
    private readonly _active = computed<PlainDate>(() => {
        const date =
            this._activeDate() ??
            this._startAt() ??
            this._date() ??
            this._range().start ??
            this._dates()[0] ??
            todayPlainDate();
        return clampPlainDate(date, this._floor(), this._max());
    });

    /** Day the keyboard is on. Moved by `goTo()`. */
    readonly activeDate = this._active;

    /** Months a later month's title set apart from the ones before it, or `null` when they run on. */
    private readonly _monthsApart = signal<readonly PlainDate[] | null>(null);

    /** First day of each month shown, in order, in the locale's calendar. */
    private readonly _shown = computed<readonly PlainDate[]>(
        () => {
            const count = this._monthCount();
            const active = this._active();
            const apart = this._monthsApart();
            if (apart?.length === count && apart.includes(this._locale.startOfMonth(active))) {
                return apart;
            }
            const first = fitMonths(this._locale, active, this._firstMonthChosen(), count);
            return Array.from({ length: count }, (_, offset) =>
                this._locale.addMonths(first, offset)
            );
        },
        {
            equal: (shown, before) =>
                shown.length === before.length &&
                shown.every((month, index) => month === before[index])
        }
    );

    /** First day of the first month shown, in the locale's calendar. */
    private readonly _firstMonth = computed(() => this._shown()[0] ?? this._active());

    /** First day of the first year on the years grid's page. Pages start on fixed years. */
    private readonly _yearPage = computed(() => {
        const active = this._locale.startOfYear(this._active());
        const year = this._locale.calendarYear(active);
        const offset = ((year % YEARS_PER_PAGE) + YEARS_PER_PAGE) % YEARS_PER_PAGE;
        return this._locale.startOfYear(this._locale.addYears(active, -offset));
    });

    /** First day of the page; stable while the keyboard moves in it, so cells aren't rebuilt. */
    private readonly _page = computed(() => {
        switch (this._view()) {
            case 'days':
                return this._firstMonth();
            case 'months':
                return this._locale.startOfYear(this._active());
            default:
                return this._yearPage();
        }
    });

    private readonly _eventDays = computed(
        () =>
            new Set(
                this.events()
                    .map(toPlainDate)
                    .filter((date): date is PlainDate => date !== null)
            )
    );

    /** Slide of the last page turn, or `null` when nothing was paged. */
    private readonly _slide = linkedSignal<
        { view: CalendarView; first: PlainDate },
        PageSlide | null
    >({
        source: () => ({ view: this._view(), first: this._firstMonth() }),
        computation: (next, previous) => {
            if (!previous || next.view !== 'days' || previous.source.view !== 'days') return null;
            return turnPage(previous.value, previous.source.first, next.first);
        }
    });

    /** Classes of the side the days slide in from, and of every other turn. */
    protected readonly _slideClass = computed(() =>
        slideClass('duc-calendar__months', this._slide())
    );

    protected readonly _weekdays = computed<readonly CalendarWeekday[]>(() => {
        const labels = this._locale.weekdayNames(
            this.weekdayFormat() ?? this._config.weekdayFormat
        );
        const long = this._locale.weekdayNames('long');
        const first = this._firstDay();
        return Array.from({ length: DAYS_PER_WEEK }, (_, column) => {
            const day = (first + column) % DAYS_PER_WEEK;
            return { label: labels[day] ?? '', long: long[day] ?? '' };
        });
    });

    /** Title: the months shown, the year, or the years shown. */
    protected readonly _periodLabel = computed(() => {
        const page = this._page();
        if (this._view() === 'months') return this._yearName(page);
        if (this._view() === 'years') {
            return this._labels.yearSpan(
                this._yearName(page),
                this._yearName(this._locale.addYears(page, YEARS_PER_PAGE - 1))
            );
        }
        const first = this._monthLabel(page);
        const count = this._monthCount();
        if (count === 1) return first;
        return this._labels.monthSpan(first, this._monthLabel(this._shown()[count - 1] ?? page));
    });

    /** Accessible name of the title button in this view. */
    protected readonly _periodButtonLabel = computed(() => {
        switch (this._view()) {
            case 'days':
                return this._labels.chooseMonth(this._periodLabel());
            case 'months':
                return this._labels.chooseYear(this._periodLabel());
            default:
                return this._labels.backToDays;
        }
    });

    /** Accessible name of the months or years grid. */
    protected readonly _choicesLabel = computed(() =>
        this._view() === 'months' ? this._labels.months(this._periodLabel()) : this._labels.years
    );

    protected readonly _previousLabel = computed(() => {
        switch (this._view()) {
            case 'days':
                return this._labels.previousMonth;
            case 'months':
                return this._labels.previousYear;
            default:
                return this._labels.previousYears;
        }
    });

    protected readonly _nextLabel = computed(() => {
        switch (this._view()) {
            case 'days':
                return this._labels.nextMonth;
            case 'months':
                return this._labels.nextYear;
            default:
                return this._labels.nextYears;
        }
    });

    protected readonly _canPrevious = computed(() => this._canPage(-1));

    protected readonly _canNext = computed(() => this._canPage(1));

    /** Grid cells before their state, rebuilt only for a new page or new rules. */
    private readonly _baseGrids = computed<readonly BaseGrid[]>(() => {
        if (this._view() !== 'days') return [];
        const count = this._monthCount();
        return this._shown().map(month => this._monthGrid(month, count > 1));
    });

    /** Grids with their cells' state, rebuilt as the user moves or picks. */
    protected readonly _grids = computed<readonly CalendarGrid[]>(() => {
        const today = todayPlainDate();
        return this._baseGrids().map(grid => {
            const cells = grid.cells.map(cell => this._withState(cell, this._state(cell, today)));
            const rows: CalendarCell[][] = [];
            for (let start = 0; start < cells.length; start += DAYS_PER_WEEK) {
                rows.push(roundBand(cells.slice(start, start + DAYS_PER_WEEK)));
            }
            // Today's weekday, in the month that holds today.
            const todayColumn =
                today >= grid.id && today <= grid.end
                    ? plainWeekColumn(today, this._firstDay())
                    : -1;
            return { id: grid.id, label: grid.label, labelId: grid.labelId, todayColumn, rows };
        });
    });

    /** Rows of the months or years grid: the active year's months, or a page of years. */
    protected readonly _choiceRows = computed<readonly (readonly CalendarChoice[])[]>(() => {
        const view = this._view();
        if (view === 'days') return [];
        const choices = view === 'months' ? this._monthChoices() : this._yearChoices();
        const perRow = view === 'months' ? MONTHS_PER_ROW : YEARS_PER_ROW;
        const rows: CalendarChoice[][] = [];
        for (let start = 0; start < choices.length; start += perRow) {
            rows.push(choices.slice(start, start + perRow));
        }
        return rows;
    });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-calendar',
            modifiers: [
                `view-${this._view()}`,
                `selection-${this._selection()}`,
                this._monthCount() > 1 && 'several-months',
                this._dayTemplate() && 'custom-days',
                this.disabled() && 'disabled'
            ]
        })
    );

    constructor() {
        if (isDevMode()) {
            effect(() => {
                const value = this.value();
                const selection = this._selection();
                if (!fitsSelection(value, selection)) {
                    devWarning(calendarValueShapeWarning(selection));
                }
            });
        }
    }

    /** Shows the page a day is on and makes it the active day, within the limits. */
    goTo(date: PlainDate | Date): void {
        const plain = toPlainDate(date);
        if (plain) this._setActive(plain, false);
    }

    /** Focuses the active day, month or year after the next render. */
    focusActiveCell(): void {
        afterNextRender(
            () => {
                const cell = this._activeCellElement();
                if (cell) moveFocus(cell);
            },
            { injector: this._injector }
        );
    }

    /**
     * Handles a click on a month or a year, or Enter or Space on the active one.
     * @docs-private
     */
    protected _pickChoice(choice: CalendarChoice): void {
        if (choice.disabled) return;
        const active = this._active();
        if (this._view() === 'years') {
            const years =
                this._locale.calendarYear(choice.date) - this._locale.calendarYear(active);
            this._setActive(this._locale.addYears(active, years), false);
            this.view.set('months');
            this.yearSelected.emit(choice.date);
            // Focus stays in the calendar, on the months the pick brings.
            this.focusActiveCell();
            return;
        }
        const slot = this._titleSlot();
        const month = this._locale.startOfMonth(choice.date);
        this.view.set('days');
        this._setActive(
            this._locale.dayInMonth(choice.date, this._locale.dayOfMonth(active)),
            false
        );
        this.focusActiveCell();
        // The month takes the place of the one whose title was pressed. The months before it stay,
        // and the ones after it follow it.
        const months = this._titleMonths.map((shown, index) =>
            index < slot ? shown : this._locale.addMonths(month, index - slot)
        );
        this._monthsApart.set(slot > 0 ? months : null);
        this._firstMonthChosen.set(months[0] ?? month);
        this.monthSelected.emit(choice.date);
    }

    /**
     * Opens the months grid from a month's own title, where months sit side by side.
     * @docs-private
     */
    protected _openMonths(index: number): void {
        const grid = this._grids()[index];
        if (!grid || this.disabled()) return;
        this._titleMonths = this._shown();
        const active = this._active();
        if (!this._locale.sameMonth(grid.id, active)) {
            this._activeDate.set(
                clampPlainDate(
                    this._locale.dayInMonth(grid.id, this._locale.dayOfMonth(active)),
                    this._floor(),
                    this._max()
                )
            );
        }
        this.view.set('months');
        this._titleSlot.set(index);
    }

    /**
     * Handles the months and years grids' keys.
     * @docs-private
     */
    protected _onChoiceKeydown(event: KeyboardEvent): void {
        if (this.disabled() || event.altKey || event.ctrlKey || event.metaKey) return;
        const active = this._active();
        const locale = this._locale;
        const years = this._view() === 'years';
        const perRow = years ? YEARS_PER_ROW : MONTHS_PER_ROW;
        // Place of the active month in its year, or of the active year on its page.
        const year = locale.calendarYear(active);
        const index = years
            ? ((year % YEARS_PER_PAGE) + YEARS_PER_PAGE) % YEARS_PER_PAGE
            : locale.monthsOfYear(active).findIndex(month => locale.sameMonth(month, active));
        const column = Math.max(index, 0) % perRow;
        const back = getDirection(this._host) === 'rtl' ? 1 : -1;
        const steps: Record<string, number> = {
            ArrowLeft: back,
            ArrowRight: -back,
            ArrowUp: -perRow,
            ArrowDown: perRow,
            Home: -column,
            End: perRow - 1 - column
        };
        let next: PlainDate;
        const step = steps[event.key];
        if (step !== undefined) {
            next = years ? locale.addYears(active, step) : locale.addMonths(active, step);
        } else if (event.key === 'PageUp' || event.key === 'PageDown') {
            // A page: a year of months, or a page of years.
            const pages = event.key === 'PageUp' ? -1 : 1;
            next = locale.addYears(active, years ? pages * YEARS_PER_PAGE : pages);
        } else {
            return;
        }
        event.preventDefault();
        this._setActive(next, true);
    }

    /**
     * Cycles the title's view: days, months, years, days.
     * @docs-private
     */
    protected _toggleView(): void {
        this.view.update(view =>
            view === 'days' ? 'months' : view === 'months' ? 'years' : 'days'
        );
    }

    /**
     * Pages back or forward: a month in the days view, a year in the months grid,
     * a page of years in the years grid.
     * @docs-private
     */
    protected _turnPage(direction: 1 | -1): void {
        const active = this._active();
        if (this._view() !== 'days') {
            const years = this._view() === 'years' ? direction * YEARS_PER_PAGE : direction;
            this._setActive(this._locale.addYears(active, years), false);
            return;
        }
        // The months shown move by one, and the active day with them.
        const shown = this._shown().map(month => this._locale.addMonths(month, direction));
        if (this._monthsApart()) this._monthsApart.set(shown);
        this._firstMonthChosen.set(shown[0] ?? null);
        this._activeDate.set(
            clampPlainDate(this._locale.addMonths(active, direction), this._floor(), this._max())
        );
    }

    /**
     * Handles a click on a day, or Enter or Space on the active one.
     * @docs-private
     */
    protected _pick(cell: CalendarCell): void {
        if (!cell.enabled || cell.hidden) return;
        this._pickDate(cell.date);
    }

    /**
     * Keeps presses on disabled days from taking focus.
     * @docs-private
     */
    protected _onCellPointerDown(event: MouseEvent, cell: CalendarCell): void {
        if (!cell.enabled) event.preventDefault();
    }

    /** @docs-private */
    protected _hover(cell: CalendarCell | null): void {
        this._setPreview(cell && cell.enabled ? cell.date : null);
    }

    /**
     * Handles the days grid's keys.
     * @docs-private
     */
    protected _onKeydown(event: KeyboardEvent): void {
        if (this.disabled() || event.altKey || event.ctrlKey || event.metaKey) return;

        switch (event.key) {
            case 'Enter':
            case ' ': {
                event.preventDefault();
                const active = this._grids()
                    .flatMap(grid => grid.rows.flat())
                    .find(cell => cell.active);
                // A held key picks once.
                if (active && !event.repeat) this._pick(active);
                return;
            }
            case 'Escape': {
                // Releases a pending range start; only then does Escape stop here.
                const range = this._range();
                if (this._selection() === 'range' && range.start && !range.end) {
                    event.preventDefault();
                    event.stopPropagation();
                    this._preview.set(null);
                    this._commit(NO_RANGE);
                }
                return;
            }
        }

        const next = this._dateForKey(event.key, event.shiftKey);
        if (!next) return;
        event.preventDefault();
        this._setActive(next, true);
    }

    private _pickDate(date: PlainDate): void {
        // The months shown stay put; the picked day is among them.
        const shown = untracked(() => this._shown());
        switch (this._selection()) {
            case 'single':
                this._commit(date);
                break;
            case 'multiple': {
                const dates = this._dates();
                this._commit(
                    dates.includes(date)
                        ? dates.filter(each => each !== date)
                        : [...dates, date].sort()
                );
                break;
            }
            default: {
                // A start, then an end on or after it; an earlier day starts again.
                const range = this._range();
                const next: DateRange =
                    !range.start || range.end || date < range.start
                        ? { start: date, end: null }
                        : { start: range.start, end: date };
                this._preview.set(null);
                this._commit(next);
            }
        }
        // Set after the value, which releases the active day, so the page stays put.
        this._activeDate.set(date);
        this._keepMonths(date, shown);
    }

    private _commit(value: CalendarValue): void {
        this.value.set(value);
        this.selectionChange.emit({ source: this, value });
    }

    private _setActive(date: PlainDate, focus: boolean): void {
        const active = clampPlainDate(date, this._floor(), this._max());
        // The months shown follow the active day, no further than needed.
        if (this._view() === 'days') {
            this._keepMonths(
                active,
                untracked(() => this._shown())
            );
        }
        this._activeDate.set(active);
        if (!focus) return;
        // The keyboard previews a range as the pointer does.
        this._setPreview(active);
        // Focus follows the active day while focus is inside, so a closing picker isn't refocused.
        afterNextRender(
            () => {
                const focused = this._host.ownerDocument.activeElement;
                if (
                    focused &&
                    focused !== this._host.ownerDocument.body &&
                    !this._host.contains(focused)
                ) {
                    return;
                }
                // An arrow scrolls the day it moves to into view.
                // eslint-disable-next-line no-restricted-syntax
                this._activeCellElement()?.focus();
            },
            { injector: this._injector }
        );
    }

    /**
     * Keeps the months shown where a day is among them. Otherwise they move no further than
     * needed to include it, and run on from one another again.
     */
    private _keepMonths(date: PlainDate, shown: readonly PlainDate[]): void {
        const first = shown[0] ?? null;
        if (shown.includes(this._locale.startOfMonth(date))) {
            this._firstMonthChosen.set(first);
            return;
        }
        this._monthsApart.set(null);
        this._firstMonthChosen.set(fitMonths(this._locale, date, first, shown.length));
    }

    private _activeCellElement(): HTMLElement | null {
        return this._host.querySelector<HTMLElement>(
            '.duc-calendar__cell[tabindex="0"], .duc-calendar__choice[tabindex="0"]'
        );
    }

    /** Previews a pending range up to the hovered day, in the days view. */
    private _setPreview(date: PlainDate | null): void {
        if (this._selection() !== 'range' || this._view() !== 'days') return;
        const range = this._range();
        if (range.start && !range.end) this._preview.set(date);
    }

    /** Returns the months of the page's year in the locale's calendar: 12 or 13. */
    private _monthChoices(): CalendarChoice[] {
        const locale = this._locale;
        const active = this._active();
        const today = todayPlainDate();
        const picked = this._picked();
        return locale.monthsOfYear(this._page()).map(date => ({
            date,
            label: locale.format(date, { month: 'long' }),
            active: locale.sameMonth(date, active),
            current: locale.sameMonth(date, today),
            selected: picked.some(day => locale.sameMonth(date, day)),
            disabled: this.disabled() || !this._within(date, locale.endOfMonth(date)),
            hidden: false
        }));
    }

    /** Returns a page of years in the locale's calendar. */
    private _yearChoices(): CalendarChoice[] {
        const locale = this._locale;
        const first = this._yearPage();
        const firstYear = locale.calendarYear(first);
        const active = this._active();
        const today = todayPlainDate();
        const picked = this._picked();
        return Array.from({ length: YEARS_PER_PAGE }, (_, index) => {
            const date = locale.startOfYear(locale.addYears(first, index));
            // The page that ends past the last year there is leaves the rest blank.
            const hidden = locale.calendarYear(date) !== firstYear + index;
            return {
                date,
                label: this._yearName(date),
                active: !hidden && locale.sameYear(date, active),
                current: locale.sameYear(date, today),
                selected: picked.some(day => locale.sameYear(date, day)),
                disabled: this.disabled() || !this._within(date, locale.endOfYear(date)),
                hidden
            };
        });
    }

    /** Returns a month's grid from its first day in the locale's calendar. */
    private _monthGrid(page: PlainDate, several: boolean): BaseGrid {
        const end = this._locale.endOfMonth(page);
        const offset = plainWeekColumn(page, this._firstDay());
        const events = this._eventDays();
        const dateClass = this.dateClass();
        const describe = this.dateDescription();
        const labelFormat = this._config.dayLabelFormat;

        const daysAfter = WEEKS_PER_PAGE * DAYS_PER_WEEK - offset - 1;
        const cells = plainDaysAround(page, offset, daysAfter).map(day => {
            // Before the first year or after the last one there is no day.
            const date = day ?? page;
            const outside = day === null || date < page || date > end;
            return {
                date,
                label: this._locale.dayLabel(date),
                ariaLabel: this._locale.format(date, labelFormat),
                enabled: this._dayEnabled(date),
                outside,
                // With months side by side, the days of the month beside are blank.
                hidden: day === null || (several && outside),
                event: !outside && events.has(date),
                description: describe?.(date) || null,
                extra: classesOf(dateClass?.(date))
            };
        });
        return {
            id: page,
            label: this._monthLabel(page),
            // One month is named by the title; several each by their own name.
            labelId: several ? `${this._periodId}-${page}` : this._periodId,
            end,
            cells
        };
    }

    /** Returns the state that changes as the user moves and picks; cheap enough for every cell. */
    private _state(cell: BaseCell, today: PlainDate): CellState {
        const date = cell.date;
        const state: CellState = {
            active: !cell.hidden && date === this._active(),
            today: date === today,
            selected: false,
            rangeStart: false,
            rangeEnd: false,
            inRange: false,
            previewStart: false,
            previewEnd: false,
            inPreview: false
        };

        const selection = this._selection();
        if (selection === 'single') {
            state.selected = date === this._date();
            return state;
        }
        if (selection === 'multiple') {
            state.selected = this._dateSet().has(date);
            return state;
        }

        const { start, end } = this._range();
        state.selected = date === start || date === end;
        if (start && end) {
            state.rangeStart = date === start;
            state.rangeEnd = date === end;
            state.inRange = date > start && date < end;
        }

        // Forward only, since an earlier day would restart the range.
        const preview = this._preview();
        if (start && !end && preview && preview >= start) {
            state.previewStart = date === start;
            state.previewEnd = date === preview;
            state.inPreview = date > start && date < preview;
        }
        return state;
    }

    private _withState(cell: BaseCell, state: CellState): CalendarCell {
        // Announces what only the band, the dot and the day's own content show.
        const notes: string[] = [];
        if (state.rangeStart && !state.rangeEnd) notes.push(this._labels.rangeStart);
        else if (state.rangeEnd && !state.rangeStart) notes.push(this._labels.rangeEnd);
        if (cell.event) notes.push(this._labels.hasEvents);
        if (cell.description) notes.push(cell.description);

        const classes = classMap({
            block: 'duc-calendar',
            element: 'cell',
            modifiers: [
                state.today && 'today',
                state.selected && 'selected',
                state.inRange && 'in-range',
                state.previewEnd && !state.previewStart && 'preview-end',
                cell.outside && 'outside',
                !cell.enabled && 'disabled',
                cell.event && 'has-event'
            ]
        });

        // Band classes on each column, cheaper than a `:has()` per column; blank days have none.
        const band = classMap({
            block: 'duc-calendar',
            element: 'column',
            modifiers: cell.hidden
                ? []
                : [
                      state.rangeStart && !state.rangeEnd && 'range-start',
                      state.rangeEnd && !state.rangeStart && 'range-end',
                      state.inRange && 'in-range',
                      state.previewStart && !state.previewEnd && 'preview-start',
                      state.previewEnd && !state.previewStart && 'preview-end',
                      state.inPreview && 'in-preview'
                  ]
        });

        return {
            date: cell.date,
            label: cell.label,
            ariaLabel: notes.length ? `${cell.ariaLabel}, ${notes.join(', ')}` : cell.ariaLabel,
            enabled: cell.enabled,
            active: state.active,
            today: state.today,
            selected: state.selected,
            hidden: cell.hidden,
            classes: [...Object.keys(classes).filter(name => classes[name]), ...cell.extra].join(
                ' '
            ),
            band: Object.keys(band)
                .filter(name => band[name])
                .join(' '),
            context: {
                $implicit: cell.date,
                label: cell.label,
                today: state.today,
                selected: state.selected,
                inRange: state.inRange,
                disabled: !cell.enabled,
                outside: cell.outside
            }
        };
    }

    private _dayEnabled(date: PlainDate): boolean {
        if (this.disabled() || !this._within(date, date)) return false;
        const filter = this.dateFilter();
        return filter ? filter(date) : true;
    }

    /** Whether a span of days reaches into the limits. */
    private _within(first: PlainDate, last: PlainDate): boolean {
        const min = this._floor();
        const max = this._max();
        return (min === null || last >= min) && (max === null || first <= max);
    }

    /** Whether there is a page in that direction, with a day within the limits. */
    private _canPage(direction: 1 | -1): boolean {
        if (this.disabled()) return false;
        const locale = this._locale;
        if (this._view() === 'days') {
            // The month that would come into view.
            const shown = this._shown();
            const edge = (direction < 0 ? shown[0] : shown[shown.length - 1]) ?? this._active();
            const month = locale.startOfMonth(locale.addMonths(edge, direction));
            return month !== edge && this._within(month, locale.endOfMonth(month));
        }
        if (this._view() === 'years') {
            // The page of years that would come into view.
            const page = this._yearPage();
            const years = direction * YEARS_PER_PAGE;
            const first = locale.addYears(page, years);
            const last = locale.endOfYear(locale.addYears(first, YEARS_PER_PAGE - 1));
            const exists = locale.calendarYear(first) === locale.calendarYear(page) + years;
            return exists && this._within(first, last);
        }
        const year = locale.addYears(this._page(), direction);
        return !locale.sameYear(year, this._page()) && this._within(year, locale.endOfYear(year));
    }

    private _dateForKey(key: string, shift: boolean): PlainDate | null {
        const active = this._active();
        const back = getDirection(this._host) === 'rtl' ? 1 : -1;
        const column = plainWeekColumn(active, this._firstDay());
        switch (key) {
            case 'ArrowLeft':
                return addPlainDays(active, back);
            case 'ArrowRight':
                return addPlainDays(active, -back);
            case 'ArrowUp':
                return addPlainDays(active, -DAYS_PER_WEEK);
            case 'ArrowDown':
                return addPlainDays(active, DAYS_PER_WEEK);
            case 'Home':
                return addPlainDays(active, -column);
            case 'End':
                return addPlainDays(active, DAYS_PER_WEEK - 1 - column);
            case 'PageUp':
                return shift
                    ? this._locale.addYears(active, -1)
                    : this._locale.addMonths(active, -1);
            case 'PageDown':
                return shift ? this._locale.addYears(active, 1) : this._locale.addMonths(active, 1);
            default:
                return null;
        }
    }

    private _monthLabel(page: PlainDate): string {
        return this._locale.format(page, this._config.titleFormat);
    }

    private _yearName(date: PlainDate): string {
        return this._locale.format(date, { year: 'numeric' });
    }
}
