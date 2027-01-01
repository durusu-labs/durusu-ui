// @vitest-environment jsdom
//
// Animations are off, so each open and close completes at the next render.

import { Component, Provider, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MotionService } from '@durusu/base/motion';
import { Menu, MenuCloseReason, MenuItem, MenuTrigger } from '@durusu/ui/menu';
import { ContextMenu } from './context-menu';
import { ContextMenuModule } from './context-menu-module';
import { ContextMenuTrigger } from './context-menu-trigger';

@Component({
    selector: 'durusu-context-host',
    template: `
        <div
            id="area"
            [contextMenuTriggerFor]="menu"
            [contextMenuData]="{ name: 'Report' }"
            [contextMenuDisabled]="disabled()"
            (contextMenuOpened)="events.push('opened')"
            (contextMenuClosed)="events.push($event)"
        >
            Canvas
        </div>
        <durusu-context-menu #menu aria-label="Canvas" panelClass="app-context">
            <button id="paste" menuItem (click)="events.push('paste')">Paste</button>
            <button id="share" menuItem [menuTriggerFor]="share">Share</button>
            <button id="remove" menuItem danger>Delete</button>

            <durusu-menu #share aria-label="Share">
                <button id="email" menuItem>Email</button>
            </durusu-menu>
        </durusu-context-menu>
    `,
    imports: [ContextMenu, ContextMenuTrigger, Menu, MenuItem, MenuTrigger]
})
class ContextHost {
    readonly disabled = signal(false);
    readonly events: (string | MenuCloseReason)[] = [];
}

@Component({
    selector: 'durusu-lazy-host',
    template: `
        <div id="area" [contextMenuTriggerFor]="menu" [contextMenuData]="{ name: 'Report' }"></div>
        <durusu-context-menu #menu aria-label="File">
            <ng-template menuContent let-file>
                <button id="rename" menuItem>Rename {{ file.name }}</button>
            </ng-template>
        </durusu-context-menu>
    `,
    imports: [ContextMenuModule]
})
class LazyHost {}

@Component({
    selector: 'durusu-shared-host',
    template: `
        <button id="more" [menuTriggerFor]="menu">More</button>
        <div id="area" [contextMenuTriggerFor]="menu"></div>
        <durusu-menu #menu aria-label="Row">
            <button id="open" menuItem>Open</button>
        </durusu-menu>
    `,
    imports: [ContextMenuModule]
})
class SharedHost {}

/** Two areas a keyboard can reach, each with its own menu. */
@Component({
    selector: 'durusu-areas-host',
    template: `
        <div
            id="first"
            tabindex="0"
            [contextMenuTriggerFor]="firstMenu"
            (contextMenuOpened)="events.push('first opened')"
            (contextMenuClosed)="events.push('first closed')"
        ></div>
        <div
            id="second"
            tabindex="0"
            [contextMenuTriggerFor]="secondMenu"
            (contextMenuOpened)="events.push('second opened')"
        ></div>
        <durusu-context-menu #firstMenu aria-label="First">
            <button id="cut" menuItem>Cut</button>
            <button id="copy" menuItem>Copy</button>
        </durusu-context-menu>
        <durusu-context-menu #secondMenu aria-label="Second">
            <button id="paste" menuItem>Paste</button>
        </durusu-context-menu>
    `,
    imports: [ContextMenuModule]
})
class AreasHost {
    readonly events: string[] = [];
}

/** Animations off, so that an open completes at the next render and a close at once. */
const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { animate: () => false, state: () => 'disabled', disabled: () => true }
};

let fixture: ComponentFixture<unknown>;

/** Animations on, for the specs that end each transition themselves. */
const ANIMATIONS_ON: Provider = {
    provide: MotionService,
    useValue: { animate: () => true, state: () => 'enabled', disabled: () => false }
};

function setup<T>(component: new () => T, animated = false): T {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
        imports: [component],
        providers: [animated ? ANIMATIONS_ON : ANIMATIONS_OFF]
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

function byId(id: string): HTMLElement {
    const element = document.getElementById(id);
    if (!element) throw Error(`No #${id}`);
    return element;
}

const exists = (id: string) => document.getElementById(id) !== null;
const panels = () => Array.from(document.querySelectorAll<HTMLElement>('.duc-menu__surface'));
const focused = () => document.activeElement?.id;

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

afterEach(() => {
    fixture?.destroy();
    document.body.replaceChildren();
    document.documentElement.removeAttribute('dir');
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

function pane(): HTMLElement {
    const found = document.querySelector<HTMLElement>('.dub-overlay__panel');
    if (!found) throw Error('No overlay pane');
    return found;
}

function setViewport(width: number, height: number): void {
    const root = document.documentElement;
    Object.defineProperty(root, 'clientWidth', { value: width, configurable: true });
    Object.defineProperty(root, 'clientHeight', { value: height, configurable: true });
}

function rightClick(target: HTMLElement, clientX = 0, clientY = 0, button = 2): MouseEvent {
    const event = new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX,
        clientY,
        button
    });
    target.dispatchEvent(event);
    render();
    return event;
}

// jsdom claims CSS anchor positioning. These tests assert the fallback's pixel offsets.
beforeAll(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = ((...args: [string, string?]) =>
        String(args[0]).includes('anchor')
            ? false
            : supports(...(args as [string]))) as typeof CSS.supports;
});

