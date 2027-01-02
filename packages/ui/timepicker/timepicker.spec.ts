// @vitest-environment jsdom

import {
    ChangeDetectionStrategy,
    Component,
    EnvironmentProviders,
    Provider,
    signal,
    viewChild
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { form, FormField as SignalFormField, required } from '@angular/forms/signals';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { provideMotionConfig } from '@durusu/base/motion';
import { DateLocale, PlainTime, TimeClock } from '@durusu/base/datetime';
import { FieldModule } from '@durusu/ui/field';
import { InputModule } from '@durusu/ui/input';
import { InputGroupModule } from '@durusu/ui/input-group';
import { Timepicker } from './timepicker';
import { provideTimepickerConfig, provideTimepickerLabels } from './timepicker-config';
import { TimepickerInput } from './timepicker-input';
import { TimepickerModule } from './timepicker-module';
import { TimepickerFilter, TimepickerTime } from './timepicker-host';
import { TimepickerToggle } from './timepicker-toggle';

const PROVIDERS: (Provider | EnvironmentProviders)[] = [
    provideMotionConfig({ animationsDisabled: true })
];

/** Creates a `Date` at the given time. */
const at = (hours: number, minutes = 0, seconds = 0, day = 10) =>
    new Date(2025, 6, day, hours, minutes, seconds);

const FIELD = [InputGroupModule, FieldModule, InputModule];

@Component({
    imports: [...FIELD, ReactiveFormsModule, Timepicker, TimepickerInput, TimepickerToggle],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Start</label>
            <durusu-input-group>
                <input
                    id="input"
                    durusuInput
                    timepickerInput
                    [formControl]="control"
                    [min]="min()"
                    [max]="max()"
                    [timeFilter]="filter()"
                    (timeChange)="changes.push($event)"
                />
                <durusu-timepicker-toggle inputGroupAddon />
            </durusu-input-group>
            <durusu-timepicker
                #picker
                [interval]="interval()"
                [times]="times()"
                [clock]="clock()"
                [showSeconds]="showSeconds()"
                [disabled]="pickerDisabled()"
                (timeSelected)="selected.push($event)"
                (opened)="opens = opens + 1"
                (closed)="closes = closes + 1"
            />
        </durusu-field>
        <button id="outside" type="button">Elsewhere</button>
    `
})
class Single {
    readonly picker = viewChild.required<Timepicker>('picker');
    readonly control = new FormControl<PlainTime | Date | string | null>(null);
    readonly min = signal<TimepickerTime | null>(null);
    readonly max = signal<TimepickerTime | null>(null);
    readonly filter = signal<TimepickerFilter | null>(null);
    readonly interval = signal<number | string | undefined>(undefined);
    readonly times = signal<readonly TimepickerTime[] | null>(null);
    readonly clock = signal<TimeClock | undefined>(undefined);
    readonly showSeconds = signal<boolean | undefined>(undefined);
    readonly pickerDisabled = signal<boolean | undefined>(undefined);
    readonly changes: (PlainTime | null)[] = [];
    readonly selected: PlainTime[] = [];
    opens = 0;
    closes = 0;
}

let fixture: ComponentFixture<unknown>;

function setup<Host>(component: new () => Host, providers: Provider[] = []): Host {
    TestBed.resetTestingModule();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(at(9, 40));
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
    vi.restoreAllMocks();
    fixture?.destroy();
    for (const element of Array.from(document.body.children)) element.remove();
});

function render(): void {
    fixture.detectChanges();
    TestBed.tick();
}

function one<Target extends HTMLElement = HTMLElement>(
    selector: string,
    within: ParentNode = document
): Target {
    const element = within.querySelector<Target>(selector);
    if (!element) throw Error(`No ${selector}`);
    return element;
}

const input = () => one<HTMLInputElement>('#input');
const toggle = () => one<HTMLButtonElement>('.duc-timepicker-toggle__button');
const list = () => document.querySelector<HTMLElement>('.duc-timepicker__list');
const rows = () =>
    Array.from(document.querySelectorAll<HTMLElement>('.duc-timepicker__list [role="option"]'));
const labels = () => rows().map(each => each.textContent?.trim());
const row = (label: string) => {
    const found = rows().find(each => each.textContent?.trim() === label);
    if (!found) throw Error(`No row ${label}`);
    return found;
};
const active = () => {
    const id = input().getAttribute('aria-activedescendant');
    return id ? document.getElementById(id)?.textContent?.trim() : null;
};
const faded = () =>
    rows()
        .filter(each => each.getAttribute('aria-disabled') === 'true')
        .map(each => each.textContent?.trim());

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

describe('the timepicker', () => {
    it('is a combobox for a listbox the field’s label names', () => {
        setup(Single);
        expect(input().getAttribute('role')).toBe('combobox');
        expect(input().getAttribute('aria-haspopup')).toBe('listbox');
        expect(input().getAttribute('aria-expanded')).toBe('false');
        click(toggle());
        const box = list();
        expect(box?.getAttribute('role')).toBe('listbox');
        const labelledBy = box?.getAttribute('aria-labelledby') ?? '';
        expect(document.getElementById(labelledBy)?.textContent).toContain('Start');
        expect(box?.getAttribute('aria-label')).toBeNull();
        expect(input().getAttribute('aria-expanded')).toBe('true');
        expect(input().getAttribute('aria-controls')).toBe(box?.id);
        expect(toggle().getAttribute('aria-controls')).toBe(box?.id);
    });

    it('lists the day every half hour, as the locale writes it', () => {
        setup(Single);
        click(toggle());
        expect(rows()).toHaveLength(48);
        expect(labels().slice(0, 3)).toEqual(['12:00 AM', '12:30 AM', '1:00 AM']);
        expect(labels().slice(-1)[0]).toBe('11:30 PM');
    });

    it('marks the time held: checked, active, and the input’s active descendant', () => {
        const host = setup(Single);
        host.control.setValue('14:30');
        render();
        click(toggle());
        expect(row('2:30 PM').classList).toContain('duc-option--selected');
        expect(active()).toBe('2:30 PM');
        expect(rows().filter(each => each.classList.contains('duc-option--selected'))).toHaveLength(
            1
        );
    });
});

describe('opening and closing', () => {
    it('opens on a click in the input, the toggle, or Alt+Down Arrow, with focus left in the input', () => {
        const host = setup(Single);
        input().focus();
        click(input());
        expect(list()).not.toBeNull();
        expect(document.activeElement).toBe(input());
        key(input(), 'ArrowUp', { altKey: true });
        expect(list()).toBeNull();
        key(input(), 'ArrowDown', { altKey: true });
        expect(list()).not.toBeNull();
        expect(active()).toBeNull();
        click(toggle());
        expect(list()).toBeNull();
        click(toggle());
        expect(document.activeElement).toBe(input());
        expect(host.opens).toBe(3);
    });

    it('a press on the toggle or in the list keeps focus in the input', () => {
        setup(Single);
        input().focus();
        const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
        toggle().dispatchEvent(press);
        expect(press.defaultPrevented).toBe(true);
        click(toggle());
        const inList = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
        row('3:00 AM').dispatchEvent(inList);
        expect(inList.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(input());
    });

    it('Escape closes, and goes no further; closed, it is the page’s', () => {
        setup(Single);
        const outer = vi.fn();
        click(input());
        document.body.addEventListener('keydown', outer);
        expect(key(input(), 'Escape').defaultPrevented).toBe(true);
        expect(list()).toBeNull();
        expect(outer).not.toHaveBeenCalled();
        key(input(), 'Escape');
        expect(outer).toHaveBeenCalledTimes(1);
        document.body.removeEventListener('keydown', outer);
    });

    it('closes as focus goes to another control, or on Tab; not on a click in the field', () => {
        setup(Single);
        input().focus();
        click(input());
        click(input());
        expect(list()).not.toBeNull();
        one('#outside').focus();
        render();
        expect(list()).toBeNull();
        input().focus();
        click(input());
        key(input(), 'Tab');
        expect(list()).toBeNull();
    });

    it('does not open with no input, and says so', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({ imports: [Timepicker], template: `<durusu-timepicker #picker />` })
        class Alone {
            readonly picker = viewChild.required<Timepicker>('picker');
        }
        const host = setup(Alone);
        host.picker().open();
        render();
        expect(host.picker().panelOpen()).toBe(false);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('no input'));
    });
});

