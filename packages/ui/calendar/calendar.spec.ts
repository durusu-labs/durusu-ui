// @vitest-environment jsdom

import { ChangeDetectionStrategy, Component, Provider, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { provideMotionConfig } from '@durusu/base/motion';
import { DateLocale, plainDate, plainDayOfWeek, PlainDate } from '@durusu/base/datetime';
import { provideDocumentDirection } from '@durusu/base/testing';
import { Calendar } from './calendar';
import { CalendarDay } from './calendar-slots';
import { CalendarModule } from './calendar-module';
import { provideCalendarConfig, provideCalendarLabels } from './calendar-config';
import {
    CalendarDateClass,
    CalendarDateDescription,
    CalendarDateFilter,
    CalendarSelectionMode,
    CalendarValue,
    CalendarView,
    DateRange
} from './calendar-types';

afterEach(() => document.documentElement.removeAttribute('dir'));

/** Returns a plain date, with the month counted from 0. */
const date = (month: number, day: number, year = 2025): PlainDate =>
    plainDate(year, month + 1, day);

/** Today, fixed at Thursday 10 July 2025. Only `Date` is faked, so timers run. */
function fixToday(): void {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 6, 10, 9, 30));
}

@Component({
    imports: [Calendar],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-calendar
            [(value)]="value"
            [(view)]="view"
            [selectionMode]="mode()"
            [months]="monthCount()"
            [startAt]="startAt()"
            [min]="min()"
            [max]="max()"
            [dateFilter]="filter()"
            [dateClass]="dateClass()"
            [dateDescription]="description()"
            [events]="events()"
            [firstDayOfWeek]="firstDay()"
            [disabled]="disabled()"
            (selectionChange)="changes.push($event.value)"
            (monthSelected)="months.push($event)"
            (yearSelected)="years.push($event)"
        />
    `
})
class Host {
    readonly value = signal<CalendarValue>(null);
    readonly view = signal<CalendarView>('days');
    readonly mode = signal<CalendarSelectionMode | undefined>(undefined);
    readonly monthCount = signal<number | undefined>(undefined);
    readonly startAt = signal<PlainDate | Date | null>(null);
    readonly min = signal<PlainDate | Date | null>(null);
    readonly max = signal<PlainDate | Date | null>(null);
    readonly filter = signal<CalendarDateFilter | null>(null);
    readonly dateClass = signal<CalendarDateClass | null>(null);
    readonly description = signal<CalendarDateDescription | null>(null);
    readonly events = signal<readonly PlainDate[]>([]);
    readonly firstDay = signal<number | undefined>(0);
    readonly disabled = signal(false);
    readonly changes: CalendarValue[] = [];
    readonly months: PlainDate[] = [];
    readonly years: PlainDate[] = [];
}

let fixture: ComponentFixture<Host>;
let host: Host;

function setup(providers: Provider[] = [], before?: (host: Host) => void): void {
    TestBed.resetTestingModule();
    fixToday();
    TestBed.configureTestingModule({
        imports: [Host],
        providers: [provideMotionConfig({ animationsDisabled: true }), ...providers]
    });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    before?.(host);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    render();
}

afterEach(() => {
    vi.useRealTimers();
    fixture?.destroy();
    for (const element of Array.from(document.body.children)) element.remove();
});

function render(): void {
    fixture.detectChanges();
    TestBed.tick();
}

function one(selector: string): HTMLElement {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element) throw Error(`No ${selector}`);
    return element;
}

const calendar = () => one('durusu-calendar');
const instance = () => fixture.debugElement.children[0]?.componentInstance as Calendar;
const period = () => one('.duc-calendar__period');
const periodText = () => one('durusu-calendar [aria-live]').textContent?.trim();
const years = () => Array.from(document.querySelectorAll<HTMLElement>('.duc-calendar__choice'));
const yearText = (year: HTMLElement | undefined) => year?.textContent?.trim();

/** Returns a year of the years grid. */
function year(label: string): HTMLElement {
    const found = years().find(each => yearText(each) === label);
    if (!found) throw Error(`No year ${label}`);
    return found;
}
const grid = () => one('[role="grid"]');
const navButtons = () =>
    Array.from(
        document.querySelectorAll<HTMLButtonElement>('.duc-calendar__previous, .duc-calendar__next')
    );
const cells = () => Array.from(document.querySelectorAll<HTMLElement>('.duc-calendar__cell'));
const active = () => cells().filter(cell => cell.getAttribute('tabindex') === '0');
const labelOf = (cell: HTMLElement | undefined) =>
    cell?.querySelector('.duc-calendar__cell-label')?.textContent?.trim();
const rows = () =>
    Array.from(
        document.querySelectorAll<HTMLElement>(
            '.duc-calendar__choices--months .duc-calendar__choice'
        )
    );
const rowText = (row: HTMLElement | undefined) => row?.textContent?.trim();

/** Returns a day of the shown month, not a neighbour's. */
function day(dayOfMonth: number): HTMLElement {
    const found = cells().find(
        cell =>
            labelOf(cell) === String(dayOfMonth) &&
            !cell.classList.contains('duc-calendar__cell--outside')
    );
    if (!found) throw Error(`No day ${dayOfMonth}`);
    return found;
}

/** Returns a month of the months grid. */
function row(label: string): HTMLElement {
    const found = rows().find(each => rowText(each) === label);
    if (!found) throw Error(`No row ${label}`);
    return found;
}

function click(element: HTMLElement): void {
    element.click();
    render();
}

function key(name: string, init: KeyboardEventInit = {}, on?: HTMLElement): KeyboardEvent {
    const target = on ?? active()[0] ?? grid();
    const event = new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
        ...init
    });
    target.dispatchEvent(event);
    render();
    return event;
}

function hover(element: HTMLElement): void {
    element.dispatchEvent(new MouseEvent('mouseenter'));
    render();
}

const has = (element: HTMLElement, modifier: string) =>
    element.classList.contains(`duc-calendar__cell--${modifier}`);

describe('the days', () => {
    it('opens on today’s month: a grid named by its title, a column per weekday', () => {
        setup();
        expect(periodText()).toBe('July 2025');
        expect(one(`#${grid().getAttribute('aria-labelledby')}`).textContent?.trim()).toBe(
            'July 2025'
        );
        const headers = Array.from(document.querySelectorAll('[role="columnheader"]'));
        expect(headers.map(header => header.textContent?.trim())).toEqual([
            'S',
            'M',
            'T',
            'W',
            'T',
            'F',
            'S'
        ]);
        expect(headers[0]?.getAttribute('aria-label')).toBe('Sunday');
        // Always six weeks, so the height stays put.
        expect(cells()).toHaveLength(42);
        expect(document.querySelectorAll('[role="row"]')).toHaveLength(7);
        expect(calendar().classList).toContain('duc-calendar--view-days');
    });

    it('marks today, and has one cell in the tab order, today’s', () => {
        setup();
        expect(day(10).getAttribute('aria-current')).toBe('date');
        expect(has(day(10), 'today')).toBe(true);
        expect(active()).toEqual([day(10)]);
        expect(day(10).getAttribute('aria-label')).toBe('Thursday, July 10, 2025');
    });

    it('opens on startAt, else the value', () => {
        setup([], host => host.value.set(date(1, 3)));
        expect(periodText()).toBe('February 2025');
        expect(active()).toEqual([day(3)]);
        host.startAt.set(date(10, 20));
        render();
        expect(periodText()).toBe('November 2025');
    });

    it('marks a neighbouring month’s days, and starts the week where it is told', () => {
        setup();
        // July 2025 starts on a Tuesday, so two June days lead.
        expect(labelOf(cells()[0])).toBe('29');
        expect(has(cells()[0] as HTMLElement, 'outside')).toBe(true);
        host.firstDay.set(1);
        render();
        expect(document.querySelector('[role="columnheader"]')?.getAttribute('aria-label')).toBe(
            'Monday'
        );
        expect(labelOf(cells()[0])).toBe('30');
    });

    it('takes the week’s start and the weekday names from the config when no input says', () => {
        setup([provideCalendarConfig({ firstDayOfWeek: 6, weekdayFormat: 'short' })], host =>
            host.firstDay.set(undefined)
        );
        expect(document.querySelector('[role="columnheader"]')?.textContent?.trim()).toBe('Sat');
    });

    it('writes its title and names its days in the config’s formats', () => {
        setup([
            provideCalendarConfig({
                titleFormat: { year: '2-digit', month: 'short' },
                dayLabelFormat: { month: 'long', day: 'numeric' }
            })
        ]);
        expect(periodText()).toBe('Jul 25');
        expect(day(10).getAttribute('aria-label')).toBe('July 10');
    });

    it('takes the week’s start from the locale when neither says', () => {
        setup([], host => host.firstDay.set(undefined));
        const first = TestBed.inject(DateLocale).firstDayOfWeek();
        const names = [
            'Sunday',
            'Monday',
            'Tuesday',
            'Wednesday',
            'Thursday',
            'Friday',
            'Saturday'
        ];
        expect(document.querySelector('[role="columnheader"]')?.getAttribute('aria-label')).toBe(
            names[first]
        );
    });
});

