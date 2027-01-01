// @vitest-environment jsdom
//
// Animations are off, so each open and close completes at the next render.

import { Component, Provider, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { MotionService } from '@durusu/base/motion';
import { Menubar } from './menubar';
import { MenubarModule } from './menubar-module';

@Component({
    selector: 'durusu-menubar-host',
    template: `
        <form (submit)="submitted = true">
            <durusu-menubar aria-label="Document">
                <button id="file" menubarItem [menuTriggerFor]="file">File</button>
                <button id="edit" menubarItem [menuTriggerFor]="edit">Edit</button>
                <button id="view" menubarItem [disabled]="viewDisabled()" [menuTriggerFor]="view">
                    View
                </button>
                <a id="help" menubarItem href="#help" (click)="$event.preventDefault()">Help</a>

                <durusu-menu #file aria-label="File">
                    <button id="new" menuItem (click)="chosen.push('new')">New</button>
                    <button id="recent" menuItem [menuTriggerFor]="recent">Open recent</button>
                    <durusu-menu #recent aria-label="Open recent">
                        <button id="report" menuItem>Report</button>
                    </durusu-menu>
                </durusu-menu>
                <durusu-menu #edit aria-label="Edit">
                    <button id="undo" menuItem>Undo</button>
                </durusu-menu>
                <durusu-menu #view aria-label="View">
                    <button id="zoom" menuItem>Zoom</button>
                </durusu-menu>
            </durusu-menubar>
        </form>
    `,
    imports: [MenubarModule]
})
class MenubarHost {
    readonly bar = viewChild.required(Menubar);
    readonly viewDisabled = signal(true);
    readonly chosen: string[] = [];
    submitted = false;
}

/** Animations off, so that an open completes at the next render and a close at once. */
const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { animate: () => false, state: () => 'disabled', disabled: () => true }
};

let fixture: ComponentFixture<unknown>;

function setup<T>(component: new () => T): T {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [component], providers: [ANIMATIONS_OFF] });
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
});

function hover(element: HTMLElement): void {
    element.dispatchEvent(new MouseEvent('mouseenter'));
    render();
}

const tabStops = () =>
    Array.from(document.querySelectorAll<HTMLElement>('.duc-menubar__item'))
        .filter(item => item.tabIndex === 0)
        .map(item => item.id);

const expanded = (id: string) => byId(id).getAttribute('aria-expanded');

describe('accessibility', () => {
    it('is a horizontal menubar of menu items', () => {
        setup(MenubarHost);
        const bar = document.querySelector('durusu-menubar');

        expect(bar?.getAttribute('role')).toBe('menubar');
        expect(bar?.getAttribute('aria-orientation')).toBe('horizontal');
        expect(bar?.getAttribute('aria-label')).toBe('Document');
        expect(byId('file').getAttribute('role')).toBe('menuitem');
        expect(byId('file').getAttribute('aria-haspopup')).toBe('menu');
        expect(expanded('file')).toBe('false');
        expect(byId('help').getAttribute('role')).toBe('menuitem');
        expect(byId('help').hasAttribute('aria-haspopup')).toBe(false);
    });

    it('is one tab stop: its first item, and then the item last focused', () => {
        setup(MenubarHost);
        expect(tabStops()).toEqual(['file']);

        byId('edit').focus();
        render();
        expect(tabStops()).toEqual(['edit']);
    });

    it('disables an item natively, and a button never submits', () => {
        const host = setup(MenubarHost);
        expect(byId('view').hasAttribute('disabled')).toBe(true);
        expect(byId('view').getAttribute('aria-disabled')).toBe('true');
        expect(byId('file').getAttribute('type')).toBe('button');

        click(byId('file'));
        expect(host.submitted).toBe(false);
    });

    it('moves the tab stop off an item that becomes disabled', () => {
        const host = setup(MenubarHost);
        host.viewDisabled.set(false);
        render();
        byId('view').focus();
        render();
        expect(tabStops()).toEqual(['view']);

        host.viewDisabled.set(true);
        render();
        expect(tabStops()).toEqual(['file']);
    });
});

