// @vitest-environment jsdom

import { ChangeDetectionStrategy, Component, Provider, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CalendarDateFilter } from '@durusu/ui/calendar';
import { provideMotionConfig } from '@durusu/base/motion';
import { provideDocumentDirection } from '@durusu/base/testing';
import { DateLocale, PlainDate, plainDayOfWeek } from '@durusu/base/datetime';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { MiniCalendar } from './mini-calendar';
import { provideMiniCalendarConfig, provideMiniCalendarLabels } from './mini-calendar-config';
import { MiniCalendarModule } from './mini-calendar-module';

afterEach(() => document.documentElement.removeAttribute('dir'));

/** Today, fixed at Wednesday 17 December 2025. Only `Date` is faked, so timers run. */
function fixToday(): void {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 11, 17, 9, 30));
}

@Component({
    imports: [MiniCalendar],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-mini-calendar
            [(value)]="value"
            [startAt]="startAt()"
            [min]="min()"
            [max]="max()"
            [dateFilter]="filter()"
            [firstDayOfWeek]="firstDay()"
            [disabled]="disabled()"
            (selectionChange)="changes.push($event.value)"
        />
    `
})
class Host {
    readonly value = signal<PlainDate | null>(null);
    readonly startAt = signal<PlainDate | Date | null>(null);
    readonly min = signal<PlainDate | Date | null>(null);
    readonly max = signal<PlainDate | Date | null>(null);
    readonly filter = signal<CalendarDateFilter | null>(null);
    readonly firstDay = signal<number | undefined>(0);
    readonly disabled = signal(false);
    readonly changes: PlainDate[] = [];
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

function one<Target extends HTMLElement = HTMLElement>(selector: string): Target {
    const element = document.querySelector<Target>(selector);
    if (!element) throw Error(`No ${selector}`);
    return element;
}

const instance = () => fixture.debugElement.children[0]?.componentInstance as MiniCalendar;
const cells = () => Array.from(document.querySelectorAll<HTMLElement>('.duc-mini-calendar__cell'));
const days = () =>
    cells().map(cell => cell.querySelector('.duc-mini-calendar__day')?.textContent?.trim());
const months = () =>
    cells().map(cell => cell.querySelector('.duc-mini-calendar__month')?.textContent?.trim());
const active = () => cells().filter(cell => cell.getAttribute('tabindex') === '0');
const selected = () =>
    cells().filter(cell => cell.classList.contains('duc-mini-calendar__cell--selected'));
const previous = () => one<HTMLButtonElement>('.duc-mini-calendar__previous');
const next = () => one<HTMLButtonElement>('.duc-mini-calendar__next');
const periodText = () => one('.duc-mini-calendar__period').textContent?.trim();

function day(dayOfMonth: number): HTMLElement {
    const cell = cells().find(
        each =>
            each.querySelector('.duc-mini-calendar__day')?.textContent?.trim() ===
            String(dayOfMonth)
    );
    if (!cell) throw Error(`No day ${dayOfMonth}`);
    return cell;
}

function click(element: HTMLElement): void {
    element.click();
    render();
}

function key(name: string, init: KeyboardEventInit = {}): void {
    (active()[0] ?? one('[role="grid"]')).dispatchEvent(
        new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init })
    );
    render();
}

describe('MiniCalendar', () => {
    it('shows today’s week, each day’s month over its number', () => {
        setup();
        expect(days()).toEqual(['14', '15', '16', '17', '18', '19', '20']);
        expect(months()).toEqual(Array.from({ length: 7 }, () => 'Dec'));
        expect(periodText()).toBe('December 14, 2025 – December 20, 2025');
    });

    it('marks today, with nothing picked', () => {
        setup();
        expect(day(17).classList).toContain('duc-mini-calendar__cell--today');
        expect(day(17).getAttribute('aria-current')).toBe('date');
        expect(day(16).getAttribute('aria-current')).toBeNull();
        expect(selected()).toHaveLength(0);
    });

    it('is a grid of one row named by its week, with one tab stop on the active day', () => {
        setup();
        const grid = one('[role="grid"]');
        expect(grid.getAttribute('aria-labelledby')).toBe(
            one('.duc-mini-calendar__period').getAttribute('id')
        );
        expect(one('.duc-mini-calendar__period').getAttribute('aria-live')).toBe('polite');
        expect(grid.querySelectorAll('[role="row"]')).toHaveLength(1);
        expect(grid.querySelectorAll('[role="gridcell"]')).toHaveLength(7);
        expect(active()).toHaveLength(1);
        expect(active()[0]).toBe(day(17));
        expect(day(17).getAttribute('aria-label')).toBe('Wednesday, December 17, 2025');
    });

    it('picks a day on a click, and says so', () => {
        setup();
        click(day(19));
        expect(host.value()).toBe('2025-12-19');
        expect(host.changes).toEqual(['2025-12-19']);
        expect(selected()).toEqual([day(19)]);
        expect(day(19).parentElement?.getAttribute('aria-selected')).toBe('true');
        expect(day(18).parentElement?.getAttribute('aria-selected')).toBe('false');
        expect(active()[0]).toBe(day(19));
    });

    it('picks once while Enter is held, and stops at the last day there is', () => {
        setup();
        key('Enter');
        key('Enter', { repeat: true });
        expect(host.changes).toEqual(['2025-12-17']);
        host.value.set('9999-12-31');
        render();
        expect(next().disabled).toBe(true);
        key('ArrowRight');
        expect(active()).toEqual([day(31)]);
        // The day after it, in the year 10000, is blank.
        expect(days()).toEqual(['26', '27', '28', '29', '30', '31']);
    });

    it('shows a bound value’s week, without saying so', () => {
        setup();
        host.value.set('2026-01-01');
        render();
        expect(days()).toEqual(['28', '29', '30', '31', '1', '2', '3']);
        expect(months()).toEqual(['Dec', 'Dec', 'Dec', 'Dec', 'Jan', 'Jan', 'Jan']);
        expect(selected()).toEqual([day(1)]);
        expect(host.changes).toEqual([]);
    });

    it('reads a Date as its local day', () => {
        setup([], each => each.startAt.set(new Date(2025, 5, 3)));
        expect(days()).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    });

    it('starts at `startAt` rather than the value, and stays there after a pick', () => {
        setup([], each => {
            each.value.set('2025-12-17');
            each.startAt.set('2025-11-05');
        });
        expect(days()).toEqual(['2', '3', '4', '5', '6', '7', '8']);
        click(day(7));
        expect(host.value()).toBe('2025-11-07');
        expect(days()).toEqual(['2', '3', '4', '5', '6', '7', '8']);
    });

    it('pages a week at a time with its buttons, the pick left where it was', () => {
        setup([], each => each.value.set('2025-12-17'));
        click(next());
        expect(days()).toEqual(['21', '22', '23', '24', '25', '26', '27']);
        expect(periodText()).toBe('December 21, 2025 – December 27, 2025');
        expect(selected()).toHaveLength(0);
        expect(active()[0]).toBe(day(24));
        expect(host.value()).toBe('2025-12-17');
        click(previous());
        click(previous());
        expect(days()).toEqual(['7', '8', '9', '10', '11', '12', '13']);
        expect(previous().getAttribute('aria-label')).toBe('Previous week');
        expect(next().getAttribute('aria-label')).toBe('Next week');
    });

    it('slides a new week in from the side it was turned to', () => {
        setup();
        const strip = one('.duc-mini-calendar__days');
        expect(strip.className).not.toContain('slide');
        click(next());
        expect(strip.classList).toContain('duc-mini-calendar__days--slide-next');
        click(previous());
        expect(strip.classList).toContain('duc-mini-calendar__days--slide-previous');
        // Every turn swaps the keyframes, so turning the same way twice slides twice.
        const again = () => strip.classList.contains('duc-mini-calendar__days--slide-again');
        const first = again();
        click(previous());
        expect(again()).toBe(!first);
        click(previous());
        expect(again()).toBe(first);
    });

    it('starts the week on the locale’s first day, or the one asked for', () => {
        setup([], each => each.firstDay.set(undefined));
        expect(days()[0]).toBe('14');
        TestBed.inject(DateLocale).setLocale('en-GB');
        render();
        expect(days()).toEqual(['15', '16', '17', '18', '19', '20', '21']);
        host.firstDay.set(6);
        render();
        expect(days()[0]).toBe('13');
    });

    it('takes the first day of the week from the config', () => {
        setup([provideMiniCalendarConfig({ firstDayOfWeek: 1 })], each =>
            each.firstDay.set(undefined)
        );
        expect(days()[0]).toBe('15');
    });

    describe('keyboard', () => {
        it('moves a day with the arrows, across weeks, focus following', () => {
            setup();
            day(17).focus();
            key('ArrowRight');
            expect(active()[0]).toBe(day(18));
            expect(document.activeElement).toBe(day(18));
            key('ArrowLeft');
            key('ArrowLeft');
            expect(active()[0]).toBe(day(16));
            for (let step = 0; step < 3; step++) key('ArrowLeft');
            expect(days()).toEqual(['7', '8', '9', '10', '11', '12', '13']);
            expect(document.activeElement).toBe(day(13));
            expect(host.value()).toBeNull();
        });

        it('mirrors the arrows from right to left', () => {
            setup();
            provideDocumentDirection('rtl');
            key('ArrowLeft');
            expect(active()[0]).toBe(day(18));
            key('ArrowRight');
            key('ArrowRight');
            expect(active()[0]).toBe(day(16));
        });

        it('goes to the week’s ends with Home and End, and a week away with the page keys', () => {
            setup();
            key('Home');
            expect(active()[0]).toBe(day(14));
            key('End');
            expect(active()[0]).toBe(day(20));
            key('PageDown');
            expect(active()[0]).toBe(day(27));
            key('PageUp');
            key('PageUp');
            expect(active()[0]).toBe(day(13));
        });

        it('picks the active day with Enter or Space', () => {
            setup();
            key('ArrowRight');
            key('Enter');
            expect(host.value()).toBe('2025-12-18');
            key('ArrowRight');
            key(' ');
            expect(host.value()).toBe('2025-12-19');
            expect(host.changes).toEqual(['2025-12-18', '2025-12-19']);
        });

        it('leaves keys with a modifier to the browser', () => {
            setup();
            key('ArrowRight', { ctrlKey: true });
            expect(active()[0]).toBe(day(17));
        });
    });

    describe('limits', () => {
        it('fades days outside min and max, and refuses them', () => {
            setup([], each => {
                each.min.set('2025-12-16');
                each.max.set('2025-12-18');
            });
            expect(day(15).getAttribute('aria-disabled')).toBe('true');
            expect(day(15).classList).toContain('duc-mini-calendar__cell--disabled');
            expect(day(16).getAttribute('aria-disabled')).toBeNull();
            click(day(15));
            click(day(19));
            expect(host.value()).toBeNull();
            click(day(18));
            expect(host.value()).toBe('2025-12-18');
        });

        it('stops paging where no day of the next week can be picked', () => {
            setup([], each => {
                each.min.set('2025-12-16');
                each.max.set('2025-12-22');
            });
            expect(previous().disabled).toBe(true);
            expect(next().disabled).toBe(false);
            click(next());
            expect(days()[0]).toBe('21');
            expect(active()[0]).toBe(day(22));
            expect(next().disabled).toBe(true);
            expect(previous().disabled).toBe(false);
        });

        it('keeps the keyboard within the limits', () => {
            setup([], each => each.max.set('2025-12-18'));
            key('End');
            expect(active()[0]).toBe(day(18));
            key('PageDown');
            expect(active()[0]).toBe(day(18));
        });

        it('refuses the days a filter refuses, still reachable by the keys', () => {
            setup([], each =>
                each.filter.set(date => plainDayOfWeek(date) !== 0 && plainDayOfWeek(date) !== 6)
            );
            expect(day(14).getAttribute('aria-disabled')).toBe('true');
            expect(day(20).getAttribute('aria-disabled')).toBe('true');
            key('Home');
            expect(active()[0]).toBe(day(14));
            key('Enter');
            expect(host.value()).toBeNull();
        });

        it('keeps a press on a refused day from taking focus', () => {
            setup([], each => each.max.set('2025-12-18'));
            const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
            day(19).dispatchEvent(press);
            expect(press.defaultPrevented).toBe(true);
        });
    });

    describe('disabled', () => {
        it('picks and pages nothing', () => {
            setup([], each => each.disabled.set(true));
            expect(one('durusu-mini-calendar').classList).toContain('duc-mini-calendar--disabled');
            expect(one('[role="grid"]').getAttribute('aria-disabled')).toBe('true');
            expect(previous().disabled).toBe(true);
            expect(next().disabled).toBe(true);
            click(day(18));
            key('ArrowRight');
            expect(host.value()).toBeNull();
            expect(active()[0]).toBe(day(17));
        });
    });

    describe('from code', () => {
        it('goes to a day’s week with goTo(), picking nothing', () => {
            setup();
            instance().goTo('2026-03-02');
            render();
            expect(days()).toEqual(['1', '2', '3', '4', '5', '6', '7']);
            expect(instance().activeDate()).toBe('2026-03-02');
            expect(host.value()).toBeNull();
        });

        it('focuses the active day', () => {
            setup();
            instance().focusActiveCell();
            render();
            expect(document.activeElement).toBe(day(17));
        });
    });

    describe('locale', () => {
        it('writes the months, the numbers and the names as the locale does', () => {
            setup([], each => each.firstDay.set(undefined));
            const locale = TestBed.inject(DateLocale);
            locale.setLocale('de-DE');
            render();
            expect(months()[0]).toBe('Dez');
            expect(day(17).getAttribute('aria-label')).toBe('Mittwoch, 17. Dezember 2025');
            locale.setLocale('fa-IR');
            render();
            // 26 Azar 1404: Persian digits, the Persian month, and the value still Gregorian.
            expect(active()[0]?.textContent).toContain('۲۶');
            click(active()[0] as HTMLElement);
            expect(host.value()).toBe('2025-12-17');
        });

        it('takes its labels and formats from the providers', () => {
            setup([
                provideMiniCalendarLabels({
                    previousWeek: 'Wiki iliyopita',
                    weekSpan: (first, last) => `${first} hadi ${last}`
                }),
                provideMiniCalendarConfig({
                    monthFormat: { month: 'long' },
                    weekLabelFormat: { month: 'short', day: 'numeric' }
                })
            ]);
            expect(previous().getAttribute('aria-label')).toBe('Wiki iliyopita');
            expect(next().getAttribute('aria-label')).toBe('Next week');
            expect(periodText()).toBe('Dec 14 hadi Dec 20');
            expect(months()[0]).toBe('December');
        });
    });
});

describe('MiniCalendarModule', () => {
    it('brings the mini calendar', () => {
        @Component({ imports: [MiniCalendarModule], template: `<durusu-mini-calendar />` })
        class ModuleHost {}
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({ imports: [ModuleHost] });
        const created = TestBed.createComponent(ModuleHost);
        created.detectChanges();
        expect(
            (created.nativeElement as HTMLElement).querySelectorAll('.duc-mini-calendar__cell')
        ).toHaveLength(7);
        created.destroy();
    });
});

const here = (path: string) => resolve(dirname(fileURLToPath(import.meta.url)), path);
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the mini calendar stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./mini-calendar.scss'), {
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
        expect(css).not.toMatch(/var\(--duc-mini-calendar-[a-z0-9-]+\)/);
    });

    it('reads the system’s tokens by their names', () => {
        for (const reference of [
            'var(--duc-mini-calendar-border-radius, var(--durusu-sys-radius-xl))',
            'var(--duc-mini-calendar-border-color, var(--durusu-sys-outline-subtle))',
            'var(--duc-mini-calendar-day-width, 3.25rem)',
            'var(--duc-mini-calendar-day-height, 3.5rem)',
            'var(--duc-mini-calendar-day-border-radius, var(--durusu-sys-radius-lg))',
            'var(--duc-mini-calendar-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-mini-calendar-month-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-mini-calendar-selected-background-color, var(--durusu-sys-primary))',
            'var(--duc-mini-calendar-selected-text-color, var(--durusu-sys-on-primary))',
            'var(--duc-mini-calendar-today-border-color, var(--durusu-sys-primary))',
            'var(--durusu-sys-opacity-hover)',
            'var(--duc-mini-calendar-font, var(--durusu-sys-font-weight-semibold) var(--durusu-sys-title-small-font-size)/var(--durusu-sys-title-small-line-height) var(--durusu-sys-font-family))',
            'var(--duc-mini-calendar-month-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-label-small-font-size)/var(--durusu-sys-label-small-line-height) var(--durusu-sys-font-family))',
            'var(--duc-mini-calendar-month-text-transform, uppercase)',
            'var(--duc-mini-calendar-slide-duration, var(--durusu-sys-duration-250))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('paints a state layer over the day’s own fill', () => {
        expect(css).toContain('color-mix(in oklab');
        expect(css).toContain('var(--duc-mini-calendar-overlay-color, currentColor)');
    });

    it('slides the days in, and keeps still under reduced motion', () => {
        expect(css).toContain('@keyframes duc-mini-calendar-slide {');
        expect(css).toContain('@keyframes duc-mini-calendar-slide-again {');
        expect(css).toContain('prefers-reduced-motion');
    });
});

describe('mini calendar overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;
    const themeOnly = (body: string) =>
        compileString(`@use 'mini-calendar/mini-calendar-theme' as strip;\n${body}`, options).css;

    it('writes a known token into the scope it is in', () => {
        const css = themed(
            `.brand { @include durusu.mini-calendar-overrides((day-border-radius: 8px)); }`
        );
        expect(css).toMatch(/\.brand \{\s*--duc-mini-calendar-day-border-radius: 8px/);
    });

    it('fails the build on an unknown token', () => {
        expect(() => themeOnly(`.t { @include strip.overrides((cell-size: 0)); }`)).toThrow(
            /is not one of the component's tokens/
        );
    }, 30_000);
});