describe('paging', () => {
    it('orders the header start, centre, end: previous, the title, next', () => {
        setup();
        const order = () =>
            Array.from(one('.duc-calendar__header').children).map(child => child.className);
        const expected = ['duc-calendar__previous', 'duc-calendar__period', 'duc-calendar__next'];
        expect(order().map(name => expected.find(part => name.includes(part)))).toEqual(expected);
        host.view.set('months');
        render();
        expect(order().map(name => expected.find(part => name.includes(part)))).toEqual(expected);
    });

    it('turns a month either way, and says where it went', () => {
        setup();
        const [previous, next] = navButtons();
        expect(previous?.getAttribute('aria-label')).toBe('Previous month');
        expect(next?.getAttribute('aria-label')).toBe('Next month');
        click(next as HTMLElement);
        expect(periodText()).toBe('August 2025');
        click(previous as HTMLElement);
        click(previous as HTMLElement);
        expect(periodText()).toBe('June 2025');
        expect(one('.duc-calendar__period [aria-live]').getAttribute('aria-live')).toBe('polite');
    });

    it('pages a year in the months grid, and a page of years in the years grid', () => {
        setup();
        host.view.set('months');
        render();
        expect(navButtons().map(button => button.getAttribute('aria-label'))).toEqual([
            'Previous year',
            'Next year'
        ]);
        click(navButtons()[1] as HTMLElement);
        expect(periodText()).toBe('2026');
        host.view.set('years');
        render();
        expect(navButtons().map(button => button.getAttribute('aria-label'))).toEqual([
            'Previous years',
            'Next years'
        ]);
        expect(periodText()).toBe('2016 – 2039');
        click(navButtons()[1] as HTMLElement);
        expect(periodText()).toBe('2040 – 2063');
        expect(yearText(years()[0])).toBe('2040');
        click(navButtons()[0] as HTMLElement);
        click(navButtons()[0] as HTMLElement);
        expect(periodText()).toBe('1992 – 2015');
    });

    it('goTo() shows a date’s page, within the limits; activeDate says where it is', () => {
        setup([], host => host.max.set(date(11, 31)));
        expect(instance().activeDate()).toEqual(date(6, 10));
        instance().goTo(date(9, 3));
        render();
        expect(periodText()).toBe('October 2025');
        expect(labelOf(active()[0])).toBe('3');
        instance().goTo(date(2, 1, 2026));
        render();
        expect(instance().activeDate()).toEqual(date(11, 31));
    });

    it('stops at the limits: no page with no day in them', () => {
        setup([], host => {
            host.min.set(date(6, 5));
            host.max.set(date(7, 20));
        });
        const [previous, next] = navButtons();
        expect(previous?.disabled).toBe(true);
        expect(next?.disabled).toBe(false);
        click(next as HTMLElement);
        expect(navButtons()[1]?.disabled).toBe(true);
    });

    it('slides a new month in from the side it was turned to', () => {
        setup();
        const months = () => one('.duc-calendar__months');
        const before = months();
        const day = cells()[10];
        expect(before.classList.length).toBe(1);
        click(navButtons()[1] as HTMLElement);
        expect(months().classList).toContain('duc-calendar__months--slide-next');
        click(navButtons()[0] as HTMLElement);
        click(navButtons()[0] as HTMLElement);
        expect(months().classList).toContain('duc-calendar__months--slide-previous');
        // Every turn swaps the keyframes, so turning the same way twice slides twice.
        const again = () => months().classList.contains('duc-calendar__months--slide-again');
        const first = again();
        click(navButtons()[0] as HTMLElement);
        expect(again()).toBe(!first);
        click(navButtons()[0] as HTMLElement);
        expect(again()).toBe(first);
        // Paging reuses the same cells.
        expect(months()).toBe(before);
        expect(cells()[10]).toBe(day);
    });
});

