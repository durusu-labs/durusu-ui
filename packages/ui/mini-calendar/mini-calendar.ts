import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    input,
    linkedSignal,
    model,
    output,
    ViewEncapsulation
} from '@angular/core';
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
import { optionalIntegerAttribute } from '@durusu/base/utils';
import { IconButton } from '@durusu/ui/button';
import { CalendarDateFilter, PageSlide, slideClass, turnPage } from '@durusu/ui/calendar';
import { classMap } from '@durusu/ui/common';
import { injectRippleMode } from '@durusu/ui/ripple';
import { injectMiniCalendarConfig, injectMiniCalendarLabels } from './mini-calendar-config';
import { MiniCalendarCell, MiniCalendarChange } from './mini-calendar-types';

/** Number of days shown: one week. */
const DAYS_PER_WEEK = 7;

/** Day before its selection and keyboard state, made once per week. */
interface BaseCell {
    readonly date: PlainDate;
    readonly label: string;
    readonly month: string;
    readonly ariaLabel: string;
    readonly enabled: boolean;
    readonly hidden: boolean;
}

/** Component that shows one week as a strip of days and picks one of them. */
@Component({
    selector: 'durusu-mini-calendar',
    exportAs: 'durusuMiniCalendar',
    templateUrl: './mini-calendar.html',
    styleUrl: './mini-calendar.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [IconButton],
    host: {
        '[class]': '_hostClasses()'
    }
})
export class MiniCalendar {
    /** Ripple of the days, when ripples are on. */
    protected readonly _rippleMode = injectRippleMode();

    private readonly _locale = inject(DateLocale);
    private readonly _config = injectMiniCalendarConfig();
    protected readonly _labels = injectMiniCalendarLabels();
    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _injector = inject(Injector);

    /** Picked day, a plain date such as `'2026-12-17'`, or `null`. Two-way. */
    readonly value = model<PlainDate | null>(null);

    /** Day whose week is shown before the user moves. Defaults to the value, then today. */
    readonly startAt = input<PlainDate | Date | null | undefined>(null);

    /** Earliest day that can be picked: a plain date or a `Date`. */
    readonly min = input<PlainDate | Date | null | undefined>(null);

    /** Latest day that can be picked. */
    readonly max = input<PlainDate | Date | null | undefined>(null);

    /** Function that decides which days can be picked. Others are faded but reachable. */
    readonly dateFilter = input<CalendarDateFilter | null>(null);

    /** First day of the week, 0 for Sunday. Defaults to the config's, then the locale's. */
    readonly firstDayOfWeek = input<number | undefined, number | string | null | undefined>(
        undefined,
        {
            transform: optionalIntegerAttribute
        }
    );

    /** Whether the mini calendar is disabled. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Emits when the user picks a day. Binding writes don't emit. */
    readonly selectionChange = output<MiniCalendarChange>();

    /** ID of the week's name, which names the days. */
    protected readonly _periodId = inject(IdGenerator).nextId('duc-mini-calendar-period-');

    private readonly _firstDay = computed(() => {
        const day = this.firstDayOfWeek() ?? this._config.firstDayOfWeek;
        return day !== null && day >= 0 && day <= 6 ? day : this._locale.firstDayOfWeek();
    });

    private readonly _min = computed(() => toPlainDate(this.min()));
    private readonly _max = computed(() => toPlainDate(this.max()));
    private readonly _startAt = computed(() => toPlainDate(this.startAt()));
    private readonly _date = computed(() => toPlainDate(this.value()));

    /** Keyboard position. User moves set it; a new value or `startAt` releases it. */
    private readonly _activeDate = linkedSignal<unknown, PlainDate | null>({
        source: () => [this.value(), this._startAt()],
        computation: () => null
    });

    /** Active day, clamped to the limits. Its week is shown. */
    private readonly _active = computed<PlainDate>(() =>
        clampPlainDate(
            this._activeDate() ?? this._startAt() ?? this._date() ?? todayPlainDate(),
            this._min(),
            this._max()
        )
    );

    /** Day the keyboard is on. Moved by `goTo()`. */
    readonly activeDate = this._active;

    /** Column of the active day in its week, from 0. */
    private readonly _column = computed(() => plainWeekColumn(this._active(), this._firstDay()));

    /** Days of the week shown; stable while the keyboard moves in it. A day past the years is blank. */
    private readonly _week = computed(
        () => plainDaysAround(this._active(), this._column(), DAYS_PER_WEEK - 1 - this._column()),
        { equal: (week, before) => week.every((day, index) => day === before[index]) }
    );

    /** First day of the week shown. */
    private readonly _weekStart = computed(
        () => this._week().find(day => day !== null) ?? this._active()
    );

    /** Slide of the last week turn, or `null` when nothing was paged. */
    private readonly _slide = linkedSignal<PlainDate, PageSlide | null>({
        source: this._weekStart,
        computation: (next, previous) =>
            previous ? turnPage(previous.value, previous.source, next) : null
    });

    /** Classes of the side the days slide in from, and of every other turn. */
    protected readonly _slideClass = computed(() =>
        slideClass('duc-mini-calendar__days', this._slide())
    );

    /** Accessible name of the week shown: its first and last days. */
    protected readonly _periodLabel = computed(() => {
        const first = this._weekStart();
        const format = this._config.weekLabelFormat;
        return this._labels.weekSpan(
            this._locale.format(first, format),
            this._locale.format(addPlainDays(first, DAYS_PER_WEEK - 1), format)
        );
    });

