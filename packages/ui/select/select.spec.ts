// @vitest-environment jsdom

import { TitleCasePipe } from '@angular/common';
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
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { LiveAnnouncer } from '@durusu/base/a11y';
import { provideMotionConfig } from '@durusu/base/motion';
import { FieldModule } from '@durusu/ui/field';
import { InputGroupModule } from '@durusu/ui/input-group';
import { ListOption } from '@durusu/ui/option';
import { Select } from './select';
import { provideSelectConfig, provideSelectLabels } from './select-config';
import { SelectCloseReason } from './select-types';
import { SelectModule } from './select-module';

const here = (path: string) => resolve(dirname(fileURLToPath(import.meta.url)), path);

const ANIMATIONS_OFF: EnvironmentProviders = provideMotionConfig({ animationsDisabled: true });

/** Announcements, captured without a live region. */
const announced: string[] = [];
const ANNOUNCER: Provider = {
    provide: LiveAnnouncer,
    useValue: { announce: (message: string) => announced.push(message) }
};

// jsdom has no layout or `scrollIntoView`.
Element.prototype.scrollIntoView ??= () => undefined;

const FIELD = [FieldModule, SelectModule];

@Component({
    selector: 'durusu-basic',
    imports: [...FIELD, TitleCasePipe],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field [labelPosition]="placement()">
            <label fieldLabel>Fruit</label>
            <durusu-select
                #select
                [(value)]="value"
                [multiple]="multiple()"
                [placeholder]="placeholder()"
                [showClear]="showClear()"
                [showSelectAll]="selectAll()"
                [loading]="loading()"
                [disabled]="disabled()"
                [panelClass]="panelClass()"
                (selectionChange)="changes.push($event.value)"
                (opened)="opens = opens + 1"
                (closed)="reasons.push($event)"
            >
                @for (fruit of fruits(); track fruit) {
                    <durusu-option
                        [id]="'opt-' + fruit"
                        [value]="fruit"
                        [disabled]="fruit === disabledFruit()"
                        >{{ fruit | titlecase }}</durusu-option
                    >
                }
                @if (withNone()) {
                    <durusu-option id="opt-none">None</durusu-option>
                }
            </durusu-select>
            <durusu-hint id="hint">Pick one</durusu-hint>
        </durusu-field>
        <button id="outside">Outside</button>
    `
})
class Basic {
    readonly select = viewChild.required<Select>('select');
    readonly value = signal<unknown>(null);
    readonly fruits = signal(['apple', 'banana', 'cherry']);
    readonly multiple = signal(false);
    readonly placeholder = signal('');
    readonly placement = signal<'above' | 'start'>('above');
    readonly showClear = signal<boolean | undefined>(undefined);
    readonly selectAll = signal(false);
    readonly loading = signal(false);
    readonly disabled = signal(false);
    readonly panelClass = signal<string | undefined>(undefined);
    readonly disabledFruit = signal<string | null>(null);
    readonly withNone = signal(false);
    readonly changes: unknown[] = [];
    readonly reasons: SelectCloseReason[] = [];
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
    for (const element of Array.from(document.body.children)) element.remove();
});

/** Flushes bindings, effects and render hooks, where entries and exits finish. */
function render(): void {
    fixture?.detectChanges();
    TestBed.tick();
}

async function settle(): Promise<void> {
    render();
    await fixture?.whenStable();
    render();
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

const trigger = () => one('durusu-select');
const field = () => one('durusu-field');
const panel = () => document.querySelector<HTMLElement>('.duc-select__panel');
const listbox = () => one('[role="listbox"]');
const focusedId = () => document.activeElement?.id;
const text = () => one('.duc-select__value').textContent?.trim() ?? '';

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

/** Stubs an element's box, since jsdom has no layout. */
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

@Component({
    selector: 'durusu-with-parts',
    imports: [SelectModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <button id="before">Before</button>
        <durusu-select aria-label="Fruit" [(value)]="value" (closed)="reasons.push($event)">
            <div selectHeader><input id="search" aria-label="Search" /></div>
            <durusu-option id="apple" value="apple">Apple</durusu-option>
            <durusu-option id="banana" value="banana">Banana</durusu-option>
            <div selectFooter>
                <button id="add" type="button" (click)="adds = adds + 1">Add</button>
            </div>
        </durusu-select>
        <button id="after">After</button>
    `
})
class WithParts {
    readonly value = signal<unknown>(null);
    readonly reasons: SelectCloseReason[] = [];
    adds = 0;
}