describe('picking a date', () => {
    it('a click picks: the value, the event, the cell marked selected', () => {
        setup();
        click(day(15));
        expect(host.value()).toEqual(date(6, 15));
        expect(host.changes).toEqual([date(6, 15)]);
        expect(has(day(15), 'selected')).toBe(true);
        expect(day(15).parentElement?.getAttribute('aria-selected')).toBe('true');
        expect(active()).toEqual([day(15)]);
    });

    it('a value written shows, and moves the page to it', () => {
        setup();
        host.value.set(date(11, 25));
        render();
        expect(periodText()).toBe('December 2025');
        expect(has(day(25), 'selected')).toBe(true);
        // A binding's write isn't a user's pick.
        expect(host.changes).toEqual([]);
    });

    it('greys out what is outside the limits or filtered, but the keys still reach it', () => {
        setup([], host => {
            host.min.set(date(6, 5));
            host.filter.set(date => plainDayOfWeek(date) !== 0 && plainDayOfWeek(date) !== 6);
        });
        expect(day(4).getAttribute('aria-disabled')).toBe('true');
        expect(day(12).getAttribute('aria-disabled')).toBe('true'); // a Saturday
        expect(has(day(12), 'disabled')).toBe(true);
        expect(day(14).hasAttribute('aria-disabled')).toBe(false);
        click(day(12));
        expect(host.value()).toBeNull();
        // Not `disabled`, since a disabled day can hold the tab stop.
        expect(day(12).hasAttribute('disabled')).toBe(false);
        key('ArrowRight');
        key('ArrowRight');
        expect(active()).toEqual([day(12)]);
        key('Enter');
        expect(host.value()).toBeNull();
    });

    it('a press on a day that cannot be picked takes no focus', () => {
        setup([], host => host.min.set(date(6, 5)));
        const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
        day(4).dispatchEvent(down);
        expect(down.defaultPrevented).toBe(true);
        const enabled = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
        day(6).dispatchEvent(enabled);
        expect(enabled.defaultPrevented).toBe(false);
    });

    it('disabled: nothing is picked or paged', () => {
        setup([], host => host.disabled.set(true));
        expect(calendar().classList).toContain('duc-calendar--disabled');
        click(day(15));
        expect(host.value()).toBeNull();
        expect((period() as HTMLButtonElement).disabled).toBe(true);
        expect(navButtons().every(button => button.disabled)).toBe(true);
        expect(key('ArrowRight').defaultPrevented).toBe(false);
    });
});

describe('the keyboard', () => {
    it('moves a day, a week, to the week’s ends, and a month or a year, taking focus', () => {
        setup();
        key('ArrowRight');
        expect(document.activeElement).toBe(day(11));
        key('ArrowDown');
        expect(active()).toEqual([day(18)]);
        key('ArrowLeft');
        key('ArrowUp');
        expect(active()).toEqual([day(10)]);
        // The week runs Sunday 6 to Saturday 12.
        key('End');
        expect(active()).toEqual([day(12)]);
        key('Home');
        expect(active()).toEqual([day(6)]);
        key('PageDown');
        expect(periodText()).toBe('August 2025');
        key('PageUp', { shiftKey: true });
        expect(periodText()).toBe('August 2024');
        expect(document.activeElement).toBe(day(6));
    });

    it('Home and End follow the week’s start', () => {
        setup([], host => host.firstDay.set(1));
        key('Home');
        expect(active()).toEqual([day(7)]);
        key('End');
        expect(active()).toEqual([day(13)]);
    });

    it('leaves focus where it went before the render: a picker that closed on the key', () => {
        setup();
        day(10).focus();
        const elsewhere = document.body.appendChild(document.createElement('button'));
        const event = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true });
        day(10).dispatchEvent(event);
        elsewhere.focus();
        render();
        expect(active()).toEqual([day(11)]);
        expect(document.activeElement).toBe(elsewhere);
    });

    it('takes focus to the new page’s cell when the old one went with its page', () => {
        setup();
        day(10).focus();
        key('PageDown');
        expect(periodText()).toBe('August 2025');
        expect(document.activeElement).toBe(day(10));
    });

    it('a month’s last day goes to the next month’s last when it is shorter', () => {
        setup([], host => host.startAt.set(date(0, 31)));
        key('PageDown');
        expect(periodText()).toBe('February 2025');
        expect(active()).toEqual([day(28)]);
    });

    it('picks with Enter or Space, and leaves modified keys alone', () => {
        setup();
        key('ArrowRight');
        const enter = key('Enter');
        expect(enter.defaultPrevented).toBe(true);
        expect(host.value()).toEqual(date(6, 11));
        key('ArrowRight');
        key(' ');
        expect(host.value()).toEqual(date(6, 12));
        expect(key('ArrowRight', { altKey: true }).defaultPrevented).toBe(false);
    });

    it('a held Enter or Space picks once', () => {
        setup([], each => each.mode.set('multiple'));
        for (const name of ['Enter', ' ']) {
            key(name);
            const picked = host.value();
            expect(key(name, { repeat: true }).defaultPrevented, name).toBe(true);
            expect(host.value(), name).toEqual(picked);
        }
    });

    it('the keys are the cells’: on the header’s buttons they do their own work', () => {
        setup();
        const event = key('Enter', {}, navButtons()[1]);
        expect(host.value()).toBeNull();
        expect(event.defaultPrevented).toBe(false);
        expect(grid().getAttribute('tabindex')).toBeNull();
    });

    it('right to left, mirrors the arrows across', () => {
        setup([provideDocumentDirection('rtl')]);
        key('ArrowRight');
        expect(active()).toEqual([day(9)]);
    });

    it('moving within a month makes no cells again: their labels are not formatted anew', () => {
        setup();
        const format = vi.spyOn(TestBed.inject(DateLocale), 'format');
        key('ArrowRight');
        key('ArrowDown');
        expect(format).not.toHaveBeenCalled();
        key('PageDown');
        expect(format.mock.calls.length).toBeGreaterThanOrEqual(42);
    });
});

