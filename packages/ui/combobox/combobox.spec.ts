// @vitest-environment jsdom
// Drives the combobox through the real overlay, field and options. 
// With animations off, each open and close completes at the next render.

import {
    ChangeDetectionStrategy,
    Component,
    EnvironmentProviders,
    Provider,
    signal,
    viewChild
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { form, FormField as SignalFormField, required } from '@angular/forms/signals';
import { LiveAnnouncer } from '@durusu/base/a11y';
import { provideMotionConfig } from '@durusu/base/motion';
import { FieldModule } from '@durusu/ui/field';
import { OptionFilter } from '@durusu/ui/option';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Combobox } from './combobox';
import { provideComboboxConfig, provideComboboxLabels } from './combobox-config';
import { ComboboxCloseReason, ComboboxCreated } from './combobox-types';
import { ComboboxModule } from './combobox-module';

const here = (path: string) => resolve(dirname(fileURLToPath(import.meta.url)), path);

const ANIMATIONS_OFF: EnvironmentProviders = provideMotionConfig({ animationsDisabled: true });

/** Captures announcements without a live region. */
const announced: string[] = [];
const ANNOUNCER: Provider = {
    provide: LiveAnnouncer,
    useValue: { announce: (message: string) => announced.push(message) }
};

// jsdom does no layout and has no `scrollIntoView`.
Element.prototype.scrollIntoView ??= () => undefined;

const FIELD = [FieldModule, ComboboxModule];

const CITIES = ['Accra', 'Cairo', 'Kampala', 'Lagos', 'Nairobi', 'São Paulo', 'Zürich'];

@Component({
    selector: 'durusu-basic',
    imports: FIELD,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>City</label>
            <durusu-combobox
                #combobox
                [options]="cities()"
                [(value)]="value"
                [multiple]="multiple()"
                [placeholder]="placeholder()"
                [filter]="filter()"
                [showClear]="showClear()"
                [loading]="loading()"
                [disabled]="disabled()"
                [panelClass]="panelClass()"
                [panelWidth]="panelWidth()"
                [optionDisabled]="isDisabled"
                (selectionChange)="changes.push($event.value)"
                (queryChange)="searches.push($event)"
                (opened)="opens = opens + 1"
                (closed)="reasons.push($event)"
            />
            <durusu-hint id="hint">Where you live</durusu-hint>
        </durusu-field>
        <button id="outside">Outside</button>
    `
})
class Basic {
    readonly combobox = viewChild.required<Combobox>('combobox');
    readonly value = signal<unknown>(null);
    readonly cities = signal<readonly string[]>(CITIES);
    readonly multiple = signal(false);
    readonly placeholder = signal('');
    readonly filter = signal<OptionFilter | undefined>(undefined);
    readonly showClear = signal<boolean | undefined>(undefined);
    readonly loading = signal(false);
    readonly disabled = signal(false);
    readonly panelClass = signal<string | undefined>(undefined);
    readonly panelWidth = signal<number | undefined>(undefined);
    readonly disabledCity = signal<string | null>(null);
    readonly isDisabled = (city: string) => city === this.disabledCity();
    readonly changes: unknown[] = [];
    readonly searches: string[] = [];
    readonly reasons: ComboboxCloseReason[] = [];
    opens = 0;
}

let fixture: ComponentFixture<unknown> | undefined;

function setup<T>(component: new () => T, providers: (Provider | EnvironmentProviders)[] = []): T {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
        imports: [component],
        providers: [ANIMATIONS_OFF, ANNOUNCER, ...providers]
    });
    const created = TestBed.createComponent(component);
    fixture = created;
    document.body.appendChild(created.nativeElement as HTMLElement);
    render();
    return created.componentInstance;
}

afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    announced.length = 0;
    vi.restoreAllMocks();
    vi.useRealTimers();
    for (const element of Array.from(document.body.children)) element.remove();
});

/** Flushes bindings, effects and render hooks, finishing entries and exits. */
function render(): void {
    fixture?.detectChanges();
    TestBed.tick();
}

function byId(id: string): HTMLElement {
    const element = document.getElementById(id);
    if (!element) throw Error(`No #${id}`);
    return element;
}

function one(selector: string): HTMLElement {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element) throw Error(`No ${selector}`);
    return element;
}

const input = () => one('.duc-combobox__input') as HTMLInputElement;
const host = () => one('durusu-combobox');
const field = () => one('durusu-field');
const panel = () => document.querySelector<HTMLElement>('.duc-combobox__panel');
const listbox = () => one('[role="listbox"]');
const rows = () => Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'));
const names = () => rows().map(row => row.textContent?.trim());
const status = () => document.querySelector('.duc-combobox__status')?.textContent?.trim();
const chips = () =>
    Array.from(document.querySelectorAll<HTMLElement>('.duc-combobox__chips .duc-chip__label')).map(
        chip => chip.textContent?.trim()
    );

/** Returns the row whose text is `name`. */
function row(name: string): HTMLElement {
    const found = rows().find(each => each.textContent?.trim() === name);
    if (!found) throw Error(`No row ${name}`);
    return found;
}