describe('focus and held keys', () => {
    it('opens once while Enter is held, and chooses nothing', () => {
        const host = setup(Basic);
        focus(trigger());
        key(trigger(), 'Enter');
        const held = key(document.activeElement as Element, 'Enter', { repeat: true });
        expect(held.defaultPrevented).toBe(true);
        expect(panel()).not.toBeNull();
        expect(host.changes).toEqual([]);
        key(document.activeElement as Element, 'Enter');
        expect(panel()).toBeNull();
        key(trigger(), 'Enter', { repeat: true });
        expect(panel()).toBeNull();
    });

    it('chooses with Enter while a name is still being typed', () => {
        const host = setup(Basic);
        click(trigger());
        key(document.activeElement as Element, 'c');
        key(document.activeElement as Element, 'Enter');
        expect(host.value()).toBe('cherry');
        expect(panel()).toBeNull();
    });

    it.each([false, true])('is where Tab goes on from as the panel closes, shift %s', shiftKey => {
        const host = setup(Basic);
        click(trigger());
        const event = key(document.activeElement as Element, 'Tab', { shiftKey });
        // The browser moves on from the select itself.
        expect(event.defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(trigger());
        expect(host.reasons).toEqual(['tab']);
    });

    it('keeps focus as options are replaced, and holds it itself when none are left', async () => {
        const host = setup(Basic);
        host.value.set('banana');
        click(trigger());
        expect(focusedId()).toBe('opt-banana');
        host.fruits.set(['date', 'elderberry']);
        await settle();
        expect(focusedId()).toBe('opt-date');
        host.fruits.set([]);
        await settle();
        expect(document.activeElement).toBe(trigger());
    });

    it('moves to a hovered row without scrolling to it', () => {
        setup(Basic);
        click(trigger());
        const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
        const focused = vi.spyOn(byId('opt-cherry'), 'focus');
        byId('opt-cherry').dispatchEvent(new MouseEvent('mouseenter'));
        byId('opt-cherry').dispatchEvent(
            new MouseEvent('mousemove', { bubbles: true, movementY: 4 })
        );
        render();
        expect(focusedId()).toBe('opt-cherry');
        expect(focused).toHaveBeenCalledWith({ preventScroll: true });
        expect(scrolled).not.toHaveBeenCalled();
    });

    it('clears with Delete while its clear button shows', () => {
        const host = setup(Basic);
        host.value.set('banana');
        render();
        focus(trigger());
        key(trigger(), 'Delete');
        expect(host.value()).toBe('banana');
        host.showClear.set(true);
        render();
        key(trigger(), 'Delete');
        expect(host.value()).toBeNull();
        expect(panel()).toBeNull();
    });

    it('leaves Enter on a footer’s button to the button, and takes it from a header’s input', () => {
        const host = setup(WithParts);
        click(trigger());
        focus(byId('add'));
        expect(key(byId('add'), 'Enter').defaultPrevented).toBe(false);
        expect(host.value()).toBeNull();
        focus(byId('search'));
        key(byId('search'), 'ArrowDown');
        expect(key(byId('search'), 'Enter').defaultPrevented).toBe(true);
        expect(host.value()).not.toBeNull();
    });

    it('tabs through the header and footer, and past them to the select', () => {
        // jsdom has no layout, which visibility is read from.
        vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as never);
        vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(10);
        const host = setup(WithParts);
        click(trigger());
        focus(byId('search'));
        key(byId('search'), 'Tab');
        expect(panel()).not.toBeNull();
        focus(byId('add'));
        key(byId('add'), 'Tab');
        expect(host.reasons).toEqual(['tab']);
        expect(document.activeElement).toBe(trigger());
    });
});

describe('in a field', () => {
    it('is a combobox named by the field’s label and described by its hint', () => {
        setup(Basic);
        // The select isn't labelable, so the field's label has nothing to be for.
        const label = one('.duc-field-label');
        expect(label.hasAttribute('for')).toBe(false);
        expect(trigger().getAttribute('role')).toBe('combobox');
        expect(trigger().getAttribute('aria-haspopup')).toBe('listbox');
        expect(trigger().getAttribute('aria-labelledby')).toBe(label.id);
        expect(trigger().getAttribute('aria-describedby')).toBe('hint');
        // The select draws its own box, and the field lays out round it.
        expect(trigger().classList).toContain('duc-select--boxed');
        expect(field().classList).toContain('duc-field--own-box');
    });

    it('shows its placeholder, and the chosen name once there is one', () => {
        const host = setup(Basic);
        host.placeholder.set('Choose a fruit');
        render();
        expect(text()).toBe('Choose a fruit');
        host.value.set('banana');
        render();
        expect(text()).toBe('Banana');
    });

    it('anchors its panel to the box and takes the box’s width', () => {
        setup(Basic);
        setRect(trigger(), 320);
        click(trigger());
        expect(one('.dub-overlay__panel').style.width).toBe('320px');
    });

    it('keeps its focused edge while the panel is open', () => {
        setup(Basic);
        click(trigger());
        byId('opt-banana').focus();
        render();
        expect(trigger().classList).toContain('duc-select--focused');
        expect(trigger().classList).toContain('duc-select--open');
    });
});