describe('a range', () => {
    const range = () => host.value() as DateRange;

    it('a start, then an end: the band between, its ends said', () => {
        setup([], host => host.mode.set('range'));
        click(day(14));
        expect(range()).toEqual({ start: date(6, 14), end: null });
        click(day(18));
        expect(range()).toEqual({ start: date(6, 14), end: date(6, 18) });
        expect(host.changes).toHaveLength(2);
        expect(has(day(16), 'in-range')).toBe(true);
        expect(has(day(14), 'selected') && has(day(18), 'selected')).toBe(true);
        expect(day(14).getAttribute('aria-label')).toBe('Monday, July 14, 2025, start of range');
        expect(day(18).getAttribute('aria-label')).toBe('Friday, July 18, 2025, end of range');
        // The band is drawn by column classes, not `:has()`.
        const column = (dayOfMonth: number) => day(dayOfMonth).parentElement as HTMLElement;
        expect(column(14).classList).toContain('duc-calendar__column--range-start');
        expect(column(16).classList).toContain('duc-calendar__column--in-range');
        expect(column(18).classList).toContain('duc-calendar__column--range-end');
        expect(column(20).classList.length).toBe(1);
        // A week's band takes rounded ends at the week's edges.
        click(day(3));
        expect(range()).toEqual({ start: date(6, 3), end: null });
        click(day(16));
        expect(column(5).classList).toContain('duc-calendar__column--band-end'); // Saturday
        expect(column(6).classList).toContain('duc-calendar__column--band-start'); // Sunday
        expect(column(9).classList).not.toContain('duc-calendar__column--band-start');
        expect(column(9).classList).not.toContain('duc-calendar__column--band-end');
    });

    it('a day before the start starts again, by pointer or by key', () => {
        setup([], host => host.mode.set('range'));
        click(day(14));
        expect(day(9).getAttribute('aria-disabled')).toBeNull();
        click(day(9));
        expect(range()).toEqual({ start: date(6, 9), end: null });
        key('ArrowLeft');
        key('ArrowUp');
        expect(labelOf(active()[0])).toBe('1');
        key('Enter');
        expect(range()).toEqual({ start: date(6, 1), end: null });
        // On or after it ends the range: never an end before its start.
        key('Enter');
        expect(range()).toEqual({ start: date(6, 1), end: date(6, 1) });
    });

    it('a start waiting for its end leaves the earlier pages, months and years free', () => {
        setup([], host => {
            host.mode.set('range');
            host.monthCount.set(1);
        });
        click(day(14));
        expect(navButtons()[0]?.disabled).toBe(false);
        click(period());
        expect(row('June').getAttribute('aria-disabled')).toBeNull();
        click(period());
        expect(year('2024').getAttribute('aria-disabled')).toBeNull();
        click(year('2024'));
        click(row('March'));
        click(day(5));
        expect(range()).toEqual({ start: '2024-03-05', end: null });
    });

    it('previews the span to the day pointed at, forward only', () => {
        setup([], host => host.mode.set('range'));
        click(day(14));
        hover(day(17));
        const column = (dayOfMonth: number) => day(dayOfMonth).parentElement as HTMLElement;
        expect(column(14).classList).toContain('duc-calendar__column--preview-start');
        expect(column(15).classList).toContain('duc-calendar__column--in-preview');
        expect(column(17).classList).toContain('duc-calendar__column--preview-end');
        // The hovered preview end takes the rounded end, as one tint with no state layer.
        expect(column(17).classList).toContain('duc-calendar__column--band-end');
        expect(has(day(17), 'preview-end')).toBe(true);
        hover(day(10));
        expect(document.querySelector('.duc-calendar__column--in-preview')).toBeNull();
        grid().dispatchEvent(new MouseEvent('mouseleave'));
        render();
        expect(document.querySelector('.duc-calendar__column--preview-end')).toBeNull();
    });

    it('the keys preview as the pointer does', () => {
        setup([], host => host.mode.set('range'));
        click(day(14));
        key('ArrowRight');
        key('ArrowRight');
        expect((day(16).parentElement as HTMLElement).classList).toContain(
            'duc-calendar__column--preview-end'
        );
    });

    it('an end on another page keeps that page', () => {
        setup([], host => {
            host.mode.set('range');
            host.monthCount.set(1);
        });
        click(day(28));
        key('PageDown');
        click(day(3));
        expect(range()).toEqual({ start: date(6, 28), end: date(7, 3) });
        expect(periodText()).toBe('August 2025');
    });

    it('Escape lets go of a start waiting for its end, and goes no further only then', () => {
        setup([], host => host.mode.set('range'));
        click(day(14));
        const outer = vi.fn();
        document.body.addEventListener('keydown', outer);
        const escape = key('Escape');
        expect(escape.defaultPrevented).toBe(true);
        expect(outer).not.toHaveBeenCalled();
        expect(range()).toEqual({ start: null, end: null });
        expect(key('Escape').defaultPrevented).toBe(false);
        expect(outer).toHaveBeenCalledTimes(1);
        document.body.removeEventListener('keydown', outer);
    });

    it('takes its mode from the config, and shows two months for it', () => {
        setup([provideCalendarConfig({ selectionMode: 'range' })]);
        expect(document.querySelectorAll('[role="grid"]')).toHaveLength(2);
        click(day(14));
        expect(host.value()).toEqual({ start: date(6, 14), end: null });
    });
});

describe('several days', () => {
    it('a pick adds a day, a second takes it away: the days in order', () => {
        setup([], host => host.mode.set('multiple'));
        click(day(18));
        click(day(4));
        click(day(25));
        expect(host.value()).toEqual([date(6, 4), date(6, 18), date(6, 25)]);
        expect([4, 18, 25].every(each => has(day(each), 'selected'))).toBe(true);
        click(day(18));
        expect(host.value()).toEqual([date(6, 4), date(6, 25)]);
        expect(has(day(18), 'selected')).toBe(false);
        expect(host.changes).toHaveLength(4);
    });

    it('marks the months that hold a day picked', () => {
        setup([], host => {
            host.mode.set('multiple');
            host.value.set([date(1, 3), date(8, 9)]);
            host.view.set('months');
        });
        expect(row('February').parentElement?.getAttribute('aria-selected')).toBe('true');
        expect(row('September').parentElement?.getAttribute('aria-selected')).toBe('true');
        expect(row('March').parentElement?.getAttribute('aria-selected')).toBe('false');
    });
});

