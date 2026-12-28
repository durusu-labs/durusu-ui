// @vitest-environment jsdom
//
// Uses the real overlay, field, input and options. Animations are off, 
// so opening and closing complete on the next render.

import {
    ChangeDetectionStrategy,
    Component,
    computed,
    EnvironmentProviders,
    Provider,
    signal
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { form, FormField as SignalFormField } from '@angular/forms/signals';
import { LiveAnnouncer } from '@durusu/base/a11y';
import { ChipsModule } from '@durusu/ui/chips';
import { provideMotionConfig } from '@durusu/base/motion';
import { FieldModule } from '@durusu/ui/field';
import { InputModule } from '@durusu/ui/input';
import { InputGroupModule } from '@durusu/ui/input-group';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { provideAutocompleteConfig, provideAutocompleteLabels } from './autocomplete-config';
import { AutocompleteCloseReason } from './autocomplete-types';
import { AutocompleteModule } from './autocomplete-module';

const here = (path: string) => resolve(dirname(fileURLToPath(import.meta.url)), path);

const ANIMATIONS_OFF: EnvironmentProviders = provideMotionConfig({ animationsDisabled: true });

/** Announcements made by the autocomplete. */
const announced: string[] = [];
const ANNOUNCER: Provider = {
    provide: LiveAnnouncer,
    useValue: { announce: (message: string) => announced.push(message) }
};

// jsdom has no layout and no `scrollIntoView`.
Element.prototype.scrollIntoView ??= () => undefined;

interface Person {
    readonly id: number;
    readonly name: string;
}

const PEOPLE: readonly Person[] = [
    { id: 1, name: 'Amina' },
    { id: 2, name: 'Baraka' },
    { id: 3, name: 'Chiamaka' },
    { id: 4, name: 'Dawit' }
];

const PARTS = [InputGroupModule, FieldModule, InputModule, AutocompleteModule];

@Component({
    selector: 'durusu-basic',
    imports: [...PARTS, ReactiveFormsModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Assignee</label>
            <durusu-input-group>
                <input
                    id="input"
                    durusuInput
                    [autocompleteTriggerFor]="auto"
                    [autocompleteDisabled]="off()"
                    [formControl]="control"
                />
                <svg id="suffix" inputGroupAddon viewBox="0 0 24 24" aria-hidden="true"></svg>
            </durusu-input-group>
        </durusu-field>
        <durusu-autocomplete
            #auto
            [displayWith]="name"
            [compareWith]="byId"
            [autoSelectActiveOption]="selectActive()"
            [openOnClick]="openOnClick()"
            [loading]="loading()"
            (optionSelected)="picked.push($event.value)"
            (queryChange)="queries.push($event)"
            (opened)="opens = opens + 1"
            (closed)="reasons.push($event)"
        >
            @for (person of matches(); track person.id) {
                <durusu-option
                    [id]="'p' + person.id"
                    [value]="person"
                    [disabled]="person.id === disabledId()"
                    ><durusu-autocomplete-highlight [text]="person.name"
                /></durusu-option>
            }
        </durusu-autocomplete>
        <button id="outside">Outside</button>
    `
})
class Basic {
    readonly control = new FormControl<Person | string | null>(null);
    readonly query = signal('');
    readonly people = signal<readonly Person[]>(PEOPLE);
    readonly matches = computed(() => {
        const query = this.query().toLowerCase();
        return this.people().filter(person => person.name.toLowerCase().includes(query));
    });
    readonly selectActive = signal<boolean | undefined>(undefined);
    readonly openOnClick = signal<boolean | undefined>(undefined);
    readonly loading = signal(false);
    readonly off = signal(false);
    readonly disabledId = signal<number | null>(null);
    readonly picked: unknown[] = [];
    readonly queries: string[] = [];
    readonly reasons: AutocompleteCloseReason[] = [];
    opens = 0;

    /** Names, as a lookup that may load after the value. */
    readonly names = signal<Record<number, string> | null>(null);
    readonly name = (person: Person | null) =>
        person ? (this.names()?.[person.id] ?? person.name) : '';
    readonly byId = (first: Person | null, second: Person | null) =>
        !!first && !!second && first.id === second.id;

    constructor() {
        this.control.valueChanges.subscribe(value =>
            this.query.set(typeof value === 'string' ? value : '')
        );
    }
}

let fixture: ComponentFixture<unknown> | undefined;

function setup<T>(component: new () => T, providers: (Provider | EnvironmentProviders)[] = []): T {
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
    vi.useRealTimers();
    for (const element of Array.from(document.body.children)) element.remove();
});

/** Flushes bindings, effects and render hooks, completing any animations. */
function render(): void {
    fixture?.detectChanges();
    TestBed.tick();
}

async function settle(): Promise<void> {
    render();
    await fixture?.whenStable();
    render();
}

function one(selector: string): HTMLElement {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element) throw Error(`No ${selector}`);
    return element;
}

const input = () => one('#input') as HTMLInputElement;
const field = () => one('durusu-field');
const panel = () => document.querySelector<HTMLElement>('.duc-autocomplete__panel');
const listbox = () => one('[role="listbox"]');
const rows = () =>
    Array.from(document.querySelectorAll<HTMLElement>('.duc-autocomplete__list .duc-option')).map(
        row => row.textContent?.trim()
    );
const active = () => input().getAttribute('aria-activedescendant');

function focusInput(): void {
    input().focus();
    render();
}

function type(text: string): void {
    if (document.activeElement !== input()) focusInput();
    input().value = text;
    input().dispatchEvent(new Event('input', { bubbles: true }));
    render();
}

function key(name: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
        ...init
    });
    input().dispatchEvent(event);
    render();
    return event;
}

function click(element: HTMLElement): void {
    element.click();
    render();
}

function blur(): void {
    input().blur();
    render();
}

describe('the combobox', () => {
    it('is a combobox for a listbox, named by the field’s label', () => {
        setup(Basic);
        expect(input().getAttribute('role')).toBe('combobox');
        expect(input().getAttribute('aria-autocomplete')).toBe('list');
        expect(input().getAttribute('aria-haspopup')).toBe('listbox');
        expect(input().getAttribute('autocomplete')).toBe('off');
        expect(input().getAttribute('aria-expanded')).toBe('false');
        expect(input().hasAttribute('aria-controls')).toBe(false);

        type('a');
        expect(input().getAttribute('aria-expanded')).toBe('true');
        expect(input().getAttribute('aria-controls')).toBe(listbox().id);
        const label = one('.duc-field-label');
        expect(listbox().getAttribute('aria-labelledby')).toBe(label.id);
        // The field's label targets the input with `for`.
        expect(label.tagName).toBe('LABEL');
    });

    it('never puts a suggestion in the tab order, and holds them outside the page until open', () => {
        setup(Basic);
        expect(document.querySelector('.duc-option')?.closest('.dub-overlay__panel')).toBeFalsy();
        type('a');
        for (const option of Array.from(document.querySelectorAll('.duc-option'))) {
            expect(option.getAttribute('tabindex')).toBe('-1');
            expect(option.classList).toContain('duc-option--activedescendant');
        }
        expect(panel()?.closest('.dub-overlay__panel')).not.toBeNull();
    });

    it('has no chevron: the input is a plain one', () => {
        setup(Basic);
        expect(field().querySelector('button')).toBeNull();
    });
});

describe('typing', () => {
    it('opens on the suggestions, with nothing active, the text the value', () => {
        const host = setup(Basic);
        type('am');
        expect(panel()).not.toBeNull();
        expect(rows()).toEqual(['Amina', 'Chiamaka']);
        expect(host.control.value).toBe('am');
        expect(active()).toBeNull();
        expect(host.opens).toBe(1);
    });

    it('closes when nothing is suggested, with no empty state, and opens as suggestions come', () => {
        const host = setup(Basic);
        type('a');
        type('zz');
        expect(panel()).toBeNull();
        expect(host.reasons).toEqual(['empty']);
        expect(input().getAttribute('aria-expanded')).toBe('false');
        type('d');
        expect(rows()).toEqual(['Dawit']);
    });

    it('opens nothing on typing with nothing to suggest', () => {
        const host = setup(Basic);
        host.people.set([]);
        render();
        type('a');
        expect(panel()).toBeNull();
        expect(host.opens).toBe(0);
        host.people.set(PEOPLE);
        render();
        expect(rows()).toHaveLength(4);
    });

    it('announces the count once typing rests, as focus is in the input', () => {
        vi.useFakeTimers();
        setup(Basic);
        type('a');
        type('am');
        expect(announced).toEqual([]);
        vi.advanceTimersByTime(500);
        expect(announced).toEqual(['2 results']);
        type('amz');
        vi.advanceTimersByTime(500);
        expect(announced).toEqual(['2 results', 'No results']);
    });

    it('emits what is typed once typing rests, for a server to search with', () => {
        vi.useFakeTimers();
        const host = setup(Basic);
        type('b');
        type('ba');
        vi.advanceTimersByTime(249);
        expect(host.queries).toEqual([]);
        vi.advanceTimersByTime(1);
        expect(host.queries).toEqual(['ba']);
    });

    it('marks the typed part of each suggestion, without case', () => {
        setup(Basic);
        type('AM');
        const marks = Array.from(document.querySelectorAll('.duc-autocomplete__match')).map(
            mark => mark.textContent
        );
        expect(marks).toEqual(['Am', 'am']);
        expect(one('#p3').textContent?.trim()).toBe('Chiamaka');
    });
});

describe('loading', () => {
    it('replaces the addons after the input with a small spinner, and marks the input busy', () => {
        const host = setup(Basic);
        host.loading.set(true);
        render();
        const spinner = one('.duc-input-group > .duc-autocomplete__spinner');
        expect(spinner.tagName).toBe('DURUSU-CIRCULAR-PROGRESS');
        expect(spinner.classList).toContain('duc-circular-progress--small');
        expect(spinner.getAttribute('role')).toBe('progressbar');
        expect(spinner.getAttribute('aria-label')).toBe('Loading…');
        expect(input().getAttribute('aria-busy')).toBe('true');

        host.loading.set(false);
        render();
        expect(document.querySelector('.duc-autocomplete__spinner')).toBeNull();
        expect(input().hasAttribute('aria-busy')).toBe(false);
        expect(one('#suffix')).toBeTruthy();
    });

    it('keeps the suggestions there are while more load', () => {
        const host = setup(Basic);
        type('a');
        host.loading.set(true);
        render();
        expect(rows()).toHaveLength(4);
    });
});

describe('taking a suggestion', () => {
    it('a click takes it: the value, its text, the event; the panel closes and focus stays', () => {
        const host = setup(Basic);
        type('ba');
        click(one('#p2'));
        expect(host.control.value).toEqual(PEOPLE[1]);
        expect(input().value).toBe('Baraka');
        expect(host.picked).toEqual([PEOPLE[1]]);
        expect(panel()).toBeNull();
        expect(host.reasons).toEqual(['select']);
        expect(document.activeElement).toBe(input());
    });

    it('a press in the panel does not take focus from the input', () => {
        setup(Basic);
        type('a');
        const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
        one('#p1').dispatchEvent(press);
        expect(press.defaultPrevented).toBe(true);
    });

    it('marks the chosen suggestion, by compareWith, when it opens again', () => {
        const host = setup(Basic);
        type('a');
        click(one('#p1'));
        // A refetch returns new objects with the same IDs.
        host.people.set(PEOPLE.map(person => ({ ...person })));
        render();
        focusInput();
        key('ArrowDown', { altKey: true });
        expect(one('#p1').classList).toContain('duc-option--selected');
        expect(one('#p2').classList).not.toContain('duc-option--selected');
    });

    it('passes over a disabled suggestion with the arrows, and a click on it does nothing', () => {
        const host = setup(Basic);
        host.disabledId.set(1);
        render();
        type('a');
        key('ArrowDown');
        expect(active()).toBe('p2');
        click(one('#p1'));
        expect(host.picked).toEqual([]);
        expect(panel()).not.toBeNull();
    });
});

describe('the keyboard', () => {
    it('↓ opens on the first suggestion and ↑ on the last; Enter takes it, and submits nothing', () => {
        const host = setup(Basic);
        focusInput();
        key('ArrowDown');
        expect(panel()).not.toBeNull();
        expect(active()).toBe('p1');
        key('ArrowDown');
        expect(active()).toBe('p2');
        expect(one('#p2').classList).toContain('duc-option--active');
        expect(one('#p2').getAttribute('aria-selected')).toBe('true');
        const enter = key('Enter');
        expect(enter.defaultPrevented).toBe(true);
        expect(host.control.value).toEqual(PEOPLE[1]);

        key('ArrowUp');
        expect(active()).toBe('p4');
    });

    it('the arrows wrap; Home and End are the text’s', () => {
        setup(Basic);
        focusInput();
        key('ArrowUp');
        expect(active()).toBe('p4');
        expect(key('ArrowDown').defaultPrevented).toBe(true);
        expect(active()).toBe('p1');
        expect(key('Home').defaultPrevented).toBe(false);
    });

    it('Alt+↓ opens with nothing active; Alt+↑ closes', () => {
        const host = setup(Basic);
        focusInput();
        key('ArrowDown', { altKey: true });
        expect(panel()).not.toBeNull();
        expect(active()).toBeNull();
        key('ArrowUp', { altKey: true });
        expect(panel()).toBeNull();
        expect(host.reasons).toEqual([undefined]);
    });

    it('Enter keeps the typed text unless a suggestion was arrowed to, hovered or not', () => {
        const host = setup(Basic);
        type('a');
        one('#p1').dispatchEvent(new MouseEvent('mouseenter'));
        one('#p1').dispatchEvent(new MouseEvent('mousemove', { movementX: 1 }));
        render();
        expect(key('Enter').defaultPrevented).toBe(false);
        expect(host.control.value).toBe('a');
        expect(host.picked).toEqual([]);
    });

    it('Escape closes, keeps the text, and goes no further', () => {
        const host = setup(Basic);
        type('ba');
        const outer = vi.fn();
        document.body.addEventListener('keydown', outer);
        const escape = key('Escape');
        document.body.removeEventListener('keydown', outer);
        expect(escape.defaultPrevented).toBe(true);
        expect(outer).not.toHaveBeenCalled();
        expect(panel()).toBeNull();
        expect(input().value).toBe('ba');
        expect(host.control.value).toBe('ba');
        expect(host.reasons).toEqual(['escape']);
        // When closed, Escape is left to others.
        expect(key('Escape').defaultPrevented).toBe(false);
    });

    it('Tab takes the suggestion arrowed to and leaves; with none, it closes', () => {
        const host = setup(Basic);
        type('a');
        key('ArrowDown');
        const tab = key('Tab');
        expect(tab.defaultPrevented).toBe(false);
        expect(host.control.value).toEqual(PEOPLE[0]);
        type('a');
        key('Tab');
        expect(host.control.value).toBe('a');
        expect(host.reasons).toEqual(['select', 'tab']);
    });
});

describe('closing', () => {
    it('on a click outside, which lands; not on a click in the box', () => {
        const host = setup(Basic);
        type('a');
        click(one('.duc-input-group'));
        expect(panel()).not.toBeNull();
        const outside = one('#outside');
        let clicked = false;
        outside.addEventListener('click', () => (clicked = true));
        click(outside);
        expect(panel()).toBeNull();
        expect(clicked).toBe(true);
        expect(host.reasons).toEqual(['click']);
    });

    it('as focus leaves the input, touching the control and keeping the text', () => {
        const host = setup(Basic);
        type('someone new');
        type('a');
        blur();
        expect(panel()).toBeNull();
        expect(host.reasons).toEqual(['blur']);
        expect(host.control.touched).toBe(true);
        expect(host.control.value).toBe('a');
    });
});

describe('settings', () => {
    it('autoSelectActiveOption: the arrows write the text; Escape takes it back, leaving takes it', () => {
        const host = setup(Basic);
        host.selectActive.set(true);
        render();
        type('a');
        key('ArrowDown');
        expect(input().value).toBe('Amina');
        // Written but not selected, so the form still has the typed text.
        expect(host.control.value).toBe('a');
        key('Escape');
        expect(input().value).toBe('a');

        type('a');
        key('ArrowDown');
        key('ArrowDown');
        blur();
        expect(host.control.value).toEqual(PEOPLE[1]);
        expect(input().value).toBe('Baraka');
    });

    it('openOnClick: a click in the input opens the suggestions', () => {
        const host = setup(Basic);
        click(input());
        expect(panel()).toBeNull();
        host.openOnClick.set(true);
        render();
        click(input());
        expect(rows()).toHaveLength(4);
        expect(active()).toBeNull();
    });

    it('autocompleteDisabled: a plain input', () => {
        const host = setup(Basic);
        host.off.set(true);
        render();
        type('a');
        expect(panel()).toBeNull();
        expect(input().hasAttribute('aria-expanded')).toBe(false);
        expect(input().hasAttribute('role')).toBe(false);
        expect(key('ArrowDown').defaultPrevented).toBe(false);
    });

    it('takes its defaults from the providers, and its words; inputs win', () => {
        vi.useFakeTimers();
        const host = setup(Basic, [
            provideAutocompleteConfig({ openOnClick: true, searchDebounce: 10 }),
            provideAutocompleteLabels({ results: count => `${String(count)} personnes` })
        ]);
        click(input());
        expect(panel()).not.toBeNull();
        type('a');
        vi.advanceTimersByTime(500);
        expect(host.queries).toEqual(['a']);
        expect(announced).toEqual(['4 personnes']);
        key('Escape');
        host.openOnClick.set(false);
        render();
        click(input());
        expect(panel()).toBeNull();
    });
});

describe('with a reactive form', () => {
    it('shows a written value by displayWith, and floats the label', () => {
        const host = setup(Basic);
        host.control.setValue({ id: 4, name: 'Dawit' });
        render();
        expect(input().value).toBe('Dawit');
        expect(field().classList).not.toContain('duc-field--empty');
    });

    it('puts a reset’s text back over what was typed', () => {
        const host = setup(Basic);
        type('half typed');
        host.control.reset();
        render();
        expect(input().value).toBe('');
    });

    it('shows the text again once displayWith’s names arrive for a value chosen before them', () => {
        const host = setup(Basic);
        host.control.setValue({ id: 2, name: '' });
        render();
        expect(input().value).toBe('');
        host.names.set({ 2: 'Baraka N.' });
        render();
        expect(input().value).toBe('Baraka N.');
    });

    it('disabled by its form: closes, and the input says so', () => {
        const host = setup(Basic);
        type('a');
        host.control.disable();
        render();
        expect(panel()).toBeNull();
        expect(input().disabled).toBe(true);
        expect(field().classList).toContain('duc-field--disabled');
    });
});

@Component({
    selector: 'durusu-signal-form',
    imports: [...PARTS, SignalFormField],
    template: `
        <durusu-field>
            <label fieldLabel>City</label>
            <input id="input" durusuInput [autocompleteTriggerFor]="auto" [formField]="trip.city" />
        </durusu-field>
        <durusu-autocomplete #auto>
            @for (city of cities; track city) {
                <durusu-option [id]="city" [value]="city">{{ city }}</durusu-option>
            }
        </durusu-autocomplete>
    `
})
class SignalForm {
    readonly cities = ['Accra', 'Kampala', 'Nairobi'];
    readonly model = signal({ city: '' });
    readonly trip = form(this.model);
}

describe('with a signal form', () => {
    it('writes the text and the suggestion taken, and shows what the model holds', async () => {
        const host = setup(SignalForm);
        await settle();
        type('n');
        expect(host.model().city).toBe('n');
        click(one('#Nairobi'));
        await settle();
        expect(host.model().city).toBe('Nairobi');
        host.model.set({ city: 'Accra' });
        await settle();
        expect(input().value).toBe('Accra');
    });
});

@Component({
    selector: 'durusu-bare',
    imports: PARTS,
    template: `
        <div id="origin" autocompleteOrigin #origin="autocompleteOrigin">
            <input
                id="input"
                aria-label="Search"
                [autocompleteTriggerFor]="auto"
                [autocompleteConnectedTo]="origin"
            />
        </div>
        <input id="second" aria-label="Again" [autocompleteTriggerFor]="auto" />
        <durusu-autocomplete #auto aria-label="Results" [panelWidth]="width()" panelClass="brand">
            <durusu-optgroup label="Fruit">
                <durusu-option id="apple" value="apple">Apple</durusu-option>
            </durusu-optgroup>
        </durusu-autocomplete>
    `
})
class Bare {
    readonly width = signal<number | undefined>(undefined);
}

/** Stubs an element's box, since jsdom has no layout. */
function setRect(element: Element, width: number): void {
    const rect = {
        left: 10,
        top: 20,
        width,
        height: 48,
        x: 10,
        y: 20,
        right: 10 + width,
        bottom: 68
    };
    element.getBoundingClientRect = () => ({ ...rect, toJSON: () => ({}) }) as DOMRect;
}

describe('outside a field', () => {
    it('lines up with the origin given, at its width; a wider panelWidth wins', () => {
        const host = setup(Bare);
        setRect(one('#origin'), 300);
        type('a');
        const pane = one('.dub-overlay__panel');
        expect(pane.style.width).toBe('300px');
        expect(pane.classList).toContain('brand');
        // Labelled by its own label rather than the field's.
        expect(listbox().getAttribute('aria-label')).toBe('Results');
        expect(listbox().hasAttribute('aria-labelledby')).toBe(false);
        // The arrow keys skip group labels.
        key('ArrowDown');
        expect(active()).toBe('apple');

        key('Escape');
        host.width.set(420);
        render();
        type('ap');
        expect(one('.dub-overlay__panel').style.width).toBe('420px');
    });

    it('works as a plain input, with no form: the suggestion taken is its text', () => {
        setup(Bare);
        type('a');
        click(one('#apple'));
        expect(input().value).toBe('apple');
    });

    it('serves one input at a time: another’s typing takes the panel', () => {
        setup(Bare);
        type('a');
        const second = one('#second') as HTMLInputElement;
        second.focus();
        render();
        second.value = 'a';
        second.dispatchEvent(new Event('input', { bubbles: true }));
        render();
        expect(document.querySelectorAll('.duc-autocomplete__panel')).toHaveLength(1);
        expect(second.getAttribute('aria-expanded')).toBe('true');
        expect(input().getAttribute('aria-expanded')).toBe('false');
    });

    it('warns of an input with no name, in development', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            selector: 'durusu-unnamed',
            imports: PARTS,
            template: `<input [autocompleteTriggerFor]="auto" /><durusu-autocomplete #auto />`
        })
        class Unnamed {}
        setup(Unnamed);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('needs a name'));
        warn.mockRestore();
    });
});

