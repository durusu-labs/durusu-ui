// @vitest-environment jsdom
//
// Today is fixed at Thursday 10 July 2025, by faking `Date` alone.

import {
    ChangeDetectionStrategy,
    Component,
    EnvironmentProviders,
    Provider,
    signal,
    viewChild
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { form, FormField as SignalFormField } from '@angular/forms/signals';
import { Button } from '@durusu/ui/button';
import {
    installResizeObserverMock,
    resize,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { provideMotionConfig } from '@durusu/base/motion';
import {
    DateLocale,
    plainDate,
    plainDayOfWeek,
    PlainDate,
    PlainDateTime
} from '@durusu/base/datetime';
import { FieldModule } from '@durusu/ui/field';
import { InputModule } from '@durusu/ui/input';
import { InputGroupModule } from '@durusu/ui/input-group';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { Calendar, CalendarDateFilter, CalendarView } from '@durusu/ui/calendar';
import { DateRangeEnd, DateRangeInput, DateRangeStart } from './date-range-input';
import { DatePreset, datePresets } from './date-presets';
import { Datepicker } from './datepicker';
import { DatepickerActions, DatepickerApply, DatepickerCancel } from './datepicker-actions';
import {
    DatepickerPresentation,
    provideDatepickerConfig,
    provideDatepickerLabels
} from './datepicker-config';
import { DatepickerInput } from './datepicker-input';
import { DatepickerToggle } from './datepicker-toggle';
import { DatepickerModule } from './datepicker-module';

const PROVIDERS: (Provider | EnvironmentProviders)[] = [
    provideMotionConfig({ animationsDisabled: true })
];

/** A plain date; the month counted from 0, as the days of 2025 are written below. */
const date = (month: number, day: number, year = 2025): PlainDate =>
    plainDate(year, month + 1, day);

const FIELD = [InputGroupModule, FieldModule, InputModule];

@Component({
    imports: [...FIELD, ReactiveFormsModule, Datepicker, DatepickerInput, DatepickerToggle],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Due</label>
            <durusu-input-group>
                <input
                    id="input"
                    durusuInput
                    datepickerInput
                    [formControl]="control"
                    [min]="min()"
                    [max]="max()"
                    [dateFilter]="filter()"
                    [dateFormat]="format()"
                    (dateChange)="changes.push($event)"
                />
                <durusu-datepicker-toggle inputGroupAddon />
            </durusu-input-group>
            <durusu-datepicker
                #picker
                [startView]="startView()"
                [presentation]="presentation()"
                [presets]="presets()"
                [disabled]="pickerDisabled()"
                (opened)="opens = opens + 1"
                (closed)="closes = closes + 1"
                (yearSelected)="years.push($event)"
            />
            <durusu-error>Not a date we can take.</durusu-error>
        </durusu-field>
        <button id="outside">Outside</button>
    `
})
class Single {
    readonly picker = viewChild.required<Datepicker>('picker');
    readonly control = new FormControl<PlainDate | Date | string | null>(null);
    readonly min = signal<PlainDate | Date | null>(null);
    readonly max = signal<PlainDate | Date | null>(null);
    readonly filter = signal<CalendarDateFilter | null>(null);
    readonly format = signal<string | undefined>(undefined);
    readonly startView = signal<CalendarView>('days');
    readonly presentation = signal<DatepickerPresentation | undefined>(undefined);
    readonly presets = signal<readonly DatePreset[]>([]);
    readonly pickerDisabled = signal<boolean | undefined>(undefined);
    readonly changes: unknown[] = [];
    readonly years: PlainDate[] = [];
    opens = 0;
    closes = 0;
}

let fixture: ComponentFixture<unknown>;

function setup<Host>(component: new () => Host, providers: Provider[] = []): Host {
    TestBed.resetTestingModule();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 6, 10, 9, 30));
    TestBed.configureTestingModule({
        imports: [component],
        providers: [...PROVIDERS, ...providers]
    });
    fixture = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    render();
    return fixture.componentInstance as Host;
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

async function settle(): Promise<void> {
    render();
    await fixture.whenStable();
    render();
}

function one<Target extends HTMLElement = HTMLElement>(selector: string): Target {
    const element = document.querySelector<Target>(selector);
    if (!element) throw Error(`No ${selector}`);
    return element;
}

const input = () => one<HTMLInputElement>('#input');
const toggle = () => one<HTMLButtonElement>('.duc-datepicker-toggle__button');
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const panel = () => document.querySelector<HTMLElement>('.duc-datepicker__panel');
const field = () => one('durusu-field');
const active = () => one('.duc-calendar__cell[tabindex="0"]');
const labelOf = (cell: Element) =>
    cell.querySelector('.duc-calendar__cell-label')?.textContent?.trim();
const periodText = () => one('.duc-calendar__period [aria-live]').textContent?.trim();

/** A day of the shown month: the open panel's, else the page's. */
function day(dayOfMonth: number): HTMLElement {
    const found = Array.from(
        (dialog() ?? document).querySelectorAll<HTMLElement>(
            '.duc-calendar__cell:not(.duc-calendar__cell--outside)'
        )
    ).find(cell => labelOf(cell) === String(dayOfMonth));
    if (!found) throw Error(`No day ${dayOfMonth}`);
    return found;
}

function click(element: HTMLElement): void {
    element.click();
    render();
}

function key(target: Element, name: string, init: KeyboardEventInit = {}): KeyboardEvent {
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

function type(target: HTMLInputElement, text: string): void {
    target.focus();
    target.value = text;
    target.dispatchEvent(new Event('input', { bubbles: true }));
    render();
}

function blur(target: HTMLElement): void {
    target.blur();
    target.dispatchEvent(new Event('blur'));
    render();
}

/**
 * Runs in a window of a width, where a month is 308px wide, the presets 128px, the times 144px and
 * the gaps 16px, 24px between months, inside 16px of padding.
 */
function withRoom(width: number, run: (resize: (to: number) => void) => void): void {
    const widths: Record<string, number> = {
        'duc-calendar__month': 308,
        'duc-datepicker__presets': 128,
        'duc-datepicker__times-column': 144
    };
    const root = vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(width);
    const boxes = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element
    ) {
        const name = Object.keys(widths).find(each => this.classList.contains(each));
        return new DOMRect(0, 0, name ? widths[name] : 0, 10);
    });
    const style = document.createElement('style');
    style.textContent =
        '.duc-calendar__months { column-gap: 24px } ' +
        '.duc-datepicker__body { column-gap: 16px; padding-inline: 16px }';
    document.head.append(style);
    try {
        run(to => {
            root.mockReturnValue(to);
            window.dispatchEvent(new Event('resize'));
            render();
        });
    } finally {
        style.remove();
        boxes.mockRestore();
        root.mockRestore();
    }
}

/** Runs with `matchMedia` answering as `matches` says. */
function withMedia(
    matches: (query: string) => boolean,
    run: (media: ReturnType<typeof vi.fn>) => void
): void {
    const media = vi.fn((query: string) => ({
        matches: matches(query),
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined
    }));
    const view = window as unknown as { matchMedia?: unknown };
    const before = view.matchMedia;
    view.matchMedia = media;
    try {
        run(media);
    } finally {
        view.matchMedia = before;
    }
}

describe('the datepicker', () => {
    it('is a dialog the input and the toggle open, named and controlled', () => {
        setup(Single);
        expect(input().getAttribute('aria-haspopup')).toBe('dialog');
        // A text box takes no `aria-expanded`: the toggle says it.
        expect(input().hasAttribute('aria-expanded')).toBe(false);
        expect(toggle().getAttribute('aria-expanded')).toBe('false');
        expect(toggle().getAttribute('aria-label')).toBe('Open calendar');
        expect(toggle().getAttribute('aria-haspopup')).toBe('dialog');
        click(toggle());
        const surface = dialog();
        expect(surface?.getAttribute('aria-label')).toBe('Choose a date');
        expect(toggle().getAttribute('aria-expanded')).toBe('true');
        expect(toggle().getAttribute('aria-controls')).toBe(surface?.id);
        // Focus into the calendar, on today: the keys are the grid's.
        expect(document.activeElement).toBe(active());
        expect(labelOf(active())).toBe('10');
    });

    it('the toggle is the button system’s small text icon button', () => {
        setup(Single);
        expect(toggle().classList).toContain('duc-button');
        expect(toggle().classList).toContain('duc-button--icon');
    });

    it('a pick writes a plain date and its text, closes, and gives focus back to the input', () => {
        const host = setup(Single);
        click(toggle());
        click(day(14));
        expect(host.control.value).toEqual(date(6, 14));
        expect(input().value).toBe('7/14/2025');
        expect(dialog()).toBeNull();
        expect(document.activeElement).toBe(input());
        expect(input().selectionStart).toBe(input().value.length);
        expect(host.changes).toEqual([date(6, 14)]);
        expect(host.opens).toBe(1);
        expect(host.closes).toBe(1);
    });

    it('opens on the value’s page, its day chosen and active', () => {
        const host = setup(Single);
        host.control.setValue(date(1, 20, 2026));
        render();
        click(toggle());
        expect(periodText()).toBe('February 2026');
        expect(labelOf(active())).toBe('20');
        expect(active().classList).toContain('duc-calendar__cell--selected');
    });

    it('takes a plain date from the form, a date-time’s day, or a Date’s', () => {
        const host = setup(Single);
        host.control.setValue('2025-07-20');
        render();
        expect(input().value).toBe('7/20/2025');
        host.control.setValue('2025-07-21T23:30:00');
        render();
        expect(input().value).toBe('7/21/2025');
        host.control.setValue(new Date(2025, 6, 22, 0, 30));
        render();
        expect(input().value).toBe('7/22/2025');
        click(toggle());
        expect(labelOf(active())).toBe('22');
    });

    it('closes on a click outside; not on a click in the box', () => {
        setup(Single);
        click(toggle());
        click(one('.duc-input-group'));
        expect(dialog()).not.toBeNull();
        click(one('#outside'));
        expect(dialog()).toBeNull();
    });

    it('keeps Tab inside: from the last stop round to the first, and back', () => {
        setup(Single);
        click(toggle());
        const stops = Array.from(
            dialog()?.querySelectorAll<HTMLElement>('button:not([tabindex="-1"])') ?? []
        );
        const first = stops[0] as HTMLElement;
        const last = stops[stops.length - 1] as HTMLElement;
        last.focus();
        const forward = key(last, 'Tab');
        expect(forward.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(first);
        const backward = key(first, 'Tab', { shiftKey: true });
        expect(backward.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(last);
        expect(dialog()).not.toBeNull();
    });

    it('closes as focus goes elsewhere, and leaves it there', () => {
        setup(Single);
        click(toggle());
        input().focus();
        render();
        expect(dialog()).not.toBeNull();
        const outside = one('#outside');
        outside.focus();
        render();
        expect(dialog()).toBeNull();
        expect(document.activeElement).toBe(outside);
    });

    it('draws the panel as the select’s: a surface in a panel that opens, with no divider rule', () => {
        setup(Single);
        click(toggle());
        expect(panel()?.classList).toContain('duc-datepicker__panel--open');
        expect(dialog()?.classList).toContain('duc-datepicker__surface');
        expect(dialog()?.querySelector('.duc-datepicker__divider, durusu-divider')).toBeNull();
    });
});

describe('typing', () => {
    it('reads the date as the locale writes it, and writes it back that way on leaving', () => {
        const host = setup(Single);
        type(input(), '7/4/25');
        expect(host.control.value).toEqual(date(6, 4));
        blur(input());
        expect(input().value).toBe('7/4/2025');

        TestBed.inject(DateLocale).setLocale('en-GB');
        render();
        expect(input().value).toBe('04/07/2025');
        type(input(), '20/7/2025');
        expect(host.control.value).toEqual(date(6, 20));
    });

    it('text that is no date: null, a parse error, the field invalid once left', () => {
        const host = setup(Single);
        type(input(), '2/31/2025');
        expect(host.control.value).toBeNull();
        expect(host.control.errors).toEqual({ datepickerParse: { text: '2/31/2025' } });
        blur(input());
        expect(field().classList).toContain('duc-field--invalid');
        expect(input().value).toBe('2/31/2025');
    });

    it('a format of tokens, both ways', () => {
        const host = setup(Single);
        host.format.set('dd/mm/yyyy');
        host.control.setValue(date(6, 4));
        render();
        expect(input().value).toBe('04/07/2025');
        type(input(), '25/12/2025');
        expect(host.control.value).toEqual(date(11, 25));
    });

    it('the config’s inputFormat when there are no tokens', () => {
        const host = setup(Single, [
            provideDatepickerConfig({
                inputFormat: { year: 'numeric', month: 'long', day: 'numeric' }
            })
        ]);
        host.control.setValue(date(6, 4));
        render();
        expect(input().value).toBe('July 4, 2025');
        type(input(), 'July 20, 2025');
        expect(host.control.value).toEqual(date(6, 20));
    });
});

describe('limits', () => {
    it('validates min, max and the filter, and the calendar greys out what it may not pick', () => {
        const host = setup(Single);
        host.min.set(date(6, 5));
        host.max.set(date(6, 25));
        host.filter.set(date => plainDayOfWeek(date) !== 0 && plainDayOfWeek(date) !== 6);
        render();

        host.control.setValue(date(6, 1));
        expect(Object.keys(host.control.errors ?? {})).toEqual(['datepickerMin']);
        host.control.setValue(date(6, 30));
        expect(Object.keys(host.control.errors ?? {})).toEqual(['datepickerMax']);
        host.control.setValue(date(6, 12));
        expect(Object.keys(host.control.errors ?? {})).toEqual(['datepickerFilter']);
        host.control.setValue(date(6, 14));
        expect(host.control.errors).toBeNull();

        click(toggle());
        expect(day(12).getAttribute('aria-disabled')).toBe('true');
        expect(day(4).getAttribute('aria-disabled')).toBe('true');
        click(day(12));
        expect(host.control.value).toEqual(date(6, 14));
    });

    it('validates again as a limit changes', () => {
        const host = setup(Single);
        host.control.setValue(date(6, 14));
        render();
        expect(host.control.valid).toBe(true);
        host.min.set(date(6, 20));
        render();
        expect(host.control.hasError('datepickerMin')).toBe(true);
    });
});

describe('the keyboard', () => {
    it('Alt+↓ opens from the input; Escape closes, gives focus back, and goes no further', () => {
        setup(Single);
        input().focus();
        key(input(), 'ArrowDown', { altKey: true });
        expect(dialog()).not.toBeNull();
        const outer = vi.fn();
        document.body.addEventListener('keydown', outer);
        const escape = key(active(), 'Escape');
        document.body.removeEventListener('keydown', outer);
        expect(escape.defaultPrevented).toBe(true);
        expect(outer).not.toHaveBeenCalled();
        expect(dialog()).toBeNull();
        expect(document.activeElement).toBe(input());
    });

    it('Alt+↑ in the input closes', () => {
        setup(Single);
        input().focus();
        key(input(), 'ArrowDown', { altKey: true });
        input().focus();
        render();
        key(input(), 'ArrowUp', { altKey: true });
        expect(dialog()).toBeNull();
    });

    it('Escape gives focus back with the caret after the date, wherever it was', () => {
        const host = setup(Single);
        host.control.setValue(date(6, 14));
        render();
        input().focus();
        input().setSelectionRange(0, 0);
        key(input(), 'ArrowDown', { altKey: true });
        key(active(), 'Escape');
        expect(document.activeElement).toBe(input());
        expect(input().selectionStart).toBe('7/14/2025'.length);
    });

    it('the arrows and Enter pick in the calendar', () => {
        const host = setup(Single);
        click(toggle());
        key(active(), 'ArrowRight');
        key(active(), 'ArrowDown');
        key(active(), 'Enter');
        expect(host.control.value).toEqual(date(6, 18));
    });
});

describe('a day template', () => {
    @Component({
        imports: [...FIELD, DatepickerModule],
        changeDetection: ChangeDetectionStrategy.OnPush,
        template: `
            <durusu-field>
                <label fieldLabel>Night</label>
                <durusu-input-group>
                    <input durusuInput datepickerInput />
                    <durusu-datepicker-toggle inputGroupAddon />
                </durusu-input-group>
                <durusu-datepicker [dateDescription]="describe">
                    <ng-template calendarDay let-day let-label="label">
                        <span>{{ label }}</span>
                        <span class="price" [attr.data-day]="day">$100</span>
                    </ng-template>
                </durusu-datepicker>
            </durusu-field>
        `
    })
    class Priced {
        readonly describe = (day: PlainDate) => (day === date(6, 21) ? '$100 a night' : null);
    }

    it('written in the datepicker, draws the days of its calendar, with their description', () => {
        setup(Priced);
        click(toggle());
        expect(one('durusu-calendar').classList).toContain('duc-calendar--custom-days');
        const price = one(`.price[data-day="${date(6, 21)}"]`);
        expect(price.closest('.duc-calendar__cell')?.getAttribute('aria-label')).toBe(
            'Monday, July 21, 2025, $100 a night'
        );
    });
});

describe('views', () => {
    it('startView opens on the years; a year, a month, then a day', () => {
        const host = setup(Single);
        host.startView.set('years');
        render();
        click(toggle());
        expect(one('durusu-calendar').classList).toContain('duc-calendar--view-years');
        const year = Array.from(
            document.querySelectorAll<HTMLElement>('.duc-calendar__choice')
        ).find(each => each.textContent?.trim() === '2020');
        if (!year) throw Error('No 2020');
        click(year);
        expect(host.years).toEqual(['2020-01-01']);
        expect(one('durusu-calendar').classList).toContain('duc-calendar--view-months');
    });

    it('opens on its start view each time', () => {
        const host = setup(Single);
        host.startView.set('months');
        render();
        click(toggle());
        click(one('.duc-calendar__period'));
        expect(one('durusu-calendar').classList).toContain('duc-calendar--view-years');
        click(one('#outside'));
        click(toggle());
        expect(one('durusu-calendar').classList).toContain('duc-calendar--view-months');
    });
});

@Component({
    imports: [
        ...FIELD,
        ReactiveFormsModule,
        Datepicker,
        DatepickerInput,
        DatepickerToggle,
        DatepickerActions,
        DatepickerApply,
        DatepickerCancel,
        Button
    ],
    template: `
        <durusu-field>
            <label fieldLabel>Start</label>
            <durusu-input-group>
                <input id="input" durusuInput datepickerInput [formControl]="control" />
                <durusu-datepicker-toggle inputGroupAddon />
            </durusu-input-group>
            <durusu-datepicker>
                <durusu-datepicker-actions>
                    <button id="cancel" durusuButton="text" datepickerCancel>Cancel</button>
                    <button id="apply" durusuButton datepickerApply>Apply</button>
                </durusu-datepicker-actions>
            </durusu-datepicker>
        </durusu-field>
    `
})
class WithActions {
    readonly control = new FormControl<PlainDate | null>(date(6, 1));
}

describe('an actions bar', () => {
    it('holds a pick until Apply; Cancel leaves the value as it was', () => {
        const host = setup(WithActions);
        click(toggle());
        expect(one('.duc-datepicker-actions').closest('[role="dialog"]')).not.toBeNull();
        click(day(14));
        expect(host.control.value).toEqual(date(6, 1));
        expect(dialog()).not.toBeNull();
        expect(day(14).classList).toContain('duc-calendar__cell--selected');
        click(one('#cancel'));
        expect(dialog()).toBeNull();
        expect(host.control.value).toEqual(date(6, 1));

        click(toggle());
        expect(day(1).classList).toContain('duc-calendar__cell--selected');
        click(day(20));
        click(one('#apply'));
        expect(host.control.value).toEqual(date(6, 20));
        expect(dialog()).toBeNull();
    });
});

describe('disabled', () => {
    it('by the form: the toggle too, and nothing opens', () => {
        const host = setup(Single);
        host.control.disable();
        render();
        expect(input().disabled).toBe(true);
        expect(toggle().disabled).toBe(true);
        host.picker().open();
        render();
        expect(dialog()).toBeNull();
    });

    it('the picker alone: typing still works', () => {
        const host = setup(Single);
        host.pickerDisabled.set(true);
        render();
        expect(toggle().disabled).toBe(true);
        type(input(), '7/4/2025');
        expect(host.control.value).toEqual(date(6, 4));
    });

    it('the input alone: the picker still opens', () => {
        const host = setup(Single);
        host.control.disable();
        host.pickerDisabled.set(false);
        render();
        expect(toggle().disabled).toBe(false);
        click(toggle());
        expect(dialog()).not.toBeNull();
    });
});

describe('presentation', () => {
    it('a dialog: a modal over a scrim, with larger days', () => {
        const host = setup(Single);
        host.presentation.set('dialog');
        render();
        click(toggle());
        expect(dialog()?.getAttribute('aria-modal')).toBe('true');
        expect(panel()?.classList).toContain('duc-datepicker__panel--dialog');
        expect(document.querySelector('.duc-datepicker__backdrop')).not.toBeNull();
    });

    it('auto, the default: a dialog where the config’s media query holds, as it opens', () => {
        withMedia(
            query => query.includes('max-width'),
            media => {
                setup(Single);
                click(toggle());
                expect(media).toHaveBeenCalledWith('(max-width: 37.49em), (max-height: 29.99em)');
                expect(panel()?.classList).toContain('duc-datepicker__panel--dialog');
                click(one('#outside'));
                media.mockImplementation((query: string) => ({
                    matches: false,
                    media: query,
                    addEventListener: () => undefined,
                    removeEventListener: () => undefined
                }));
                click(toggle());
                expect(panel()?.classList).not.toContain('duc-datepicker__panel--dialog');
            }
        );
    });

    it('a dropdown wherever the screen cannot be asked', () => {
        setup(Single);
        click(toggle());
        expect(dialog()?.hasAttribute('aria-modal')).toBe(false);
    });
});

describe('config and labels', () => {
    it('takes its defaults and words from the providers; inputs win', () => {
        const host = setup(Single, [
            provideDatepickerConfig({ closeOnSelect: false, presentation: 'dialog' }),
            provideDatepickerLabels({ toggle: 'Ouvrir le calendrier', panel: 'Choisir une date' })
        ]);
        expect(toggle().getAttribute('aria-label')).toBe('Ouvrir le calendrier');
        host.presentation.set('dropdown');
        render();
        click(toggle());
        expect(dialog()?.getAttribute('aria-label')).toBe('Choisir une date');
        expect(panel()?.classList).not.toContain('duc-datepicker__panel--dialog');
        click(day(14));
        // closeOnSelect off: the pick is written, the panel stays.
        expect(host.control.value).toEqual(date(6, 14));
        expect(dialog()).not.toBeNull();
    });
});

@Component({
    imports: [...FIELD, SignalFormField, Datepicker, DatepickerInput, DatepickerToggle],
    template: `
        <durusu-field>
            <label fieldLabel>Birthday</label>
            <durusu-input-group>
                <input id="input" durusuInput datepickerInput [formField]="person.born" />
                <durusu-datepicker-toggle inputGroupAddon />
            </durusu-input-group>
            <durusu-datepicker />
        </durusu-field>
    `
})
class SignalForm {
    readonly model = signal<{ born: PlainDate | null }>({ born: null });
    readonly person = form(this.model);
}

describe('with a signal form', () => {
    it('writes the pick, and shows what the model holds', async () => {
        const host = setup(SignalForm);
        await settle();
        click(toggle());
        click(day(14));
        await settle();
        expect(host.model().born).toEqual(date(6, 14));
        host.model.set({ born: date(0, 2, 2000) });
        await settle();
        expect(input().value).toBe('1/2/2000');
    });
});

@Component({
    imports: [
        ...FIELD,
        ReactiveFormsModule,
        DateRangeInput,
        DateRangeStart,
        DateRangeEnd,
        Datepicker,
        DatepickerToggle,
        DatepickerActions,
        DatepickerApply
    ],
    template: `
        <durusu-field>
            <label fieldLabel>Stay</label>
            <durusu-input-group>
                <durusu-date-range-input [formGroup]="stay" [min]="min()" [disabled]="off()">
                    <input
                        id="start"
                        dateRangeStart
                        formControlName="start"
                        [placeholder]="placeholder()"
                        (dateInput)="events.push('start input ' + $event)"
                        (dateChange)="events.push('start change ' + $event)"
                    />
                    <input
                        id="end"
                        dateRangeEnd
                        formControlName="end"
                        [placeholder]="placeholder()"
                        (dateInput)="events.push('end input ' + $event)"
                        (dateChange)="events.push('end change ' + $event)"
                    />
                </durusu-date-range-input>
                <durusu-datepicker-toggle inputGroupAddon />
            </durusu-input-group>

            <durusu-datepicker [months]="months()" [presets]="presets()" [startView]="startView()">
                @if (actions()) {
                    <durusu-datepicker-actions>
                        <button id="apply" datepickerApply>Apply</button>
                    </durusu-datepicker-actions>
                }
            </durusu-datepicker>
            <durusu-hint>Up to two weeks.</durusu-hint>
        </durusu-field>
        <button id="outside">Outside</button>
    `
})
class RangeHost {
    readonly stay = new FormGroup({
        start: new FormControl<PlainDate | null>(null, Validators.required),
        end: new FormControl<PlainDate | null>(null)
    });
    readonly min = signal<PlainDate | null>(null);
    readonly months = signal<number | undefined>(1);
    readonly startView = signal<CalendarView>('days');
    readonly events: string[] = [];
    readonly presets = signal<readonly DatePreset[]>([]);
    readonly off = signal(false);
    readonly placeholder = signal('');
    readonly actions = signal(false);
}

const start = () => one<HTMLInputElement>('#start');
const end = () => one<HTMLInputElement>('#end');
const group = () => one('durusu-date-range-input');

describe('a range', () => {
    it('a group named by the field’s label, its inputs by what they hold', () => {
        setup(RangeHost);
        expect(group().getAttribute('role')).toBe('group');
        const label = one('.duc-field-label');
        // A group is no `<label for>`'s: the label points at nothing, the group names itself by it.
        expect(label.hasAttribute('for')).toBe(false);
        expect(group().getAttribute('aria-labelledby')).toBe(label.id);
        expect(start().getAttribute('aria-label')).toBe('Start date');
        expect(end().getAttribute('aria-label')).toBe('End date');
        expect(group().getAttribute('aria-describedby')).toBe(one('durusu-hint').id);
    });

    it('a start, then an end: each written as picked, the panel closed once both are', () => {
        const host = setup(RangeHost);
        click(toggle());
        expect(dialog()?.getAttribute('aria-label')).toBe('Choose a date range');
        click(day(14));
        expect(host.stay.value).toEqual({ start: date(6, 14), end: null });
        expect(start().value).toBe('7/14/2025');
        expect(dialog()).not.toBeNull();
        // The box stays lit while the range is picked.
        expect(one('.duc-input-group').classList).toContain('duc-input-group--focused');
        click(day(18));
        expect(host.stay.value).toEqual({ start: date(6, 14), end: date(6, 18) });
        expect(end().value).toBe('7/18/2025');
        expect(dialog()).toBeNull();
        expect(document.activeElement).toBe(end());
        expect(end().selectionStart).toBe(end().value.length);
    });

    it('a day before the start starts again, in a panel or a dialog', () => {
        for (const presentation of ['dropdown', 'dialog'] as const) {
            const host = setup(RangeHost, [provideDatepickerConfig({ presentation })]);
            click(toggle());
            click(day(14));
            click(day(9));
            expect(host.stay.value).toEqual({ start: date(6, 9), end: null });
            expect(dialog()).not.toBeNull();
            click(day(16));
            expect(host.stay.value).toEqual({ start: date(6, 9), end: date(6, 16) });
        }
    });

    it('sizes each end to the wider of its text and its placeholder', () => {
        const host = setup(RangeHost);
        host.placeholder.set('mm/dd/yyyy');
        render();
        const sizing = (index: number) =>
            Array.from(
                document.querySelectorAll('.duc-date-range-input__mirror')[index]?.children ?? []
            ).map(each => each.textContent);
        expect([sizing(0), sizing(1)]).toEqual([
            ['', 'mm/dd/yyyy'],
            ['', 'mm/dd/yyyy']
        ]);
        type(start(), '7');
        expect(sizing(0)).toEqual(['7', 'mm/dd/yyyy']);
    });

    it('keys typed right after a pick, before the render, are kept', () => {
        const host = setup(RangeHost);
        click(toggle());
        day(14).click();
        for (let count = 0; count < 3; count++) {
            active().dispatchEvent(
                new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
            );
        }
        render();
        key(active(), 'Enter');
        expect(host.stay.value).toEqual({ start: date(6, 14), end: date(6, 17) });
    });

    it('opens again on the range written, not on where it last was', () => {
        const host = setup(RangeHost);
        click(toggle());
        click(day(14));
        click(day(18));
        host.stay.setValue({ start: date(8, 3), end: date(8, 9) });
        render();
        click(toggle());
        expect(periodText()).toBe('September 2025');
    });

    it('opens on the range, its ends marked', () => {
        const host = setup(RangeHost);
        host.stay.setValue({ start: date(7, 3), end: date(7, 9) });
        render();
        click(toggle());
        expect(periodText()).toBe('August 2025');
        expect(day(3).parentElement?.classList).toContain('duc-calendar__column--range-start');
        expect(day(9).parentElement?.classList).toContain('duc-calendar__column--range-end');
        expect(day(5).classList).toContain('duc-calendar__cell--in-range');
    });

    it('an end typed before the start: an error on the end, the field invalid once left', () => {
        const host = setup(RangeHost);
        type(start(), '7/20/2025');
        type(end(), '7/10/2025');
        expect(host.stay.controls.end.hasError('dateRangeEndBeforeStart')).toBe(true);
        blur(end());
        expect(field().classList).toContain('duc-field--invalid');
        // Fixing the start fixes the end: it checks the order again.
        type(start(), '7/1/2025');
        expect(host.stay.controls.end.valid).toBe(true);
    });

    it('the range’s limits reach both ends and the calendar', () => {
        const host = setup(RangeHost);
        host.min.set(date(6, 12));
        render();
        type(start(), '7/1/2025');
        expect(host.stay.controls.start.hasError('datepickerMin')).toBe(true);
        click(toggle());
        expect(day(11).getAttribute('aria-disabled')).toBe('true');
    });

    it('required by a validator: the field marks it', () => {
        setup(RangeHost);
        expect(field().classList).toContain('duc-field--required');
    });

    it('disabled: both ends, and the picker with them', () => {
        const host = setup(RangeHost);
        host.off.set(true);
        render();
        expect(start().disabled && end().disabled).toBe(true);
        expect(toggle().disabled).toBe(true);
        expect(field().classList).toContain('duc-field--disabled');
    });

    it('a form group disabled: both ends', () => {
        const host = setup(RangeHost);
        host.stay.disable();
        render();
        expect(start().disabled && end().disabled).toBe(true);
        expect(field().classList).toContain('duc-field--disabled');
    });

    it('Alt+↓ from either end opens; Escape closes', () => {
        setup(RangeHost);
        end().focus();
        key(end(), 'ArrowDown', { altKey: true });
        expect(dialog()).not.toBeNull();
        key(active(), 'Escape');
        expect(dialog()).toBeNull();
    });

    it('Escape first lets go of a start waiting for its end, then closes', () => {
        const host = setup(RangeHost);
        host.actions.set(true);
        render();
        click(toggle());
        click(day(14));
        key(active(), 'Escape');
        expect(dialog()).not.toBeNull();
        expect(day(14).classList).not.toContain('duc-calendar__cell--selected');
        key(active(), 'Escape');
        expect(dialog()).toBeNull();
    });

    it('with an actions bar: nothing written until Apply', () => {
        const host = setup(RangeHost);
        host.actions.set(true);
        render();
        click(toggle());
        click(day(14));
        click(day(18));
        expect(host.stay.value).toEqual({ start: null, end: null });
        expect(dialog()).not.toBeNull();
        click(one('#apply'));
        expect(host.stay.value).toEqual({ start: date(6, 14), end: date(6, 18) });
        expect(dialog()).toBeNull();
    });

    it('a click in the box focuses the first empty end', () => {
        setup(RangeHost);
        type(start(), '7/1/2025');
        blur(start());
        click(one('.duc-input-group'));
        expect(document.activeElement).toBe(end());
    });
});

describe('months side by side', () => {
    const titles = () =>
        Array.from(dialog()?.querySelectorAll('.duc-calendar__month-label') ?? []).map(each =>
            each.textContent?.trim()
        );

    it('a range shows two months by default', () => {
        const host = setup(RangeHost);
        host.months.set(undefined);
        render();
        click(toggle());
        expect(dialog()?.querySelectorAll('[role="grid"]')).toHaveLength(2);
        expect(titles()).toEqual(['July 2025', 'August 2025']);
    });

    it('as many as fit the window, which it follows', () => {
        withRoom(1100, resize => {
            const host = setup(RangeHost);
            host.months.set(3);
            render();
            click(toggle());
            const shown = () => dialog()?.querySelectorAll('[role="grid"]').length;
            expect(shown()).toBe(3);
            resize(1019);
            expect(shown()).toBe(2);
            resize(687);
            expect(shown()).toBe(1);
            // One is always shown, however little room there is.
            resize(280);
            expect(shown()).toBe(1);
            resize(1100);
            expect(shown()).toBe(3);
        });
    });

    it('one that opens on the years measures its months once they show', () => {
        withRoom(600, () => {
            const host = setup(RangeHost);
            host.months.set(2);
            host.startView.set('years');
            render();
            click(toggle());
            click(one('.duc-calendar__choice[tabindex="0"]'));
            click(one('.duc-calendar__choice[tabindex="0"]'));
            expect(dialog()?.querySelectorAll('[role="grid"]')).toHaveLength(1);
        });
    });

    it('as many as asked for', () => {
        const host = setup(RangeHost);
        host.months.set(3);
        render();
        click(toggle());
        expect(titles()).toEqual(['July 2025', 'August 2025', 'September 2025']);
    });
});

describe('presets', () => {
    it('one press picks a day, closes, and shows pressed while it is the value', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const host = setup(Single);
        host.presets.set([
            datePresets.today(),
            datePresets.lastDays(7),
            datePresets.inDays(1, 'Tomorrow')
        ]);
        render();
        click(toggle());
        const presets = () =>
            Array.from(document.querySelectorAll<HTMLElement>('.duc-datepicker__preset'));
        // A range is no single date's: left out, and said so.
        expect(presets().map(each => each.textContent?.trim())).toEqual(['Today', 'Tomorrow']);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('"Last 7 days"'));
        expect(one('.duc-datepicker__presets').getAttribute('aria-label')).toBe('Presets');
        // Small text buttons, as the button system draws them.
        expect(presets()[0]?.classList).toContain('duc-button');
        click(presets()[1] as HTMLElement);
        expect(host.control.value).toBe('2025-07-11');
        expect(dialog()).toBeNull();
        click(toggle());
        expect(presets()[1]?.getAttribute('aria-pressed')).toBe('true');
        expect(presets()[1]?.classList).toContain('duc-datepicker__preset--chosen');
        expect(presets()[0]?.getAttribute('aria-pressed')).toBe('false');
        warn.mockRestore();
    });

    it('a range’s: both ends at once', () => {
        const host = setup(RangeHost);
        host.presets.set([datePresets.lastDays(7), datePresets.thisMonth()]);
        render();
        click(toggle());
        click(one('.duc-datepicker__preset'));
        expect(host.stay.value).toEqual({ start: date(6, 4), end: date(6, 10) });
        expect(dialog()).toBeNull();
    });
});

@Component({
    imports: [...FIELD, ReactiveFormsModule, Datepicker, DatepickerInput, DatepickerToggle],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Shifts</label>
            <durusu-input-group>
                <input
                    id="input"
                    durusuInput
                    datepickerInput
                    selectionMode="multiple"
                    [formControl]="control"
                    [min]="min()"
                />
                <durusu-datepicker-toggle inputGroupAddon />
            </durusu-input-group>
            <durusu-datepicker />
        </durusu-field>
        <button id="outside">Outside</button>
    `
})
class Several {
    readonly control = new FormControl<readonly PlainDate[] | null>([]);
    readonly min = signal<PlainDate | null>(null);
}

describe('several dates', () => {
    it('each pick adds a day or takes it away; the panel stays open; the days in order', () => {
        const host = setup(Several);
        click(toggle());
        expect(dialog()?.getAttribute('aria-label')).toBe('Choose dates');
        click(day(18));
        click(day(4));
        click(day(25));
        expect(host.control.value).toEqual([date(6, 4), date(6, 18), date(6, 25)]);
        expect(input().value).toBe('7/4/2025, 7/18/2025, 7/25/2025');
        expect(dialog()).not.toBeNull();
        click(day(18));
        expect(host.control.value).toEqual([date(6, 4), date(6, 25)]);
        click(one('#outside'));
        expect(dialog()).toBeNull();
    });

    it('types them with the separator; one that is no day is the parse error', () => {
        const host = setup(Several);
        type(input(), '7/14/2025, 7/1/2025,7/14/2025');
        expect(host.control.value).toEqual([date(6, 1), date(6, 14)]);
        type(input(), '7/14/2025, soon');
        expect(host.control.value).toBeNull();
        expect(host.control.hasError('datepickerParse')).toBe(true);
        type(input(), '');
        expect(host.control.value).toEqual([]);
    });

    it('a form value that holds something else is the parse error, never dropped', () => {
        const host = setup(Several);
        for (const wrong of ['soon', ['2025-07-14', 'soon'], 7]) {
            host.control.setValue(wrong as never);
            expect(host.control.hasError('datepickerParse'), String(wrong)).toBe(true);
        }
        host.control.setValue(null);
        expect(host.control.errors).toBeNull();
    });

    it('at rest shows the dates that fit, and counts again as the input is laid out and resized', () => {
        installResizeObserverMock();
        // Each character is 10px wide.
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
            measureText: (text: string) => ({ width: text.length * 10 })
        } as never);
        const width = vi.spyOn(HTMLInputElement.prototype, 'clientWidth', 'get');
        const host = setup(Several);
        host.control.setValue([date(6, 1), date(6, 2), date(6, 3)]);
        expect(input().value).toBe('7/1/2025, 7/2/2025, 7/3/2025');
        width.mockReturnValue(190);
        resize(input());
        expect(input().value).toBe('7/1/2025 +2 more');
        expect(input().title).toBe('7/1/2025, 7/2/2025, 7/3/2025');
        width.mockReturnValue(400);
        resize(input());
        expect(input().value).toBe('7/1/2025, 7/2/2025, 7/3/2025');
        // Never while it is typed in.
        width.mockReturnValue(190);
        input().focus();
        input().value = '7/1/2025, 7/';
        resize(input());
        expect(input().value).toBe('7/1/2025, 7/');
        vi.restoreAllMocks();
        uninstallResizeObserverMock();
    });

    it('checks each day against the limits', () => {
        const host = setup(Several);
        host.min.set(date(6, 10));
        render();
        host.control.setValue([date(6, 1), date(6, 20)]);
        expect(host.control.errors).toEqual({
            datepickerMin: { min: date(6, 10), actual: date(6, 1) }
        });
    });
});

