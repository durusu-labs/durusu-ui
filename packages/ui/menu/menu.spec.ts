// @vitest-environment jsdom
//
// Animations are off, so each open and close completes at the next render.

import { Component, Provider, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MotionService } from '@durusu/base/motion';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { Menu } from './menu';
import { MenuContent } from './menu-content';
import { MenuItem } from './menu-item';
import { MenuTrigger } from './menu-trigger';
import { MenuAlign, MenuCloseReason, MenuPosition } from './menu-types';
import { MenuModule } from './menu-module';
import { provideMenuConfig } from './menu-config';
import { provideDocumentDirection } from '@durusu/base/testing';

afterEach(() => document.documentElement.removeAttribute('dir'));

/** Animations off, so that an open completes at the next render and a close at once. */
const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { animate: () => false, state: () => 'disabled', disabled: () => true }
};

@Component({
    selector: 'durusu-menu-host',
    template: `
        <button
            id="trigger"
            #trigger="menuTrigger"
            [menuTriggerFor]="menu"
            [menuOpenOnHover]="hover()"
            [menuOpenDelay]="0"
            [menuCloseDelay]="0"
            (menuOpened)="opened = opened + 1"
            (menuClosed)="reasons.push($event)"
        >
            Options
        </button>
        <button id="second" [menuTriggerFor]="menu">More</button>
        <button id="outside">Outside</button>

        <durusu-menu
            #menu="durusuMenu"
            aria-label="Options"
            [position]="position()"
            [align]="align()"
            [panelClass]="panelClass()"
            (opened)="panelOpened = panelOpened + 1"
            (closed)="panelReasons.push($event)"
        >
            <button id="edit" menuItem (click)="clicked.push('edit')">Edit</button>
            <button id="archive" menuItem disabled (click)="clicked.push('archive')">
                Archive
            </button>
            <div role="group">
                <button id="share" menuItem [menuTriggerFor]="shareMenu">Share</button>
            </div>
            <button id="delete" menuItem (click)="clicked.push('delete')">Delete</button>

            <durusu-menu #shareMenu aria-label="Share">
                <button id="email" menuItem (click)="clicked.push('email')">Email</button>
                <button id="link" menuItem>Copy link</button>
            </durusu-menu>
        </durusu-menu>
    `,
    imports: [Menu, MenuItem, MenuTrigger]
})
class MenuHost {
    readonly trigger = viewChild.required<MenuTrigger>('trigger');
    readonly menu = viewChild.required<Menu>('menu');

    readonly hover = signal(false);
    readonly position = signal<MenuPosition | undefined>(undefined);
    readonly align = signal<MenuAlign | undefined>(undefined);
    readonly panelClass = signal<string | string[] | undefined>(undefined);

    opened = 0;
    panelOpened = 0;
    readonly reasons: MenuCloseReason[] = [];
    readonly panelReasons: MenuCloseReason[] = [];
    readonly clicked: string[] = [];
}

/** One lazily rendered menu serving every row. */
@Component({
    selector: 'durusu-lazy-host',
    template: `
        @for (row of rows; track row.id) {
            <button [id]="'row-' + row.id" [menuTriggerFor]="rowMenu" [menuData]="row">⋯</button>
        }
        <durusu-menu #rowMenu aria-label="Row">
            <ng-template menuContent let-row let-name="name">
                <button id="rename" menuItem>Rename {{ row.name }}/{{ name }}</button>
            </ng-template>
        </durusu-menu>
    `,
    imports: [Menu, MenuContent, MenuItem, MenuTrigger]
})
class LazyHost {
    readonly rows = [
        { id: 'a', name: 'Alpha' },
        { id: 'b', name: 'Beta' }
    ];
}

@Component({
    selector: 'durusu-nested-lazy-host',
    template: `
        <button id="open" [menuTriggerFor]="file">File</button>
        <durusu-menu #file aria-label="File">
            <button id="save" menuItem>Save</button>
            <button id="recent" menuItem [menuTriggerFor]="recent">Recent</button>
            <durusu-menu #recent aria-label="Recent">
                <ng-template menuContent>
                    <button id="report" menuItem>Report</button>
                </ng-template>
            </durusu-menu>
        </durusu-menu>
    `,
    imports: [Menu, MenuContent, MenuItem, MenuTrigger]
})
class NestedLazyHost {}