@Component({
    selector: 'durusu-with-chips',
    imports: [...PARTS, ChipsModule, ReactiveFormsModule],
    template: `
        <durusu-field>
            <label fieldLabel>People</label>
            <durusu-chip-grid [formControl]="chosen">
                @for (person of chosen.value; track person) {
                    <durusu-chip [value]="person" removable>{{ person }}</durusu-chip>
                }
                <input
                    id="input"
                    chipInput
                    [autocompleteTriggerFor]="auto"
                    (input)="typed.set($any($event.target).value)"
                />
            </durusu-chip-grid>
        </durusu-field>
        <durusu-autocomplete #auto>
            @for (name of matches(); track name) {
                <durusu-option [id]="name" [value]="name">{{ name }}</durusu-option>
            }
        </durusu-autocomplete>
    `
})
class WithChips {
    readonly chosen = new FormControl<readonly string[]>([], { nonNullable: true });
    readonly typed = signal('');
    readonly matches = computed(() =>
        PEOPLE.map(person => person.name).filter(name =>
            name.toLowerCase().includes(this.typed().toLowerCase())
        )
    );
}

describe('on a chip grid’s input', () => {
    it('is the combobox, and adds the suggestion taken as a chip', () => {
        const host = setup(WithChips);
        expect(input().getAttribute('role')).toBe('combobox');
        expect(input().getAttribute('aria-expanded')).toBe('false');
        type('ba');
        key('ArrowDown');
        key('Enter');
        expect(host.chosen.value).toEqual(['Baraka']);
        expect(input().value).toBe('');
        expect(panel()).toBeNull();
    });

    it('leaves Enter on typed text, with nothing arrowed to, to the chip input', () => {
        const host = setup(WithChips);
        type('Zola');
        key('Enter');
        expect(host.chosen.value).toEqual(['Zola']);
    });

    it('adds a suggestion clicked', () => {
        const host = setup(WithChips);
        type('d');
        click(one('#Dawit'));
        expect(host.chosen.value).toEqual(['Dawit']);
        expect(input().value).toBe('');
    });
});