describe('picking', () => {
    it('a click picks: a plain time, its text, the list closed, the caret after it', () => {
        const host = setup(Single);
        click(toggle());
        click(row('2:30 PM'));
        expect(host.control.value).toBe('14:30');
        expect(input().value).toBe('2:30 PM');
        expect(list()).toBeNull();
        expect(document.activeElement).toBe(input());
        expect(input().selectionStart).toBe(7);
        expect(host.selected).toEqual(['14:30']);
        expect(host.changes).toEqual(['14:30']);
    });

    it('a Date from the form is read for its time of day; a pick is a plain time', () => {
        const host = setup(Single);
        host.control.setValue(at(16, 30));
        render();
        expect(input().value).toBe('4:30 PM');
        click(toggle());
        expect(active()).toBe('4:30 PM');
        click(row('5:00 PM'));
        expect(host.control.value).toBe('17:00');
    });

    it('a signal form: the pick lands in the model, and the required rule marks the field', async () => {
        @Component({
            imports: [...FIELD, SignalFormField, Timepicker, TimepickerInput, TimepickerToggle],
            template: `
                <durusu-field>
                    <label fieldLabel>Start</label>
                    <durusu-input-group>
                        <input id="input" durusuInput timepickerInput [formField]="shift.start" />
                        <durusu-timepicker-toggle inputGroupAddon />
                    </durusu-input-group>
                    <durusu-timepicker />
                </durusu-field>
            `
        })
        class SignalForm {
            readonly model = signal<{ start: PlainTime | null }>({ start: null });
            readonly shift = form(this.model, path => required(path.start));
        }
        const host = setup(SignalForm);
        await fixture.whenStable();
        render();
        expect(host.shift.start().invalid()).toBe(true);
        click(toggle());
        click(row('10:00 AM'));
        expect(host.model().start).toBe('10:00');
        expect(host.shift.start().invalid()).toBe(false);
    });
});