describe('several months', () => {
    const grids = () => Array.from(document.querySelectorAll<HTMLElement>('[role="grid"]'));
    const titles = () =>
        Array.from(document.querySelectorAll('.duc-calendar__month-label')).map(title =>
            title.textContent?.trim()
        );
    const dayIn = (month: number, dayOfMonth: number) => {
        const found = Array.from(
            grids()[month]?.querySelectorAll<HTMLElement>('.duc-calendar__cell') ?? []
        ).find(each => labelOf(each) === String(dayOfMonth));
        if (!found) throw Error(`No day ${dayOfMonth} in month ${month}`);
        return found;
    };

    it('side by side, each a grid named by its own title, the title their span', () => {
        setup([], host => host.monthCount.set(2));
        expect(grids()).toHaveLength(2);
        expect(titles()).toEqual(['July 2025', 'August 2025']);
        expect(
            grids().map(each => one(`#${each.getAttribute('aria-labelledby')}`).textContent?.trim())
        ).toEqual(['July 2025', 'August 2025']);
        expect(periodText()).toBe('July 2025 – August 2025');
        expect(one('durusu-calendar [aria-live]').classList).toContain('duc-calendar__announcer');
        expect(calendar().classList).toContain('duc-calendar--several-months');
        expect(calendar().style.getPropertyValue('--_duc-calendar-months')).toBe('2');
    });

    it('has no header over the months: previous before the first title, next after the last', () => {
        setup([], host => host.monthCount.set(3));
        const headers = Array.from(document.querySelectorAll<HTMLElement>('.duc-calendar__header'));
        expect(headers).toHaveLength(3);
        expect(headers.every(header => header.closest('.duc-calendar__month'))).toBe(true);
        const buttons = (header: HTMLElement | undefined) =>
            Array.from(header?.querySelectorAll('button') ?? []).map(button => button.className);
        expect(buttons(headers[0]).map(name => name.split(' ')[0])).toEqual([
            'duc-calendar__previous',
            'duc-calendar__period'
        ]);
        expect(buttons(headers[1]).map(name => name.split(' ')[0])).toEqual([
            'duc-calendar__period'
        ]);
        expect(buttons(headers[2]).map(name => name.split(' ')[0])).toEqual([
            'duc-calendar__period',
            'duc-calendar__next'
        ]);
        click(navButtons()[1] as HTMLElement);
        expect(titles()).toEqual(['August 2025', 'September 2025', 'October 2025']);
        expect(periodText()).toBe('August 2025 – October 2025');
    });

    it('a month’s title opens the months grid, and the month picked takes its place', () => {
        setup([], host => host.monthCount.set(2));
        const title = document.querySelectorAll<HTMLElement>('.duc-calendar__period')[1];
        expect(title?.getAttribute('aria-label')).toBe('August 2025, choose a month');
        click(title as HTMLElement);
        expect(host.view()).toBe('months');
        // One header over the list, as with one month.
        expect(document.querySelectorAll('.duc-calendar__header')).toHaveLength(1);
        expect(row('August').getAttribute('tabindex')).toBe('0');
        click(row('November'));
        expect(host.view()).toBe('days');
        // The month before it stays where it was.
        expect(titles()).toEqual(['July 2025', 'November 2025']);
    });

    const title = (index: number) =>
        document.querySelectorAll<HTMLElement>('.duc-calendar__period')[index] as HTMLElement;
    const activeChoice = () =>
        years().find(each => each.getAttribute('tabindex') === '0') as HTMLElement;

    it('a later month’s title cannot take a month or a year before the earlier month', () => {
        setup([], host => host.monthCount.set(2));
        // The first month's title goes anywhere, and the next month follows it.
        click(title(0));
        click(period());
        click(year('2024'));
        click(row('January'));
        expect(titles()).toEqual(['January 2024', 'February 2024']);
        // The second's: nothing up to January 2024.
        click(title(1));
        expect(row('January').getAttribute('aria-disabled')).toBe('true');
        expect(row('February').getAttribute('aria-disabled')).toBeNull();
        click(row('January'));
        expect(host.view()).toBe('months');
        expect(navButtons()[0]?.disabled).toBe(true);
        // The keys stop at the first month it can take.
        key('ArrowLeft', {}, activeChoice());
        key('ArrowUp', {}, activeChoice());
        key('PageUp', {}, activeChoice());
        expect(yearText(activeChoice())).toBe('February');
        click(period());
        expect(year('2023').getAttribute('aria-disabled')).toBe('true');
        expect(year('2024').getAttribute('aria-disabled')).toBeNull();
        click(year('2023'));
        expect(host.view()).toBe('years');
        key('ArrowLeft', {}, activeChoice());
        expect(yearText(activeChoice())).toBe('2024');
        click(year('2026'));
        click(row('March'));
        expect(titles()).toEqual(['January 2024', 'March 2026']);
        expect(periodText()).toBe('January 2024 – March 2026');
    });

    it('months set apart page together, take a range across them, and close up for the keys', () => {
        setup([], host => {
            host.monthCount.set(2);
            host.mode.set('range');
        });
        click(title(1));
        click(row('November'));
        expect(titles()).toEqual(['July 2025', 'November 2025']);
        click(navButtons()[1] as HTMLElement);
        expect(titles()).toEqual(['August 2025', 'December 2025']);
        click(navButtons()[0] as HTMLElement);
        expect(titles()).toEqual(['July 2025', 'November 2025']);
        // A day in each month: the months stay.
        click(day(14));
        const november = document.querySelectorAll<HTMLElement>('.duc-calendar__month')[1];
        const fifth = Array.from(
            november?.querySelectorAll<HTMLElement>('.duc-calendar__cell') ?? []
        ).find(
            cell => labelOf(cell) === '5' && !cell.classList.contains('duc-calendar__cell--outside')
        );
        click(fifth as HTMLElement);
        expect(host.value()).toEqual({ start: date(6, 14), end: date(10, 5) });
        expect(titles()).toEqual(['July 2025', 'November 2025']);
        // A key into a month between them shows it: the months run on again.
        key('PageDown');
        expect(titles()).toEqual(['November 2025', 'December 2025']);
    });

    it('the first month’s title brings the months after it along', () => {
        setup([], host => host.monthCount.set(3));
        click(title(2));
        click(row('December'));
        expect(titles()).toEqual(['July 2025', 'August 2025', 'December 2025']);
        // The middle one: the month before it stays, the one after follows.
        click(title(1));
        expect(row('July').getAttribute('aria-disabled')).toBe('true');
        click(row('October'));
        expect(titles()).toEqual(['July 2025', 'October 2025', 'November 2025']);
        click(title(0));
        click(row('August'));
        expect(titles()).toEqual(['August 2025', 'September 2025', 'October 2025']);
    });

    it('leaves another month’s days blank, so no day shows twice', () => {
        setup([], host => host.monthCount.set(2));
        const july = grids()[0] as HTMLElement;
        expect(july.querySelectorAll('.duc-calendar__cell--outside')).toHaveLength(0);
        expect(july.querySelectorAll('.duc-calendar__cell')).toHaveLength(31);
        expect(active()).toHaveLength(1);
    });

    it('pages a month at a time, and follows the keys into the next month and back', () => {
        setup([], host => host.monthCount.set(2));
        click(navButtons()[1] as HTMLElement);
        expect(titles()).toEqual(['August 2025', 'September 2025']);
        for (let week = 0; week < 4; week++) key('ArrowDown');
        expect(titles()).toEqual(['August 2025', 'September 2025']);
        key('PageDown');
        expect(titles()).toEqual(['September 2025', 'October 2025']);
        expect(document.activeElement).toBe(active()[0]);
        key('PageUp');
        key('PageUp');
        expect(titles()).toEqual(['August 2025', 'September 2025']);
    });

    it('draws a range across the months’ edge', () => {
        setup([], host => {
            host.mode.set('range');
            host.monthCount.set(2);
        });
        click(dayIn(0, 29));
        click(dayIn(1, 3));
        expect(host.value()).toEqual({ start: date(6, 29), end: date(7, 3) });
        expect(has(dayIn(0, 31), 'in-range')).toBe(true);
        expect(has(dayIn(1, 1), 'in-range')).toBe(true);
        expect(titles()).toEqual(['July 2025', 'August 2025']);
    });

    it('takes the count from the config; one months grid shows in place of them all', () => {
        setup([provideCalendarConfig({ months: 3 })]);
        expect(grids()).toHaveLength(3);
        host.view.set('months');
        render();
        expect(document.querySelectorAll('.duc-calendar__grid')).toHaveLength(0);
        expect(document.querySelectorAll('.duc-calendar__choices')).toHaveLength(1);
    });
});