/** Returns the active row's text, from `aria-activedescendant`. */
function active(): string | undefined {
    const id = input().getAttribute('aria-activedescendant');
    return id ? byId(id).textContent?.trim() : undefined;
}

function click(element: Element): void {
    (element as HTMLElement).click();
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

function focus(element: HTMLElement): void {
    element.focus();
    render();
}

/** Types into the input as the browser reports it: the whole text, then an `input` event. */
function type(text: string): void {
    const element = input();
    if (document.activeElement !== element) focus(element);
    element.value = text;
    element.setSelectionRange(text.length, text.length);
    element.dispatchEvent(new Event('input', { bubbles: true }));
    render();
}

/** Moves focus out of the combobox, as Tab or a click elsewhere does. */
function leave(): void {
    byId('outside').focus();
    render();
}

/** Stubs an element's box, since jsdom does no layout. */
function setRect(element: Element, width: number): void {
    const rect = {
        left: 10,
        top: 20,
        width,
        height: 40,
        x: 10,
        y: 20,
        right: 10 + width,
        bottom: 60
    };
    element.getBoundingClientRect = () => ({ ...rect, toJSON: () => ({}) }) as DOMRect;
}

describe('in a field', () => {
    it('is a combobox input named by the field’s label and described by its hint', () => {
        setup(Basic);
        const label = one('.duc-field-label');
        expect(label.getAttribute('for')).toBe(input().id);
        expect(input().getAttribute('role')).toBe('combobox');
        expect(input().getAttribute('aria-autocomplete')).toBe('list');
        expect(input().getAttribute('aria-expanded')).toBe('false');
        expect(input().getAttribute('aria-labelledby')).toBeNull();
        expect(input().getAttribute('aria-describedby')).toBe('hint');
        // The combobox draws its own box, so the field draws none.
        expect(host().classList).toContain('duc-combobox--boxed');
        expect(field().classList).toContain('duc-field--own-box');
        // The input carries the name, not the host.
        expect(host().getAttribute('aria-label')).toBeNull();
    });

    it('anchors its panel to the box, and takes the box’s width or a wider one', () => {
        const page = setup(Basic);
        setRect(host(), 320);
        click(input());
        expect(one('.dub-overlay__panel').style.width).toBe('320px');
        key(input(), 'Escape');
        page.panelWidth.set(400);
        render();
        click(input());
        expect(one('.dub-overlay__panel').style.width).toBe('400px');
    });

    it('keeps its focused edge while focus or the panel is in it', () => {
        setup(Basic);
        focus(input());
        expect(host().classList).toContain('duc-combobox--focused');
        leave();
        expect(host().classList).not.toContain('duc-combobox--focused');
    });

    it('opens from a click in its box beside the input', () => {
        setup(Basic);
        click(host());
        expect(panel()).not.toBeNull();
        expect(document.activeElement).toBe(input());
    });

    it('warns in development when it has no name', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({ imports: FIELD, template: `<durusu-combobox [options]="['a']" />` })
        class Unnamed {}
        setup(Unnamed);
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('[durusu-combobox] A combobox needs a name')
        );
    });
});