describe('the keyboard', () => {
    it('Down Arrow opens on the next time from now; Up Arrow on the one before', () => {
        setup(Single);
        key(input(), 'ArrowDown');
        expect(active()).toBe('10:00 AM');
        key(input(), 'Escape');
        key(input(), 'ArrowUp');
        expect(active()).toBe('9:30 AM');
    });

    it('from the time held the arrows go on from it, round midnight', () => {
        const host = setup(Single);
        host.control.setValue('23:30');
        render();
        key(input(), 'ArrowDown');
        expect(active()).toBe('11:30 PM');
        key(input(), 'ArrowDown');
        expect(active()).toBe('12:00 AM');
        key(input(), 'ArrowUp');
        key(input(), 'ArrowUp');
        expect(active()).toBe('11:00 PM');
    });

    it('Page Down and Page Up move four times, stopping at the ends', () => {
        const host = setup(Single);
        host.control.setValue('22:00');
        render();
        key(input(), 'ArrowDown');
        key(input(), 'PageDown');
        expect(active()).toBe('11:30 PM');
        key(input(), 'PageUp');
        expect(active()).toBe('9:30 PM');
    });

    it('Enter picks the time the arrows chose, and does not submit', () => {
        const host = setup(Single);
        key(input(), 'ArrowDown');
        key(input(), 'ArrowDown');
        expect(key(input(), 'Enter').defaultPrevented).toBe(true);
        expect(host.control.value).toBe('10:30');
        expect(list()).toBeNull();
    });

    it('Enter with nothing chosen by the arrows: what is typed stands; closed, Enter is the form’s', () => {
        const host = setup(Single);
        click(input());
        type(input(), '9:10');
        expect(key(input(), 'Enter').defaultPrevented).toBe(true);
        expect(host.control.value).toBe('09:10');
        expect(list()).toBeNull();
        expect(key(input(), 'Enter').defaultPrevented).toBe(false);
    });

    it('a held Enter that closed the list does not go on to submit the form', () => {
        const host = setup(Single);
        key(input(), 'ArrowDown');
        key(input(), 'Enter');
        const picked = host.control.value;
        expect(key(input(), 'Enter', { repeat: true }).defaultPrevented).toBe(true);
        expect(host.control.value).toBe(picked);
    });

    it('Home, End and Space are the text’s', () => {
        setup(Single);
        click(input());
        for (const name of ['Home', 'End', ' '])
            expect(key(input(), name).defaultPrevented, name).toBe(false);
    });

    it('a time typed that is listed is marked; one that is not, none', () => {
        setup(Single);
        click(input());
        type(input(), '2:30p');
        expect(active()).toBe('2:30 PM');
        type(input(), '2:40p');
        expect(active()).toBeNull();
    });
});

