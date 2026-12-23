import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FocusTrap, FocusTrapFactory } from './focus-trap';

let container: HTMLElement;

/** Builds the trapped element from markup, and creates a trap on it. */
function trapped(html: string): { trap: FocusTrap; root: HTMLElement } {
    container.innerHTML = html;
    const root = container.firstElementChild as HTMLElement;
    return { trap: TestBed.inject(FocusTrapFactory).create(root), root };
}

/** Gets an element inside the container by its ID. */
function byId(id: string): HTMLElement {
    const element = container.querySelector<HTMLElement>(`#${id}`);
    if (!element) throw Error(`Nothing has the ID ${id}`);
    return element;
}

/** Presses Tab on the focused element, as the browser would dispatch it. */
function tab(shiftKey = false): KeyboardEvent {
    const event = new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey,
        bubbles: true,
        cancelable: true
    });
    (document.activeElement ?? document.body).dispatchEvent(event);
    return event;
}

/** Runs Angular's rendering, and the callbacks waiting for it. */
function render(): void {
    TestBed.inject(ApplicationRef).tick();
}

const THREE_BUTTONS =
    '<div tabindex="-1"><button id="a"></button><button id="b"></button><button id="c"></button></div>';

describe('FocusTrap', () => {
    beforeEach(() => {
        container = document.body.appendChild(document.createElement('div'));
    });

    afterEach(() => {
        document.body.replaceChildren();
    });

    describe('Tab', () => {
        it('wraps from the last element to the first', () => {
            trapped(THREE_BUTTONS);
            byId('c').focus();

            const event = tab();

            expect(event.defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(byId('a'));
        });

        it('wraps from the first element to the last with Shift', () => {
            trapped(THREE_BUTTONS);
            byId('a').focus();

            const event = tab(true);

            expect(event.defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(byId('c'));
        });

        // A dialog often focuses itself first, and Shift+Tab must not leave it.
        it('goes to the last element with Shift when the trap itself has focus', () => {
            const { root } = trapped(THREE_BUTTONS);
            root.focus();

            tab(true);

            expect(document.activeElement).toBe(byId('c'));
        });

        it('leaves Tab to the browser between the ends', () => {
            trapped(THREE_BUTTONS);
            byId('b').focus();

            expect(tab().defaultPrevented).toBe(false);
            expect(tab(true).defaultPrevented).toBe(false);
            expect(document.activeElement).toBe(byId('b'));
        });

        it('wraps at the last element Tab can reach, past ones it cannot', () => {
            trapped(
                '<div><button id="a"></button><button id="b"></button>' +
                    '<button disabled></button><span tabindex="-1"></span></div>'
            );
            byId('b').focus();

            tab();

            expect(document.activeElement).toBe(byId('a'));
        });

        it('keeps focus in place when nothing inside can take it', () => {
            const { root } = trapped('<div tabindex="-1"><p>Text only</p></div>');
            root.focus();

            const event = tab();

            expect(event.defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(root);
        });

        it('leaves a Tab that something else has handled', () => {
            const { root } = trapped(THREE_BUTTONS);
            root.addEventListener('keydown', event => event.preventDefault(), { capture: true });
            byId('c').focus();

            tab();

            expect(document.activeElement).toBe(byId('c'));
        });

        it('leaves other keys alone', () => {
            trapped(THREE_BUTTONS);
            byId('c').focus();
            const event = new KeyboardEvent('keydown', {
                key: 'ArrowDown',
                bubbles: true,
                cancelable: true
            });

            byId('c').dispatchEvent(event);

            expect(event.defaultPrevented).toBe(false);
        });

        // The trap reads what Tab reaches on every press, so content added later counts.
        it('wraps to an element added after the trap was created', () => {
            const { root } = trapped(THREE_BUTTONS);
            const added = root.appendChild(document.createElement('button'));
            added.focus();

            tab();

            expect(document.activeElement).toBe(byId('a'));
        });
    });

    describe('destroy', () => {
        it('stops wrapping', () => {
            const { trap } = trapped(THREE_BUTTONS);
            trap.destroy();
            byId('c').focus();

            expect(tab().defaultPrevented).toBe(false);
            expect(document.activeElement).toBe(byId('c'));
        });

        it('can be called twice', () => {
            const { trap } = trapped(THREE_BUTTONS);
            trap.destroy();

            expect(() => trap.destroy()).not.toThrow();
        });
    });

    describe('focusInitialElementWhenReady', () => {
        it('focuses the first element Tab can reach, once Angular has rendered', async () => {
            const { trap } = trapped(THREE_BUTTONS);

            const focused = trap.focusInitialElementWhenReady();
            expect(document.activeElement).not.toBe(byId('a'));

            render();

            await expect(focused).resolves.toBe(true);
            expect(document.activeElement).toBe(byId('a'));
        });

        // Content behind an `@if` that turned on in the same tick is only there after rendering.
        it('finds content added before Angular rendered', async () => {
            const { trap, root } = trapped('<div tabindex="-1"></div>');

            const focused = trap.focusInitialElementWhenReady();
            const late = root.appendChild(document.createElement('button'));
            render();

            await expect(focused).resolves.toBe(true);
            expect(document.activeElement).toBe(late);
        });

        it('passes the focus options on', async () => {
            const { trap } = trapped(THREE_BUTTONS);
            const focus = vi.spyOn(byId('a'), 'focus');

            const focused = trap.focusInitialElementWhenReady({ preventScroll: true });
            render();
            await focused;

            expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        });

        it('resolves false when nothing inside can take focus', async () => {
            const { trap } = trapped('<div><p>Text only</p></div>');

            const focused = trap.focusInitialElementWhenReady();
            render();

            await expect(focused).resolves.toBe(false);
        });

        it('resolves false when the trap is destroyed before rendering', async () => {
            const { trap } = trapped(THREE_BUTTONS);

            const focused = trap.focusInitialElementWhenReady();
            trap.destroy();
            render();

            await expect(focused).resolves.toBe(false);
            expect(document.activeElement).not.toBe(byId('a'));
        });
    });
});
