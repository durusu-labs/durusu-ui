import { ApplicationRef } from '@angular/core';
import { PLATFORM_FLAGS } from '@durusu/base/platform';
import { Listeners } from '@durusu/base/utils';
import { createTestApp, destroyApps } from '../testing/harness';
import {
    DispatchTarget,
    OverlayKeyboardDispatcher,
    OverlayOutsidePointerDispatcher
} from './dispatchers';
import { MODELESS_ATTRIBUTE } from './top-layer';

interface FakeOverlay {
    ref: DispatchTarget;
    panel: HTMLElement;
    keys: KeyboardEvent[];
    outside: MouseEvent[];
    attached: boolean;
}

function fakeOverlay(options: { listen?: boolean } = {}): FakeOverlay {
    const panel = document.createElement('div');
    document.body.append(panel);

    const keydownEvents = new Listeners<KeyboardEvent>();
    const outsidePointerEvents = new Listeners<MouseEvent>();
    const fake: FakeOverlay = {
        ref: {
            keydownEvents,
            outsidePointerEvents,
            element: panel,
            hasAttached: () => fake.attached
        },
        panel,
        keys: [],
        outside: [],
        attached: true
    };

    if (options.listen !== false) {
        keydownEvents.listen(event => fake.keys.push(event));
        outsidePointerEvents.listen(event => fake.outside.push(event));
    }

    return fake;
}

function key(
    target: EventTarget = document.body,
    init: KeyboardEventInit = { key: 'Escape' }
): void {
    target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, ...init }));
}

// Not every DOM environment defines `PointerEvent`.
// The dispatcher listens by event type,
// so a `MouseEvent` of the same type takes the same path.
const PointerEventClass: typeof MouseEvent =
    typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;

function pointer(type: string, target: EventTarget, button = 0): void {
    const EventClass = type === 'pointerdown' ? PointerEventClass : MouseEvent;
    target.dispatchEvent(new EventClass(type, { bubbles: true, composed: true, button }));
}

/** A full press-and-release at one spot. */
function click(target: EventTarget): void {
    pointer('pointerdown', target);
    pointer('click', target);
}

/** Dispatches a right-click, which is a press, the context menu event, then its auxclick. */
function rightClick(target: EventTarget): void {
    pointer('pointerdown', target, 2);
    pointer('contextmenu', target, 2);
    pointer('auxclick', target, 2);
}

