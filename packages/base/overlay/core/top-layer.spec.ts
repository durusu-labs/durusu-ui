import { ApplicationRef, PLATFORM_ID } from '@angular/core';
import { createTestApp, destroyApps } from '../testing/harness';
import { BACKDROP_CLASS } from './backdrop-ref';
import { MODELESS_ATTRIBUTE, PANEL_CLASS, TopLayer } from './top-layer';
import { emulateInert } from '@durusu/base/testing';

describe('TopLayer', () => {
    let app: ApplicationRef;
    let layer: TopLayer;
    let undoInert: () => void;

    beforeAll(() => (undoInert = emulateInert()));
    afterAll(() => undoInert());

    beforeEach(async () => {
        app = await createTestApp();
        layer = app.injector.get(TopLayer);
    });

    afterEach(destroyApps);

    function panel(): HTMLElement {
        const element = layer.createPanel(`p${String(Math.random()).slice(2)}`);
        layer.mount(element);
        return element;
    }

    function page(tag = 'main'): HTMLElement {
        return document.body.appendChild(document.createElement(tag));
    }

    describe('modality', () => {
        it('puts the page out of reach under a modal panel, and gives it back', () => {
            const content = page();
            const modal = panel();

            layer.acquire(modal);
            expect(content.inert).toBe(true);
            expect(modal.inert).toBe(false);

            layer.release(modal);
            expect(content.inert).toBe(false);
        });

        it('keeps live regions, scripts and modeless layers usable', () => {
            const live = page('div');
            live.setAttribute('aria-live', 'polite');
            const toasts = page('div');
            toasts.setAttribute(MODELESS_ATTRIBUTE, '');
            const script = page('script');
            const modal = panel();

            layer.acquire(modal);

            expect(live.inert).toBe(false);
            expect(toasts.inert).toBe(false);
            expect(script.inert).toBe(false);
        });

        it('takes panels opened before it out of reach, and leaves those opened from it', () => {
            const menu = panel();
            const modal = panel();
            const select = panel();

            layer.acquire(modal);

            expect(menu.inert).toBe(true);
            expect(select.inert).toBe(false);
        });

        it('leaves only the top modal usable, the one beneath coming back after', () => {
            const content = page();
            const first = panel();
            const second = panel();

            layer.acquire(first);
            layer.acquire(second);
            expect(first.inert).toBe(true);
            expect(second.inert).toBe(false);

            layer.release(second);
            expect(first.inert).toBe(false);
            expect(content.inert).toBe(true);
        });

        it('skips backdrops: they only take clicks', () => {
            const backdrop = page('div');
            backdrop.classList.add(BACKDROP_CLASS);
            const modal = panel();

            layer.acquire(modal);

            expect(backdrop.inert).toBe(false);
        });

        it('leaves what was inert before it alone', () => {
            const content = page();
            content.inert = true;
            const modal = panel();

            layer.acquire(modal);
            layer.release(modal);

            expect(content.inert).toBe(true);
        });

        it('drops focus from what it puts out of reach', () => {
            const button = page('button');
            button.focus();
            const modal = panel();

            layer.acquire(modal);

            expect(document.activeElement).not.toBe(button);
        });

        it('gives everything back when the app goes', () => {
            const content = page();
            layer.acquire(panel());

            app.destroy();

            expect(content.inert).toBe(false);
        });
    });

    describe('mounting', () => {
        it('mounts last in the body, and again last when mounted again', () => {
            const first = panel();
            panel();

            layer.mount(first);

            expect(document.body.lastElementChild).toBe(first);
        });

        it('takes every mounted element out when the app goes', () => {
            const element = panel();

            app.destroy();

            expect(element.isConnected).toBe(false);
        });

        it('removes panels a server render left behind, once', () => {
            const stale = page('div');
            stale.classList.add(PANEL_CLASS);
            stale.setAttribute('data-dub-server', '');

            panel();

            expect(stale.isConnected).toBe(false);
        });
    });

    describe('layers kept on top', () => {
        it('shows a kept layer again above each panel shown after it', () => {
            const prototype = HTMLElement.prototype as unknown as {
                showPopover?: () => void;
                hidePopover?: () => void;
            };
            const shown: HTMLElement[] = [];
            prototype.showPopover = function (this: HTMLElement) {
                shown.push(this);
            };
            prototype.hidePopover = () => undefined;
            try {
                const toasts = page('section');
                const release = layer.keepOnTop(toasts);
                const dialog = panel();

                layer.show(dialog);

                expect(toasts.getAttribute('popover')).toBe('manual');
                expect(shown.slice(-1)[0]).toBe(toasts);
                expect(shown.slice(-2)[0]).toBe(dialog);

                release();
                shown.length = 0;
                layer.show(dialog);
                expect(shown).toEqual([dialog]);
                expect(toasts.hasAttribute('popover')).toBe(false);
            } finally {
                delete prototype.showPopover;
                delete prototype.hidePopover;
            }
        });
    });

    describe('on the server', () => {
        it('marks its panels, and leaves the page reachable', async () => {
            destroyApps();
            app = await createTestApp([{ provide: PLATFORM_ID, useValue: 'server' }]);
            layer = app.injector.get(TopLayer);
            const content = page();
            const element = panel();

            layer.acquire(element);

            expect(element.hasAttribute('data-dub-server')).toBe(true);
            expect(content.inert).toBe(false);
            expect(layer.supported).toBe(false);
        });
    });
});