@Component({
    imports: [...FIELD, ReactiveFormsModule, Datepicker, DatepickerInput, DatepickerToggle],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Meeting</label>
            <durusu-input-group>
                <input
                    id="input"
                    durusuInput
                    datepickerInput
                    [withTime]="withTime()"
                    [dateFilter]="filter()"
                    [formControl]="control"
                />
                <durusu-datepicker-toggle inputGroupAddon />
            </durusu-input-group>
            <durusu-datepicker
                [times]="times()"
                [timeInterval]="interval()"
                [presets]="presets()"
            />
        </durusu-field>
    `
})
class DateTime {
    readonly control = new FormControl<PlainDateTime | Date | null>(null);
    readonly times = signal<readonly string[] | null>(null);
    readonly withTime = signal(true);
    readonly filter = signal<CalendarDateFilter | null>(null);
    readonly interval = signal<number | string | undefined>(undefined);
    readonly presets = signal<readonly DatePreset[]>([]);
}

const times = () =>
    Array.from(document.querySelectorAll<HTMLElement>('.duc-datepicker__times [role="option"]'));
const time = (label: string) => {
    const found = times().find(each => each.textContent?.trim() === label);
    if (!found) throw Error(`No time ${label}`);
    return found;
};

describe('a date and a time', () => {
    it('lists the times beside the calendar, as option rows: a day, then a time, and it closes', () => {
        const host = setup(DateTime);
        click(toggle());
        expect(dialog()?.getAttribute('aria-label')).toBe('Choose a date and time');
        expect(one('.duc-datepicker__times').getAttribute('role')).toBe('listbox');
        expect(one('.duc-datepicker__times').getAttribute('aria-label')).toBe('Times');
        expect(times()).toHaveLength(48);
        expect(times()[0]?.tagName).toBe('DURUSU-OPTION');
        click(day(14));
        expect(host.control.value).toBe('2025-07-14T00:00');
        expect(dialog()).not.toBeNull();
        click(time('10:30 AM'));
        expect(host.control.value).toBe('2025-07-14T10:30');
        expect(input().value).toBe('7/14/2025 10:30 AM');
        expect(dialog()).toBeNull();
    });

    it('a time first takes the day the calendar is on', () => {
        const host = setup(DateTime);
        click(toggle());
        click(time('9:00 AM'));
        expect(host.control.value).toBe('2025-07-10T09:00');
    });

    it('opens on the value: its day chosen, its time chosen and the list’s one tab stop', () => {
        const host = setup(DateTime);
        host.control.setValue('2025-07-14T15:00');
        render();
        click(toggle());
        expect(active().classList).toContain('duc-calendar__cell--selected');
        expect(time('3:00 PM').getAttribute('aria-selected')).toBe('true');
        expect(time('3:00 PM').getAttribute('tabindex')).toBe('0');
        expect(times().filter(each => each.getAttribute('tabindex') === '0')).toHaveLength(1);
    });

    it('the keys move through the times; Enter picks', () => {
        const host = setup(DateTime);
        host.control.setValue('2025-07-14T15:00');
        render();
        click(toggle());
        const list = one('.duc-datepicker__times');
        time('3:00 PM').focus();
        key(list, 'ArrowDown');
        expect(document.activeElement).toBe(time('3:30 PM'));
        key(list, 'Enter');
        expect(host.control.value).toBe('2025-07-14T15:30');
    });

    it('lists the times given instead', () => {
        const host = setup(DateTime);
        host.times.set(['13:00', '09:30']);
        render();
        click(toggle());
        expect(times().map(each => each.textContent?.trim())).toEqual(['9:30 AM', '1:00 PM']);
    });

    it('types a day and a time; a day alone keeps the time', () => {
        const host = setup(DateTime);
        type(input(), '7/14/2025 2:30 pm');
        expect(host.control.value).toBe('2025-07-14T14:30');
        type(input(), '7/20/2025');
        expect(host.control.value).toBe('2025-07-20T14:30');
        type(input(), '7/20/2025 later');
        expect(host.control.hasError('datepickerParse')).toBe(true);
    });

    it('takes a Date from the form', () => {
        const host = setup(DateTime);
        host.control.setValue(new Date(2025, 6, 14, 8, 15));
        render();
        expect(input().value).toBe('7/14/2025 8:15 AM');
    });
});

@Component({
    imports: [...FIELD, ReactiveFormsModule, Datepicker, DatepickerInput, DatepickerToggle],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field id="first">
            <label fieldLabel>Out</label>
            <durusu-input-group>
                <input durusuInput datepickerInput [formControl]="out" />
                <durusu-datepicker-toggle inputGroupAddon />
            </durusu-input-group>
            <durusu-datepicker />
        </durusu-field>
        <durusu-field id="second">
            <label fieldLabel>Back</label>
            <durusu-input-group>
                <input durusuInput datepickerInput [formControl]="back" />
                <durusu-datepicker-toggle inputGroupAddon />
            </durusu-input-group>
            <durusu-datepicker />
        </durusu-field>
        <durusu-field id="third">
            <label fieldLabel>No picker</label>
            <durusu-input-group>
                <input durusuInput datepickerInput />
                <durusu-datepicker-toggle inputGroupAddon />
            </durusu-input-group>
        </durusu-field>
    `
})
class TwoFields {
    readonly out = new FormControl<PlainDate | null>(null);
    readonly back = new FormControl<PlainDate | null>(null);
}

