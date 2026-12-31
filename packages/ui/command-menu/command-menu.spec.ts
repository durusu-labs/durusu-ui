// @vitest-environment jsdom

import { Component, Provider, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MotionService } from '@durusu/base/motion';
import { required } from '@durusu/base/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideCommandMenuConfig } from './command-menu-config';
import { CommandMenuItem } from './command-menu-item';
import { CommandMenuModule } from './command-menu-module';
import { CommandMenuFilter } from './command-menu-types';

const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { animate: () => false, state: () => 'disabled', disabled: () => true }
};

@Component({
    selector: 'durusu-command-menu-test-host',
    imports: [CommandMenuModule],
    template: `
        <durusu-command-menu
            #menu="durusuCommandMenu"
            id="inline"
            [(query)]="query"
            [filter]="filter()"
            (itemSelect)="selected.push($event)"
        >
            <durusu-command-menu-group label="Suggestions">
                <button commandMenuItem (click)="ran.push('calendar')">Calendar</button>
                <button commandMenuItem disabled (click)="ran.push('calculator')">
                    Calculator
                </button>
                <button commandMenuItem value="Find people" (click)="ran.push('people')">
                    Search
                </button>
            </durusu-command-menu-group>
            <durusu-command-menu-group label="Settings">
                <button commandMenuItem [keywords]="['preferences']" (click)="ran.push('settings')">
                    Settings <kbd commandMenuShortcut>⌘S</kbd>
                </button>
                <a commandMenuItem href="#profile" (click)="$event.preventDefault()">Profilé</a>
            </durusu-command-menu-group>
            @if (extra()) {
                <button commandMenuItem (click)="ran.push('extra')">Sync now</button>
            }
            <p commandMenuEmpty>No results for “{{ menu.query() }}”.</p>
            <div commandMenuFooter>Enter to run</div>
        </durusu-command-menu>

        <durusu-command-menu-dialog
            [(open)]="open"
            [shortcut]="shortcut()"
            (closed)="closes = closes + 1"
        >
            <ng-template>
                <durusu-command-menu
                    placeholder="What do you need?"
                    [closeOnSelect]="closeOnSelect()"
                >
                    <button commandMenuItem (click)="ran.push('invoice')">New invoice</button>
                    <button commandMenuItem (click)="ran.push('customer')">New customer</button>
                </durusu-command-menu>
            </ng-template>
        </durusu-command-menu-dialog>
    `
})
class CommandMenuTestHost {
    readonly query = signal('');
    readonly filter = signal<CommandMenuFilter>('contains');
    readonly extra = signal(false);
    readonly open = signal(false);
    readonly shortcut = signal<string | null>('k');
    readonly closeOnSelect = signal<boolean | undefined>(undefined);
    readonly ran: string[] = [];
    readonly selected: CommandMenuItem[] = [];
    closes = 0;
}

let fixture: ComponentFixture<CommandMenuTestHost>;
let host: CommandMenuTestHost;

function render(): void {
    fixture.detectChanges();
    TestBed.tick();
}

async function settle(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
    render();
}

const inline = () => required(document.getElementById('inline'), 'the menu');
const input = (root: ParentNode = inline()) =>
    required(root.querySelector<HTMLInputElement>('.duc-command-menu__input'), 'the field');
const items = (root: ParentNode = inline()) => [
    ...root.querySelectorAll<HTMLElement>('.duc-command-menu__item')
];
const shown = (root: ParentNode = inline()) =>
    items(root)
        .filter(item => !item.hidden)
        .map(item => item.firstChild?.textContent?.trim());
const active = (root: ParentNode = inline()) =>
    root.querySelector('.duc-command-menu__item--active')?.firstChild?.textContent?.trim();
const groups = () => [...inline().querySelectorAll<HTMLElement>('.duc-command-menu__group')];
const empty = () =>
    required(inline().querySelector<HTMLElement>('.duc-command-menu__empty'), 'the empty part');
const dialog = () => document.querySelector<HTMLElement>('.duc-dialog');

function type(text: string, field = input()): void {
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    render();
}

function key(
    name: string,
    field: EventTarget = input(),
    init: KeyboardEventInit = {}
): KeyboardEvent {
    const event = new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
        ...init
    });
    field.dispatchEvent(event);
    render();
    return event;
}

function setup(providers: Provider[] = []): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
        imports: [CommandMenuTestHost],
        providers: [ANIMATIONS_OFF, ...providers]
    });
    fixture = TestBed.createComponent(CommandMenuTestHost);
    host = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    render();
}