describe('OverlayKeyboardDispatcher', () => {
    let dispatcher: OverlayKeyboardDispatcher;

    beforeEach(async () => {
        dispatcher = (await createTestApp()).injector.get(OverlayKeyboardDispatcher);
    });

    afterEach(destroyApps);

    it('routes a keydown to the registered overlay', () => {
        const overlay = fakeOverlay();
        dispatcher.add(overlay.ref);

        key();

        expect(overlay.keys.length).toBe(1);
    });

    it('delivers only to the topmost listening overlay', () => {
        const lower = fakeOverlay();
        const upper = fakeOverlay();
        dispatcher.add(lower.ref);
        dispatcher.add(upper.ref);

        key();

        expect(upper.keys.length).toBe(1);
        expect(lower.keys.length).toBe(0);
    });

    it('lets a silent overlay pass keys to the one beneath', () => {
        const lower = fakeOverlay();
        const silent = fakeOverlay({ listen: false });
        dispatcher.add(lower.ref);
        dispatcher.add(silent.ref);

        key();

        expect(lower.keys.length).toBe(1);
    });

    it('gives a panel with its own scope only the keys pressed inside it', () => {
        const lower = fakeOverlay();
        const upper = fakeOverlay();
        for (const { ref } of [lower, upper]) {
            dispatcher.add(Object.assign(ref, { keydownScope: 'panel' }));
        }

        key(lower.panel);
        expect([lower.keys.length, upper.keys.length]).toEqual([1, 0]);
        key(upper.panel);
        expect([lower.keys.length, upper.keys.length]).toEqual([1, 1]);
        key();
        expect([lower.keys.length, upper.keys.length]).toEqual([1, 1]);
    });

    it('moves a re-added overlay to the top', () => {
        const first = fakeOverlay();
        const second = fakeOverlay();
        dispatcher.add(first.ref);
        dispatcher.add(second.ref);
        dispatcher.add(first.ref);

        key();

        expect(first.keys.length).toBe(1);
        expect(second.keys.length).toBe(0);
    });

    it('stops listening once the last overlay is removed', () => {
        const overlay = fakeOverlay();
        dispatcher.add(overlay.ref);
        dispatcher.remove(overlay.ref);

        key();

        expect(overlay.keys.length).toBe(0);
    });

    // The listener sits on <body> in the bubble phase, so a handler in between
    // can stop the event reaching it — consumers rely on being able to.
    it('never sees a keydown whose propagation was stopped', () => {
        const overlay = fakeOverlay();
        dispatcher.add(overlay.ref);
        const button = document.body.appendChild(document.createElement('button'));
        button.addEventListener('keydown', event => event.stopPropagation());

        button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

        expect(overlay.keys.length).toBe(0);
        button.remove();
    });

    it('releases the global listener when its injector is destroyed', async () => {
        const app = await createTestApp();
        const ownDispatcher = app.injector.get(OverlayKeyboardDispatcher);
        const overlay = fakeOverlay();
        const removed = vi.spyOn(document.body, 'removeEventListener');
        ownDispatcher.add(overlay.ref);

        app.destroy();

        expect(removed.mock.calls.map(call => call[0])).toContain('keydown');
        removed.mockRestore();
    });

    it('ignores removal of an overlay it never had', () => {
        const overlay = fakeOverlay();
        dispatcher.add(overlay.ref);

        expect(() => dispatcher.remove(fakeOverlay().ref)).not.toThrow();

        key();

        expect(overlay.keys.length).toBe(1);
    });
});