/** A hover menu beside a text field, with a disabled link that would open a submenu. */
@Component({
    selector: 'durusu-edge-host',
    template: `
        <button
            id="trigger"
            #trigger="menuTrigger"
            [menuTriggerFor]="swapped() ? other : menu"
            [menuOpenOnHover]="hover()"
            [menuOpenDelay]="0"
            [menuCloseDelay]="0"
            [attr.aria-disabled]="ariaDisabled() || null"
            (menuOpened)="opened = opened + 1"
            (menuClosed)="reasons.push($event)"
        >
            Options
        </button>
        <input id="field" />

        <durusu-menu #menu aria-label="Options">
            <button id="first" menuItem (click)="clicked.push('first')">First</button>
            <button id="more" menuItem [menuTriggerFor]="moreMenu">More</button>
            <a id="locked" menuItem disabled href="#locked" [menuTriggerFor]="lockedMenu">
                Locked
            </a>
            <button id="last" menuItem (click)="clicked.push('last')">Last</button>
        </durusu-menu>
        <durusu-menu #moreMenu aria-label="More">
            <button id="deep" menuItem (click)="clicked.push('deep')">Deep</button>
        </durusu-menu>
        <durusu-menu #lockedMenu aria-label="Locked">
            <button id="never" menuItem>Never</button>
        </durusu-menu>
        <durusu-menu #other aria-label="Other">
            <button id="other-item" menuItem>Other</button>
        </durusu-menu>
    `,
    imports: [Menu, MenuItem, MenuTrigger]
})
class EdgeHost {
    readonly trigger = viewChild.required<MenuTrigger>('trigger');
    readonly hover = signal(false);
    readonly swapped = signal(false);
    readonly ariaDisabled = signal(false);
    opened = 0;
    readonly reasons: MenuCloseReason[] = [];
    readonly clicked: string[] = [];
}

let fixture: ComponentFixture<unknown>;

/** Animations on, for the specs that end each transition themselves. */
const ANIMATIONS_ON: Provider = {
    provide: MotionService,
    useValue: { animate: () => true, state: () => 'enabled', disabled: () => false }
};

function setup<T>(component: new () => T, providers: Provider[] = [], animated = false): T {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
        imports: [component],
        providers: [animated ? ANIMATIONS_ON : ANIMATIONS_OFF, ...providers]
    });
    fixture = TestBed.createComponent(component);
    render();
    return fixture.componentInstance as T;
}

/** Flushes bindings, effects and render hooks: enters and exits finish here. */
function render(): void {
    fixture.detectChanges();
    TestBed.tick();
}

const wait = (milliseconds: number) => new Promise(resolve => setTimeout(resolve, milliseconds));

function byId(id: string): HTMLElement {
    const element = document.getElementById(id);
    if (!element) throw Error(`No #${id}`);
    return element;
}

const exists = (id: string) => document.getElementById(id) !== null;
const panels = () => Array.from(document.querySelectorAll<HTMLElement>('.duc-menu__surface'));
const focused = () => document.activeElement?.id;

function panel(): HTMLElement {
    const found = panels()[0];
    if (!found) throw Error('No open panel');
    return found;
}

function pane(): HTMLElement {
    const found = document.querySelector<HTMLElement>('.dub-overlay__panel');
    if (!found) throw Error('No overlay pane');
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

function hover(element: HTMLElement, type: 'mouseenter' | 'mouseleave' = 'mouseenter'): void {
    element.dispatchEvent(new MouseEvent(type));
    render();
}

/** Stubs an element's box; jsdom lays nothing out. */
function setRect(
    element: Element,
    box: { left: number; top: number; width: number; height: number }
): void {
    const rect = {
        ...box,
        x: box.left,
        y: box.top,
        right: box.left + box.width,
        bottom: box.top + box.height
    };
    element.getBoundingClientRect = () => ({ ...rect, toJSON: () => ({}) }) as DOMRect;
}

function setViewport(width: number, height: number): void {
    const root = document.documentElement;
    Object.defineProperty(root, 'clientWidth', { value: width, configurable: true });
    Object.defineProperty(root, 'clientHeight', { value: height, configurable: true });
}

// jsdom claims CSS anchor positioning. These tests assert the fallback's pixel offsets.
beforeAll(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = ((...args: [string, string?]) =>
        String(args[0]).includes('anchor')
            ? false
            : supports(...(args as [string]))) as typeof CSS.supports;
});

afterEach(() => {
    fixture?.destroy();
    document.body.replaceChildren();
    vi.restoreAllMocks();
});

/** Gives every element a transition to wait for. jsdom computes none. */
function mockTransitions(): void {
    const computed = globalThis.getComputedStyle.bind(globalThis);
    vi.spyOn(globalThis, 'getComputedStyle').mockImplementation(
        (element, pseudo) =>
            new Proxy(computed(element, pseudo), {
                get: (style, name) =>
                    name === 'transitionProperty'
                        ? 'opacity'
                        : name === 'transitionDuration'
                          ? '0.2s'
                          : name === 'transitionDelay'
                            ? '0s'
                            : Reflect.get(style, name)
            })
    );
}

