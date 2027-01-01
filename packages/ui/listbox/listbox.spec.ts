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
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { form, maxLength, FormField as SignalFormField, required } from '@angular/forms/signals';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { LiveAnnouncer } from '@durusu/base/a11y';
import { FieldModule } from '@durusu/ui/field';
import { ListOption } from '@durusu/ui/option';
import { Listbox } from './listbox';
import { provideListboxConfig, provideListboxLabels } from './listbox-config';
import { ListboxChange } from './listbox-types';
import { ListboxModule } from './listbox-module';

const here = (path: string) => resolve(dirname(fileURLToPath(import.meta.url)), path);

/** What the listbox says, without a live region to read. */
const announced: string[] = [];
const ANNOUNCER: Provider = {
    provide: LiveAnnouncer,
    useValue: { announce: (message: string) => announced.push(message) }
};

let fixture: ComponentFixture<unknown> | undefined;

function setup<T>(component: new () => T, providers: (Provider | EnvironmentProviders)[] = []): T {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [component], providers: [ANNOUNCER, ...providers] });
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
    for (const element of Array.from(document.body.children)) element.remove();
});

/** Flushes bindings, effects and render hooks. */
function render(): void {
    fixture?.detectChanges();
    TestBed.tick();
}

async function settle(): Promise<void> {
    render();
    await fixture?.whenStable();
    render();
}

const root = () => document.body;
const one = <E extends Element = HTMLElement>(selector: string): E => {
    const found = root().querySelector<E>(selector);
    if (!found) throw new Error(`Expected ${selector}, found none.`);
    return found;
};
const all = (selector: string) => Array.from(root().querySelectorAll<HTMLElement>(selector));
const list = () => one('[role="listbox"]');
const host = () => one('durusu-listbox');
const rows = () => all('durusu-option');
const row = (text: string) => {
    const found = rows().find(each => each.textContent?.trim().startsWith(text));
    if (!found) throw new Error(`Expected a row "${text}".`);
    return found;
};
const selected = () =>
    rows()
        .filter(each => each.getAttribute('aria-selected') === 'true')
        .map(each => each.textContent?.trim());
const tabStops = () => rows().filter(each => each.tabIndex === 0);
const focused = () => document.activeElement?.textContent?.trim();

function key(name: string, init: KeyboardEventInit = {}): void {
    const on = document.activeElement ?? list();
    on.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, ...init }));
    render();
}

function click(element: HTMLElement, init: MouseEventInit = {}): void {
    element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, ...init }));
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, ...init }));
    render();
}

function focus(element: HTMLElement): void {
    element.focus();
    render();
}