describe('opening and closing', () => {
    it('opens on a click, its list named by the field’s label and controlled by the input', () => {
        const page = setup(Basic);
        focus(input());
        click(input());
        expect(input().getAttribute('aria-expanded')).toBe('true');
        expect(input().getAttribute('aria-controls')).toBe(listbox().id);
        expect(listbox().getAttribute('aria-labelledby')).toBe(one('.duc-field-label').id);
        expect(names()).toEqual(CITIES);
        // Focus stays in the input; rows take none.
        expect(document.activeElement).toBe(input());
        expect(active()).toBeUndefined();
        expect(page.opens).toBe(1);
    });

    it('does not open on a click when the config says so', () => {
        setup(Basic, [provideComboboxConfig({ openOnClick: false })]);
        click(input());
        expect(panel()).toBeNull();
        type('a');
        expect(panel()).not.toBeNull();
    });

    it('opens the full list on ArrowDown, on the first row, and on the last with ArrowUp', () => {
        setup(Basic);
        focus(input());
        key(input(), 'ArrowDown');
        expect(names()).toEqual(CITIES);
        expect(active()).toBe('Accra');
        key(input(), 'Escape');
        expect(panel()).toBeNull();
        key(input(), 'ArrowUp');
        expect(active()).toBe('Zürich');
    });

    it('opens as it is on Alt+ArrowDown, and closes on Alt+ArrowUp', () => {
        const page = setup(Basic);
        focus(input());
        key(input(), 'ArrowDown', { altKey: true });
        expect(panel()).not.toBeNull();
        expect(active()).toBeUndefined();
        key(input(), 'ArrowUp', { altKey: true });
        expect(panel()).toBeNull();
        expect(page.reasons).toEqual([undefined]);
    });

    it('opens on the chosen row', () => {
        const page = setup(Basic);
        page.value.set('Lagos');
        render();
        click(input());
        expect(active()).toBe('Lagos');
        expect(row('Lagos').getAttribute('aria-selected')).toBe('true');
    });

    it('closes on a click outside, which lands, and on the chevron', () => {
        const page = setup(Basic);
        click(input());
        let clicked = false;
        byId('outside').addEventListener('click', () => (clicked = true));
        byId('outside').dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
        click(byId('outside'));
        expect(panel()).toBeNull();
        expect(clicked).toBe(true);
        click(one('.duc-combobox__toggle'));
        expect(panel()).not.toBeNull();
        expect(document.activeElement).toBe(input());
        click(one('.duc-combobox__toggle'));
        expect(panel()).toBeNull();
        expect(page.reasons).toEqual(['click', 'click']);
    });

    it('closes on Tab and as focus leaves, without choosing', () => {
        const page = setup(Basic);
        focus(input());
        key(input(), 'ArrowDown');
        key(input(), 'Tab');
        expect(panel()).toBeNull();
        expect(page.value()).toBeNull();
        click(input());
        leave();
        expect(panel()).toBeNull();
        expect(page.reasons).toEqual(['tab', 'blur']);
    });

    it('does not open with nothing to list, unless loading', () => {
        const page = setup(Basic);
        page.cities.set([]);
        render();
        click(input());
        expect(panel()).toBeNull();
        page.loading.set(true);
        render();
        expect(input().getAttribute('aria-busy')).toBe('true');
        expect(one('durusu-circular-progress').getAttribute('aria-label')).toBe('Loading…');
        expect(document.querySelector('.duc-combobox__chevron')).toBeNull();
        click(input());
        expect(status()).toBe('Loading…');
    });

    it('closes when it is disabled while open', () => {
        const page = setup(Basic);
        click(input());
        page.disabled.set(true);
        render();
        expect(panel()).toBeNull();
        expect(input().disabled).toBe(true);
    });

    it('carries its panel class to the pane, and enters from the opening phase', () => {
        const page = setup(Basic);
        page.panelClass.set('brand-pane');
        render();
        click(input());
        expect(one('.dub-overlay__panel').classList).toContain('brand-pane');
        expect(one('.duc-combobox__panel').classList).toContain('duc-combobox__panel--open');
        expect(host().classList).toContain('duc-combobox--open');
    });
});

describe('filtering', () => {
    it('opens as the user types, narrows the list, and makes the first match active', () => {
        const page = setup(Basic);
        type('a');
        expect(panel()).not.toBeNull();
        expect(names()).toEqual(['Accra', 'Cairo', 'Kampala', 'Lagos', 'Nairobi', 'São Paulo']);
        expect(active()).toBe('Accra');
        type('ai');
        expect(names()).toEqual(['Cairo', 'Nairobi']);
        expect(active()).toBe('Cairo');
        expect(page.combobox().query()).toBe('ai');
        expect(page.combobox().filtered()).toEqual(['Cairo', 'Nairobi']);
    });

    it('matches without case or accents', () => {
        setup(Basic);
        type('SAO');
        expect(names()).toEqual(['São Paulo']);
        type('zurich');
        expect(names()).toEqual(['Zürich']);
    });

    it('sets the typed part of each match in a mark', () => {
        setup(Basic);
        type('ai');
        const marks = Array.from(document.querySelectorAll('.duc-combobox__match')).map(
            mark => mark.textContent
        );
        expect(marks).toEqual(['ai', 'ai']);
        expect(row('Cairo').querySelector('mark')?.tagName).toBe('MARK');
    });

    it('matches the start of a word with startsWith', () => {
        const page = setup(Basic);
        page.filter.set('startsWith');
        render();
        type('pa');
        expect(names()).toEqual(['São Paulo']);
    });

    it('lists every item with filter none, for a server to filter', () => {
        const page = setup(Basic);
        page.filter.set('none');
        render();
        type('zzz');
        expect(names()).toEqual(CITIES);
    });

    it('takes a filter of its own', () => {
        const page = setup(Basic);
        page.filter.set((city: string, query: string) => city.length === Number(query));
        render();
        type('5');
        expect(names()).toEqual(['Accra', 'Cairo', 'Lagos']);
    });

    it('takes its filter from the config', () => {
        setup(Basic, [provideComboboxConfig({ filter: 'startsWith' })]);
        type('pa');
        expect(names()).toEqual(['São Paulo']);
    });

    it('says when nothing matches, and hides the empty list', () => {
        setup(Basic);
        type('xyz');
        expect(rows()).toEqual([]);
        expect(status()).toBe('No results for “xyz”');
        expect(listbox().classList).toContain('duc-combobox__list--empty');
    });

    it('announces the count of matches once typing rests', () => {
        vi.useFakeTimers();
        setup(Basic);
        type('a');
        type('ai');
        expect(announced).toEqual([]);
        vi.advanceTimersByTime(500);
        expect(announced).toEqual(['2 results']);
        type('xyz');
        vi.advanceTimersByTime(500);
        expect(announced).toEqual(['2 results', 'No results']);
    });

    it('emits what is typed once typing rests', () => {
        vi.useFakeTimers();
        const page = setup(Basic);
        type('n');
        type('na');
        expect(page.searches).toEqual([]);
        vi.advanceTimersByTime(250);
        expect(page.searches).toEqual(['na']);
    });

    it('keeps the arrows’ row when the list changes, once they have moved', () => {
        const page = setup(Basic);
        type('a');
        key(input(), 'ArrowDown');
        expect(active()).toBe('Cairo');
        page.cities.set([...CITIES, 'Abuja']);
        render();
        expect(active()).toBe('Cairo');
    });

    it('closes once nothing is left to show', () => {
        const page = setup(Basic);
        click(input());
        page.cities.set([]);
        render();
        expect(panel()).toBeNull();
        expect(page.reasons).toEqual(['empty']);
    });
});