describe('opening and closing', () => {
    it('opens on a click, its list named and controlled, focus on the first row', () => {
        setup(Basic);
        click(trigger());
        expect(trigger().getAttribute('aria-expanded')).toBe('true');
        expect(trigger().getAttribute('aria-controls')).toBe(listbox().id);
        expect(listbox().getAttribute('aria-labelledby')).toBe(one('.duc-field-label').id);
        expect(focusedId()).toBe('opt-apple');
        expect(byId('opt-apple').classList).toContain('duc-option--active');
    });

    it('opens on the chosen row, and scrolls it into view', () => {
        const host = setup(Basic);
        host.value.set('cherry');
        render();
        click(trigger());
        expect(focusedId()).toBe('opt-cherry');
    });

    it('closes on Escape without a change, focus back on it', () => {
        const host = setup(Basic);
        click(trigger());
        key(byId('opt-apple'), 'ArrowDown');
        key(byId('opt-banana'), 'Escape');
        expect(panel()).toBeNull();
        expect(host.value()).toBeNull();
        expect(document.activeElement).toBe(trigger());
        expect(host.reasons).toEqual(['escape']);
    });

    it('closes on a click outside, which lands', () => {
        const host = setup(Basic);
        click(trigger());
        let clicked = false;
        byId('outside').addEventListener('click', () => (clicked = true));
        byId('outside').dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
        click(byId('outside'));
        expect(panel()).toBeNull();
        expect(clicked).toBe(true);
        expect(host.reasons).toEqual(['click']);
    });

    it('closes on a second click on it', () => {
        const host = setup(Basic);
        click(trigger());
        click(trigger());
        expect(panel()).toBeNull();
        expect(host.reasons).toEqual(['click']);
    });

    it('chooses the active row on Tab and closes, as a native select', () => {
        const host = setup(Basic);
        click(trigger());
        key(byId('opt-apple'), 'ArrowDown');
        key(byId('opt-banana'), 'Tab');
        expect(host.value()).toBe('banana');
        expect(host.reasons).toEqual(['tab']);
    });

    it('does not open with nothing to show, unless loading', () => {
        const host = setup(Basic);
        host.fruits.set([]);
        render();
        click(trigger());
        expect(panel()).toBeNull();
        host.loading.set(true);
        render();
        expect(trigger().getAttribute('aria-busy')).toBe('true');
        expect(one('durusu-circular-progress').getAttribute('aria-label')).toBe('Loading…');
        expect(document.querySelector('.duc-select__chevron')).toBeNull();
        click(trigger());
        expect(one('.duc-select__status').textContent?.trim()).toBe('Loading…');
    });

    it('says when there are no options', () => {
        const host = setup(Basic);
        click(trigger());
        host.fruits.set([]);
        render();
        expect(one('.duc-select__status').textContent?.trim()).toBe('No options');
    });

    it('opens from the keyboard: Enter, Space, the arrows, Alt+ArrowDown', () => {
        const host = setup(Basic);
        focus(trigger());
        for (const [name, init] of [
            ['Enter', {}],
            [' ', {}],
            ['ArrowDown', {}],
            ['ArrowUp', {}],
            ['ArrowDown', { altKey: true }]
        ] as const) {
            key(trigger(), name, init);
            expect(panel(), name).not.toBeNull();
            expect(host.value(), name).toBeNull();
            key(document.activeElement ?? trigger(), 'Escape');
        }
    });

    it('opens on the first row with Home, and the last with End', () => {
        setup(Basic);
        focus(trigger());
        key(trigger(), 'End');
        expect(focusedId()).toBe('opt-cherry');
        key(byId('opt-cherry'), 'Escape');
        key(trigger(), 'Home');
        expect(focusedId()).toBe('opt-apple');
    });

    it('closes when it is disabled while open', () => {
        const host = setup(Basic);
        click(trigger());
        host.disabled.set(true);
        render();
        expect(panel()).toBeNull();
    });

    it('carries its panel class to the pane', () => {
        const host = setup(Basic);
        host.panelClass.set('brand-pane');
        render();
        click(trigger());
        expect(one('.dub-overlay__panel').classList).toContain('brand-pane');
    });

    it('enters from the opening phase, so that the entry has a transition to run', () => {
        setup(Basic);
        click(trigger());
        expect(one('.duc-select__panel').classList).toContain('duc-select__panel--open');
        expect(one('.duc-select__panel').classList).not.toContain('duc-select__panel--above');
    });
});