beforeEach(() => setup());

afterEach(() => {
    fixture.destroy();
    document.body.replaceChildren();
});

describe('roles and names', () => {
    it('is a combobox over a listbox of options in named groups', () => {
        const field = input();
        const list = required(inline().querySelector('[role="listbox"]'), 'the list');
        expect(field.getAttribute('role')).toBe('combobox');
        expect(field.getAttribute('aria-controls')).toBe(list.id);
        expect(field.getAttribute('aria-expanded')).toBe('true');
        expect(field.getAttribute('aria-label')).toBe('Type a command or search…');
        expect(field.getAttribute('placeholder')).toBe('Type a command or search…');
        expect(items().every(item => item.getAttribute('role') === 'option')).toBe(true);
        const group = required(groups()[0], 'the first group');
        expect(group.getAttribute('role')).toBe('group');
        const name = group.getAttribute('aria-labelledby') ?? '';
        expect(document.getElementById(name)?.textContent).toBe('Suggestions');
    });

    it('names the first item it can reach as active, and keeps the rows out of the tab order', () => {
        const first = required(items()[0], 'the first item');
        expect(input().getAttribute('aria-activedescendant')).toBe(first.id);
        expect(first.getAttribute('aria-selected')).toBe('true');
        expect(items().every(item => item.tabIndex === -1)).toBe(true);
    });

    it('marks a disabled item, natively on a button', () => {
        const calculator = required(items()[1], 'the disabled item');
        expect(calculator.getAttribute('aria-disabled')).toBe('true');
        expect(calculator.hasAttribute('disabled')).toBe(true);
        expect(calculator.classList.contains('duc-command-menu__item--disabled')).toBe(true);
    });
});

describe('filtering', () => {
    it('narrows to the items that hold the text, ignoring case and accents', () => {
        type('CAL');
        expect(shown()).toEqual(['Calendar', 'Calculator']);
        expect(host.query()).toBe('CAL');
        type('profile');
        expect(shown()).toEqual(['Profilé']);
    });

    it('matches by value in place of the text, by keywords, and never by the shortcut', () => {
        type('people');
        expect(shown()).toEqual(['Search']);
        type('search');
        expect(shown()).toEqual([]);
        type('prefer');
        expect(shown()).toEqual(['Settings']);
        type('⌘');
        expect(shown()).toEqual([]);
    });

    it('hides a group with no match, and shows the empty part when nothing matches', () => {
        expect(empty().hidden).toBe(true);
        type('sett');
        expect(groups().map(group => group.hidden)).toEqual([true, false]);
        type('zzz');
        expect(groups().map(group => group.hidden)).toEqual([true, true]);
        expect(empty().hidden).toBe(false);
        expect(empty().textContent).toBe('No results for “zzz”.');
        expect(input().hasAttribute('aria-activedescendant')).toBe(false);
    });

    it('takes a filter of its own, startsWith, and none', () => {
        host.filter.set('startsWith');
        type('al');
        expect(shown()).toEqual([]);
        type('cal');
        expect(shown()).toEqual(['Calendar', 'Calculator']);
        host.filter.set(
            (text, query, keywords) => text.length === query.length || keywords.length > 0
        );
        type('12345678');
        expect(shown()).toEqual(['Calendar', 'Settings']);
        host.filter.set('none');
        render();
        expect(shown()).toHaveLength(5);
    });

    it('follows a query set from outside, and items that come later', () => {
        host.query.set('sync');
        render();
        expect(input().value).toBe('sync');
        expect(shown()).toEqual([]);
        host.extra.set(true);
        render();
        expect(shown()).toEqual(['Sync now']);
    });
});