describe('a field that changes while its panel is open', () => {
    it('the calendar shows what is typed, and what the form writes', () => {
        const host = setup(Single);
        host.control.setValue(date(6, 14));
        click(toggle());
        const chosen = () => labelOf(one('[role="gridcell"][aria-selected="true"] button'));
        expect(chosen()).toBe('14');
        type(input(), '9/3/2025');
        expect(periodText()).toBe('September 2025');
        expect(chosen()).toBe('3');
        host.control.setValue(date(1, 20));
        render();
        expect(periodText()).toBe('February 2025');
        expect(chosen()).toBe('20');
    });

    it('a pick that waits for Apply gives way to a newer value, and Cancel leaves the value', () => {
        const host = setup(RangeHost);
        host.actions.set(true);
        host.stay.setValue({ start: date(6, 1), end: date(6, 3) });
        render();
        click(toggle());
        click(day(10));
        click(day(12));
        type(end(), '7/5/2025');
        click(one('#apply'));
        expect(host.stay.value).toEqual({ start: date(6, 1), end: date(6, 5) });
    });

    it('closes once the picker is disabled, by its input or its own', () => {
        const host = setup(Single);
        click(toggle());
        host.control.disable();
        render();
        expect(dialog()).toBeNull();
        host.control.enable();
        render();
        click(toggle());
        expect(dialog()).not.toBeNull();
        host.pickerDisabled.set(true);
        render();
        expect(dialog()).toBeNull();
    });
});