describe('choosing', () => {
    it('chooses on a click, closes, and gives focus back', () => {
        const host = setup(Basic);
        click(trigger());
        click(byId('opt-banana'));
        expect(host.value()).toBe('banana');
        expect(host.changes).toEqual(['banana']);
        expect(host.reasons).toEqual(['select']);
        expect(panel()).toBeNull();
        expect(document.activeElement).toBe(trigger());
        expect(text()).toBe('Banana');
    });

    it('chooses with Enter and Space, closing without opening again', () => {
        const host = setup(Basic);
        click(trigger());
        key(byId('opt-apple'), 'ArrowDown');
        key(byId('opt-banana'), 'Enter');
        expect(host.value()).toBe('banana');
        expect(panel()).toBeNull();
        expect(host.opens).toBe(1);
        click(trigger());
        key(byId('opt-banana'), 'ArrowDown');
        key(byId('opt-cherry'), ' ');
        expect(host.value()).toBe('cherry');
        expect(panel()).toBeNull();
    });

    it('tells no one when the chosen row is chosen again, and still closes', () => {
        const host = setup(Basic);
        host.value.set('apple');
        render();
        click(trigger());
        click(byId('opt-apple'));
        expect(host.changes).toEqual([]);
        expect(panel()).toBeNull();
    });

    it('clears on a row of no value', () => {
        const host = setup(Basic);
        host.withNone.set(true);
        host.value.set('apple');
        render();
        click(trigger());
        click(byId('opt-none'));
        expect(host.value()).toBeNull();
        expect(host.changes).toEqual([null]);
    });

    it('chooses by name while closed, skipping disabled rows, and says what it chose', () => {
        const host = setup(Basic);
        host.fruits.set(['apple', 'banana', 'blueberry']);
        host.disabledFruit.set('banana');
        render();
        focus(trigger());
        key(trigger(), 'b');
        expect(host.value()).toBe('blueberry');
        expect(panel()).toBeNull();
        expect(announced).toEqual(['Blueberry']);
    });

    it('reaches a disabled row while open, but never chooses it', () => {
        const host = setup(Basic);
        host.disabledFruit.set('banana');
        render();
        click(trigger());
        key(byId('opt-apple'), 'ArrowDown');
        expect(focusedId()).toBe('opt-banana');
        key(byId('opt-banana'), 'Enter');
        expect(host.value()).toBeNull();
        click(byId('opt-banana'));
        expect(host.value()).toBeNull();
    });

    it('moves its active row to the pointer', () => {
        setup(Basic);
        click(trigger());
        byId('opt-cherry').dispatchEvent(new MouseEvent('mouseenter'));
        byId('opt-cherry').dispatchEvent(new MouseEvent('mousemove', { movementX: 1 }));
        render();
        expect(focusedId()).toBe('opt-cherry');
    });

    it('keeps its active row when the list scrolls under a resting pointer', () => {
        setup(Basic);
        click(trigger());
        const before = focusedId();
        byId('opt-cherry').dispatchEvent(new MouseEvent('mouseenter'));
        render();
        expect(focusedId()).toBe(before);
    });

    it('keeps a value written before its options, and shows it once they come', () => {
        const host = setup(Basic);
        host.fruits.set([]);
        host.value.set('cherry');
        render();
        expect(text()).toBe('');
        host.fruits.set(['apple', 'cherry']);
        render();
        expect(text()).toBe('Cherry');
        expect(host.value()).toBe('cherry');
    });

    it('clears from its button, without opening', () => {
        const host = setup(Basic);
        host.showClear.set(true);
        host.value.set('apple');
        render();
        const clear = one('.duc-select__clear');
        expect(clear.getAttribute('aria-label')).toBe('Clear selection');
        click(clear);
        expect(host.value()).toBeNull();
        expect(panel()).toBeNull();
        expect(document.querySelector('.duc-select__clear')).toBeNull();
    });
});