describe('the first and last years', () => {
    it.each([
        ['0000-01-01', 'previous', 'ArrowLeft'],
        ['9999-12-31', 'next', 'ArrowRight']
    ])('%s: no page past it, and the arrows stop', (edge, button, arrow) => {
        setup([], each => each.value.set(edge));
        expect(one(`.duc-calendar__${button}`).hasAttribute('disabled')).toBe(true);
        // The days outside the years there are stay blank, in a grid as tall as any other.
        expect(document.querySelectorAll('.duc-calendar__column')).toHaveLength(42);
        expect(cells().length).toBeLessThan(42);
        key(arrow);
        expect(instance().activeDate()).toBe(edge);
        expect(active()).toHaveLength(1);
    });
});

describe('the months and years grids', () => {
    it('the title goes from the days to the months, the years, and back', () => {
        setup();
        expect(period().getAttribute('aria-label')).toBe('July 2025, choose a month');
        click(period());
        expect(host.view()).toBe('months');
        expect(periodText()).toBe('2025');
        expect(document.querySelector('[role="listbox"]')).toBeNull();
        expect(one('.duc-calendar__choices').getAttribute('role')).toBe('grid');
        expect(one('.duc-calendar__choices').getAttribute('aria-label')).toBe('Months of 2025');
        // Four rows of three.
        expect(rows().map(rowText)).toHaveLength(12);
        expect(document.querySelectorAll('.duc-calendar__choices-row')).toHaveLength(4);
        expect(row('July').getAttribute('aria-current')).toBe('date');
        expect(period().getAttribute('aria-label')).toBe('2025, choose a year');
        click(period());
        expect(host.view()).toBe('years');
        expect(one('.duc-calendar__choices').getAttribute('aria-label')).toBe('Years');
        expect(periodText()).toBe('2016 – 2039');
        expect(period().getAttribute('aria-label')).toBe('Back to the days');
        click(period());
        expect(host.view()).toBe('days');
    });

    it('a year, then a month, back to the days, keeping the day', () => {
        setup([], host => host.view.set('years'));
        // A page of 24 years, six rows of four, on fixed years.
        expect(years()).toHaveLength(24);
        expect(document.querySelectorAll('.duc-calendar__choices-row')).toHaveLength(6);
        expect(yearText(years()[0])).toBe('2016');
        expect(yearText(years().slice(-1)[0])).toBe('2039');
        expect(year('2025').getAttribute('tabindex')).toBe('0');
        expect(year('2025').getAttribute('aria-current')).toBe('date');
        expect(years().filter(each => each.getAttribute('tabindex') === '0')).toHaveLength(1);

        click(year('2027'));
        expect(host.view()).toBe('months');
        expect(host.years).toEqual([date(0, 1, 2027)]);
        expect(periodText()).toBe('2027');

        click(row('March'));
        expect(host.view()).toBe('days');
        expect(host.months).toEqual([date(2, 1, 2027)]);
        expect(periodText()).toBe('March 2027');
        expect(active()).toEqual([day(10)]);
    });

    it('years outside the limits cannot be picked, and no page is past them', () => {
        setup([], host => {
            host.min.set(date(3, 15, 2020));
            host.max.set(date(9, 1, 2030));
            host.view.set('years');
        });
        const enabled = years().filter(each => each.getAttribute('aria-disabled') !== 'true');
        expect(enabled.map(yearText)).toEqual(
            Array.from({ length: 11 }, (_, index) => String(2020 + index))
        );
        expect(navButtons().map(button => button.disabled)).toEqual([true, true]);
        click(year('2031'));
        expect(host.view()).toBe('years');
    });

    it('the arrows move a year or a row of years, Home and End to the row’s ends, Page a page', () => {
        setup([], host => host.view.set('years'));
        const press = (name: string) =>
            key(name, {}, year(String(instance().activeDate().slice(0, 4))));
        const activeYear = () =>
            yearText(years().find(each => each.getAttribute('tabindex') === '0'));
        press('ArrowRight');
        expect(activeYear()).toBe('2026');
        expect(document.activeElement).toBe(year('2026'));
        press('ArrowDown');
        expect(activeYear()).toBe('2030');
        press('ArrowLeft');
        expect(activeYear()).toBe('2029');
        press('Home');
        expect(activeYear()).toBe('2028');
        press('End');
        expect(activeYear()).toBe('2031');
        press('ArrowUp');
        expect(activeYear()).toBe('2027');
        press('PageDown');
        expect(activeYear()).toBe('2051');
        expect(periodText()).toBe('2040 – 2063');
        press('PageUp');
        expect(activeYear()).toBe('2027');
        // The year stays on the day of the month it was on.
        expect(instance().activeDate()).toBe(date(6, 10, 2027));
    });

    it('a month outside the limits cannot be picked; the filter is the days’ alone', () => {
        setup([], host => {
            host.min.set(date(3, 15));
            host.max.set(date(9, 1));
            host.filter.set(() => false);
            host.view.set('months');
        });
        expect(row('March').getAttribute('aria-disabled')).toBe('true');
        expect(row('April').getAttribute('aria-disabled')).not.toBe('true');
        expect(row('October').getAttribute('aria-disabled')).not.toBe('true');
        expect(row('November').getAttribute('aria-disabled')).toBe('true');
        click(row('November'));
        expect(host.view()).toBe('months');
    });

    it('the arrows move a month or a row of months, Home and End to the row’s ends, Page a year', () => {
        setup([], host => host.view.set('months'));
        const activeMonth = () => rows().filter(each => each.getAttribute('tabindex') === '0');
        const press = (name: string) => key(name, {}, activeMonth()[0]);
        expect(activeMonth()).toEqual([row('July')]);
        press('ArrowRight');
        expect(activeMonth()).toEqual([row('August')]);
        expect(document.activeElement).toBe(row('August'));
        press('ArrowDown');
        expect(activeMonth()).toEqual([row('November')]);
        press('Home');
        expect(activeMonth()).toEqual([row('October')]);
        press('End');
        expect(activeMonth()).toEqual([row('December')]);
        press('ArrowUp');
        expect(activeMonth()).toEqual([row('September')]);
        press('ArrowLeft');
        expect(activeMonth()).toEqual([row('August')]);
        // Page Down turns the year, on the same month.
        press('PageDown');
        expect(periodText()).toBe('2026');
        expect(activeMonth()).toEqual([row('August')]);
        press('PageUp');
        // Past the year's end, the arrows go on into the next.
        press('ArrowDown');
        press('ArrowDown');
        expect(periodText()).toBe('2026');
        expect(activeMonth()).toEqual([row('February')]);
        click(row('February'));
        expect(host.view()).toBe('days');
        expect(periodText()).toBe('February 2026');
        expect(document.activeElement).toBe(day(10));
    });

    it('marks the picked date’s month and year', () => {
        setup([], host => {
            host.value.set(date(4, 2, 2026));
            host.view.set('months');
        });
        expect(row('May').parentElement?.getAttribute('aria-selected')).toBe('true');
        expect(row('May').classList).toContain('duc-calendar__choice--selected');
        host.view.set('years');
        render();
        expect(year('2026').parentElement?.getAttribute('aria-selected')).toBe('true');
        expect(year('2026').classList).toContain('duc-calendar__choice--selected');
        expect(year('2027').parentElement?.getAttribute('aria-selected')).toBe('false');
    });
});