describe('an input that changes what it holds', () => {
    it('keeps the day as the time comes and goes, and tells the form', () => {
        const host = setup(DateTime);
        host.control.setValue('2025-07-14T10:30');
        host.withTime.set(false);
        render();
        expect(input().value).toBe('7/14/2025');
        expect(host.control.value).toBe('2025-07-14');
        host.withTime.set(true);
        render();
        expect(input().value).toBe('7/14/2025 12:00 AM');
        expect(host.control.value).toBe('2025-07-14T00:00');
    });

    it('reads a value written in the same turn', () => {
        const host = setup(DateTime);
        host.withTime.set(false);
        render();
        host.withTime.set(true);
        host.control.setValue('2025-07-14T10:30');
        render();
        expect(host.control.value).toBe('2025-07-14T10:30');
        expect(input().value).toBe('7/14/2025 10:30 AM');
    });

    it('does not touch the form as it first renders', () => {
        const host = setup(DateTime);
        expect(host.control.pristine).toBe(true);
        host.control.setValue('2025-07-14T10:30');
        render();
        expect(host.control.pristine).toBe(true);
    });
});

describe('days that cannot be picked', () => {
    const july14 = (refused: PlainDate) => refused !== date(6, 14);

    it('a preset of one is disabled', () => {
        const host = setup(Single);
        host.max.set(date(6, 10));
        host.presets.set([datePresets.today(), datePresets.inDays(1, 'Tomorrow')]);
        render();
        click(toggle());
        const [today, tomorrow] = Array.from(
            document.querySelectorAll<HTMLButtonElement>('.duc-datepicker__preset')
        );
        expect(today?.disabled).toBe(false);
        expect(tomorrow?.disabled).toBe(true);
    });

    it('a time picked while the calendar is on one waits for another day', () => {
        const host = setup(DateTime);
        host.filter.set(july14);
        host.control.setValue(null);
        render();
        click(toggle());
        while (labelOf(active()) !== '14') key(active(), 'ArrowRight');
        click(time('9:30 AM'));
        expect(host.control.value).toBeNull();
        expect(dialog()).not.toBeNull();
        click(day(15));
        expect(host.control.value).toBe('2025-07-15T09:30');
        expect(dialog()).toBeNull();
    });
});