@Component({
    selector: 'durusu-written',
    imports: [ListboxModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-listbox
            #listbox
            aria-label="Fruit"
            [multiple]="multiple()"
            [disabled]="disabled()"
            [maxLength]="limit()"
            [selectionFollowsFocus]="follows()"
            [showSelectAll]="selectAll()"
            [loading]="loading()"
            [(value)]="value"
            (selectionChange)="changes.push($event)"
        >
            <durusu-option value="apple">Apple</durusu-option>
            <durusu-option value="banana">Banana</durusu-option>
            <durusu-option value="cherry" disabled>Cherry</durusu-option>
            <durusu-optgroup label="Citrus">
                <durusu-option value="lemon">Lemon</durusu-option>
                <durusu-option value="lime">Lime</durusu-option>
            </durusu-optgroup>
            <durusu-option value="mango">Mango</durusu-option>
        </durusu-listbox>
    `
})
class Written {
    readonly listbox = viewChild.required<Listbox>('listbox');
    readonly multiple = signal(false);
    readonly disabled = signal(false);
    readonly limit = signal<number | undefined>(undefined);
    readonly follows = signal<boolean | undefined>(undefined);
    readonly selectAll = signal(false);
    readonly loading = signal(false);
    readonly value = signal<unknown>(null);
    readonly changes: ListboxChange[] = [];
}

describe('a listbox of written rows', () => {
    it('is a named listbox of options, its name on the list rather than the host', () => {
        setup(Written);
        expect(list().getAttribute('aria-label')).toBe('Fruit');
        expect(list().getAttribute('aria-orientation')).toBe('vertical');
        expect(list().getAttribute('aria-multiselectable')).toBe('false');
        expect(host().hasAttribute('aria-label')).toBe(false);
        expect(host().hasAttribute('id')).toBe(false);
        expect(rows()).toHaveLength(6);
        expect(one('durusu-optgroup').getAttribute('role')).toBe('group');
    });

    it('chooses a row on a click, two-way, and emits once', () => {
        const page = setup(Written);
        click(row('Banana'));
        expect(page.value()).toBe('banana');
        expect(selected()).toEqual(['Banana']);
        expect(page.changes.map(change => change.value)).toEqual(['banana']);
        expect(page.changes[0]?.source).toBe(page.listbox());
        click(row('Banana'));
        expect(page.changes).toHaveLength(1);
    });

    it('shows a value written to it, without emitting', () => {
        const page = setup(Written);
        page.value.set('lime');
        render();
        expect(selected()).toEqual(['Lime']);
        expect(page.changes).toHaveLength(0);
    });

    it('is one tab stop, on its first row', () => {
        setup(Written);
        expect(tabStops()).toEqual([row('Apple')]);
        expect(list().tabIndex).toBe(-1);
    });

    it('puts the tab stop on the chosen row, also when the rows bind their values in a loop', () => {
        @Component({
            selector: 'durusu-bound',
            imports: [ListboxModule],
            template: `<durusu-listbox aria-label="Plan" [(value)]="plan">
                @for (each of plans; track each.id) {
                    <durusu-option [value]="each.id">{{ each.name }}</durusu-option>
                }
            </durusu-listbox>`
        })
        class Bound {
            readonly plans = [
                { id: 'free', name: 'Free' },
                { id: 'team', name: 'Team' },
                { id: 'business', name: 'Business' }
            ];
            readonly plan = signal('team');
        }
        setup(Bound);
        expect(tabStops()).toEqual([row('Team')]);
    });

    it('moves the tab stop to a value written while focus is away', () => {
        const page = setup(Written);
        page.value.set('mango');
        render();
        expect(tabStops()).toEqual([row('Mango')]);
    });

    it('chooses the row the keys reach, passing over disabled rows', () => {
        const page = setup(Written);
        focus(row('Apple'));
        key('ArrowDown');
        expect(focused()).toBe('Banana');
        expect(page.value()).toBe('banana');
        key('ArrowDown');
        // Cherry is disabled, so the keys pass over it, as the design system's option asks.
        expect(focused()).toBe('Lemon');
        expect(page.value()).toBe('lemon');
        key('End');
        expect(page.value()).toBe('mango');
        key('Home');
        expect(page.value()).toBe('apple');
        key('l');
        expect(focused()).toBe('Lemon');
        expect(page.value()).toBe('lemon');
        expect(tabStops()).toEqual([row('Lemon')]);
    });

    it('only moves, and chooses with Space or Enter, without selectionFollowsFocus', () => {
        const page = setup(Written);
        page.follows.set(false);
        render();
        focus(row('Apple'));
        key('ArrowDown');
        expect(page.value()).toBeNull();
        key(' ');
        expect(page.value()).toBe('banana');
        key('ArrowDown');
        key('Enter');
        expect(page.value()).toBe('lemon');
    });

    it('never chooses a disabled row', () => {
        const page = setup(Written);
        expect(row('Cherry').getAttribute('aria-disabled')).toBe('true');
        click(row('Cherry'));
        expect(page.value()).toBeNull();
    });

    it('marks the chosen row with a check, and no box, when single', () => {
        setup(Written);
        click(row('Apple'));
        expect(row('Apple').querySelector('.duc-option__checkmark')).not.toBeNull();
        expect(root().querySelector('durusu-pseudo-checkbox')).toBeNull();
    });

    it('takes no tab stop and chooses nothing while disabled', () => {
        const page = setup(Written);
        page.disabled.set(true);
        render();
        expect(list().getAttribute('aria-disabled')).toBe('true');
        expect(host().classList).toContain('duc-listbox--disabled');
        expect(rows().every(each => each.tabIndex === -1)).toBe(true);
        expect(rows().every(each => each.getAttribute('aria-disabled') === 'true')).toBe(true);
        click(row('Apple'));
        expect(page.value()).toBeNull();
    });

    it('focuses its tab-stop row with focus()', () => {
        const page = setup(Written);
        page.value.set('lime');
        render();
        page.listbox().focus();
        render();
        expect(document.activeElement).toBe(row('Lime'));
        expect(host().classList).toContain('duc-listbox--focused');
    });

    it('clears the choice with clear()', () => {
        const page = setup(Written);
        click(row('Apple'));
        page.listbox().clear();
        render();
        expect(page.value()).toBeNull();
    });

    it('says it is loading, and is busy', () => {
        const page = setup(Written);
        page.loading.set(true);
        render();
        expect(list().getAttribute('aria-busy')).toBe('true');
        const status = one('.duc-listbox__status');
        expect(status.textContent?.trim()).toBe('Loading…');
        expect(list().getAttribute('aria-describedby')).toBe(status.id);
    });
});

describe('a row of no value', () => {
    @Component({
        selector: 'durusu-with-none',
        imports: [ListboxModule],
        template: `<durusu-listbox aria-label="Priority" [(value)]="value">
            <durusu-option>No preference</durusu-option>
            <durusu-option value="high">High</durusu-option>
        </durusu-listbox>`
    })
    class WithNone {
        readonly value = signal<unknown>('high');
    }

    it('is chosen while nothing else is, and clears the choice', () => {
        const page = setup(WithNone);
        expect(selected()).toEqual(['High']);
        click(row('No preference'));
        expect(page.value()).toBeNull();
        expect(selected()).toEqual(['No preference']);
    });
});

describe('a multiple listbox', () => {
    function multiple(extra: (page: Written) => void = () => undefined): Written {
        const page = setup(Written);
        page.multiple.set(true);
        page.value.set([]);
        extra(page);
        render();
        return page;
    }

    it('is multiselectable, with a box on each row, toggled by a click', () => {
        const page = multiple();
        expect(list().getAttribute('aria-multiselectable')).toBe('true');
        expect(all('durusu-pseudo-checkbox')).toHaveLength(6);
        click(row('Lime'));
        click(row('Apple'));
        // In the rows' order, whatever order they were chosen in.
        expect(page.value()).toEqual(['apple', 'lime']);
        expect(selected()).toEqual(['Apple', 'Lime']);
        click(row('Apple'));
        expect(page.value()).toEqual(['lime']);
    });

    it('toggles the active row with Space, and never follows focus', () => {
        const page = multiple();
        focus(row('Apple'));
        key(' ');
        key('ArrowDown');
        expect(page.value()).toEqual(['apple']);
        expect(row('Apple').getAttribute('aria-selected')).toBe('true');
        expect(row('Banana').getAttribute('aria-selected')).toBe('false');
    });

    it('toggles once for a key held down', () => {
        const page = setup(Written);
        page.multiple.set(true);
        render();
        focus(row('Apple'));
        key(' ');
        key(' ', { repeat: true });
        key('Enter', { repeat: true });
        expect(page.value()).toEqual(['apple']);
        expect(page.changes).toHaveLength(1);
    });

    it('chooses a range with Shift and the arrows, past a disabled row', () => {
        const page = multiple();
        focus(row('Apple'));
        key(' ');
        key('ArrowDown', { shiftKey: true });
        key('ArrowDown', { shiftKey: true });
        expect(focused()).toBe('Lemon');
        expect(page.value()).toEqual(['apple', 'banana', 'lemon']);
    });

    it('chooses a range with Shift and a click, or Shift and Space', () => {
        const page = multiple();
        click(row('Banana'));
        click(row('Lime'), { shiftKey: true });
        expect(page.value()).toEqual(['banana', 'lemon', 'lime']);
        focus(row('Mango'));
        key(' ', { shiftKey: true });
        expect(page.value()).toEqual(['banana', 'lemon', 'lime', 'mango']);
    });

    it('chooses to either end with Ctrl, Shift and Home or End', () => {
        const page = multiple();
        focus(row('Lemon'));
        key('End', { ctrlKey: true, shiftKey: true });
        expect(page.value()).toEqual(['lemon', 'lime', 'mango']);
        expect(focused()).toBe('Mango');
    });

    it('chooses every row that can be with Ctrl+A, then none', () => {
        const page = multiple();
        focus(row('Apple'));
        key('a', { ctrlKey: true });
        expect(page.value()).toEqual(['apple', 'banana', 'lemon', 'lime', 'mango']);
        key('a', { metaKey: true });
        expect(page.value()).toEqual([]);
        page.listbox().selectAll();
        render();
        expect(page.value()).toEqual(['apple', 'banana', 'lemon', 'lime', 'mango']);
    });

    it('stops at maxLength: the other rows disabled but reachable, and that announced', () => {
        const page = multiple(each => each.limit.set(2));
        click(row('Apple'));
        click(row('Banana'));
        expect(announced).toContain('Limit reached: up to 2 can be chosen');
        expect(row('Lemon').getAttribute('aria-disabled')).toBe('true');
        expect(row('Apple').getAttribute('aria-disabled')).toBeNull();
        click(row('Lemon'));
        expect(page.value()).toEqual(['apple', 'banana']);
        // The rows the limit disables can still be reached and read.
        focus(row('Banana'));
        key('ArrowDown');
        expect(focused()).toBe('Lemon');
        // Ctrl+A does nothing with a limit, and a range is cut at it.
        click(row('Banana'));
        key('a', { ctrlKey: true });
        expect(page.value()).toEqual(['apple']);
        click(row('Lime'));
        click(row('Mango'), { shiftKey: true });
        expect(page.value()).toEqual(['apple', 'lime']);
    });

    it('has a select-all box that chooses every row that can be, or none', () => {
        const page = multiple(each => each.selectAll.set(true));
        const box = () => one<HTMLInputElement>('.duc-listbox__select-all input');
        expect(box().checked).toBe(false);
        expect(box().getAttribute('aria-controls')).toBe(list().id);
        expect(one('.duc-listbox__select-all').textContent?.trim()).toBe('Select all');
        click(row('Apple'));
        expect(box().indeterminate).toBe(true);
        box().click();
        render();
        expect(page.value()).toEqual(['apple', 'banana', 'lemon', 'lime', 'mango']);
        expect(box().checked).toBe(true);
        box().click();
        render();
        expect(page.value()).toEqual([]);
    });

    it('has no select-all box with a limit, nor when single', () => {
        const page = multiple(each => {
            each.selectAll.set(true);
            each.limit.set(3);
        });
        expect(root().querySelector('.duc-listbox__select-all')).toBeNull();
        page.limit.set(undefined);
        page.multiple.set(false);
        page.value.set(null);
        render();
        expect(root().querySelector('.duc-listbox__select-all')).toBeNull();
    });
});

interface Country {
    readonly code: string;
    readonly name: string;
    readonly region: string;
    readonly capital: string;
    readonly closed?: boolean;
}

const COUNTRIES: readonly Country[] = [
    { code: 'KE', name: 'Kenya', region: 'Africa', capital: 'Nairobi' },
    { code: 'GH', name: 'Ghana', region: 'Africa', capital: 'Accra' },
    { code: 'PT', name: 'Portugal', region: 'Europe', capital: 'Lisbon' },
    { code: 'CH', name: 'Switzerland', region: 'Europe', capital: 'Bern', closed: true },
    { code: 'JP', name: 'Japan', region: 'Asia', capital: 'Tokyo' }
];

@Component({
    selector: 'durusu-data',
    imports: [ListboxModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-listbox
            aria-label="Countries"
            [options]="countries()"
            optionLabel="name"
            optionValue="code"
            optionDisabled="closed"
            [optionDescription]="described() ? 'capital' : null"
            [groupBy]="group() ? 'region' : null"
            [multiple]="multiple()"
            [compareWith]="compare"
            [(value)]="value"
        >
            @if (own()) {
                <ng-template
                    listboxOption
                    [listboxOptionOf]="countries()"
                    let-country
                    let-selected="selected"
                    let-disabled="disabled"
                >
                    <span class="own"
                        >{{ country.code }} {{ country.name }} {{ selected ? 'yes' : 'no' }}
                        {{ disabled ? 'closed' : 'open' }}</span
                    >
                </ng-template>
                <ng-template listboxEmpty
                    ><span class="own-empty">No countries yet.</span></ng-template
                >
            }
        </durusu-listbox>
    `
})
class Data {
    readonly countries = signal<readonly Country[]>(COUNTRIES);
    readonly group = signal(false);
    readonly described = signal(false);
    readonly multiple = signal(false);
    readonly own = signal(false);
    readonly value = signal<unknown>(null);
    compare = (first: unknown, second: unknown) => first === second;
}

describe('a listbox drawn from options', () => {
    it('draws a row for each item by its accessors', () => {
        const page = setup(Data);
        expect(rows().map(each => each.textContent?.trim())).toEqual(
            COUNTRIES.map(country => country.name)
        );
        expect(row('Switzerland').getAttribute('aria-disabled')).toBe('true');
        click(row('Ghana'));
        expect(page.value()).toBe('GH');
    });

    it('puts items under their headings, in the order the headings first come', () => {
        const page = setup(Data);
        page.group.set(true);
        render();
        expect(all('.duc-optgroup__label').map(each => each.textContent?.trim())).toEqual([
            'Africa',
            'Europe',
            'Asia'
        ]);
        expect(all('durusu-optgroup')[1]?.querySelectorAll('durusu-option')).toHaveLength(2);
    });

    it('gives each row a second line with optionDescription', () => {
        const page = setup(Data);
        page.described.set(true);
        render();
        expect(row('Kenya').querySelector('.duc-option__description')?.textContent?.trim()).toBe(
            'Nairobi'
        );
        expect(row('Kenya').querySelector('.duc-option__label')?.textContent?.trim()).toBe('Kenya');
    });

    it('moves through the rows it draws, as through written ones', () => {
        const page = setup(Data);
        focus(row('Kenya'));
        key('ArrowDown');
        key('ArrowDown');
        key('ArrowDown');
        // Switzerland is closed, so the keys pass over it.
        expect(focused()).toBe('Japan');
        expect(page.value()).toBe('JP');
    });

    it('keeps the keys, focus and the start of a range on their item as others come and go', async () => {
        const page = setup(Data);
        page.multiple.set(true);
        render();
        focus(row('Ghana'));
        key(' ');
        expect(page.value()).toEqual(['GH']);
        page.countries.set([
            { code: 'EG', name: 'Egypt', region: 'Africa', capital: 'Cairo' },
            ...COUNTRIES
        ]);
        await settle();
        expect(focused()).toBe('Ghana');
        expect(tabStops().map(each => each.textContent?.trim())).toEqual(['Ghana']);
        key('ArrowDown', { shiftKey: true });
        expect(page.value()).toEqual(['GH', 'PT']);
    });

    it('passes focus to the row in its place when its own goes, and takes it back when all do', async () => {
        const page = setup(Data);
        page.multiple.set(true);
        page.value.set(['KE']);
        render();
        focus(row('Japan'));
        page.countries.set(COUNTRIES.slice(0, 3));
        await settle();
        expect(focused()).toBe('Portugal');
        page.countries.set([]);
        await settle();
        expect(document.activeElement).toBe(list());
    });

    it('takes no focus back from a user who left the list', async () => {
        const page = setup(Data);
        focus(row('Japan'));
        (document.activeElement as HTMLElement).blur();
        await settle();
        page.countries.set(COUNTRIES.slice(0, 2));
        await settle();
        expect(document.activeElement).toBe(document.body);
    });

    it('fills each row with a template of your own, given the item and its state', () => {
        const page = setup(Data);
        page.own.set(true);
        page.value.set('KE');
        render();
        expect(row('KE').querySelector('.own')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
            'KE Kenya yes open'
        );
        expect(row('CH').textContent).toContain('closed');
    });

    it('shows your empty state, or its label, in place of no rows, and is its own tab stop', () => {
        const page = setup(Data);
        page.countries.set([]);
        render();
        expect(one('.duc-listbox__status').textContent?.trim()).toBe('No options');
        expect(list().tabIndex).toBe(0);
        expect(list().getAttribute('aria-describedby')).toBe(one('.duc-listbox__status').id);
        page.own.set(true);
        render();
        expect(one('.duc-listbox__status .own-empty').textContent).toBe('No countries yet.');
    });

    it('matches values by compareWith', () => {
        @Component({
            selector: 'durusu-by-id',
            imports: [ListboxModule],
            template: `<durusu-listbox
                aria-label="Owner"
                [options]="people"
                optionLabel="name"
                [compareWith]="byId"
                [(value)]="owner"
            />`
        })
        class ById {
            readonly people = [
                { id: 1, name: 'Ada' },
                { id: 2, name: 'Grace' }
            ];
            readonly owner = signal<unknown>({ id: 2, name: 'Grace' });
            readonly byId = (first: { id: number } | null, second: { id: number } | null) =>
                first?.id === second?.id;
        }
        setup(ById);
        expect(selected()).toEqual(['Grace']);
    });
});

@Component({
    selector: 'durusu-reactive',
    imports: [FieldModule, ListboxModule, ReactiveFormsModule],
    template: `
        <durusu-field>
            <label fieldLabel>Delivery window</label>
            <durusu-listbox [formControl]="window" aria-describedby="own">
                <durusu-option value="morning">Morning</durusu-option>
                <durusu-option value="evening">Evening</durusu-option>
            </durusu-listbox>
            <durusu-hint>When we may come.</durusu-hint>
            <durusu-error>Choose when to deliver.</durusu-error>
        </durusu-field>
        <span id="own">Ours</span>
        <button id="outside">Outside</button>
    `
})
class Reactive {
    readonly window = new FormControl<string | null>(null, Validators.required);
}

describe('forms', () => {
    const field = () => one('durusu-field');

    it('is a reactive form control in a field: named, described, validated, disabled', async () => {
        const page = setup(Reactive);
        await settle();
        const label = one('.duc-field-label');
        expect(list().getAttribute('aria-labelledby')).toBe(label.id);
        // The listbox draws its own box, and the field lays out round it.
        expect(field().classList).toContain('duc-field--own-box');
        const hint = one('durusu-hint');
        expect(list().getAttribute('aria-describedby')).toBe(`own ${hint.id}`);
        expect(list().getAttribute('aria-required')).toBe('true');

        focus(row('Morning'));
        focus(one('#outside'));
        await settle();
        expect(page.window.touched).toBe(true);
        expect(field().classList).toContain('duc-field--invalid');
        expect(list().getAttribute('aria-invalid')).toBe('true');

        click(row('Evening'));
        expect(page.window.value).toBe('evening');
        page.window.setValue('morning');
        render();
        expect(selected()).toEqual(['Morning']);

        page.window.disable();
        await settle();
        expect(list().getAttribute('aria-disabled')).toBe('true');
        expect(field().classList).toContain('duc-field--disabled');
    });

    it('binds a signal form field: value, required and maxLength', async () => {
        @Component({
            selector: 'durusu-signal-form',
            imports: [FieldModule, ListboxModule, SignalFormField],
            template: `
                <durusu-field>
                    <label fieldLabel>Toppings</label>
                    <durusu-listbox multiple [formField]="order.toppings">
                        <durusu-option value="basil">Basil</durusu-option>
                        <durusu-option value="olives">Olives</durusu-option>
                        <durusu-option value="tomato">Tomato</durusu-option>
                    </durusu-listbox>
                </durusu-field>
            `
        })
        class SignalForm {
            readonly model = signal({ toppings: ['basil'] as string[] });
            readonly order = form(this.model, path => {
                required(path.toppings);
                maxLength(path.toppings, 2);
            });
        }
        const page = setup(SignalForm);
        await settle();
        expect(selected()).toEqual(['Basil']);
        click(row('Tomato'));
        await settle();
        expect(page.model().toppings).toEqual(['basil', 'tomato']);
        expect(row('Olives').getAttribute('aria-disabled')).toBe('true');
        expect(list().getAttribute('aria-required')).toBe('true');
    });

    it('binds ngModel', async () => {
        @Component({
            selector: 'durusu-template-driven',
            imports: [FormsModule, ListboxModule],
            template: `<durusu-listbox aria-label="Size" name="size" [(ngModel)]="size">
                <durusu-option value="s">Small</durusu-option>
                <durusu-option value="m">Medium</durusu-option>
            </durusu-listbox>`
        })
        class TemplateDriven {
            size = 'm';
        }
        const page = setup(TemplateDriven);
        await settle();
        expect(selected()).toEqual(['Medium']);
        click(row('Small'));
        await settle();
        expect(page.size).toBe('s');
    });
});

describe('config and labels', () => {
    it('takes its words from its labels', () => {
        const page = setup(Written, [
            provideListboxLabels({ selectAll: 'Tout', loading: 'Chargement', limit: () => 'Max' })
        ]);
        page.multiple.set(true);
        page.value.set([]);
        page.selectAll.set(true);
        page.loading.set(true);
        render();
        expect(one('.duc-listbox__select-all').textContent?.trim()).toBe('Tout');
        expect(one('.duc-listbox__status').textContent?.trim()).toBe('Chargement');
        page.selectAll.set(false);
        page.limit.set(1);
        render();
        click(row('Apple'));
        expect(announced).toEqual(['Max']);
    });

    it('takes selectionFollowsFocus from its config, and the input over it', () => {
        const page = setup(Written, [provideListboxConfig({ selectionFollowsFocus: false })]);
        focus(row('Apple'));
        key('ArrowDown');
        expect(page.value()).toBeNull();
        page.follows.set(true);
        render();
        key('ArrowDown');
        expect(page.value()).toBe('lemon');
    });

    it('warns in development when it has no name', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            selector: 'durusu-unnamed',
            imports: [ListboxModule],
            template: `<durusu-listbox><durusu-option value="a">A</durusu-option></durusu-listbox>`
        })
        class Unnamed {}
        setup(Unnamed);
        await settle();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('[durusu-listbox]'));
    });

    it('comes in one module, with the option and its group', () => {
        @Component({
            selector: 'durusu-module-host',
            imports: [ListboxModule],
            template: `<durusu-listbox aria-label="M">
                <durusu-optgroup label="G"
                    ><durusu-option value="x">X</durusu-option></durusu-optgroup
                >
            </durusu-listbox>`
        })
        class ModuleHost {}
        setup(ModuleHost);
        expect(row('X').getAttribute('role')).toBe('option');
        expect(ListOption).toBeDefined();
    });
});