describe('marks of your own', () => {
    it('events: a dot, and said after the day’s name', () => {
        setup([], host => host.events.set([date(6, 21), date(7, 2)]));
        expect(has(day(21), 'has-event')).toBe(true);
        expect(day(21).getAttribute('aria-label')).toBe('Monday, July 21, 2025, has events');
        expect(has(cells()[41] as HTMLElement, 'has-event')).toBe(false);
    });

    it('dateDescription: said after the day’s name and its other notes', () => {
        setup([], host => {
            host.events.set([date(6, 21)]);
            host.description.set(day => (day.endsWith('-21') ? 'Rent, $900' : null));
        });
        expect(day(21).getAttribute('aria-label')).toBe(
            'Monday, July 21, 2025, has events, Rent, $900'
        );
        expect(day(22).getAttribute('aria-label')).toBe('Tuesday, July 22, 2025');
    });

    it('colours today’s weekday through a class, in the month that holds today', () => {
        setup([], host => host.monthCount.set(2));
        const marked = Array.from(document.querySelectorAll('.duc-calendar__weekday--today'));
        expect(marked).toHaveLength(1);
        expect(marked[0]?.getAttribute('aria-label')).toBe('Thursday');
        expect(marked[0]?.closest('.duc-calendar__month')).toBe(
            document.querySelector('.duc-calendar__month')
        );
    });

    it('dateClass: classes on the days', () => {
        setup([], host =>
            host.dateClass.set(date => (date.endsWith('-04') ? 'holiday booked' : null))
        );
        expect(day(4).classList).toContain('holiday');
        expect(day(4).classList).toContain('booked');
        expect(day(5).classList).not.toContain('holiday');
    });

    it('its words from the labels provider', () => {
        setup([
            provideCalendarLabels({
                previousMonth: 'Mois précédent',
                chooseMonth: period => `${period}, choisir le mois`
            })
        ]);
        expect(navButtons()[0]?.getAttribute('aria-label')).toBe('Mois précédent');
        expect(period().getAttribute('aria-label')).toBe('July 2025, choisir le mois');
    });
});

describe('a day template', () => {
    @Component({
        imports: [Calendar, CalendarDay],
        changeDetection: ChangeDetectionStrategy.OnPush,
        template: `
            <durusu-calendar selectionMode="range" months="1" [(value)]="value">
                <ng-template
                    calendarDay
                    let-day
                    let-label="label"
                    let-selected="selected"
                    let-inRange="inRange"
                    let-today="today"
                    let-outside="outside"
                >
                    <span class="number">{{ label }}</span>
                    <span
                        class="price"
                        [attr.data-day]="day"
                        [attr.data-state]="
                            (selected ? 'selected ' : '') +
                            (inRange ? 'in-range ' : '') +
                            (today ? 'today ' : '') +
                            (outside ? 'outside' : '')
                        "
                        >{{ prices() }}</span
                    >
                </ng-template>
            </durusu-calendar>
        `
    })
    class PricesHost {
        readonly value = signal<CalendarValue>({ start: date(6, 8), end: date(6, 10) });
        readonly prices = signal('$100');
    }

    function setupPrices(): PricesHost {
        TestBed.resetTestingModule();
        fixToday();
        TestBed.configureTestingModule({
            imports: [PricesHost],
            providers: [provideMotionConfig({ animationsDisabled: true })]
        });
        const created = TestBed.createComponent(PricesHost);
        fixture = created as unknown as ComponentFixture<Host>;
        document.body.appendChild(created.nativeElement as HTMLElement);
        render();
        return created.componentInstance;
    }

    const price = (plain: PlainDate) => one(`.price[data-day="${plain}"]`);

    it('draws every day in place of its number, with the day and its state', () => {
        setupPrices();
        expect(calendar().classList).toContain('duc-calendar--custom-days');
        expect(document.querySelectorAll('.duc-calendar__cell-label')).toHaveLength(0);
        expect(document.querySelectorAll('.duc-calendar__cell .price')).toHaveLength(42);
        expect(price(date(6, 8)).closest('.duc-calendar__cell')?.textContent).toContain('8');
        expect(price(date(6, 8)).dataset['state']?.trim()).toBe('selected');
        expect(price(date(6, 9)).dataset['state']?.trim()).toBe('in-range');
        expect(price(date(6, 10)).dataset['state']?.trim()).toBe('selected today');
        expect(price(date(5, 30)).dataset['state']?.trim()).toBe('outside');
    });

    it('keeps its elements as the state and the page change', () => {
        const prices = setupPrices();
        const before = price(date(6, 9));
        prices.value.set({ start: date(6, 9), end: null });
        prices.prices.set('$120');
        render();
        expect(price(date(6, 9))).toBe(before);
        expect(before.dataset['state']?.trim()).toBe('selected');
        expect(before.textContent).toBe('$120');
        const first = document.querySelector('.price');
        click(navButtons()[1] as HTMLElement);
        expect(document.querySelector('.price')).toBe(first);
        expect(first?.getAttribute('data-day')).toBe(date(6, 27));
    });

    it('the day keeps its name, so the template’s content is not read twice', () => {
        setupPrices();
        const cell = price(date(6, 9)).closest('.duc-calendar__cell');
        expect(cell?.getAttribute('aria-label')).toBe('Wednesday, July 9, 2025');
    });
});