@Component({
    selector: 'durusu-swapped',
    imports: PARTS,
    template: `
        <input
            id="input"
            durusuInput
            aria-label="Name"
            value="Preset"
            [autocompleteTriggerFor]="second() ? two : one"
        />
        <durusu-autocomplete #one (closed)="closes.push('one')">
            <durusu-option value="Alpha">Alpha</durusu-option>
        </durusu-autocomplete>
        <durusu-autocomplete #two (closed)="closes.push('two')">
            <durusu-option value="Beta">Beta</durusu-option>
        </durusu-autocomplete>
    `
})
class Swapped {
    readonly second = signal(false);
    readonly closes: string[] = [];
}

describe('changes under an open panel', () => {
    it('keeps the text its input was written with', () => {
        setup(Swapped);
        expect(input().value).toBe('Preset');
    });

    it('closes when another autocomplete is bound, and opens that one next', () => {
        const host = setup(Swapped);
        type('a');
        expect(rows()).toEqual(['Alpha']);
        host.second.set(true);
        render();
        render();
        expect(panel()).toBeNull();
        expect(host.closes).toEqual(['one']);
        type('ab');
        expect(rows()).toEqual(['Beta']);
    });

    it('closes when turned off, or when its control is disabled', () => {
        const host = setup(Basic);
        type('a');
        host.off.set(true);
        render();
        expect(panel()).toBeNull();
        host.off.set(false);
        type('ab');
        type('a');
        expect(panel()).not.toBeNull();
        host.control.disable();
        render();
        expect(panel()).toBeNull();
    });

    it('is a plain input of the form while turned off', () => {
        const host = setup(Basic);
        type('a');
        key('ArrowDown');
        key('Enter');
        host.off.set(true);
        render();
        type('free');
        expect(host.control.value).toBe('free');
        expect(panel()).toBeNull();
        host.off.set(false);
        host.names.set({});
        render();
        expect(input().value).toBe('free');
    });

    it('closes on Enter with nothing arrowed to, and leaves the key to the form', () => {
        const host = setup(Basic);
        type('a');
        expect(key('Enter').defaultPrevented).toBe(false);
        expect(panel()).toBeNull();
        expect(host.reasons).toEqual(['enter']);
        expect(host.control.value).toBe('a');
    });

    it('submits nothing while the Enter that took a suggestion is held', () => {
        const host = setup(Basic);
        type('a');
        key('ArrowDown');
        key('Enter');
        expect(host.picked).toHaveLength(1);
        expect(key('Enter', { repeat: true }).defaultPrevented).toBe(true);
        expect(key('Enter').defaultPrevented).toBe(false);
    });

    it('leaves with the text that a chip input made a chip of', () => {
        const host = setup(WithChips);
        type('Bar');
        expect(panel()).not.toBeNull();
        key('Enter');
        expect(host.chosen.value).toEqual(['Bar']);
        expect(panel()).toBeNull();
    });
});