describe('multiple', () => {
    function open(host: Basic): void {
        host.multiple.set(true);
        host.value.set([]);
        render();
        click(trigger());
    }

    it('toggles, stays open, and keeps the values in the options’ order', () => {
        const host = setup(Basic);
        open(host);
        expect(listbox().getAttribute('aria-multiselectable')).toBe('true');
        click(byId('opt-cherry'));
        click(byId('opt-apple'));
        expect(host.value()).toEqual(['apple', 'cherry']);
        expect(panel()).not.toBeNull();
        expect(text()).toBe('Apple, Cherry');
        click(byId('opt-apple'));
        expect(host.value()).toEqual(['cherry']);
    });

    it('toggles with Space and Enter, and stays open', () => {
        const host = setup(Basic);
        open(host);
        key(byId('opt-apple'), ' ');
        key(byId('opt-apple'), 'ArrowDown');
        key(byId('opt-banana'), 'Enter');
        expect(host.value()).toEqual(['apple', 'banana']);
        expect(panel()).not.toBeNull();
    });

    it('toggles with Shift+Arrow as it moves; Ctrl+A chooses all, then none', () => {
        const host = setup(Basic);
        open(host);
        key(byId('opt-apple'), 'ArrowDown', { shiftKey: true });
        expect(host.value()).toEqual(['banana']);
        key(byId('opt-banana'), 'a', { ctrlKey: true });
        expect(host.value()).toEqual(['apple', 'banana', 'cherry']);
        key(byId('opt-banana'), 'a', { ctrlKey: true });
        expect(host.value()).toEqual([]);
    });

    it('keeps a chosen value whose row is gone', () => {
        const host = setup(Basic);
        open(host);
        click(byId('opt-cherry'));
        host.fruits.set(['apple', 'banana']);
        render();
        click(byId('opt-apple'));
        expect(host.value()).toEqual(['apple', 'cherry']);
    });

    describe('naming the chosen in the field', () => {
        const count = () => document.querySelector('.duc-select__count')?.textContent?.trim();

        /** Makes the names overflow or fit: 10px a character, 500px of room, or 100px when `on`. */
        function overflow(on: boolean): void {
            vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
                font: '',
                measureText: (text: string) => ({ width: text.length * 10 })
            } as unknown as CanvasRenderingContext2D);
            vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(on ? 100 : 500);
        }

        it('names them all while they fit, with no count and no tooltip', () => {
            const host = setup(Basic);
            overflow(false);
            host.multiple.set(true);
            host.value.set(['apple', 'cherry']);
            render();
            render();
            expect(text()).toBe('Apple, Cherry');
            expect(count()).toBeUndefined();
            expect(one('.duc-select__names').hasAttribute('title')).toBe(false);
        });

        it('names those that fit and counts the rest as "+n more", every name in the tooltip', () => {
            const host = setup(Basic);
            overflow(true);
            host.multiple.set(true);
            host.value.set(['apple', 'banana', 'cherry']);
            render();
            render();
            expect(one('.duc-select__names').textContent?.trim()).toBe('Apple');
            expect(count()).toBe('+2 more');
            expect(one('.duc-select__count').getAttribute('title')).toBe('Apple, Banana, Cherry');
        });

        it('counts the choice, not the list: a value with no option yet counts too', () => {
            const host = setup(Basic);
            overflow(true);
            host.multiple.set(true);
            host.value.set(['apple', 'banana', 'kiwi']);
            render();
            render();
            expect(count()).toBe('+2 more');
        });

        it('never counts one value, nor a single select’s', () => {
            const host = setup(Basic);
            overflow(true);
            host.multiple.set(true);
            host.value.set(['apple']);
            render();
            render();
            expect(count()).toBeUndefined();
            host.multiple.set(false);
            host.value.set('apple');
            render();
            render();
            expect(count()).toBeUndefined();
        });

        it('takes the words from the labels provider', () => {
            const host = setup(Basic, [
                provideSelectLabels({ more: count => `+${count} de plus` })
            ]);
            overflow(true);
            host.multiple.set(true);
            host.value.set(['apple', 'banana']);
            render();
            render();
            expect(count()).toBe('+1 de plus');
        });
    });

    describe('select all', () => {
        const box = () => one('.duc-select__select-all input');

        it('chooses every option that can be chosen, or none, and is mixed between', () => {
            const host = setup(Basic);
            host.selectAll.set(true);
            host.disabledFruit.set('banana');
            open(host);
            expect(one('.duc-select__select-all').textContent?.trim()).toBe('Select all');
            click(box());
            expect(host.value()).toEqual(['apple', 'cherry']);
            click(box());
            expect(host.value()).toEqual([]);
            click(byId('opt-apple'));
            expect((box() as HTMLInputElement).indeterminate).toBe(true);
        });

        it('is drawn only for a multiple select', () => {
            const host = setup(Basic);
            host.selectAll.set(true);
            render();
            click(trigger());
            expect(document.querySelector('.duc-select__select-all')).toBeNull();
        });
    });
});

@Component({
    selector: 'durusu-objects',
    imports: [Select, ListOption],
    template: `
        <durusu-select aria-label="Owner" [(value)]="owner" [compareWith]="byId">
            @for (person of people(); track person.id) {
                <durusu-option [value]="person">{{ person.name }}</durusu-option>
            }
        </durusu-select>
    `
})
class Objects {
    readonly people = signal([
        { id: 1, name: 'Ada' },
        { id: 2, name: 'Grace' }
    ]);
    readonly owner = signal<unknown>({ id: 2, name: 'Grace' });
    readonly byId = (first: { id: number } | null, second: { id: number } | null) =>
        first?.id === second?.id;
}

describe('compareWith', () => {
    it('matches values that are equal but not the same, across a refetch', () => {
        const host = setup(Objects);
        expect(text()).toBe('Grace');
        host.people.set([
            { id: 1, name: 'Ada' },
            { id: 2, name: 'Grace H.' }
        ]);
        render();
        render();
        expect(text()).toBe('Grace H.');
        expect(trigger().getAttribute('aria-label')).toBe('Owner');
    });
});