describe('keys', () => {
    it('moves with the arrows, wrapping, past disabled rows', () => {
        const page = setup(Basic);
        page.disabledCity.set('Cairo');
        render();
        focus(input());
        key(input(), 'ArrowDown');
        expect(active()).toBe('Accra');
        key(input(), 'ArrowDown');
        expect(active()).toBe('Kampala');
        key(input(), 'ArrowUp');
        key(input(), 'ArrowUp');
        expect(active()).toBe('Zürich');
        expect(row('Cairo').getAttribute('aria-disabled')).toBe('true');
    });

    it('chooses the active row on Enter, which submits no form, and closes', () => {
        const page = setup(Basic);
        type('nai');
        const event = key(input(), 'Enter');
        expect(event.defaultPrevented).toBe(true);
        expect(page.value()).toBe('Nairobi');
        expect(page.changes).toEqual(['Nairobi']);
        expect(page.reasons).toEqual(['select']);
        expect(input().value).toBe('Nairobi');
    });

    it('leaves Enter to the form while closed', () => {
        setup(Basic);
        focus(input());
        expect(key(input(), 'Enter').defaultPrevented).toBe(false);
    });

    it('clears the typed text on Escape, then closes on a second', () => {
        const page = setup(Basic);
        page.value.set('Lagos');
        render();
        type('ka');
        expect(names()).toEqual(['Kampala']);
        const first = key(input(), 'Escape');
        expect(first.defaultPrevented).toBe(true);
        expect(panel()).not.toBeNull();
        expect(input().value).toBe('Lagos');
        expect(names()).toEqual(CITIES);
        const second = new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true
        });
        const outer = vi.fn();
        document.body.addEventListener('keydown', outer);
        input().dispatchEvent(second);
        render();
        document.body.removeEventListener('keydown', outer);
        expect(panel()).toBeNull();
        // It closed only the panel, not a surrounding dialog.
        expect(outer).not.toHaveBeenCalled();
        expect(page.value()).toBe('Lagos');
        expect(page.reasons).toEqual(['escape']);
    });

    it('leaves Escape to the page while closed with nothing typed', () => {
        setup(Basic);
        focus(input());
        expect(key(input(), 'Escape').defaultPrevented).toBe(false);
    });
});

describe('choosing', () => {
    it('chooses on a click, closes, shows the label, and keeps focus in the input', () => {
        const page = setup(Basic);
        click(input());
        row('Kampala').dispatchEvent(
            new MouseEvent('mousedown', { bubbles: true, cancelable: true })
        );
        click(row('Kampala'));
        expect(page.value()).toBe('Kampala');
        expect(page.changes).toEqual(['Kampala']);
        expect(panel()).toBeNull();
        expect(input().value).toBe('Kampala');
        expect(host().classList).not.toContain('duc-combobox--empty');
    });

    it('shows a value written from outside, and emits nothing for it', () => {
        const page = setup(Basic);
        page.value.set('Cairo');
        render();
        expect(input().value).toBe('Cairo');
        expect(page.changes).toEqual([]);
    });

    it('selects the label as it takes focus, so that typing replaces it', () => {
        const page = setup(Basic);
        page.value.set('Cairo');
        render();
        focus(input());
        expect([input().selectionStart, input().selectionEnd]).toEqual([0, 5]);
    });

    it('puts the choice back when focus leaves with text that is no option', () => {
        const page = setup(Basic);
        page.value.set('Cairo');
        render();
        type('Cair');
        leave();
        expect(input().value).toBe('Cairo');
        expect(page.value()).toBe('Cairo');
        expect(page.changes).toEqual([]);
    });

    it('chooses the option whose label is typed in full as focus leaves', () => {
        const page = setup(Basic);
        type('lagos');
        leave();
        expect(page.value()).toBe('Lagos');
        expect(input().value).toBe('Lagos');
    });

    it('clears a single choice when focus leaves an emptied input', () => {
        const page = setup(Basic);
        page.value.set('Cairo');
        render();
        type('');
        leave();
        expect(page.value()).toBeNull();
        expect(page.changes).toEqual([null]);
    });

    it('clears the choice and the text with the clear button', () => {
        const page = setup(Basic);
        page.showClear.set(true);
        render();
        expect(document.querySelector('.duc-combobox__clear')).toBeNull();
        page.value.set('Cairo');
        render();
        const clear = one('.duc-combobox__clear');
        expect(clear.getAttribute('aria-label')).toBe('Clear');
        expect(clear.tabIndex).toBe(-1);
        click(clear);
        expect(page.value()).toBeNull();
        expect(input().value).toBe('');
        expect(document.activeElement).toBe(input());
    });

    it('clears from clear()', () => {
        const page = setup(Basic);
        page.value.set('Cairo');
        render();
        page.combobox().clear();
        render();
        expect(page.value()).toBeNull();
        expect(input().value).toBe('');
    });
});