describe('AutocompleteModule', () => {
    it('brings the autocomplete, its trigger, origin and highlight, and the options', () => {
        @Component({
            selector: 'durusu-module-host',
            imports: [AutocompleteModule],
            template: `
                <input id="input" aria-label="Pick" [autocompleteTriggerFor]="auto" />
                <durusu-autocomplete #auto>
                    <durusu-optgroup label="G">
                        <durusu-option id="one" value="one"
                            ><durusu-autocomplete-highlight text="One"
                        /></durusu-option>
                    </durusu-optgroup>
                </durusu-autocomplete>
            `
        })
        class ModuleHost {}
        setup(ModuleHost);
        type('o');
        expect(rows()).toEqual(['One']);
        expect(one('.duc-autocomplete__match').textContent).toBe('O');
    });
});

const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the autocomplete stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./autocomplete.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    // A slot that isn't a token has no fallback, so the property would be dropped silently.
    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-autocomplete-[a-z0-9-]+\)/);
    });

    it('draws the panel as the select’s and the combobox’s, from the design system’s values', () => {
        for (const reference of [
            'var(--duc-autocomplete-panel-background-color, var(--duc-panel-background-color, var(--durusu-sys-surface-overlay)))',
            'var(--duc-autocomplete-panel-border-color, var(--duc-panel-border-color, var(--durusu-sys-outline-subtle)))',
            'var(--duc-autocomplete-panel-elevation-shadow, var(--duc-panel-elevation-shadow, var(--durusu-sys-elevation-2)))',
            'var(--duc-autocomplete-panel-border-radius, var(--duc-panel-border-radius, var(--durusu-sys-radius-xl)))',
            'var(--duc-autocomplete-panel-padding, 4px)',
            'var(--duc-autocomplete-panel-gap, 2px)',
            'var(--duc-autocomplete-panel-max-height, 18rem)',
            'var(--duc-autocomplete-panel-offset, var(--duc-panel-offset, 2px))',
            'var(--duc-autocomplete-enter-distance, 4px)',
            'var(--duc-autocomplete-enter-duration, var(--durusu-sys-duration-150))',
            'var(--duc-autocomplete-exit-duration, var(--durusu-sys-duration-80))',
            'var(--duc-autocomplete-match-font-weight, var(--durusu-sys-font-weight-semibold))',
            'var(--duc-autocomplete-loading-spinner-size, 20px)',
            'var(--duc-scrollbar-thumb-color, color-mix(in oklch, var(--durusu-sys-on-surface) 18%, transparent))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('uses only the system’s real token names', () => {
        expect(css).not.toMatch(/--durusu-sys-(border|text|text-muted)[,)]/);
    });

    it('has no zoom, no status row and no field-radius copy', () => {
        expect(css).not.toContain('scaleY');
        expect(css).not.toContain('__status');
        // The spinner reads the field's radius token directly.
        expect(css).not.toContain('--duc-autocomplete-field-border-radius');
    });

    it('enters and leaves by one class, and hides its host', () => {
        expect(css).toMatch(/\.duc-autocomplete__panel--open \{[^}]*opacity: 1/);
        expect(css).toMatch(/durusu-autocomplete \{\s*display: none/);
    });
});