describe('outside a field', () => {
    it('warns in dev mode when it has no name', () => {
        @Component({
            selector: 'durusu-unnamed',
            imports: [SelectModule],
            template: `<durusu-select><durusu-option value="a">A</durusu-option></durusu-select>`
        })
        class Unnamed {}
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        setup(Unnamed);
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('[durusu-select] A select needs a name')
        );
    });

    it('does not warn when named', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        setup(Objects);
        expect(warn).not.toHaveBeenCalled();
    });
});

@Component({
    selector: 'durusu-reactive',
    imports: [...FIELD, ReactiveFormsModule],
    template: `
        <durusu-field>
            <label fieldLabel>Role</label>
            <durusu-select [formControl]="role">
                <durusu-option id="admin" value="admin">Admin</durusu-option>
                <durusu-option id="viewer" value="viewer">Viewer</durusu-option>
            </durusu-select>
            <durusu-error id="error">Choose a role.</durusu-error>
        </durusu-field>
    `
})
class Reactive {
    readonly role = new FormControl<string | null>(null, Validators.required);
}

describe('with a reactive form', () => {
    it('reads the value both ways, required, and its error once touched', async () => {
        const host = setup(Reactive);
        await settle();
        expect(field().classList).toContain('duc-field--required');
        expect(trigger().getAttribute('aria-required')).toBe('true');
        expect(trigger().hasAttribute('aria-invalid')).toBe(false);

        focus(trigger());
        trigger().dispatchEvent(new Event('blur'));
        await settle();
        expect(host.role.touched).toBe(true);
        expect(trigger().getAttribute('aria-invalid')).toBe('true');
        expect(trigger().getAttribute('aria-describedby')).toContain('error');

        host.role.setValue('viewer');
        await settle();
        expect(text()).toBe('Viewer');
        click(trigger());
        click(byId('admin'));
        expect(host.role.value).toBe('admin');
        await settle();
        expect(field().classList).not.toContain('duc-field--invalid');
    });

    it('is not focusable or opened while its control is disabled', async () => {
        const host = setup(Reactive);
        host.role.disable();
        await settle();
        expect(trigger().getAttribute('tabindex')).toBe('-1');
        expect(trigger().getAttribute('aria-disabled')).toBe('true');
        expect(field().classList).toContain('duc-field--disabled');
        click(trigger());
        expect(panel()).toBeNull();
    });

    it('marks its control touched when the panel closes', () => {
        const host = setup(Reactive);
        click(trigger());
        key(document.activeElement ?? trigger(), 'Escape');
        expect(host.role.touched).toBe(true);
    });
});

@Component({
    selector: 'durusu-template-driven',
    imports: [Select, ListOption, FormsModule],
    template: `
        <durusu-select aria-label="Size" name="size" [(ngModel)]="size">
            <durusu-option value="s">Small</durusu-option>
            <durusu-option id="m" value="m">Medium</durusu-option>
        </durusu-select>
    `
})
class TemplateDriven {
    size = 's';
}

describe('with a template-driven form', () => {
    it('reads and writes its model', async () => {
        const host = setup(TemplateDriven);
        await settle();
        expect(text()).toBe('Small');
        click(trigger());
        click(byId('m'));
        await settle();
        expect(host.size).toBe('m');
    });
});

@Component({
    selector: 'durusu-signal-form',
    imports: [...FIELD, SignalFormField],
    template: `
        <durusu-field>
            <label fieldLabel>Plan</label>
            <durusu-select [formField]="order.plan">
                <durusu-option id="free" value="free">Free</durusu-option>
                <durusu-option id="pro" value="pro">Pro</durusu-option>
            </durusu-select>
            <durusu-error>Choose a plan.</durusu-error>
        </durusu-field>
    `
})
class SignalForm {
    readonly model = signal({ plan: '' });
    readonly order = form(this.model, path => required(path.plan));
}

describe('with a signal form', () => {
    it('reads the field: required, its value both ways, its error once touched', async () => {
        const host = setup(SignalForm);
        await settle();
        expect(field().classList).toContain('duc-field--required');
        host.model.set({ plan: 'pro' });
        await settle();
        expect(text()).toBe('Pro');
        click(trigger());
        click(byId('free'));
        await settle();
        expect(host.model().plan).toBe('free');
        host.model.set({ plan: '' });
        focus(trigger());
        trigger().dispatchEvent(new Event('blur'));
        await settle();
        expect(field().classList).toContain('duc-field--invalid');
    });
});