interface Country {
    readonly code: string;
    readonly name: string;
    readonly continent: string;
    readonly retired?: boolean;
}

const COUNTRIES: readonly Country[] = [
    { code: 'GH', name: 'Ghana', continent: 'Africa' },
    { code: 'KE', name: 'Kenya', continent: 'Africa' },
    { code: 'FR', name: 'France', continent: 'Europe' },
    { code: 'YU', name: 'Yugoslavia', continent: 'Europe', retired: true }
];

@Component({
    imports: FIELD,
    template: `
        <durusu-field>
            <label fieldLabel>Country</label>
            <durusu-combobox
                [options]="countries()"
                optionLabel="name"
                [optionValue]="byValue() ? 'code' : null"
                optionDisabled="retired"
                [groupBy]="grouped() ? 'continent' : null"
                [compareWith]="byCode"
                [filter]="filter()"
                [(value)]="value"
            >
                @if (custom()) {
                    <ng-template
                        comboboxOption
                        [comboboxOptionOf]="countries()"
                        let-country
                        let-query="query"
                        let-selected="selected"
                    >
                        <span class="flag">{{ country.code }}</span> {{ country.name }}
                        {{ selected ? '(chosen)' : '' }}[{{ query }}]
                    </ng-template>
                }
            </durusu-combobox>
        </durusu-field>
        <button id="outside">Outside</button>
    `
})
class Countries {
    readonly countries = signal<readonly Country[]>(COUNTRIES);
    readonly value = signal<unknown>(null);
    readonly byValue = signal(true);
    readonly grouped = signal(false);
    readonly custom = signal(false);
    readonly filter = signal<OptionFilter | undefined>(undefined);
    readonly byCode = (first: unknown, second: unknown) =>
        typeof first === 'object' && typeof second === 'object'
            ? (first as Country | null)?.code === (second as Country | null)?.code
            : first === second;
}

describe('items', () => {
    it('reads labels, values and disabled items by key', () => {
        const page = setup(Countries);
        click(input());
        expect(names()).toEqual(['Ghana', 'Kenya', 'France', 'Yugoslavia']);
        expect(row('Yugoslavia').getAttribute('aria-disabled')).toBe('true');
        click(row('Kenya'));
        expect(page.value()).toBe('KE');
        expect(input().value).toBe('Kenya');
    });

    it('matches objects by compareWith', () => {
        const page = setup(Countries);
        page.byValue.set(false);
        page.value.set({ code: 'FR', name: 'France', continent: 'Europe' });
        render();
        expect(input().value).toBe('France');
        click(input());
        expect(row('France').getAttribute('aria-selected')).toBe('true');
    });

    it('lists items under their headings', () => {
        const page = setup(Countries);
        page.grouped.set(true);
        render();
        click(input());
        const groups = Array.from(document.querySelectorAll('durusu-optgroup')).map(group =>
            group.querySelector('.duc-optgroup__label')?.textContent?.trim()
        );
        expect(groups).toEqual(['Africa', 'Europe']);
        type('fr');
        expect(document.querySelectorAll('durusu-optgroup').length).toBe(1);
    });

    it('draws rows with a template of its own, given the item, the query and the choice', () => {
        const page = setup(Countries);
        page.custom.set(true);
        page.value.set('GH');
        render();
        type('a');
        expect(row('GH Ghana (chosen)[a]').querySelector('.flag')?.textContent).toBe('GH');
        expect(row('KE Kenya [a]').getAttribute('role')).toBe('option');
    });

    it('gives each row a second line by optionDescription', () => {
        @Component({
            imports: FIELD,
            template: `<durusu-combobox
                aria-label="Country"
                [options]="countries"
                optionLabel="name"
                optionDescription="continent"
            />`
        })
        class Described {
            readonly countries = COUNTRIES;
        }
        setup(Described);
        click(input());
        const ghana = rows()[0];
        expect(ghana?.querySelector('.duc-option__label')?.textContent?.trim()).toBe('Ghana');
        expect(ghana?.querySelector('.duc-option__description')?.textContent?.trim()).toBe(
            'Africa'
        );
    });

    it('keeps a chosen label once its item has gone from the options', () => {
        const page = setup(Countries);
        type('ken');
        key(input(), 'Enter');
        page.filter.set('none');
        page.countries.set([]);
        render();
        expect(page.value()).toBe('KE');
        expect(input().value).toBe('Kenya');
    });
});