describe('autocomplete overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;
    const themeOnly = (body: string) =>
        compileString(`@use 'autocomplete/autocomplete-theme' as autocomplete;\n${body}`, options)
            .css;

    it('writes a known token as its property, on the selector it is in', () => {
        const css = themed(
            `.brand-pane { @include durusu.autocomplete-overrides((panel-border-radius: 0)); }`
        );
        expect(css).toMatch(/\.brand-pane \{\s*--duc-autocomplete-panel-border-radius: 0/);
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of ['not-a-token', 'panel-color']) {
            expect(
                () => themeOnly(`.t { @include autocomplete.overrides((${unknown}: 0)); }`),
                unknown
            ).toThrow(/is not one of the component's tokens/);
        }
    }, 30_000);
});

describe('in an input group', () => {
    @Component({
        imports: [...PARTS, InputGroupModule],
        changeDetection: ChangeDetectionStrategy.OnPush,
        template: `
            <durusu-input-group>
                <input
                    id="input"
                    durusuInput
                    aria-label="Assignee"
                    [autocompleteTriggerFor]="auto"
                />
                <svg id="addon" inputGroupAddon viewBox="0 0 24 24" aria-hidden="true"></svg>
            </durusu-input-group>
            <durusu-autocomplete #auto [loading]="loading()">
                <durusu-option value="Ada">Ada</durusu-option>
            </durusu-autocomplete>
        `
    })
    class Grouped {
        readonly loading = signal(false);
    }

    it('shows the spinner as an addon after the input while it loads', () => {
        const host = setup(Grouped);
        host.loading.set(true);
        render();
        const spinner = one('.duc-input-group > .duc-autocomplete__spinner');
        expect(spinner.classList).toContain('duc-input-group__addon');
        expect(spinner.previousElementSibling).toBe(one('#input'));
        host.loading.set(false);
        render();
        expect(document.querySelector('.duc-autocomplete__spinner')).toBeNull();
    });
});