/** Ends the transition of every menu that is entering or leaving. */
function endTransitions(): void {
    for (const menu of Array.from(document.querySelectorAll('.duc-menu'))) {
        const event = new Event('transitionend', { bubbles: true });
        Object.defineProperty(event, 'propertyName', { value: 'opacity' });
        menu.dispatchEvent(event);
    }
    render();
}

describe('opening and closing', () => {
    it('renders nothing until opened', () => {
        setup(MenuHost);
        expect(panels()).toEqual([]);
        expect(exists('edit')).toBe(false);
    });

    it('opens on a click, focusing the first item', () => {
        setup(MenuHost);
        click(byId('trigger'));

        expect(panel().contains(byId('edit'))).toBe(true);
        expect(focused()).toBe('edit');
    });

    it('closes on a second click and tears its items down', () => {
        const host = setup(MenuHost);
        click(byId('trigger'));
        click(byId('trigger'));

        expect(panels()).toEqual([]);
        expect(exists('edit')).toBe(false);
        expect(host.reasons).toEqual([undefined]);
    });

    it('answers to its methods', () => {
        const host = setup(MenuHost);
        host.trigger().open();
        render();
        expect(host.trigger().isOpen()).toBe(true);

        host.trigger().toggle();
        render();
        expect(host.trigger().isOpen()).toBe(false);

        host.trigger().open();
        render();
        host.trigger().close();
        render();
        expect(panels()).toEqual([]);
    });

    it('emits opened and closed once per cycle, from trigger and panel alike', () => {
        const host = setup(MenuHost);
        click(byId('trigger'));
        click(byId('edit'));

        expect([host.opened, host.panelOpened]).toEqual([1, 1]);
        expect(host.reasons).toEqual(['click']);
        expect(host.panelReasons).toEqual(['click']);
    });

    it('closes on a click outside, leaving focus where it went', () => {
        const host = setup(MenuHost);
        click(byId('trigger'));
        const outside = byId('outside');
        outside.focus();
        click(outside);

        expect(panels()).toEqual([]);
        expect(focused()).toBe('outside');
        expect(host.reasons).toEqual([undefined]);
    });

    it('removes its panel when destroyed while open', () => {
        setup(MenuHost);
        click(byId('trigger'));
        fixture.destroy();

        expect(panels()).toEqual([]);
    });

    it('moves to the trigger that opens it last', () => {
        setup(MenuHost);
        click(byId('trigger'));
        click(byId('second'));

        expect(byId('trigger').getAttribute('aria-expanded')).toBe('false');
        expect(byId('second').getAttribute('aria-expanded')).toBe('true');
        expect(panels().length).toBe(1);
    });
});

describe('accessibility', () => {
    it('wires the trigger to the menu while open', () => {
        setup(MenuHost);
        const trigger = byId('trigger');
        expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(trigger.hasAttribute('aria-controls')).toBe(false);

        click(trigger);
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(trigger.getAttribute('aria-controls')).toBe(panel().id);
    });

    it('names the menu and its items', () => {
        setup(MenuHost);
        click(byId('trigger'));

        expect(panel().getAttribute('role')).toBe('menu');
        expect(panel().getAttribute('aria-label')).toBe('Options');
        expect(byId('edit').getAttribute('role')).toBe('menuitem');
        // Focus moves by arrow keys, not Tab.
        expect(byId('edit').getAttribute('tabindex')).toBe('-1');
    });

    it('marks a disabled item and keeps it from acting', () => {
        const host = setup(MenuHost);
        click(byId('trigger'));
        const archive = byId('archive');
        expect(archive.getAttribute('aria-disabled')).toBe('true');

        click(archive);
        expect(host.clicked).toEqual([]);
        expect(panels().length).toBe(1);
    });
});