@Component({
    selector: 'durusu-parts',
    imports: [...FIELD],
    template: `
        <durusu-field>
            <label fieldLabel>Country</label>
            <durusu-select [(value)]="country" multiple>
                <ng-template selectTrigger let-value let-options="options">
                    <span id="custom">{{ options.length }} chosen</span>
                </ng-template>
                <input
                    id="filter"
                    selectHeader
                    aria-label="Filter"
                    (input)="query.set($any($event.target).value)"
                />
                @for (name of shown(); track name) {
                    <durusu-option [id]="name" [value]="name">{{ name }}</durusu-option>
                }
                <div selectFooter><button id="done" type="button">Done</button></div>
            </durusu-select>
        </durusu-field>
        <button id="after">After</button>
    `
})
class Parts {
    readonly country = signal<unknown>([]);
    readonly query = signal('');
    readonly names = ['Kenya', 'Ghana', 'Peru'];
    readonly shown = () => this.names.filter(name => name.toLowerCase().includes(this.query()));
}

describe('with a header, a footer and a trigger template', () => {
    it('renders the trigger template with its context', () => {
        const host = setup(Parts);
        host.country.set(['Peru', 'Ghana']);
        render();
        expect(byId('custom').textContent).toBe('2 chosen');
    });

    it('pins the header and footer around the list', () => {
        setup(Parts);
        click(trigger());
        expect(one('.duc-select__header').contains(byId('filter'))).toBe(true);
        expect(byId('filter').classList).toContain('duc-select__header-content');
        expect(one('.duc-select__footer').contains(byId('done'))).toBe(true);
        expect(listbox().contains(byId('filter'))).toBe(false);
    });

    it('leaves typing and Space to the header’s content; the arrows reach the list', () => {
        const host = setup(Parts);
        click(trigger());
        focus(byId('filter'));
        key(byId('filter'), 'k');
        key(byId('filter'), ' ');
        expect(host.country()).toEqual([]);
        expect(focusedId()).toBe('filter');
        key(byId('filter'), 'ArrowDown');
        expect(document.activeElement?.getAttribute('role')).toBe('option');
    });

    it('moves Tab within the panel, and closes when focus leaves it', () => {
        setup(Parts);
        click(trigger());
        focus(byId('filter'));
        key(byId('filter'), 'Tab');
        expect(panel()).not.toBeNull();
        byId('done').dispatchEvent(
            new FocusEvent('focusout', { bubbles: true, relatedTarget: byId('after') })
        );
        render();
        expect(panel()).toBeNull();
    });
});

describe('config and labels', () => {
    it('takes its defaults from the providers; inputs win', () => {
        const host = setup(Basic, [
            provideSelectConfig({ showClear: true, panelClass: 'app-pane' }),
            provideSelectLabels({ clear: 'Effacer', empty: 'Aucune option' })
        ]);
        host.value.set('apple');
        render();
        expect(one('.duc-select__clear').getAttribute('aria-label')).toBe('Effacer');
        click(trigger());
        expect(one('.dub-overlay__panel').classList).toContain('app-pane');
        host.fruits.set([]);
        render();
        expect(one('.duc-select__status').textContent?.trim()).toBe('Aucune option');
        host.showClear.set(false);
        host.fruits.set(['apple']);
        render();
        expect(document.querySelector('.duc-select__clear')).toBeNull();
    });
});

describe('SelectModule', () => {
    it('brings the select, its parts, the option and the option group', () => {
        @Component({
            selector: 'durusu-module-host',
            imports: [SelectModule],
            template: `
                <durusu-select aria-label="M">
                    <durusu-optgroup label="G">
                        <durusu-option id="x" value="x">X</durusu-option>
                    </durusu-optgroup>
                </durusu-select>
            `
        })
        class ModuleHost {}
        setup(ModuleHost);
        click(trigger());
        expect(byId('x').getAttribute('role')).toBe('option');
        expect(listbox().getAttribute('aria-label')).toBe('M');
    });
});