describe('opening', () => {
    it('opens at the pointer instead of the native menu', () => {
        setup(ContextHost);
        setViewport(1000, 800);
        const event = rightClick(byId('area'), 120, 90);

        expect(event.defaultPrevented).toBe(true);
        expect(focused()).toBe('paste');
        expect(pane().style.left).toBe('120px');
        expect(pane().style.top).toBe('90px');
    });

    it('moves to a second right-click', () => {
        setup(ContextHost);
        setViewport(1000, 800);
        rightClick(byId('area'), 120, 90);
        rightClick(byId('area'), 300, 200);

        expect(panels().length).toBe(1);
        expect(pane().style.left).toBe('300px');
    });

    it('leaves the native menu alone while disabled', () => {
        const host = setup(ContextHost);
        host.disabled.set(true);
        render();
        const event = rightClick(byId('area'), 120, 90);

        expect(event.defaultPrevented).toBe(false);
        expect(panels()).toEqual([]);
    });

    it('closes when it is disabled while open', () => {
        const host = setup(ContextHost);
        rightClick(byId('area'));
        host.disabled.set(true);
        render();

        expect(panels()).toEqual([]);
    });

    it('keeps no gap from the pointer', () => {
        setup(ContextHost);
        rightClick(byId('area'));

        expect(document.querySelector('.duc-menu')?.classList).not.toContain('duc-menu--gap');
    });

    it('announces the open and the close with its own outputs', () => {
        const host = setup(ContextHost);
        rightClick(byId('area'));
        key(byId('paste'), 'Escape');

        expect(host.events).toEqual(['opened', 'escape']);
    });
});

describe('the menu', () => {
    it('is a named menu with the pane class', () => {
        setup(ContextHost);
        rightClick(byId('area'));
        const [menu] = panels();

        expect(menu.getAttribute('role')).toBe('menu');
        expect(menu.getAttribute('aria-label')).toBe('Canvas');
        expect(pane().classList).toContain('app-context');
        expect(document.querySelector('durusu-context-menu')?.hasAttribute('aria-label')).toBe(
            false
        );
    });

    it('moves through its items with the arrow keys', () => {
        setup(ContextHost);
        rightClick(byId('area'));
        key(byId('paste'), 'ArrowDown');
        expect(focused()).toBe('share');
        key(byId('share'), 'End');
        expect(focused()).toBe('remove');
    });

    it('closes on a choice', () => {
        const host = setup(ContextHost);
        rightClick(byId('area'));
        click(byId('paste'));

        expect(host.events).toContain('paste');
        expect(host.events).toContain('click');
        expect(panels()).toEqual([]);
    });

    it('opens a submenu from an item and closes the chain on a choice', () => {
        setup(ContextHost);
        rightClick(byId('area'));
        key(byId('share'), 'ArrowRight');
        expect(focused()).toBe('email');
        expect(panels().length).toBe(2);

        click(byId('email'));
        expect(panels()).toEqual([]);
    });

    it('shows the keyboard position when the context-menu key opened it', () => {
        setup(ContextHost);
        rightClick(byId('area'), 0, 0, 0);

        expect(byId('paste').classList).toContain('dub-focus-forced');
    });

    it('renders lazy content with the data of its trigger', () => {
        setup(LazyHost);
        expect(exists('rename')).toBe(false);
        rightClick(byId('area'));

        expect(byId('rename').textContent).toContain('Rename Report');
    });
});

describe('a menu shared with a button', () => {
    it('opens at the pointer, and moves from the button to the pointer', () => {
        setup(SharedHost);
        click(byId('more'));
        expect(byId('more').getAttribute('aria-expanded')).toBe('true');

        rightClick(byId('area'), 40, 50);
        expect(byId('more').getAttribute('aria-expanded')).toBe('false');
        expect(panels().length).toBe(1);
        expect(focused()).toBe('open');
    });
});

describe('closing and opening again', () => {
    it('returns focus to its area when a scroll closes it', () => {
        const host = setup(AreasHost);
        byId('first').focus();
        rightClick(byId('first'), 40, 40);
        expect(focused()).toBe('cut');

        document.dispatchEvent(new Event('scroll'));
        render();

        expect(panels()).toEqual([]);
        expect(focused()).toBe('first');
        expect(host.events).toEqual(['first opened', 'first closed']);
    });

    it('moves to the pointer when it opens again while it leaves', () => {
        mockTransitions();
        const host = setup(AreasHost, true);
        setViewport(1000, 800);
        rightClick(byId('first'), 120, 90);
        endTransitions();
        key(byId('cut'), 'ArrowDown');
        expect(focused()).toBe('copy');

        key(byId('copy'), 'Escape');
        expect(panels().length).toBe(1);
        rightClick(byId('first'), 300, 200);

        expect(pane().style.left).toBe('300px');
        expect(pane().style.top).toBe('200px');
        expect(focused()).toBe('cut');

        endTransitions();
        // It never closed, so it is announced once.
        expect(host.events).toEqual(['first opened']);
    });

    it('opens the menu of another area on the right click that closes this one', () => {
        const host = setup(AreasHost);
        rightClick(byId('first'), 40, 40);

        rightClick(byId('second'), 400, 40);

        expect(panels().length).toBe(1);
        expect(focused()).toBe('paste');
        expect(host.events).toEqual(['first opened', 'first closed', 'second opened']);
    });

    it('opens once from the context-menu key held down', () => {
        setup(AreasHost);
        setViewport(1000, 800);
        rightClick(byId('first'), 40, 40, 0);
        key(byId('cut'), 'ArrowDown');

        // Each repeat of the key reports the menu again, at the same place.
        rightClick(byId('first'), 40, 40, 0);

        expect(panels().length).toBe(1);
        expect(pane().style.left).toBe('40px');
    });
});

describe('ContextMenuModule', () => {
    it('provides the context menu, its trigger and the menu parts', () => {
        setup(LazyHost);
        rightClick(byId('area'));

        expect(byId('rename').getAttribute('role')).toBe('menuitem');
    });
});