describe('keyboard', () => {
    it('opens from Enter, Space and ArrowDown on the first item, ArrowUp on the last', () => {
        setup(MenuHost);
        const trigger = byId('trigger');
        for (const [name, first] of [
            ['Enter', 'edit'],
            [' ', 'edit'],
            ['ArrowDown', 'edit'],
            ['ArrowUp', 'delete']
        ] as const) {
            trigger.focus();
            key(trigger, name);
            expect(focused(), name).toBe(first);
            key(byId(first), 'Escape');
        }
    });

    it('moves with the arrows, skipping disabled items and other menus', () => {
        setup(MenuHost);
        click(byId('trigger'));

        key(byId('edit'), 'ArrowDown');
        expect(focused()).toBe('share');
        key(byId('share'), 'ArrowDown');
        expect(focused()).toBe('delete');
        key(byId('delete'), 'ArrowDown');
        expect(focused()).toBe('edit');
        key(byId('edit'), 'ArrowUp');
        expect(focused()).toBe('delete');
    });

    it('goes to the ends with Home and End', () => {
        setup(MenuHost);
        click(byId('trigger'));
        key(byId('edit'), 'End');
        expect(focused()).toBe('delete');
        key(byId('delete'), 'Home');
        expect(focused()).toBe('edit');
    });

    it('finds an item by typing its first letters', () => {
        setup(MenuHost);
        click(byId('trigger'));
        key(byId('edit'), 'd');
        expect(focused()).toBe('delete');
    });

    it('closes on Escape, returning focus to the trigger', () => {
        const host = setup(MenuHost);
        click(byId('trigger'));
        key(byId('edit'), 'Escape');

        expect(panels()).toEqual([]);
        expect(focused()).toBe('trigger');
        expect(host.reasons).toEqual(['escape']);
    });

    it('leaves a handled Escape alone', () => {
        setup(MenuHost);
        click(byId('trigger'));
        const event = new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true
        });
        event.preventDefault();
        byId('edit').dispatchEvent(event);
        render();

        expect(panels().length).toBe(1);
    });

    it('closes on Tab, handing focus back to the trigger for the browser to move on', () => {
        const host = setup(MenuHost);
        click(byId('trigger'));
        key(byId('edit'), 'Tab');

        expect(panels()).toEqual([]);
        expect(focused()).toBe('trigger');
        expect(host.reasons).toEqual(['tab']);
    });

    it('activates an item, closing and returning focus to the trigger', () => {
        const host = setup(MenuHost);
        click(byId('trigger'));
        click(byId('delete'));

        expect(host.clicked).toEqual(['delete']);
        expect(panels()).toEqual([]);
        expect(focused()).toBe('trigger');
    });
});

describe('submenus', () => {
    it('marks an item that opens a menu', () => {
        setup(MenuHost);
        click(byId('trigger'));
        const share = byId('share');

        expect(share.getAttribute('aria-haspopup')).toBe('menu');
        expect(share.querySelector('.duc-menu__item-submenu-icon')).not.toBeNull();
        expect(byId('edit').querySelector('.duc-menu__item-submenu-icon')).toBeNull();
    });

    it('enters with ArrowRight and backs out with ArrowLeft', () => {
        setup(MenuHost);
        click(byId('trigger'));
        key(byId('edit'), 'ArrowDown');
        key(byId('share'), 'ArrowRight');

        expect(panels().length).toBe(2);
        expect(focused()).toBe('email');
        expect(byId('share').getAttribute('aria-expanded')).toBe('true');

        key(byId('email'), 'ArrowLeft');
        expect(panels().length).toBe(1);
        expect(focused()).toBe('share');
    });

    it('mirrors those keys under RTL', () => {
        setup(MenuHost, [provideDocumentDirection('rtl')]);
        click(byId('trigger'));
        key(byId('edit'), 'ArrowDown');
        key(byId('share'), 'ArrowLeft');
        expect(focused()).toBe('email');

        key(byId('email'), 'ArrowRight');
        expect(focused()).toBe('share');
    });

    it('opens on hover without taking focus, and closes when another item is hovered', () => {
        setup(MenuHost);
        click(byId('trigger'));
        hover(byId('share'));

        expect(panels().length).toBe(2);
        expect(focused()).toBe('edit');

        hover(byId('delete'));
        expect(panels().length).toBe(1);
    });

    it('opens on click without closing its parent', () => {
        setup(MenuHost);
        click(byId('trigger'));
        click(byId('share'));

        expect(panels().length).toBe(2);
    });

    it('closes the whole chain when an item is chosen', () => {
        const host = setup(MenuHost);
        click(byId('trigger'));
        hover(byId('share'));
        click(byId('email'));

        expect(host.clicked).toEqual(['email']);
        expect(panels()).toEqual([]);
        expect(host.reasons).toEqual(['click']);
        expect(focused()).toBe('trigger');
    });

    it('closes only the submenu on Escape', () => {
        setup(MenuHost);
        click(byId('trigger'));
        key(byId('edit'), 'ArrowDown');
        key(byId('share'), 'ArrowRight');
        key(byId('email'), 'Escape');

        expect(panels().length).toBe(1);
        expect(focused()).toBe('share');
    });

    it('closes with its parent', () => {
        const host = setup(MenuHost);
        click(byId('trigger'));
        hover(byId('share'));
        host.trigger().close();
        render();

        expect(panels()).toEqual([]);
    });
});

describe('hover trigger', () => {
    it('opens on hover without taking focus, and closes on leaving', async () => {
        const host = setup(MenuHost);
        host.hover.set(true);
        render();
        const trigger = byId('trigger');

        hover(trigger);
        await wait(5);
        render();
        expect(panels().length).toBe(1);
        expect(focused()).not.toBe('edit');

        hover(trigger, 'mouseleave');
        await wait(5);
        render();
        expect(panels()).toEqual([]);
    });

    it('stays open while the pointer moves into the panel', async () => {
        const host = setup(MenuHost);
        host.hover.set(true);
        render();
        const trigger = byId('trigger');

        hover(trigger);
        await wait(5);
        render();
        hover(trigger, 'mouseleave');
        hover(pane());
        await wait(5);
        render();
        expect(panels().length).toBe(1);
    });
});