describe('a held key', () => {
    it('picks once in the calendar and in the times', () => {
        const host = setup(DateTime);
        click(toggle());
        key(active(), 'Enter', { repeat: true });
        expect(host.control.value).toBeNull();
        key(one('.duc-datepicker__times'), 'Enter', { repeat: true });
        expect(host.control.value).toBeNull();
    });

    it('that picked the last of a value does not press the form’s button', () => {
        setup(Single);
        click(toggle());
        key(active(), 'Enter');
        expect(document.activeElement).toBe(input());
        expect(key(input(), 'Enter', { repeat: true }).defaultPrevented).toBe(true);
        expect(key(input(), 'Enter').defaultPrevented).toBe(false);
    });
});

describe('the ends of a range', () => {
    it('emit as an input does, and a pick only where a day changes', () => {
        const host = setup(RangeHost);
        type(start(), '7/1/2025');
        start().dispatchEvent(new Event('change', { bubbles: true }));
        expect(host.events).toEqual(['start input 2025-07-01', 'start change 2025-07-01']);
        click(toggle());
        click(day(5));
        expect(host.events.slice(2)).toEqual(['end input 2025-07-05', 'end change 2025-07-05']);
    });
});

describe('an interval that is no length', () => {
    it('warns, and the config’s is used', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const host = setup(DateTime);
        host.interval.set('soon');
        render();
        click(toggle());
        expect(times()).toHaveLength(48);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('"soon"'));
        warn.mockRestore();
    });
});