@Component({
    imports: FIELD,
    template: `
        <durusu-field>
            <label fieldLabel>Tags</label>
            <durusu-combobox
                multiple
                [options]="tags()"
                [createWith]="create ? makeTag : null"
                [disabled]="disabled()"
                [(value)]="value"
                (selectionChange)="changes.push($event.value)"
                (created)="made.push($event)"
            />
        </durusu-field>
        <button id="outside">Outside</button>
    `
})
class Tags {
    readonly tags = signal<readonly string[]>(['bug', 'docs', 'feature', 'design']);
    readonly value = signal<unknown>(['bug', 'docs']);
    readonly disabled = signal(false);
    readonly changes: unknown[] = [];
    readonly made: ComboboxCreated[] = [];
    create = true;
    readonly makeTag = (text: string) => text.toLowerCase();
}

describe('multiple', () => {
    it('shows each choice as a chip in a grid, and the list as multiselectable', () => {
        setup(Tags);
        expect(chips()).toEqual(['bug', 'docs']);
        expect(one('.duc-combobox__chips').getAttribute('role')).toBe('grid');
        expect(one('.duc-combobox__chips durusu-chip').getAttribute('role')).toBe('row');
        // In-field chips: a focusable cell each, never a tab stop.
        expect(one('.duc-combobox__chips durusu-chip').classList).toContain('duc-chip--in-field');
        expect(one('.duc-combobox__chips .duc-chip__action').getAttribute('role')).toBe('gridcell');
        expect(one('.duc-combobox__chips .duc-chip__action').tabIndex).toBe(-1);
        expect(input().value).toBe('');
        click(input());
        expect(listbox().getAttribute('aria-multiselectable')).toBe('true');
        expect(row('bug').querySelector('.duc-option__checkbox')).not.toBeNull();
    });

    it('stays open as it chooses, clears the text, and removes a chosen row picked again', () => {
        const page = setup(Tags);
        type('fea');
        key(input(), 'Enter');
        expect(page.value()).toEqual(['bug', 'docs', 'feature']);
        expect(panel()).not.toBeNull();
        expect(input().value).toBe('');
        expect(names()).toEqual(['bug', 'docs', 'feature', 'design']);
        click(row('bug'));
        expect(page.value()).toEqual(['docs', 'feature']);
        expect(chips()).toEqual(['docs', 'feature']);
    });

    it('removes a chip with its button, named after it, and says so', () => {
        const page = setup(Tags);
        const remove = one('.duc-chip__remove');
        expect(remove.getAttribute('aria-label')).toBe('Remove bug');
        expect(remove.tabIndex).toBe(-1);
        click(remove);
        expect(page.value()).toEqual(['docs']);
        expect(page.changes).toEqual([['docs']]);
        expect(announced).toEqual(['bug removed']);
    });

    it('focuses the last chip on Backspace in the empty input, and removes it on a second', () => {
        const page = setup(Tags);
        focus(input());
        key(input(), 'Backspace');
        expect(document.activeElement?.textContent?.trim()).toBe('docs');
        // Focus is still in the combobox, so it keeps its edge and nothing is touched.
        expect(host().classList).toContain('duc-combobox--focused');
        key(document.activeElement ?? input(), 'Backspace');
        expect(page.value()).toEqual(['bug']);
        expect(document.activeElement?.textContent?.trim()).toBe('bug');
        key(document.activeElement ?? input(), 'Delete');
        expect(page.value()).toEqual([]);
        expect(document.activeElement).toBe(input());
    });

    it('moves between the chips with the arrows, and on to the input', () => {
        setup(Tags);
        focus(input());
        key(input(), 'ArrowLeft');
        expect(document.activeElement?.textContent?.trim()).toBe('docs');
        key(document.activeElement ?? input(), 'ArrowLeft');
        expect(document.activeElement?.textContent?.trim()).toBe('bug');
        key(document.activeElement ?? input(), 'ArrowRight');
        key(document.activeElement ?? input(), 'ArrowRight');
        expect(document.activeElement).toBe(input());
    });

    it('leaves Backspace to the input while it holds text', () => {
        const page = setup(Tags);
        type('d');
        const event = key(input(), 'Backspace');
        expect(event.defaultPrevented).toBe(false);
        expect(page.value()).toEqual(['bug', 'docs']);
    });

    it('clears the typed text on Escape, then closes', () => {
        setup(Tags);
        type('zz');
        key(input(), 'Escape');
        expect(input().value).toBe('');
        expect(panel()).not.toBeNull();
        key(input(), 'Escape');
        expect(panel()).toBeNull();
    });

    it('offers to create an item from text that matches none, and chooses it', () => {
        const page = setup(Tags);
        type('Urgent');
        expect(names()).toEqual(['Add “Urgent”']);
        expect(document.querySelector('.duc-combobox__status')).toBeNull();
        key(input(), 'Enter');
        expect(page.made).toEqual([{ text: 'Urgent', item: 'urgent' }]);
        expect(page.value()).toEqual(['bug', 'docs', 'urgent']);
        expect(chips()).toEqual(['bug', 'docs', 'urgent']);
    });

    it('does not offer to create text that is already a label, whatever its case', () => {
        setup(Tags);
        type('BUG');
        expect(names()).toEqual(['bug']);
    });

    it('shows its chips without remove buttons while disabled', () => {
        const page = setup(Tags);
        page.disabled.set(true);
        render();
        expect(chips()).toEqual(['bug', 'docs']);
        expect(document.querySelector('.duc-chip__remove')).toBeNull();
    });
});