describe('lazy content', () => {
    it('renders per open with the trigger data, and tears down on close', () => {
        setup(LazyHost);
        click(byId('row-a'));
        expect(byId('rename').textContent?.trim()).toBe('Rename Alpha/Alpha');

        key(byId('rename'), 'Escape');
        expect(exists('rename')).toBe(false);

        click(byId('row-b'));
        expect(byId('rename').textContent?.trim()).toBe('Rename Beta/Beta');
    });

    it('keeps a submenu’s menuContent its own when the submenu is written in the menu', () => {
        setup(NestedLazyHost);
        click(byId('open'));
        expect(exists('save')).toBe(true);
        expect(exists('report')).toBe(false);
    });
});

describe('placement', () => {
    function openAt(host: MenuHost): void {
        setViewport(1000, 800);
        setRect(byId('trigger'), { left: 400, top: 300, width: 80, height: 30 });
        click(byId('trigger'));
        setRect(pane(), { left: 0, top: 0, width: 200, height: 100 });
        host.trigger().close();
        render();
        click(byId('trigger'));
    }

    it('opens below, start-aligned, by default', () => {
        const host = setup(MenuHost);
        openAt(host);

        // The pane meets the trigger's bottom; the gap is the menu's padding.
        expect(pane().style.top).toBe('330px');
        expect(pane().style.left).toBe('400px');
    });

    it('takes a side and alignment', () => {
        const host = setup(MenuHost);
        host.position.set('top');
        host.align.set('end');
        render();
        openAt(host);

        expect(pane().style.bottom).toBe('500px');
        expect(pane().style.right).toBe('520px');
    });

    it('takes its defaults from config', () => {
        const host = setup(MenuHost, [provideMenuConfig({ position: 'top', align: 'end' })]);
        openAt(host);

        expect(pane().style.bottom).toBe('500px');
        expect(pane().style.right).toBe('520px');
    });
});

describe('panel class', () => {
    it('lands on the overlay pane, from input and config', () => {
        const host = setup(MenuHost, [provideMenuConfig({ panelClass: 'app-menu' })]);
        host.panelClass.set('compact');
        render();
        click(byId('trigger'));

        expect(pane().classList.contains('app-menu')).toBe(true);
        expect(pane().classList.contains('compact')).toBe(true);
    });
});

@Component({
    selector: 'durusu-checkable-host',
    template: `
        <button id="view" [menuTriggerFor]="menu">View</button>
        <durusu-menu #menu aria-label="View">
            <button
                id="grid"
                menuItem
                menuItemType="checkbox"
                [checked]="grid()"
                (click)="grid.set(!grid())"
            >
                Grid
            </button>
            <button
                id="rulers"
                menuItem
                menuItemType="checkbox"
                [checked]="rulers()"
                (click)="rulers.set(!rulers())"
            >
                Rulers
            </button>
            <button
                id="once"
                menuItem
                menuItemType="checkbox"
                [keepOpen]="false"
                [checked]="once()"
                (click)="once.set(!once())"
            >
                Once
            </button>
            <durusu-menu-separator id="line" />
            <durusu-menu-group id="sort" label="Sort by">
                <button
                    id="name"
                    menuItem
                    menuItemType="radio"
                    [checked]="sort() === 'name'"
                    (click)="sort.set('name')"
                >
                    Name
                </button>
                <button
                    id="size"
                    menuItem
                    menuItemType="radio"
                    [checked]="sort() === 'size'"
                    (click)="sort.set('size')"
                >
                    Size
                </button>
            </durusu-menu-group>
            <button id="plain" menuItem [checked]="true">Plain</button>
        </durusu-menu>
    `,
    imports: [MenuModule]
})
class CheckableHost {
    readonly grid = signal(true);
    readonly rulers = signal(false);
    readonly once = signal(false);
    readonly sort = signal('name');
}