describe('OverlayOutsidePointerDispatcher', () => {
    let app: ApplicationRef;
    let dispatcher: OverlayOutsidePointerDispatcher;

    async function boot(isIos?: boolean): Promise<void> {
        app = await createTestApp(
            isIos === undefined ? [] : [{ provide: PLATFORM_FLAGS, useValue: { isIos } }]
        );
        dispatcher = app.injector.get(OverlayOutsidePointerDispatcher);
    }

    afterEach(destroyApps);

    describe('containment', () => {
        beforeEach(() => boot());

        it('takes a press on a layer above every panel for none outside', () => {
            const overlay = fakeOverlay();
            dispatcher.add(overlay.ref);
            const layer = document.body.appendChild(document.createElement('div'));
            layer.setAttribute(MODELESS_ATTRIBUTE, '');
            const inside = layer.appendChild(document.createElement('button'));

            click(inside);
            expect(overlay.outside.length).toBe(0);

            layer.removeAttribute(MODELESS_ATTRIBUTE);
            click(inside);
            expect(overlay.outside.length).toBe(1);
        });

        it('reports a click outside the panel', () => {
            const overlay = fakeOverlay();
            dispatcher.add(overlay.ref);

            click(document.body);

            expect(overlay.outside.length).toBe(1);
        });

        it('ignores a click inside the panel', () => {
            const overlay = fakeOverlay();
            const inner = document.createElement('button');
            overlay.panel.append(inner);
            dispatcher.add(overlay.ref);

            click(inner);

            expect(overlay.outside.length).toBe(0);
        });

        it('ignores a click inside a shadow root within the panel', () => {
            const overlay = fakeOverlay();
            const host = document.createElement('div');
            const inner = document.createElement('span');
            host.attachShadow({ mode: 'open' }).append(inner);
            overlay.panel.append(host);
            dispatcher.add(overlay.ref);

            click(inner);

            expect(overlay.outside.length).toBe(0);
        });

        it('skips a detached overlay', () => {
            const overlay = fakeOverlay();
            overlay.attached = false;
            dispatcher.add(overlay.ref);

            click(document.body);

            expect(overlay.outside.length).toBe(0);
        });
    });

    describe('stacking', () => {
        beforeEach(() => boot());

        it('reports an outside click to every overlay, topmost first', () => {
            const order: string[] = [];
            const lower = fakeOverlay();
            const upper = fakeOverlay();
            lower.ref.outsidePointerEvents.listen(() => order.push('lower'));
            upper.ref.outsidePointerEvents.listen(() => order.push('upper'));
            dispatcher.add(lower.ref);
            dispatcher.add(upper.ref);

            click(document.body);

            expect(order).toEqual(['upper', 'lower']);
        });

        it('keeps overlays beneath open when the click lands in an upper one', () => {
            const lower = fakeOverlay();
            const upper = fakeOverlay();
            dispatcher.add(lower.ref);
            dispatcher.add(upper.ref);

            click(upper.panel);

            expect(upper.outside.length).toBe(0);
            expect(lower.outside.length).toBe(0);
        });

        it('closes an upper overlay when the click lands in a lower one', () => {
            const lower = fakeOverlay();
            const upper = fakeOverlay();
            dispatcher.add(lower.ref);
            dispatcher.add(upper.ref);

            click(lower.panel);

            expect(upper.outside.length).toBe(1);
            expect(lower.outside.length).toBe(0);
        });

        // Current behaviour, not a requirement: a non-listening overlay is skipped
        // before containment is tested, so a click inside it does not shield
        // the overlays beneath.
        it('does not shield lower overlays behind a non-listening one', () => {
            const lower = fakeOverlay();
            const silent = fakeOverlay({ listen: false });
            dispatcher.add(lower.ref);
            dispatcher.add(silent.ref);

            click(silent.panel);

            expect(lower.outside.length).toBe(1);
        });

        it('survives a listener removing another overlay mid-dispatch', () => {
            const lower = fakeOverlay();
            const upper = fakeOverlay();
            upper.ref.outsidePointerEvents.listen(() => dispatcher.remove(lower.ref));
            dispatcher.add(lower.ref);
            dispatcher.add(upper.ref);

            expect(() => click(document.body)).not.toThrow();
            expect(upper.outside.length).toBe(1);
        });
    });

    describe('gesture origin', () => {
        beforeEach(() => boot());

        // A drag started inside and released outside is not an outside click.
        it('ignores a press inside released outside', () => {
            const overlay = fakeOverlay();
            dispatcher.add(overlay.ref);

            pointer('pointerdown', overlay.panel);
            pointer('click', document.body);

            expect(overlay.outside.length).toBe(0);
        });

        it('ignores a press outside released inside', () => {
            const overlay = fakeOverlay();
            dispatcher.add(overlay.ref);

            pointer('pointerdown', document.body);
            pointer('click', overlay.panel);

            expect(overlay.outside.length).toBe(0);
        });

        it('judges a programmatic click by its target', () => {
            const overlay = fakeOverlay();
            dispatcher.add(overlay.ref);

            pointer('click', document.body);

            expect(overlay.outside.length).toBe(1);
        });

        it('does not carry a press origin into a later gesture', () => {
            const overlay = fakeOverlay();
            dispatcher.add(overlay.ref);

            pointer('pointerdown', overlay.panel);
            pointer('click', overlay.panel);
            pointer('click', document.body);

            expect(overlay.outside.length).toBe(1);
        });
    });

    describe('secondary clicks', () => {
        beforeEach(() => boot());

        it('reports a contextmenu outside the panel', () => {
            const overlay = fakeOverlay();
            dispatcher.add(overlay.ref);

            pointer('contextmenu', document.body, 2);

            expect(overlay.outside.length).toBe(1);
        });

        // Its contextmenu reports it; the auxclick that follows is the same
        // gesture.
        it('reports a right-click once', () => {
            const overlay = fakeOverlay();
            dispatcher.add(overlay.ref);

            rightClick(document.body);

            expect(overlay.outside.length).toBe(1);
        });

        // A context menu opens during its own contextmenu event, so the
        // dispatcher starts listening after it. The release that follows lands
        // on the new menu and its auxclick on <body>: the gesture that opened
        // the menu must not close it.
        it('ignores the rest of the right-click that opened an overlay', () => {
            const overlay = fakeOverlay();
            pointer('pointerdown', document.body, 2);
            pointer('contextmenu', document.body, 2);
            dispatcher.add(overlay.ref);
            pointer('auxclick', document.body, 2);

            expect(overlay.outside.length).toBe(0);
        });

        it('reports a middle click', () => {
            const overlay = fakeOverlay();
            dispatcher.add(overlay.ref);

            pointer('pointerdown', document.body, 1);
            pointer('auxclick', document.body, 1);

            expect(overlay.outside.length).toBe(1);
        });

        it('reports a middle click after a keyboard context menu', () => {
            const overlay = fakeOverlay();
            dispatcher.add(overlay.ref);

            pointer('contextmenu', document.body);
            pointer('auxclick', document.body, 1);

            expect(overlay.outside.length).toBe(2);
        });
    });

    describe('listener lifecycle', () => {
        beforeEach(() => boot());

        it('stops listening once the last overlay is removed', () => {
            const overlay = fakeOverlay();
            dispatcher.add(overlay.ref);
            dispatcher.remove(overlay.ref);

            click(document.body);

            expect(overlay.outside.length).toBe(0);
        });

        // Current behaviour, not a requirement: the listeners sit on <body>, so a click
        // on <html> below a short body is never seen.
        it('does not see clicks on the root element outside the body', () => {
            const overlay = fakeOverlay();
            dispatcher.add(overlay.ref);

            click(document.documentElement);

            expect(overlay.outside.length).toBe(0);
        });
    });

    describe('touch cursor', () => {
        const TAP_HIGHLIGHT = '-webkit-tap-highlight-color';

        afterEach(() => {
            document.body.style.cursor = '';
            document.body.style.removeProperty(TAP_HIGHLIGHT);
        });

        it('forces a pointer cursor on iOS, where a plain page fires no click', async () => {
            await boot(true);
            document.body.style.cursor = 'text';
            const overlay = fakeOverlay();

            dispatcher.add(overlay.ref);
            expect(document.body.style.cursor).toBe('pointer');

            dispatcher.remove(overlay.ref);
            expect(document.body.style.cursor).toBe('text');
        });

        it('turns the tap highlight off with the cursor, so a tap does not flash the page', async () => {
            await boot(true);
            // jsdom drops the property, so the writes are read from the call.
            const setProperty = vi.spyOn(document.body.style, 'setProperty');
            const overlay = fakeOverlay();

            dispatcher.add(overlay.ref);
            expect(setProperty).toHaveBeenLastCalledWith(TAP_HIGHLIGHT, 'transparent');

            dispatcher.remove(overlay.ref);
            expect(setProperty).toHaveBeenLastCalledWith(TAP_HIGHLIGHT, '');
            setProperty.mockRestore();
        });

        it('leaves the cursor alone elsewhere', async () => {
            await boot(false);
            document.body.style.cursor = 'text';

            dispatcher.add(fakeOverlay().ref);

            expect(document.body.style.cursor).toBe('text');
        });

        it('leaves the cursor alone on a touch device that is not iOS', async () => {
            app = await createTestApp([
                { provide: PLATFORM_FLAGS, useValue: { isIos: false, hasHover: false } }
            ]);
            dispatcher = app.injector.get(OverlayOutsidePointerDispatcher);

            dispatcher.add(fakeOverlay().ref);

            expect(document.body.style.cursor).toBe('');
        });
    });
});