    protected readonly _canPrevious = computed(() => this._canPage(-1));

    protected readonly _canNext = computed(() => this._canPage(1));

    /** Days before their state, rebuilt only for a new week or new rules. */
    private readonly _baseCells = computed<readonly BaseCell[]>(() => {
        const { monthFormat, dayLabelFormat } = this._config;
        return this._week().map(day => {
            const date = day ?? this._weekStart();
            return {
                date,
                label: this._locale.dayLabel(date),
                month: this._locale.format(date, monthFormat),
                ariaLabel: this._locale.format(date, dayLabelFormat),
                enabled: this._dayEnabled(date),
                hidden: day === null
            };
        });
    });

    /** Days with their state, rebuilt as the user moves or picks. */
    protected readonly _cells = computed<readonly MiniCalendarCell[]>(() => {
        const today = todayPlainDate();
        const active = this._active();
        const picked = this._date();
        return this._baseCells().map(cell => {
            const selected = cell.date === picked;
            const isToday = cell.date === today;
            return {
                ...cell,
                active: !cell.hidden && cell.date === active,
                today: isToday,
                selected,
                classes: classMap({
                    block: 'duc-mini-calendar',
                    element: 'cell',
                    modifiers: [
                        isToday && 'today',
                        selected && 'selected',
                        !cell.enabled && 'disabled'
                    ]
                })
            };
        });
    });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-mini-calendar',
            modifiers: [this.disabled() && 'disabled']
        })
    );

    /** Shows the week a day is in and makes it the active day, within the limits. */
    goTo(date: PlainDate | Date): void {
        const plain = toPlainDate(date);
        if (plain) this._setActive(plain, false);
    }

    /** Focuses the active day after the next render. */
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
     * Pages back or forward a week, the active day with it.
     * @docs-private
     */
    protected _turnPage(direction: 1 | -1): void {
        this._setActive(addPlainDays(this._active(), direction * DAYS_PER_WEEK), false);
    }

    /**
     * Handles a click on a day, or Enter or Space on the active one.
     * @docs-private
     */
    protected _pick(cell: MiniCalendarCell): void {
        if (!cell.enabled) return;
        this.value.set(cell.date);
        // Set after the value, which releases the active day, so the week stays put.
        this._activeDate.set(cell.date);
        this.selectionChange.emit({ source: this, value: cell.date });
    }

    /**
     * Keeps presses on disabled days from taking focus.
     * @docs-private
     */
    protected _onCellPointerDown(event: MouseEvent, cell: MiniCalendarCell): void {
        if (!cell.enabled) event.preventDefault();
    }

    /**
     * Handles the days' keys.
     * @docs-private
     */
    protected _onKeydown(event: KeyboardEvent): void {
        if (this.disabled() || event.altKey || event.ctrlKey || event.metaKey) return;

        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            const active = this._cells().find(cell => cell.active);
            // A held key picks once.
            if (active && !event.repeat) this._pick(active);
            return;
        }

        const next = this._dateForKey(event.key);
        if (!next) return;
        event.preventDefault();
        this._setActive(next, true);
    }

    private _setActive(date: PlainDate, focus: boolean): void {
        this._activeDate.set(clampPlainDate(date, this._min(), this._max()));
        if (!focus) return;
        // Focus follows the active day while focus is inside.
        afterNextRender(
            () => {
                if (this._host.contains(this._host.ownerDocument.activeElement)) {
                    // An arrow scrolls the day it moves to into view.
                    // eslint-disable-next-line no-restricted-syntax
                    this._activeCellElement()?.focus();
                }
            },
            { injector: this._injector }
        );
    }

    private _activeCellElement(): HTMLElement | null {
        return this._host.querySelector<HTMLElement>('.duc-mini-calendar__cell[tabindex="0"]');
    }

    private _dayEnabled(date: PlainDate): boolean {
        if (this.disabled() || !this._within(date, date)) return false;
        const filter = this.dateFilter();
        return filter ? filter(date) : true;
    }

    /** Whether a span of days reaches into the limits. */
    private _within(first: PlainDate, last: PlainDate): boolean {
        const min = this._min();
        const max = this._max();
        return (min === null || last >= min) && (max === null || first <= max);
    }

    /** Whether there is a week in that direction, with a day within the limits. */
    private _canPage(direction: 1 | -1): boolean {
        if (this.disabled()) return false;
        const before = this._column();
        const after = DAYS_PER_WEEK - 1 - before;
        const [near, far] =
            direction < 0
                ? [before + 1, before + DAYS_PER_WEEK]
                : [after + 1, after + DAYS_PER_WEEK];
        const active = this._active();
        const first = addPlainDays(active, direction * near);
        const last = addPlainDays(active, direction * far);
        // The day next to this week is held to it where the years end.
        if (this._week().includes(first)) return false;
        return direction < 0 ? this._within(last, first) : this._within(first, last);
    }

    private _dateForKey(key: string): PlainDate | null {
        const active = this._active();
        const back = getDirection(this._host) === 'rtl' ? 1 : -1;
        switch (key) {
            case 'ArrowLeft':
                return addPlainDays(active, back);
            case 'ArrowRight':
                return addPlainDays(active, -back);
            case 'Home':
                return addPlainDays(active, -this._column());
            case 'End':
                return addPlainDays(active, DAYS_PER_WEEK - 1 - this._column());
            case 'PageUp':
                return addPlainDays(active, -DAYS_PER_WEEK);
            case 'PageDown':
                return addPlainDays(active, DAYS_PER_WEEK);
            default:
                return null;
        }
    }
}