describe('a date and a time where there is little room', () => {
    const arrangement = () =>
        ['presets-above', 'times-below'].filter(each =>
            panel()?.classList.contains(`duc-datepicker__panel--${each}`)
        );

    it('the presets move over the calendar first, then the times under it', () => {
        withRoom(1200, resize => {
            const host = setup(DateTime);
            host.presets.set([datePresets.today()]);
            render();
            click(toggle());
            expect(arrangement()).toEqual([]);
            resize(640);
            expect(arrangement()).toEqual(['presets-above']);
            resize(500);
            expect(arrangement()).toEqual(['presets-above', 'times-below']);
            resize(1200);
            expect(arrangement()).toEqual([]);
        });
    });
});

describe('finding each other in a field', () => {
    const inField = (id: string, selector: string) => one(`#${id} ${selector}`);

    it('the input and the toggle open their own field’s picker, no reference needed', () => {
        const host = setup(TwoFields);
        click(inField('second', '.duc-datepicker-toggle__button'));
        expect(
            inField('second', '.duc-datepicker-toggle__button').getAttribute('aria-controls')
        ).toBe(dialog()?.id);
        expect(
            inField('first', '.duc-datepicker-toggle__button').getAttribute('aria-expanded')
        ).toBe('false');
        click(day(14));
        expect(host.back.value).toBe(date(6, 14));
        expect(host.out.value).toBeNull();
    });

    it('a field with no picker: the toggle is off', () => {
        setup(TwoFields);
        expect(
            (inField('third', '.duc-datepicker-toggle__button') as HTMLButtonElement).disabled
        ).toBe(true);
    });
});