describe('forms', () => {
    it('works with a reactive form: value, required, touched, disabled', () => {
        @Component({
            imports: [...FIELD, ReactiveFormsModule],
            template: `
                <durusu-field>
                    <label fieldLabel>City</label>
                    <durusu-combobox [options]="cities" [formControl]="control" />
                </durusu-field>
                <button id="outside">Outside</button>
            `
        })
        class Reactive {
            readonly cities = CITIES;
            readonly control = new FormControl<string | null>('Accra', Validators.required);
        }
        const page = setup(Reactive);
        expect(input().value).toBe('Accra');
        type('lag');
        key(input(), 'Enter');
        expect(page.control.value).toBe('Lagos');
        page.control.setValue(null);
        render();
        expect(input().getAttribute('aria-required')).toBe('true');
        expect(field().classList).not.toContain('duc-field--invalid');
        focus(input());
        leave();
        expect(page.control.touched).toBe(true);
        expect(input().getAttribute('aria-invalid')).toBe('true');
        page.control.disable();
        render();
        expect(input().disabled).toBe(true);
    });

    it('works with ngModel', async () => {
        @Component({
            imports: [...FIELD, FormsModule],
            template: `
                <durusu-field>
                    <label fieldLabel>City</label>
                    <durusu-combobox [options]="cities" [(ngModel)]="city" />
                </durusu-field>
            `
        })
        class Model {
            readonly cities = CITIES;
            city: string | null = 'Cairo';
        }
        const page = setup(Model);
        await fixture?.whenStable();
        render();
        expect(input().value).toBe('Cairo');
        type('kam');
        key(input(), 'Enter');
        expect(page.city).toBe('Kampala');
    });

    it('works with a signal form', () => {
        @Component({
            imports: [...FIELD, SignalFormField],
            template: `
                <durusu-field>
                    <label fieldLabel>City</label>
                    <durusu-combobox [options]="cities" [formField]="trip.city" />
                </durusu-field>
            `
        })
        class SignalForm {
            readonly cities = CITIES;
            readonly model = signal({ city: '' });
            readonly trip = form(this.model, path => required(path.city));
        }
        const page = setup(SignalForm);
        expect(input().getAttribute('aria-required')).toBe('true');
        type('nai');
        key(input(), 'Enter');
        expect(page.model().city).toBe('Nairobi');
    });
});

@Component({
    imports: [ComboboxModule],
    template: `
        <durusu-combobox id="city" aria-label="City" [options]="options()" [(value)]="value" />
        <button id="outside">Outside</button>
    `
})
class Plain {
    readonly options = signal<readonly string[]>(CITIES);
    readonly value = signal<unknown>('Cairo');
}

describe('text, focus and held keys', () => {
    it('gives its ID to the input alone', () => {
        setup(Plain);
        expect(document.querySelectorAll('#city')).toHaveLength(1);
        expect(byId('city')).toBe(input());
    });

    it('settles text typed with no options to list', () => {
        const page = setup(Plain);
        page.options.set([]);
        render();
        type('Zzz');
        leave();
        expect(input().value).toBe('Cairo');
        type('');
        leave();
        expect(page.value()).toBeNull();
    });

    it('chooses once while Enter is held', () => {
        const page = setup(Tags);
        type('fea');
        key(input(), 'Enter');
        expect(key(input(), 'Enter', { repeat: true }).defaultPrevented).toBe(true);
        expect(page.value()).toEqual(['bug', 'docs', 'feature']);
    });

    it('keeps an item made twice, and offers no second one', () => {
        const page = setup(Tags);
        type('Pink');
        key(input(), 'Enter');
        type('Pink');
        key(input(), 'Enter');
        expect(page.value()).toEqual(['bug', 'docs', 'pink']);
        expect(page.made).toHaveLength(1);
    });

    it('stops a held Backspace at the start of the text', () => {
        const page = setup(Tags);
        focus(input());
        key(input(), 'Backspace', { repeat: true });
        expect(document.activeElement).toBe(input());
        expect(page.value()).toEqual(['bug', 'docs']);
        key(input(), 'Backspace');
        expect(document.activeElement).not.toBe(input());
    });

    it('searches for nothing again once the typed text is gone', () => {
        vi.useFakeTimers();
        const page = setup(Basic);
        type('Cai');
        vi.runAllTimers();
        expect(page.searches).toEqual(['Cai']);
        key(input(), 'Enter');
        vi.runAllTimers();
        expect(page.searches).toEqual(['Cai', '']);
        leave();
        vi.runAllTimers();
        expect(page.searches).toEqual(['Cai', '']);
    });
});