describe('checkable items', () => {
    it('set aria-checked from checked, and draw a tick, by type', () => {
        setup(CheckableHost);
        click(byId('view'));
        expect(byId('grid').getAttribute('role')).toBe('menuitemcheckbox');
        expect(byId('grid').getAttribute('aria-checked')).toBe('true');
        expect(byId('grid').classList).toContain('duc-menu__item--checked');
        expect(byId('grid').querySelector('.duc-menu__item-check')).not.toBeNull();
        expect(byId('rulers').getAttribute('aria-checked')).toBe('false');
        expect(byId('rulers').querySelector('.duc-menu__item-check')).toBeNull();
        expect(byId('name').getAttribute('role')).toBe('menuitemradio');
        expect(byId('name').getAttribute('aria-checked')).toBe('true');
        expect(byId('size').getAttribute('aria-checked')).toBe('false');
    });

    it('draw the check at the end, after the label and the hint, as a selected option does', () => {
        setup(CheckableHost);
        click(byId('view'));
        const check = byId('grid').querySelector('.duc-menu__item-check');
        expect(check?.previousElementSibling?.classList).toContain('duc-menu__item-hint');
        expect(check?.previousElementSibling?.previousElementSibling?.classList).toContain(
            'duc-menu__item-label'
        );
        expect(byId('grid').lastElementChild).toBe(check);
    });

    it('leave a plain item without a checked state or a tick', () => {
        setup(CheckableHost);
        click(byId('view'));
        expect(byId('plain').getAttribute('role')).toBe('menuitem');
        expect(byId('plain').hasAttribute('aria-checked')).toBe(false);
        expect(byId('plain').querySelector('.duc-menu__item-check')).toBeNull();
    });

    it('keep the menu open for a checkbox, so several can be toggled', () => {
        const host = setup(CheckableHost);
        click(byId('view'));
        click(byId('grid'));
        click(byId('rulers'));
        expect(host.grid()).toBe(false);
        expect(host.rulers()).toBe(true);
        expect(panels()).toHaveLength(1);
        expect(byId('grid').getAttribute('aria-checked')).toBe('false');
    });

    it('close the menu for a radio, and for a checkbox told not to keep it open', () => {
        const host = setup(CheckableHost);
        click(byId('view'));
        click(byId('size'));
        expect(host.sort()).toBe('size');
        expect(panels()).toHaveLength(0);
        click(byId('view'));
        click(byId('once'));
        expect(panels()).toHaveLength(0);
    });
});

describe('separators and groups', () => {
    it('draw a separator the keys pass over', () => {
        setup(CheckableHost);
        click(byId('view'));
        expect(byId('line').getAttribute('role')).toBe('separator');
        byId('once').focus();
        key(byId('once'), 'ArrowDown');
        expect(focused()).toBe('name');
    });

    it('name a group by its heading, its items in the menu’s run', () => {
        setup(CheckableHost);
        click(byId('view'));
        const group = byId('sort');
        expect(group.getAttribute('role')).toBe('group');
        const heading = group.querySelector('.duc-menu__group-label');
        expect(heading?.textContent?.trim()).toBe('Sort by');
        expect(group.getAttribute('aria-labelledby')).toBe(heading?.id);
        byId('size').focus();
        key(byId('size'), 'ArrowDown');
        expect(focused()).toBe('plain');
    });
});

describe('MenuModule', () => {
    it('brings the menu, its items and its triggers', () => {
        TestBed.overrideComponent(MenuHost, { set: { imports: [MenuModule] } });
        setup(MenuHost);
        click(byId('trigger'));
        expect(panel().contains(byId('edit'))).toBe(true);
        expect(focused()).toBe('edit');
    });
});

describe('held keys', () => {
    it('opens once from Enter held down, and chooses nothing', () => {
        const host = setup(MenuHost);
        const trigger = byId('trigger');
        trigger.focus();

        key(trigger, 'Enter');
        for (let repeat = 0; repeat < 5; repeat++) {
            const held = key(document.activeElement ?? trigger, 'Enter', { repeat: true });
            // Prevented, so the browser clicks nothing for it.
            expect(held.defaultPrevented).toBe(true);
        }

        expect(panels().length).toBe(1);
        expect(focused()).toBe('edit');
        expect(host.clicked).toEqual([]);
    });

    it('closes once from Enter or Space held down on the trigger of a hover menu', async () => {
        const host = setup(MenuHost);
        host.hover.set(true);
        render();
        const trigger = byId('trigger');
        trigger.focus();
        hover(trigger);
        await wait(5);
        render();

        key(trigger, ' ');
        expect(panels()).toEqual([]);
        expect(key(trigger, ' ', { repeat: true }).defaultPrevented).toBe(true);
        key(trigger, 'Enter', { repeat: true });
        expect(panels()).toEqual([]);
    });

    it('keeps moving while an arrow is held down', () => {
        setup(MenuHost);
        const trigger = byId('trigger');
        trigger.focus();

        key(trigger, 'ArrowDown');
        key(byId('edit'), 'ArrowDown', { repeat: true });
        key(byId('share'), 'ArrowDown', { repeat: true });

        expect(focused()).toBe('delete');
    });
});