describe('in development', () => {
    it('warns of a value that is not the selection’s', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        setup([], host => {
            host.mode.set('range');
            host.value.set(date(6, 1));
        });
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('range'));
        warn.mockRestore();
    });
});

describe('CalendarModule', () => {
    it('brings the calendar, for an NgModule or a standalone imports', () => {
        @Component({ imports: [CalendarModule], template: `<durusu-calendar />` })
        class ModuleHost {}
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({ imports: [ModuleHost] });
        const created = TestBed.createComponent(ModuleHost);
        created.detectChanges();
        expect(
            (created.nativeElement as HTMLElement).querySelectorAll('.duc-calendar__cell')
        ).toHaveLength(42);
    });

    it('or the standalone component alone', () => {
        @Component({ imports: [Calendar], template: `<durusu-calendar />` })
        class StandaloneHost {}
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({ imports: [StandaloneHost] });
        const created = TestBed.createComponent(StandaloneHost);
        created.detectChanges();
        expect(
            (created.nativeElement as HTMLElement).querySelectorAll('.duc-calendar__cell')
        ).toHaveLength(42);
    });
});

const here = (path: string) => resolve(dirname(fileURLToPath(import.meta.url)), path);
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the calendar stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./calendar.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    // A slot that names no token has no fallback, so the property is dropped silently.
    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-calendar-[a-z0-9-]+\)/);
    });

    it('reads the system’s tokens by their names', () => {
        for (const reference of [
            'var(--duc-calendar-day-size, 2.25rem)',
            'var(--duc-calendar-column-width, 2.75rem)',
            'var(--duc-calendar-day-border-radius, var(--durusu-sys-radius-md))',
            'var(--duc-calendar-weekday-height, 32px)',
            'var(--duc-calendar-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-calendar-weekday-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-calendar-outside-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-calendar-selected-background-color, var(--durusu-sys-primary))',
            'var(--duc-calendar-selected-text-color, var(--durusu-sys-on-primary))',
            'var(--duc-calendar-today-border-color, var(--durusu-sys-primary))',
            'var(--duc-calendar-today-text-color, light-dark(color-mix(in oklab, var(--durusu-sys-primary), var(--durusu-sys-on-surface) 20%), var(--durusu-sys-primary)))',
            'var(--duc-calendar-range-text-color, light-dark(color-mix(in oklab, var(--durusu-sys-primary), var(--durusu-sys-on-surface) 20%), var(--durusu-sys-primary)))',
            'var(--durusu-sys-opacity-hover)',
            'var(--duc-calendar-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-calendar-title-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-title-medium-font-size)/var(--durusu-sys-title-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-calendar-weekday-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-label-medium-font-size)/var(--durusu-sys-label-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-calendar-overlay-duration, var(--durusu-sys-duration-80))',
            'var(--duc-calendar-slide-duration, var(--durusu-sys-duration-250))',
            'var(--duc-calendar-slide-easing, var(--durusu-sys-easing-move))'
        ]) {
            expect(css, reference).toContain(reference);
        }
        // Draft names the system doesn't have.
        expect(css).not.toMatch(
            /--durusu-sys-(text|text-muted|fill-primary|border|border-subtle|overlay-[a-z]+-opacity)\)/
        );
        expect(css).not.toContain(':has(');
        expect(css).toContain('.duc-calendar__column--in-range');
    });

    it('paints a state layer over the cell’s own fill', () => {
        expect(css).toContain('color-mix(in oklab');
        expect(css).toContain('var(--duc-calendar-overlay-color, currentColor)');
    });

    it('slides the days in, and keeps still under reduced motion', () => {
        expect(css).toContain('@keyframes duc-calendar-slide {');
        expect(css).toContain('@keyframes duc-calendar-slide-again {');
    });

    it('keeps the slide inside the calendar, so a scrolling parent gains no scrollbar', () => {
        expect(css).toMatch(/\.duc-calendar__months \{[^}]*overflow-x: clip/);
        expect(css).toMatch(
            /\.duc-calendar__months--slide-previous :is\(\.duc-calendar__grid, \.duc-calendar__month-label\) \{\s*animation: duc-calendar-slide /
        );
        expect(css).toContain('prefers-reduced-motion');
    });
});

describe('calendar overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;
    const themeOnly = (body: string) =>
        compileString(`@use 'calendar/calendar-theme' as calendar;\n${body}`, options).css;

    it('writes a known token into the scope it is in', () => {
        const css = themed(
            `.brand { @include durusu.calendar-overrides((day-border-radius: 8px)); }`
        );
        expect(css).toMatch(/\.brand \{\s*--duc-calendar-day-border-radius: 8px/);
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of [
            'cell-size',
            'cell-border-radius',
            'surface',
            'divider-color',
            'year-cell-border-radius'
        ]) {
            expect(
                () => themeOnly(`.t { @include calendar.overrides((${unknown}: 0)); }`),
                unknown
            ).toThrow(/is not one of the component's tokens/);
        }
    }, 30_000);
});