const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the select stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./select.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('draws the one scrollbar: greyed at rest, stronger over the area, muted ink on the thumb', () => {
        const thumb = `var(--duc-scrollbar-thumb-color, color-mix(in oklch, var(--durusu-sys-on-surface) 18%, transparent))`;
        expect(css).toContain(`.duc-select__list::-webkit-scrollbar-thumb {`);
        expect(css).toContain(`background-color: ${thumb};`);
        expect(css).toContain(
            `.duc-select__list:hover::-webkit-scrollbar-thumb {\n      background-color: var(--duc-scrollbar-hover-thumb-color, color-mix(in oklch, var(--durusu-sys-on-surface) 40%, transparent));`
        );
        expect(css).toContain(
            'background-color: var(--duc-scrollbar-active-thumb-color, var(--durusu-sys-on-surface-muted))'
        );
        expect(css).toMatch(
            /@supports not selector\(::-webkit-scrollbar\) \{[^@]*scrollbar-width: thin;/
        );
    });

    // A slot that names no token has no fallback, so the property drops.
    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-select-[a-z0-9-]+\)/);
    });

    it('draws the panel from the design system’s values', () => {
        for (const reference of [
            'var(--duc-select-chevron-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-select-chevron-open-rotation, 180deg)',
            'var(--duc-select-placeholder-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-select-panel-background-color, var(--duc-panel-background-color, var(--durusu-sys-surface-overlay)))',
            'var(--duc-select-panel-border-color, var(--duc-panel-border-color, var(--durusu-sys-outline-subtle)))',
            'var(--duc-select-panel-elevation-shadow, var(--duc-panel-elevation-shadow, var(--durusu-sys-elevation-2)))',
            'var(--duc-select-panel-border-radius, var(--duc-panel-border-radius, var(--durusu-sys-radius-xl)))',
            'var(--duc-select-panel-padding, 4px)',
            'var(--duc-select-panel-max-height, 18rem)',
            'var(--duc-select-panel-offset, var(--duc-panel-offset, 2px))',
            'var(--durusu-sys-duration-150)',
            'var(--duc-select-enter-duration, var(--durusu-sys-duration-150))',
            'var(--duc-select-enter-easing, var(--durusu-sys-easing-enter))',
            'var(--duc-select-exit-duration, var(--durusu-sys-duration-80))',
            'var(--duc-select-exit-easing, var(--durusu-sys-easing-exit))',
            'var(--duc-select-status-text-color, var(--durusu-sys-on-surface-muted))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('uses only the system’s current names', () => {
        expect(css).not.toMatch(/--durusu-sys-(text|border|fill-primary|disabled-text-opacity)\b/);
    });

    it('draws its own box, with the focus edge over the hover edge', () => {
        expect(css).toMatch(/\.duc-select--boxed \{[^}]*border:/);
        expect(css).toMatch(/\.duc-select--boxed\.duc-select--focused \{[^}]*box-shadow: inset/);
    });

    it('enters with a fade and a rise, and has no zoom', () => {
        expect(css).toMatch(/\.duc-select__panel--open \{[^}]*opacity: 1/);
        expect(css).toContain('translate: 0px calc(-1 * var(--duc-select-enter-distance, 4px))');
        expect(css).not.toContain('scaleY');
    });

    it('hides its placeholder under a resting label', () => {
        expect(css).toMatch(/\.duc-input-group--resting \.duc-select__placeholder \{\s*opacity: 0/);
    });
});

describe('select overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;
    const themeOnly = (body: string) =>
        compileString(`@use 'select/select-theme' as select;\n${body}`, options).css;

    it('writes a known token as its property, on the selector it is in', () => {
        const css = themed(
            `.brand-pane { @include durusu.select-overrides((panel-border-radius: 0)); }`
        );
        expect(css).toMatch(/\.brand-pane \{\s*--duc-select-panel-border-radius: 0/);
    });

    it('fails the build on an unknown token', () => {
        for (const name of [
            'arrow-color',
            'filter-border-color',
            'more-text-color',
            'text-color'
        ]) {
            expect(
                () => themeOnly(`.t { @include select.overrides((${name}: 0)); }`),
                name
            ).toThrow();
        }
    }, 30_000);
});

describe('in an input group', () => {
    @Component({
        imports: [...FIELD, InputGroupModule],
        changeDetection: ChangeDetectionStrategy.OnPush,
        template: `
            <durusu-field>
                <durusu-input-group [labelPosition]="'inside'">
                    <svg id="addon" inputGroupAddon aria-hidden="true"></svg>
                    <label fieldLabel>Fruit</label>
                    <durusu-select [(value)]="value" placeholder="Choose a fruit">
                        <durusu-option id="opt-apple" value="apple">Apple</durusu-option>
                    </durusu-select>
                </durusu-input-group>
                <durusu-hint id="hint">Pick one</durusu-hint>
            </durusu-field>
        `
    })
    class Grouped {
        readonly value = signal<string | null>(null);
    }

    const group = () => one('durusu-input-group');

    it('gives up its box, and is named by the group’s label and described by the field', () => {
        setup(Grouped);
        expect(trigger().classList).toContain('duc-select--bare');
        expect(trigger().classList).not.toContain('duc-select--boxed');
        expect(trigger().getAttribute('aria-labelledby')).toBe(one('.duc-field-label').id);
        expect(trigger().getAttribute('aria-describedby')).toBe('hint');
    });

    it('lets the group’s label rest over its placeholder until it has a value', () => {
        const host = setup(Grouped);
        expect(group().classList).toContain('duc-input-group--resting');
        host.value.set('apple');
        render();
        expect(group().classList).not.toContain('duc-input-group--resting');
    });

    it('anchors its panel to the group’s box and takes its width', () => {
        setup(Grouped);
        setRect(group(), 280);
        click(trigger());
        expect(one('.dub-overlay__panel').style.width).toBe('280px');
        expect(group().classList).toContain('duc-input-group--focused');
    });
});