describe('DatepickerModule', () => {
    it('brings the picker, its inputs, the toggle and the actions; the calendar is its own', () => {
        @Component({
            imports: [DatepickerModule, Calendar],
            template: `
                <input id="input" aria-label="Day" [datepickerInput]="picker" />
                <durusu-datepicker-toggle [for]="picker" />
                <durusu-datepicker #picker />
                <durusu-calendar />
            `
        })
        class ModuleHost {}
        setup(ModuleHost);
        click(toggle());
        click(day(14));
        expect(input().value).toBe('7/14/2025');
        expect(document.querySelectorAll('durusu-calendar')).toHaveLength(1);
    });
});

const here = (path: string) => resolve(dirname(fileURLToPath(import.meta.url)), path);
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the datepicker stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./datepicker.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-datepicker-[a-z0-9-]+\)/);
    });

    it('reads the PDF’s values by the system’s names, as the select’s panel does', () => {
        for (const reference of [
            'var(--duc-datepicker-panel-border-radius, var(--duc-panel-border-radius, var(--durusu-sys-radius-xl)))',
            'var(--duc-datepicker-panel-padding, 16px)',
            'var(--duc-datepicker-panel-offset, var(--duc-panel-offset, 2px))',
            'var(--duc-datepicker-panel-elevation-shadow, var(--duc-panel-elevation-shadow, var(--durusu-sys-elevation-2)))',
            'var(--duc-datepicker-dialog-elevation-shadow, var(--durusu-sys-elevation-5))',
            'var(--duc-datepicker-panel-background-color, var(--duc-panel-background-color, var(--durusu-sys-surface-overlay)))',
            'var(--duc-datepicker-panel-border-color, var(--duc-panel-border-color, var(--durusu-sys-outline-subtle)))',
            'var(--duc-datepicker-divider-color, var(--durusu-sys-outline-subtle))',
            'var(--duc-datepicker-scrim-color, var(--durusu-sys-scrim))',
            'var(--duc-datepicker-actions-gap, 8px)',
            'var(--duc-datepicker-range-gap, 4px)',
            'var(--duc-datepicker-separator-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-datepicker-enter-duration, var(--durusu-sys-duration-150))',
            'var(--duc-datepicker-enter-easing, var(--durusu-sys-easing-enter))',
            'var(--duc-datepicker-exit-duration, var(--durusu-sys-duration-80))'
        ]) {
            expect(css, reference).toContain(reference);
        }
        // Draft names the system does not have.
        expect(css).not.toMatch(
            /--durusu-sys-(text|text-muted|fill-primary|border|border-subtle)\)/
        );
        expect(css).not.toContain('durusu-divider');
    });

    it('the times scroll at the surface’s end edge, and sit under the calendar with no room beside it', () => {
        expect(css).toMatch(
            /\.duc-datepicker__times \{[^}]*inset-inline-end: calc\(-1 \* var\(--duc-datepicker-panel-padding, 16px\)\)/
        );
        expect(css).toMatch(
            /\.duc-datepicker__panel--times-below \.duc-datepicker__times-column \{[^}]*block-size: var\(--duc-datepicker-times-height, 12rem\)/
        );
    });

    it('a dialog sizes the calendar’s days through the calendar’s own tokens', () => {
        expect(css).toMatch(
            /\.duc-datepicker__panel--dialog[^{]*\{[^}]*--duc-calendar-day-size: var\(--duc-datepicker-dialog-day-size/
        );
    });
});