describe('typing', () => {
    it('reads times as people write them, and writes them back as the locale does', () => {
        const host = setup(Single);
        for (const [text, value] of [
            ['9', '09:00'],
            ['930', '09:30'],
            ['9:30 pm', '21:30'],
            ['930p', '21:30'],
            ['14h30', '14:30'],
            ['12a', '00:00']
        ] as const) {
            type(input(), text);
            expect(host.control.value, text).toBe(value);
        }
        blur(input());
        expect(input().value).toBe('12:00 AM');
    });

    it('text that is no time: null, a parse error, and the text left to mend', () => {
        const host = setup(Single);
        type(input(), 'soon');
        expect(host.control.value).toBeNull();
        expect(host.control.errors).toEqual({ timepickerParse: { text: 'soon' } });
        blur(input());
        expect(input().value).toBe('soon');
    });

    it('takes a time from the form as a server writes it: HH:mm, or a date-time’s', () => {
        const host = setup(Single);
        host.control.setValue('9:05');
        render();
        expect(input().value).toBe('9:05 AM');
        host.control.setValue('2026-11-07T18:45');
        render();
        expect(input().value).toBe('6:45 PM');
    });

    it('on a 24-hour clock, or with seconds: the input and the list alike', () => {
        const host = setup(Single);
        host.clock.set('24h');
        host.showSeconds.set(true);
        host.control.setValue('21:30:15');
        render();
        expect(input().value).toBe('21:30:15');
        click(toggle());
        expect(labels().slice(0, 2)).toEqual(['00:00:00', '00:30:00']);
    });

    it('in another locale, the text and the list change with it', () => {
        const host = setup(Single);
        host.control.setValue('21:30');
        render();
        TestBed.inject(DateLocale).setLocale('en-GB');
        render();
        expect(input().value).toBe('21:30');
        click(toggle());
        expect(labels()[1]).toBe('00:30');
    });
});

describe('the times listed', () => {
    it('at an interval of minutes, or of hours, minutes and seconds', () => {
        const host = setup(Single);
        host.interval.set(15);
        render();
        click(toggle());
        expect(rows()).toHaveLength(96);
        click(toggle());
        host.interval.set('1h30m');
        render();
        click(toggle());
        expect(labels().slice(0, 3)).toEqual(['12:00 AM', '1:30 AM', '3:00 AM']);
    });

    it('an interval that is no length warns, and the config’s is used', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const host = setup(Single);
        host.interval.set('soon');
        render();
        click(toggle());
        expect(rows()).toHaveLength(48);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('"soon"'));
    });

    it('the times given instead: sorted, once each, within the limits', () => {
        const host = setup(Single);
        host.times.set(['17:00', '09:00', at(12, 30), '09:00', '07:00']);
        host.min.set('08:00');
        render();
        click(toggle());
        expect(labels()).toEqual(['9:00 AM', '12:30 PM', '5:00 PM']);
    });
});