describe('keyboard on the bar', () => {
    it('moves with the arrows, past a disabled item, and wraps', () => {
        setup(MenubarHost);
        byId('file').focus();
        key(byId('file'), 'ArrowRight');
        expect(focused()).toBe('edit');
        key(byId('edit'), 'ArrowRight');
        expect(focused()).toBe('help');
        key(byId('help'), 'ArrowRight');
        expect(focused()).toBe('file');
        key(byId('file'), 'ArrowLeft');
        expect(focused()).toBe('help');
        expect(panels()).toEqual([]);
    });

    it('mirrors the arrows under RTL', () => {
        document.documentElement.setAttribute('dir', 'rtl');
        setup(MenubarHost);
        byId('file').focus();
        key(byId('file'), 'ArrowLeft');

        expect(focused()).toBe('edit');
    });

    it('goes to the ends with Home and End, and to a label by typing', () => {
        setup(MenubarHost);
        byId('edit').focus();
        key(byId('edit'), 'End');
        expect(focused()).toBe('help');
        key(byId('help'), 'Home');
        expect(focused()).toBe('file');
        key(byId('file'), 'e');
        expect(focused()).toBe('edit');
    });

    it('opens the menu on its first item with the down arrow, and its last with the up arrow', () => {
        setup(MenubarHost);
        byId('file').focus();
        key(byId('file'), 'ArrowDown');
        expect(expanded('file')).toBe('true');
        expect(focused()).toBe('new');

        key(byId('new'), 'Escape');
        expect(focused()).toBe('file');
        expect(panels()).toEqual([]);

        key(byId('file'), 'ArrowUp');
        expect(focused()).toBe('recent');
    });
});

describe('keyboard in a menu', () => {
    it('moves to the next menu with the forward arrow, and the previous with the back arrow', () => {
        setup(MenubarHost);
        byId('file').focus();
        key(byId('file'), 'ArrowDown');
        key(byId('new'), 'ArrowRight');

        expect(expanded('file')).toBe('false');
        expect(expanded('edit')).toBe('true');
        expect(focused()).toBe('undo');
        expect(panels().length).toBe(1);

        key(byId('undo'), 'ArrowLeft');
        expect(expanded('file')).toBe('true');
        expect(focused()).toBe('new');
    });

    it('wraps to a plain item, which opens nothing', () => {
        setup(MenubarHost);
        byId('edit').focus();
        key(byId('edit'), 'ArrowDown');
        key(byId('undo'), 'ArrowRight');

        expect(focused()).toBe('help');
        expect(panels()).toEqual([]);
        expect(tabStops()).toEqual(['help']);
    });

    it('enters a submenu with the forward arrow rather than leaving the menu', () => {
        setup(MenubarHost);
        click(byId('file'));
        byId('recent').focus();
        key(byId('recent'), 'ArrowRight');

        expect(focused()).toBe('report');
        expect(expanded('file')).toBe('true');
    });

    it('leaves a submenu for the next menu with the forward arrow, and closes it with the back arrow', () => {
        setup(MenubarHost);
        click(byId('file'));
        byId('recent').focus();
        key(byId('recent'), 'ArrowRight');
        key(byId('report'), 'ArrowLeft');
        expect(focused()).toBe('recent');
        expect(expanded('file')).toBe('true');

        key(byId('recent'), 'ArrowRight');
        key(byId('report'), 'ArrowRight');
        expect(expanded('edit')).toBe('true');
        expect(focused()).toBe('undo');
        expect(panels().length).toBe(1);
    });

    it('leaves a sideways arrow held with a modifier alone', () => {
        setup(MenubarHost);
        click(byId('file'));
        const event = key(byId('new'), 'ArrowRight', { altKey: true });

        expect(event.defaultPrevented).toBe(false);
        expect(expanded('file')).toBe('true');
    });

    it('closes on a choice and returns focus to the item', () => {
        const host = setup(MenubarHost);
        byId('file').focus();
        key(byId('file'), 'ArrowDown');
        click(byId('new'));

        expect(host.chosen).toEqual(['new']);
        expect(panels()).toEqual([]);
        expect(focused()).toBe('file');
    });
});

describe('pointer', () => {
    it('toggles a menu on click', () => {
        setup(MenubarHost);
        click(byId('file'));
        expect(expanded('file')).toBe('true');
        click(byId('file'));
        expect(expanded('file')).toBe('false');
    });

    it('opens nothing on hover, with or without a menu open', () => {
        setup(MenubarHost);
        hover(byId('edit'));
        expect(panels()).toEqual([]);

        click(byId('file'));
        hover(byId('edit'));
        expect(expanded('file')).toBe('true');
        expect(expanded('edit')).toBe('false');
        expect(panels().length).toBe(1);
    });

    it('moves an open menu to another item on a click there', () => {
        setup(MenubarHost);
        click(byId('file'));
        byId('edit').dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
        byId('edit').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        click(byId('edit'));

        expect(expanded('file')).toBe('false');
        expect(expanded('edit')).toBe('true');
        expect(panels().length).toBe(1);
    });

    it('moves an open menu along with the arrows while focus is on the bar', () => {
        setup(MenubarHost);
        click(byId('file'));
        byId('file').focus();
        key(byId('file'), 'ArrowRight');

        expect(expanded('file')).toBe('false');
        expect(expanded('edit')).toBe('true');
        expect(focused()).toBe('edit');
    });
});

describe('close()', () => {
    it('closes the open menu', () => {
        const host = setup(MenubarHost);
        click(byId('file'));
        host.bar().close();
        render();

        expect(panels()).toEqual([]);
    });
});