describe('keys and where focus is', () => {
    async function hoverOpen(): Promise<EdgeHost> {
        const host = setup(EdgeHost);
        host.hover.set(true);
        render();
        hover(byId('trigger'));
        await wait(5);
        render();
        expect(panels().length).toBe(1);
        return host;
    }

    it('leaves typing in a field beside a hover menu alone', async () => {
        await hoverOpen();
        const field = byId('field');
        field.focus();

        for (const typed of ['l', 'ArrowDown', 'Home', 'End', 'Enter', ' ']) {
            expect(key(field, typed).defaultPrevented).toBe(false);
        }

        expect(focused()).toBe('field');
        expect(panels().length).toBe(1);
    });

    it('still closes on Escape from a field beside a hover menu, leaving focus there', async () => {
        const host = await hoverOpen();
        const field = byId('field');
        field.focus();

        expect(key(field, 'Escape').defaultPrevented).toBe(true);

        expect(panels()).toEqual([]);
        expect(host.reasons).toEqual(['escape']);
    });

    it('takes the keys of its trigger, and of a page with no focus at all', async () => {
        await hoverOpen();
        byId('trigger').focus();

        key(byId('trigger'), 'l');
        expect(focused()).toBe('last');

        (document.activeElement as HTMLElement).blur();
        key(document.body, 'Home');
        expect(focused()).toBe('first');
    });

    it('moves in the menu that holds focus while a hovered submenu is open over it', () => {
        setup(EdgeHost);
        click(byId('trigger'));
        hover(byId('more'));
        expect(panels().length).toBe(2);
        expect(focused()).toBe('first');

        key(byId('first'), 'ArrowDown');
        // Onto the item the open submenu belongs to, which stays.
        expect(focused()).toBe('more');
        expect(panels().length).toBe(2);

        key(byId('more'), 'ArrowDown');
        // Past it, and the submenu a hover left open closes.
        expect(focused()).toBe('last');
        expect(panels().length).toBe(1);
    });

    it('closes a hovered submenu when another item takes focus', () => {
        setup(EdgeHost);
        click(byId('trigger'));
        hover(byId('more'));

        byId('last').focus();
        render();

        expect(panels().length).toBe(1);
        expect(exists('deep')).toBe(false);
    });

    it('closes the top-most menu on Escape, wherever focus is', () => {
        setup(EdgeHost);
        click(byId('trigger'));
        hover(byId('more'));

        key(byId('first'), 'Escape');

        expect(panels().length).toBe(1);
        expect(exists('first')).toBe(true);
    });
});

describe('hover trigger, clicked', () => {
    async function hoverOpen(): Promise<EdgeHost> {
        const host = setup(EdgeHost);
        host.hover.set(true);
        render();
        hover(byId('trigger'));
        await wait(5);
        render();
        return host;
    }

    it('keeps the menu a hover opened on the way to the click, and takes focus in', async () => {
        const host = await hoverOpen();

        click(byId('trigger'));

        expect(panels().length).toBe(1);
        expect(focused()).toBe('first');
        expect(host.reasons).toEqual([]);
    });

    it('closes on the click after that', async () => {
        await hoverOpen();
        click(byId('trigger'));

        click(byId('trigger'));

        expect(panels()).toEqual([]);
    });

    it('closes on a click when the keyboard opened the menu, though a hover did before', async () => {
        await hoverOpen();
        hover(byId('trigger'), 'mouseleave');
        await wait(5);
        render();
        expect(panels()).toEqual([]);

        key(byId('trigger'), 'Enter');
        click(byId('trigger'));

        expect(panels()).toEqual([]);
    });

    it('closes the whole chain when the pointer leaves from a submenu', async () => {
        const host = await hoverOpen();
        hover(byId('more'));
        const [, submenuPane] = Array.from(
            document.querySelectorAll<HTMLElement>('.dub-overlay__panel')
        );
        expect(submenuPane).toBeDefined();

        hover(byId('trigger'), 'mouseleave');
        hover(submenuPane as HTMLElement);
        await wait(5);
        render();
        // Inside the submenu, the chain stays.
        expect(panels().length).toBe(2);

        hover(submenuPane as HTMLElement, 'mouseleave');
        await wait(5);
        render();
        expect(panels()).toEqual([]);
        expect(host.reasons).toEqual([undefined]);
    });
});

describe('disabled elements', () => {
    it('opens no submenu from a disabled link, by key, click or hover', () => {
        setup(EdgeHost);
        click(byId('trigger'));
        const locked = byId('locked');

        locked.focus();
        key(locked, 'ArrowRight');
        click(locked);
        hover(locked);

        expect(panels().length).toBe(1);
        expect(exists('never')).toBe(false);
    });

    it('does not open from a trigger that is disabled natively or through ARIA', () => {
        const host = setup(EdgeHost);
        const trigger = byId('trigger') as HTMLButtonElement;

        host.ariaDisabled.set(true);
        render();
        host.trigger().open();
        key(trigger, 'Enter');
        render();
        expect(panels()).toEqual([]);

        host.ariaDisabled.set(false);
        trigger.disabled = true;
        render();
        host.trigger().open();
        render();
        expect(panels()).toEqual([]);

        trigger.disabled = false;
        host.trigger().open();
        render();
        expect(panels().length).toBe(1);
    });
});

