// @vitest-environment jsdom

// Non-Gregorian locale calendars: the grid, lists and keys follow the calendar; the value stays a
// Gregorian plain date.

import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideMotionConfig } from '@durusu/base/motion';
import { seededRandom } from '@durusu/base/testing';
import { addPlainDays, DateLocale, PlainDate } from '@durusu/base/datetime';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Calendar } from './calendar';
import { CalendarValue, CalendarView } from './calendar-types';

vi.setConfig({ testTimeout: 60_000 });

@Component({
    imports: [Calendar],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<durusu-calendar
        [(value)]="value"
        [(view)]="view"
        [months]="monthCount()"
        [firstDayOfWeek]="6"
    />`
})
class CalendarHost {
    readonly value = signal<CalendarValue>('2026-11-07');
    readonly view = signal<CalendarView>('days');
    readonly monthCount = signal(1);
}

let fixture: ComponentFixture<unknown>;

function setup<Host>(
    component: new () => Host,
    localeCode: string
): { host: Host; locale: DateLocale } {
    TestBed.resetTestingModule();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 7, 9, 30));
    TestBed.configureTestingModule({
        imports: [component],
        providers: [provideMotionConfig({ animationsDisabled: true })]
    });
    const locale = TestBed.inject(DateLocale);
    locale.setLocale(localeCode);
    fixture = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    render();
    return { host: fixture.componentInstance as Host, locale };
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

function one<Target extends HTMLElement = HTMLElement>(selector: string): Target {
    const element = document.querySelector<Target>(selector);
    if (!element) throw Error(`No ${selector}`);
    return element;
}

const periodText = () => one('durusu-calendar [aria-live]').textContent?.trim();
const years = () => Array.from(document.querySelectorAll<HTMLElement>('.duc-calendar__choice'));
const cells = () => Array.from(document.querySelectorAll<HTMLElement>('.duc-calendar__cell'));
const ownCells = () =>
    cells().filter(cell => !cell.classList.contains('duc-calendar__cell--outside'));
const activeCell = () => cells().find(cell => cell.getAttribute('tabindex') === '0');
const labelOf = (cell: HTMLElement | undefined) =>
    cell?.querySelector('.duc-calendar__cell-label')?.textContent?.trim();
const rows = () =>
    Array.from(
        document.querySelectorAll<HTMLElement>(
            '.duc-calendar__choices--months .duc-calendar__choice'
        )
    );
const calendar = () =>
    (fixture.debugElement.children[0]?.componentInstance as Calendar | undefined) ?? null;

function key(name: string, init: KeyboardEventInit = {}): void {
    const target = activeCell() ?? one('[role="grid"]');
    target.dispatchEvent(
        new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init })
    );
    render();
}

describe('the Persian calendar', () => {
    it('shows the Persian month the day is in, its days numbered as the locale writes them', () => {
        const { locale } = setup(CalendarHost, 'fa-IR');
        // 7 November 2026 is 16 Aban 1405, and Aban runs from 23 October to 21 November.
        expect(periodText()).toBe(locale.format('2026-10-23', { month: 'long', year: 'numeric' }));
        expect(periodText()).toContain('۱۴۰۵');
        const own = ownCells();
        expect(own).toHaveLength(30);
        expect(own[0]?.getAttribute('aria-label')).toContain(labelOf(own[0]) ?? 'none');
        expect(labelOf(own[0])).toBe('۱');
        expect(labelOf(own[29])).toBe('۳۰');
        expect(labelOf(activeCell())).toBe('۱۶');
        // The week starts on Saturday, as asked, and 1 Aban was a Friday: the last column.
        expect(cells().indexOf(own[0] as HTMLElement)).toBe(6);
    });

    it('turns by Persian months and years with Page Down and Shift+Page Down', () => {
        setup(CalendarHost, 'fa-IR');
        key('PageDown');
        // 16 Azar 1405.
        expect(calendar()?.activeDate()).toBe('2026-12-07');
        key('PageDown', { shiftKey: true });
        // 16 Azar 1406.
        expect(calendar()?.activeDate()).toBe('2027-12-07');
        key('PageUp');
        key('PageUp', { shiftKey: true });
        expect(calendar()?.activeDate()).toBe('2026-11-07');
    });

    it('lists the Persian months, and the Persian years', () => {
        const { host, locale } = setup(CalendarHost, 'fa-IR');
        host.view.set('months');
        render();
        const names = rows().map(row => row.textContent?.trim());
        expect(names).toEqual(locale.monthNames('long'));
        expect(names[0]).toBe(locale.format('2026-03-21', { month: 'long' }));

        // Picking Esfand keeps the 16th.
        (rows()[11] as HTMLElement).click();
        render();
        expect(calendar()?.activeDate()).toBe(locale.fromCalendar(1405, 12, 16));

        host.view.set('years');
        render();
        expect(years()).toHaveLength(24);
        expect(years().map(year => year.textContent?.trim())).toContain(
            locale.format('2026-11-07', { year: 'numeric' })
        );
        const selected = years().find(
            year => year.parentElement?.getAttribute('aria-selected') === 'true'
        );
        expect(selected?.textContent?.trim()).toBe(
            locale.format('2026-11-07', { year: 'numeric' })
        );
    });
});

describe('a calendar with a leap month', () => {
    it('lists 13 Hebrew months in a leap year and 12 in another', () => {
        const { host, locale } = setup(CalendarHost, 'he-IL-u-ca-hebrew');
        host.value.set('2024-03-01');
        host.view.set('months');
        render();
        expect(rows()).toHaveLength(13);
        expect(rows()[0]?.textContent?.trim()).toBe(locale.format('2023-09-16', { month: 'long' }));
        // 5786, from September 2025, has no leap month.
        host.value.set('2025-11-07');
        render();
        expect(rows()).toHaveLength(12);
    });

    it('shows the Chinese leap month as a month of its own', () => {
        const { host, locale } = setup(CalendarHost, 'zh-CN-u-ca-chinese');
        // The second month of 2023 was followed by a leap second month.
        host.value.set('2023-03-25');
        render();
        expect(periodText()).toBe(locale.format('2023-03-22', { month: 'long', year: 'numeric' }));
        expect(ownCells()).toHaveLength(29);
    });
});

describe('the Hijri calendar', () => {
    it('shows months of 29 or 30 days, and pages through them', () => {
        const { locale } = setup(CalendarHost, 'ar-SA-u-ca-islamic-umalqura');
        for (let page = 0; page < 24; page++) {
            const active = calendar()?.activeDate() ?? '';
            const start = locale.startOfMonth(active);
            expect(ownCells().length, `${active}`).toBe(
                locale.dayOfMonth(locale.endOfMonth(start))
            );
            expect([29, 30]).toContain(ownCells().length);
            expect(periodText()).toBe(locale.format(start, { month: 'long', year: 'numeric' }));
            one<HTMLButtonElement>('.duc-calendar__next').click();
            render();
        }
    });
});

describe('the Buddhist calendar', () => {
    it('keeps the Gregorian months, with the years of the Buddhist era', () => {
        const { host } = setup(CalendarHost, 'th-TH');
        expect(periodText()).toContain('2569');
        expect(ownCells()).toHaveLength(30);
        host.view.set('years');
        render();
        expect(years().some(year => year.textContent?.trim().includes('2569'))).toBe(true);
    });
});

describe('the calendar against a model', () => {
    it.each(['fa-IR', 'ar-SA-u-ca-islamic-umalqura', 'he-IL-u-ca-hebrew', 'am-ET-u-ca-ethiopic'])(
        'keeps the active day in the month shown through 300 random keys, %s',
        code => {
            const { host, locale } = setup(CalendarHost, code);
            host.monthCount.set(2);
            render();
            const random = seededRandom(code.length * 7_919);
            const keys = [
                'ArrowLeft',
                'ArrowRight',
                'ArrowUp',
                'ArrowDown',
                'Home',
                'End',
                'PageUp',
                'PageDown'
            ];
            let expected: PlainDate = '2026-11-07';
            for (let step = 0; step < 300; step++) {
                const name = random.pick(keys);
                const shift = random.chance(0.3);
                const context = `${code} seed ${random.seed} step ${step} ${shift ? 'Shift+' : ''}${name} from ${expected}`;
                const before = expected;
                key(name, { shiftKey: shift });
                const active = calendar()?.activeDate() ?? '';
                // Month and year moves follow the calendar's own months and years.
                if (name === 'PageDown')
                    expected = shift ? locale.addYears(before, 1) : locale.addMonths(before, 1);
                else if (name === 'PageUp')
                    expected = shift ? locale.addYears(before, -1) : locale.addMonths(before, -1);
                else if (name === 'ArrowUp') expected = addPlainDays(before, -7);
                else if (name === 'ArrowDown') expected = addPlainDays(before, 7);
                else expected = active;
                expect(active, context).toBe(expected);
                // The active day is in one of the two months shown, and is the tab stop.
                const shown = ownCells().filter(cell => !cell.closest('[hidden]'));
                expect(activeCell(), context).toBeDefined();
                expect(shown.includes(activeCell() as HTMLElement), context).toBe(true);
                const first = locale.startOfMonth(active);
                const label = periodText() ?? '';
                const named = [first, locale.addMonths(first, -1)].some(month =>
                    label.includes(locale.format(month, { month: 'long' }))
                );
                expect(named, `${context}: ${label}`).toBe(true);
            }
        }
    );
});