describe('configuration', () => {
    it('takes its words from the labels provider', () => {
        setup(Basic, [
            provideComboboxLabels({ empty: query => `Rien pour ${query}`, toggle: 'Afficher' })
        ]);
        expect(one('.duc-combobox__toggle').getAttribute('aria-label')).toBe('Afficher');
        type('xyz');
        expect(status()).toBe('Rien pour xyz');
    });

    it('shows the clear button from the config', () => {
        const page = setup(Basic, [provideComboboxConfig({ showClear: true })]);
        page.value.set('Cairo');
        render();
        expect(document.querySelector('.duc-combobox__clear')).not.toBeNull();
    });

    it('is a standalone component and a module', () => {
        @Component({
            imports: [ComboboxModule],
            template: `<durusu-combobox aria-label="M" [options]="['x']" />`
        })
        class ModuleHost {}
        setup(ModuleHost);
        expect(input().getAttribute('aria-label')).toBe('M');
        click(input());
        expect(listbox().getAttribute('aria-label')).toBe('M');
    });
});

const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the combobox stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./combobox.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    // A slot that names no token has no fallback, so the property would be dropped silently.
    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-(combobox|input)-[a-z0-9-]+\)/);
    });

    it('draws the panel as the select’s, from the design system’s values', () => {
        for (const reference of [
            'var(--duc-combobox-chevron-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-combobox-chevron-open-rotation, 180deg)',
            'var(--duc-combobox-panel-background-color, var(--duc-panel-background-color, var(--durusu-sys-surface-overlay)))',
            'var(--duc-combobox-panel-border-color, var(--duc-panel-border-color, var(--durusu-sys-outline-subtle)))',
            'var(--duc-combobox-panel-elevation-shadow, var(--duc-panel-elevation-shadow, var(--durusu-sys-elevation-2)))',
            'var(--duc-combobox-panel-border-radius, var(--duc-panel-border-radius, var(--durusu-sys-radius-xl)))',
            'var(--duc-combobox-panel-padding, 4px)',
            'var(--duc-combobox-panel-max-height, 18rem)',
            'var(--duc-combobox-panel-offset, var(--duc-panel-offset, 2px))',
            'var(--duc-combobox-enter-duration, var(--durusu-sys-duration-150))',
            'var(--duc-combobox-exit-duration, var(--durusu-sys-duration-80))',
            'var(--duc-combobox-match-font-weight, var(--durusu-sys-font-weight-semibold))',
            'var(--duc-combobox-status-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-combobox-status-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-combobox-status-padding-block, 12px)',
            'var(--duc-combobox-status-padding-inline, 12px)'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('leaves the chips to the chips package, a chip grid’s gap apart', () => {
        expect(css).not.toContain('--duc-combobox-chip-height');
        expect(css).toContain('var(--duc-combobox-chip-set-gap, 8px)');
    });

    it('themes its text with the input’s tokens', () => {
        expect(css).toContain('var(--duc-input-caret-color, var(--durusu-sys-primary))');
        expect(css).toContain(
            'var(--duc-input-placeholder-text-color, var(--durusu-sys-on-surface-muted))'
        );
    });

    it('uses only the system’s current names', () => {
        expect(css).not.toMatch(
            /--durusu-sys-(text|border|fill-primary|text-primary|disabled-text-opacity)\b/
        );
    });

    it('enters with a fade and a rise, and has no zoom', () => {
        expect(css).toMatch(/\.duc-combobox__panel--open \{[^}]*opacity: 1/);
        expect(css).toContain('translate: 0px calc(-1 * var(--duc-combobox-enter-distance, 4px))');
        expect(css).not.toContain('scaleY');
    });

    it('draws its own box, which grows with its chips', () => {
        expect(css).toMatch(/\.duc-combobox--boxed \{[^}]*min-block-size:/);
        expect(css).toMatch(
            /\.duc-combobox--boxed\.duc-combobox--focused \{[^}]*box-shadow: inset/
        );
    });

    it('underlines the match in forced colours', () => {
        expect(css).toMatch(
            /forced-colors: active[\s\S]*\.duc-combobox__match \{\s*text-decoration: underline/
        );
    });
});

describe('combobox overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;
    const themeOnly = (body: string) =>
        compileString(`@use 'combobox/combobox-theme' as combobox;\n${body}`, options).css;

    it('writes a known token as its property, on the selector it is in', () => {
        const css = themed(
            `.brand-pane { @include durusu.combobox-overrides((panel-max-height: 12rem)); }`
        );
        expect(css).toMatch(/\.brand-pane \{\s*--duc-combobox-panel-max-height: 12rem/);
    });

    it('fails the build on an unknown token', () => {
        for (const name of [
            'arrow-color',
            'text-color',
            'scrollbar-width',
            'panel-enter-duration'
        ]) {
            expect(
                () => themeOnly(`.t { @include combobox.overrides((${name}: 0)); }`),
                name
            ).toThrow();
        }
    }, 30_000);
});