describe('limits', () => {
    it('min and max bound the list, and validate what is typed', () => {
        const host = setup(Single);
        host.min.set('09:00');
        host.max.set(at(17, 0));
        render();
        click(toggle());
        expect(labels()[0]).toBe('9:00 AM');
        expect(labels().slice(-1)[0]).toBe('5:00 PM');
        type(input(), '8:00');
        expect(host.control.errors).toEqual({
            timepickerMin: { min: '09:00:00', actual: '08:00' }
        });
        type(input(), '17:30');
        expect(host.control.errors).toEqual({
            timepickerMax: { max: '17:00:00', actual: '17:30' }
        });
    });

    it('the filter fades a time, the arrows pass it, and typing it is an error', () => {
        const host = setup(Single);
        host.filter.set(time => time !== '10:00');
        render();
        click(toggle());
        expect(faded()).toEqual(['10:00 AM']);
        key(input(), 'ArrowDown');
        expect(active()).toBe('10:30 AM');
        type(input(), '10:00');
        expect(host.control.errors).toEqual({ timepickerFilter: { actual: '10:00' } });
    });

    it('limits that leave no time: the list says so', () => {
        const host = setup(Single);
        host.min.set('18:00');
        host.max.set('09:00');
        render();
        click(toggle());
        expect(list()).toBeNull();
        expect(one('.duc-timepicker__status').textContent?.trim()).toBe('No times available');
        expect(one('.duc-timepicker__status').getAttribute('role')).toBe('status');
        // There is no list to control.
        expect(input().getAttribute('aria-controls')).toBeNull();
        expect(toggle().getAttribute('aria-controls')).toBeNull();
    });
});

describe('disabled', () => {
    it('by the form: the input, the toggle, and nothing opens', () => {
        const host = setup(Single);
        host.control.disable();
        render();
        expect(toggle().disabled).toBe(true);
        host.picker().open();
        render();
        expect(list()).toBeNull();
    });

    it('the picker alone: the toggle is off, and typing still works', () => {
        const host = setup(Single);
        host.pickerDisabled.set(true);
        render();
        expect(toggle().disabled).toBe(true);
        click(input());
        expect(list()).toBeNull();
        type(input(), '10:15');
        expect(host.control.value).toBe('10:15');
    });

    it('closes when the form disables it while open', () => {
        const host = setup(Single);
        click(toggle());
        host.control.disable();
        render();
        expect(list()).toBeNull();
    });

    it('closes when the picker is disabled while open', () => {
        const host = setup(Single);
        click(toggle());
        expect(list()).not.toBeNull();
        host.pickerDisabled.set(true);
        render();
        expect(list()).toBeNull();
    });
});

describe('config and labels', () => {
    it('take defaults and words from the providers; inputs win', () => {
        const host = setup(Single, [
            provideTimepickerConfig({ clock: '24h', interval: '1h', openOnClick: false }),
            provideTimepickerLabels({ toggle: 'Ouvrir' })
        ]);
        expect(toggle().getAttribute('aria-label')).toBe('Ouvrir');
        click(input());
        expect(list()).toBeNull();
        click(toggle());
        expect(rows()).toHaveLength(24);
        expect(labels()[1]).toBe('01:00');
        click(toggle());
        host.interval.set(30);
        host.clock.set('12h');
        render();
        click(toggle());
        expect(labels()[1]).toBe('12:30 AM');
    });

    it('puts the panel classes on the pane', () => {
        setup(Single, [provideTimepickerConfig({ panelClass: 'brand-times' })]);
        click(toggle());
        expect(list()?.closest('.brand-times')).not.toBeNull();
    });
});

describe('outside a field', () => {
    it('the input and the toggle open the picker they name, and the labels name the list', () => {
        @Component({
            imports: [ReactiveFormsModule, TimepickerModule],
            template: `
                <input id="input" [timepickerInput]="picker" [formControl]="control" />
                <durusu-timepicker-toggle [for]="picker" />
                <durusu-timepicker #picker />
            `
        })
        class Outside {
            readonly control = new FormControl<PlainTime | null>(null);
        }
        const host = setup(Outside);
        click(toggle());
        expect(list()?.getAttribute('aria-label')).toBe('Times');
        click(row('3:00 AM'));
        expect(host.control.value).toBe('03:00');
    });
});