describe('changing while open', () => {
    it('hands focus to the menu when the focused item turns disabled, and moves on from it', () => {
        @Component({
            template: `
                <button id="trigger" [menuTriggerFor]="menu">Open</button>
                <durusu-menu #menu aria-label="Changing">
                    <button id="ant" menuItem>Ant</button>
                    <button id="bee" menuItem [disabled]="locked()">Bee</button>
                    <button id="cat" menuItem>Cat</button>
                </durusu-menu>
            `,
            imports: [Menu, MenuItem, MenuTrigger]
        })
        class LockingHost {
            readonly locked = signal(false);
        }
        const host = setup(LockingHost);
        click(byId('trigger'));
        key(byId('ant'), 'ArrowDown');
        expect(focused()).toBe('bee');

        host.locked.set(true);
        render();
        expect(document.activeElement).toBe(panel());

        key(panel(), 'ArrowDown');
        expect(focused()).toBe('cat');
    });

    it('closes when its trigger is bound to another menu, which then opens whole', () => {
        const host = setup(EdgeHost);
        click(byId('trigger'));

        host.swapped.set(true);
        render();
        expect(panels()).toEqual([]);

        click(byId('trigger'));
        expect(focused()).toBe('other-item');
        click(byId('other-item'));
        expect(panels()).toEqual([]);
        expect(host.reasons).toEqual([undefined, 'click']);
    });

    it('keeps its keys when the focused item is removed', () => {
        @Component({
            template: `
                <button id="trigger" [menuTriggerFor]="menu">Open</button>
                <durusu-menu #menu aria-label="Changing">
                    @for (name of names(); track name) {
                        <button menuItem [id]="name">{{ name }}</button>
                    }
                </durusu-menu>
            `,
            imports: [Menu, MenuItem, MenuTrigger]
        })
        class ChangingHost {
            readonly names = signal(['ant', 'bee', 'cat']);
        }
        const host = setup(ChangingHost);
        click(byId('trigger'));
        key(byId('ant'), 'End');
        expect(focused()).toBe('cat');

        host.names.set(['ant', 'bee']);
        render();
        key(document.body, 'ArrowDown');
        expect(focused()).toBe('ant');

        host.names.set([]);
        render();
        expect(key(document.body, 'ArrowDown').defaultPrevented).toBe(true);
        key(document.body, 'Escape');
        expect(panels()).toEqual([]);
        expect(focused()).toBe('trigger');
    });
});

describe('with animations', () => {
    it('focuses and announces a menu opened again while it leaves', () => {
        mockTransitions();
        const host = setup(MenuHost, [], true);
        const trigger = byId('trigger');

        click(trigger);
        endTransitions();
        expect(host.opened).toBe(1);

        key(byId('edit'), 'Escape');
        expect(focused()).toBe('trigger');
        expect(panels().length).toBe(1);

        key(trigger, 'ArrowUp');
        expect(focused()).toBe('delete');
        expect(trigger.getAttribute('aria-expanded')).toBe('true');

        endTransitions();
        // Never closed, so neither event fires again.
        expect(host.opened).toBe(1);
        expect(host.reasons).toEqual([]);

        key(byId('delete'), 'Escape');
        endTransitions();
        expect(panels()).toEqual([]);
        expect(host.reasons).toEqual(['escape']);
    });

    it('announces a menu whose entry a close and a second open cut short', () => {
        mockTransitions();
        const host = setup(MenuHost, [], true);
        const trigger = byId('trigger');

        click(trigger);
        click(trigger);
        click(trigger);

        expect(panels().length).toBe(1);
        expect(focused()).toBe('edit');
        expect(host.opened).toBe(1);
        expect(host.panelOpened).toBe(1);

        click(trigger);
        endTransitions();
        expect(host.reasons).toEqual([undefined]);
    });

    it('leaves a submenu open from the trigger that took the menu over', () => {
        mockTransitions();
        setup(MenuHost, [], true);
        click(byId('trigger'));
        endTransitions();

        // The second trigger takes the menu while the first one's copy still leaves.
        click(byId('second'));
        hover(byId('share'));
        expect(exists('email')).toBe(true);

        endTransitions();
        expect(exists('email')).toBe(true);
        expect(byId('second').getAttribute('aria-expanded')).toBe('true');
        expect(byId('trigger').getAttribute('aria-expanded')).toBe('false');
    });
});