describe('datepicker overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;
    const themeOnly = (body: string) =>
        compileString(`@use 'datepicker/datepicker-theme' as datepicker;\n${body}`, options).css;

    it('writes a known token on the selector it is in', () => {
        const css = themed(
            `.brand-pane { @include durusu.datepicker-overrides((panel-border-radius: 0)); }`
        );
        expect(css).toMatch(/\.brand-pane[^{]*\{\s*--duc-datepicker-panel-border-radius: 0/);
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of [
            'panel-radius',
            'panel-elevation',
            'dialog-cell-size',
            'backdrop-color',
            'duration'
        ]) {
            expect(
                () => themeOnly(`.t { @include datepicker.overrides((${unknown}: 0)); }`),
                unknown
            ).toThrow(/is not one of the component's tokens/);
        }
    }, 30_000);
});

describe('in an input group', () => {
    @Component({
        imports: [...FIELD, InputGroupModule, ReactiveFormsModule, DatepickerModule],
        changeDetection: ChangeDetectionStrategy.OnPush,
        template: `
            <durusu-input-group>
                <input id="input" durusuInput datepickerInput [formControl]="control" />
                <durusu-datepicker-toggle inputGroupAddon />
                <durusu-datepicker />
            </durusu-input-group>
        `
    })
    class Grouped {
        readonly control = new FormControl<PlainDate | null>(date(6, 1));
    }

    @Component({
        imports: [...FIELD, InputGroupModule, ReactiveFormsModule, DatepickerModule],
        changeDetection: ChangeDetectionStrategy.OnPush,
        template: `
            <durusu-field>
                <label fieldLabel>Start</label>
                <durusu-input-group>
                    <input id="input" durusuInput datepickerInput [formControl]="control" />
                    <durusu-datepicker-toggle inputGroupAddon />
                </durusu-input-group>
                <durusu-datepicker />
            </durusu-field>
        `
    })
    class GroupedInField {
        readonly control = new FormControl<PlainDate | null>(date(6, 1));
    }

    it('the toggle and the input find the picker written in the group', () => {
        const host = setup(Grouped);
        expect(toggle().disabled).toBe(false);
        click(toggle());
        expect(dialog()).not.toBeNull();
        click(day(14));
        expect(host.control.value).toEqual(date(6, 14));
    });

    it('and the picker of the field round the group, which the label names', () => {
        const host = setup(GroupedInField);
        click(toggle());
        expect(
            dialog()?.getAttribute('aria-labelledby') ?? dialog()?.getAttribute('aria-label')
        ).not.toBeNull();
        click(day(20));
        expect(host.control.value).toEqual(date(6, 20));
    });
});