const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the listbox stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./listbox.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    // A slot whose name is no token has no fallback, so the property would silently drop.
    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-listbox-[a-z0-9-]+\)/);
    });

    it('draws the box from the design system’s values', () => {
        for (const reference of [
            'var(--duc-listbox-background-color, var(--durusu-sys-surface))',
            'var(--duc-listbox-border-color, var(--durusu-sys-outline))',
            'var(--duc-listbox-border-radius, var(--durusu-sys-radius-lg))',
            'var(--duc-listbox-padding, 4px)',
            'var(--duc-listbox-width, 14rem)',
            'var(--duc-listbox-max-height, 18rem)',
            'var(--duc-listbox-invalid-border-color, var(--durusu-sys-danger))',
            'var(--duc-listbox-invalid-border-width, 2px)',
            'var(--duc-focus-ring-color, var(--durusu-sys-primary))',
            'var(--duc-listbox-status-text-color, var(--durusu-sys-on-surface-muted))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('uses only the system’s current names', () => {
        expect(css).not.toMatch(
            /--durusu-sys-(text|border|fill-primary|disabled-text-opacity|text-danger)\b/
        );
    });

    it('rings the box outside it while the keyboard is in its rows, and draws no shadow', () => {
        expect(css).toMatch(
            /\.duc-listbox:has\(\.duc-listbox__list:focus-visible, \.duc-listbox__list :focus-visible\) \{\s*outline: var\(--duc-focus-ring-width, 2px\) solid/
        );
        expect(css).toContain('outline-offset: var(--duc-focus-ring-offset, 2px)');
        expect(css).not.toMatch(/box-shadow: var\(--durusu-sys-shadow/);
    });

    it('draws the box in system colours when colours are forced', () => {
        expect(css).toMatch(/@media \(forced-colors: active\) \{[^@]*border-color: CanvasText/);
        expect(css).toContain('outline-color: Highlight');
    });
});

describe('listbox overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;
    const themeOnly = (body: string) =>
        compileString(`@use 'listbox/listbox-theme' as listbox;\n${body}`, options).css;

    it('writes a known token as its property', () => {
        const css = themed(`.sidebar { @include durusu.listbox-overrides((max-height: 12rem)); }`);
        expect(css).toContain('--duc-listbox-max-height: 12rem');
    });

    it('fails the build on an unknown token', () => {
        for (const name of ['filter-border-color', 'header-gap', 'max-block-size', 'text-color']) {
            expect(
                () => themeOnly(`.t { @include listbox.overrides((${name}: 0)); }`),
                name
            ).toThrow();
        }
    }, 30_000);
});