describe('TimepickerModule', () => {
    it('brings the picker, its input and its toggle', () => {
        @Component({
            imports: [...FIELD, TimepickerModule],
            template: `
                <durusu-field>
                    <label fieldLabel>Start</label>
                    <durusu-input-group>
                        <input id="input" durusuInput timepickerInput />
                        <durusu-timepicker-toggle inputGroupAddon />
                    </durusu-input-group>
                    <durusu-timepicker />
                </durusu-field>
            `
        })
        class WithModule {}
        setup(WithModule);
        click(toggle());
        expect(list()).not.toBeNull();
    });
});

const here = (path: string) => resolve(dirname(fileURLToPath(import.meta.url)), path);
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the timepicker stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./timepicker.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-timepicker-[a-z0-9-]+\)/);
    });

    it('reads the select’s panel values by the system’s names', () => {
        for (const reference of [
            'var(--duc-timepicker-panel-background-color, var(--duc-panel-background-color, var(--durusu-sys-surface-overlay)))',
            'var(--duc-timepicker-panel-border-color, var(--duc-panel-border-color, var(--durusu-sys-outline-subtle)))',
            'var(--duc-timepicker-panel-elevation-shadow, var(--duc-panel-elevation-shadow, var(--durusu-sys-elevation-2)))',
            'var(--duc-timepicker-panel-border-radius, var(--duc-panel-border-radius, var(--durusu-sys-radius-lg)))',
            'var(--duc-timepicker-panel-padding, 4px)',
            'var(--duc-timepicker-panel-offset, var(--duc-panel-offset, 2px))',
            'var(--duc-timepicker-status-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-scrollbar-thumb-color, color-mix(in oklch, var(--durusu-sys-on-surface) 18%, transparent))',
            'var(--duc-timepicker-enter-duration, var(--durusu-sys-duration-150))',
            'var(--duc-timepicker-enter-easing, var(--durusu-sys-easing-enter))'
        ]) {
            expect(css, reference).toContain(reference);
        }
        // Token names the system doesn't have.
        expect(css).not.toMatch(
            /--durusu-sys-(text|text-muted|fill-primary|border|border-subtle)\)/
        );
    });

    it('lines the times up, and scrolls natively with no scroll area', () => {
        expect(css).toContain('font-variant-numeric: tabular-nums');
        expect(css).toContain('scrollbar-color');
        expect(css).not.toContain('scroll-area');
    });
});

describe('timepicker overrides', () => {
    const themed = (body: string) =>
        compileString(`@use 'index' as durusu;\n${body}`, sassOptions).css;
    const themeOnly = (body: string) =>
        compileString(`@use 'timepicker/timepicker-theme' as timepicker;\n${body}`, sassOptions)
            .css;

    it('writes a known token on the selector it is in', () => {
        const css = themed(
            `.brand-pane { @include durusu.timepicker-overrides((panel-border-radius: 0)); }`
        );
        expect(css).toMatch(/\.brand-pane[^{]*\{\s*--duc-timepicker-panel-border-radius: 0/);
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of [
            'panel-radius',
            'panel-elevation',
            'option-height',
            'list-gap',
            'cell-width'
        ]) {
            expect(
                () => themeOnly(`.t { @include timepicker.overrides((${unknown}: 0)); }`),
                unknown
            ).toThrow(/is not one of the component's tokens/);
        }
    }, 30_000);
});

describe('in an input group', () => {
    @Component({
        imports: [...FIELD, InputGroupModule, ReactiveFormsModule, TimepickerModule],
        changeDetection: ChangeDetectionStrategy.OnPush,
        template: `
            <durusu-field>
                <label fieldLabel>Start</label>
                <durusu-input-group>
                    <input id="input" durusuInput timepickerInput [formControl]="control" />
                    <durusu-timepicker-toggle inputGroupAddon />
                    <durusu-timepicker />
                </durusu-input-group>
            </durusu-field>
        `
    })
    class Grouped {
        readonly control = new FormControl<PlainTime | null>(null);
    }

    it('the toggle and the input find the picker, and a row writes the time', () => {
        const host = setup(Grouped);
        expect(toggle().disabled).toBe(false);
        click(toggle());
        expect(list()).not.toBeNull();
        click(rows()[0]);
        expect(host.control.value).not.toBeNull();
        expect(input().value).not.toBe('');
    });
});