describe('keys', () => {
    it('the arrows move through the items, skip the disabled one, and wrap', () => {
        expect(active()).toBe('Calendar');
        expect(key('ArrowDown').defaultPrevented).toBe(true);
        expect(active()).toBe('Search');
        key('ArrowUp');
        key('ArrowUp');
        expect(active()).toBe('Profilé');
        key('ArrowDown');
        expect(active()).toBe('Calendar');
    });

    it('Home and End go to the ends, and typing goes back to the first match', () => {
        key('End');
        expect(active()).toBe('Profilé');
        key('Home');
        expect(active()).toBe('Calendar');
        key('End');
        type('p');
        expect(active()).toBe('Search');
    });

    it('Enter runs the active item through its click, and reports it', () => {
        key('ArrowDown');
        expect(key('Enter').defaultPrevented).toBe(true);
        expect(host.ran).toEqual(['people']);
        expect(host.selected.map(item => item.getText())).toEqual(['Find people']);
    });

    it('a press runs an item, but not a disabled one', () => {
        required(items()[3], 'settings').click();
        required(items()[1], 'calculator').click();
        render();
        expect(host.ran).toEqual(['settings']);
    });

    it('the pointer over an item makes it the active one', () => {
        required(items()[3], 'settings').dispatchEvent(new Event('pointermove', { bubbles: true }));
        render();
        expect(active()).toBe('Settings');
        key('ArrowDown');
        expect(active()).toBe('Profilé');
    });

    it('leaves keys held with a modifier, and keys of an input method, alone', () => {
        expect(key('ArrowDown', input(), { altKey: true }).defaultPrevented).toBe(false);
        expect(key('Enter', input(), { isComposing: true }).defaultPrevented).toBe(false);
        expect(active()).toBe('Calendar');
        expect(host.ran).toEqual([]);
    });
});

describe('<durusu-command-menu-dialog>', () => {
    const menu = () => required(dialog()?.querySelector<HTMLElement>('.duc-command-menu'), 'menu');

    it('opens in a dialog with focus in the field, and no close button', () => {
        host.open.set(true);
        render();
        const element = required(dialog(), 'the dialog');
        expect(element.getAttribute('aria-label')).toBe('Command menu');
        expect(element.querySelector('.duc-dialog__close')).toBeNull();
        expect(element.parentElement?.classList.contains('duc-command-menu-pane')).toBe(true);
        expect(document.activeElement).toBe(input(menu()));
        expect(input(menu()).placeholder).toBe('What do you need?');
    });

    it('the shortcut opens and closes it, with Ctrl or ⌘ alone', async () => {
        expect(key('k', document, { ctrlKey: true }).defaultPrevented).toBe(true);
        expect(host.open()).toBe(true);
        expect(dialog()).not.toBeNull();
        key('k', document, { metaKey: true });
        await settle();
        expect(host.open()).toBe(false);
        expect(host.closes).toBe(1);

        expect(key('k', document).defaultPrevented).toBe(false);
        key('k', document, { ctrlKey: true, shiftKey: true });
        expect(host.open()).toBe(false);
    });

    it('acts once for a held shortcut, and leaves one already handled', () => {
        key('k', document, { ctrlKey: true });
        const held = key('k', document, { ctrlKey: true, repeat: true });
        expect(host.open()).toBe(true);
        expect(held.defaultPrevented).toBe(true);
    });

    it('runs nothing for the Enter still held from the press that opened it', () => {
        key('Enter', input(), { repeat: true });
        expect(host.ran).toEqual([]);
        key('Enter');
        expect(host.ran).toEqual(['calendar']);
    });

    it('takes another shortcut, or none', () => {
        host.shortcut.set('p');
        render();
        key('k', document, { ctrlKey: true });
        expect(host.open()).toBe(false);
        key('P', document, { ctrlKey: true });
        expect(host.open()).toBe(true);
        host.open.set(false);
        host.shortcut.set(null);
        render();
        key('p', document, { ctrlKey: true });
        expect(host.open()).toBe(false);
    });

    it('choosing an item runs it and closes the dialog', async () => {
        host.open.set(true);
        render();
        type('cust', input(menu()));
        key('Enter', input(menu()));
        await settle();
        expect(host.ran).toEqual(['customer']);
        expect(host.open()).toBe(false);
        expect(dialog()).toBeNull();
    });

    it('stays open after an item with closeOnSelect off', async () => {
        host.closeOnSelect.set(false);
        host.open.set(true);
        render();
        key('Enter', input(menu()));
        await settle();
        expect(host.ran).toEqual(['invoice']);
        expect(host.open()).toBe(true);
    });

    it('starts afresh each time it opens', async () => {
        host.open.set(true);
        render();
        type('cust', input(menu()));
        host.open.set(false);
        render();
        await settle();
        host.open.set(true);
        render();
        expect(input(menu()).value).toBe('');
        expect(shown(menu())).toEqual(['New invoice', 'New customer']);
    });
});

describe('configuration', () => {
    it('takes its defaults from the config', () => {
        fixture.destroy();
        setup([provideCommandMenuConfig({ placeholder: 'Tafuta…', closeOnSelect: false })]);
        expect(input().placeholder).toBe('Tafuta…');
        host.open.set(true);
        render();
        const field = input(required(dialog(), 'the dialog'));
        key('Enter', field);
        expect(host.ran).toEqual(['invoice']);
        expect(host.open()).toBe(true);
    });
});
