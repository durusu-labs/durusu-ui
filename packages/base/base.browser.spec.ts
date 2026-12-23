// Runs in a real Chromium, through vitest.browser.config.ts, for what a simulated DOM cannot show:
// layout, the top layer, inert, CSS anchor positioning, :dir() and real scrolling.

import {
    ApplicationRef,
    ChangeDetectionStrategy,
    Component,
    createComponent,
    signal,
    Type
} from '@angular/core';
import { FocusTrapFactory, InteractivityChecker, LiveAnnouncer } from '@durusu/base/a11y';
import { getDirection } from '@durusu/base/bidi';
import {
    ConnectedPanel,
    anchoredPanel,
    modalPanel,
    PANEL_CLASS,
    TopLayer
} from '@durusu/base/overlay';
import {
    FixedSizeVirtualScroll,
    scrollableAncestor,
    VirtualFor,
    VirtualScrollViewport
} from '@durusu/base/scrolling';
import { nextFrame } from '@durusu/base/testing';
import { createTestApp, destroyApps } from './overlay/testing/harness';

@Component({
    selector: 'durusu-browser-menu',
    template: '<div class="menu" style="inline-size: 120px; block-size: 80px">Menu</div>'
})
class BrowserMenu {}

@Component({
    selector: 'durusu-browser-list',
    imports: [VirtualScrollViewport, FixedSizeVirtualScroll, VirtualFor],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-virtual-scroll-viewport
            itemSize="20"
            style="display: block; block-size: 200px; inline-size: 200px"
        >
            <div *durusuVirtualFor="let row of rows()" class="row" style="block-size: 20px">
                {{ row }}
            </div>
        </durusu-virtual-scroll-viewport>
    `
})
class BrowserList {
    readonly rows = signal(Array.from({ length: 10_000 }, (_, index) => `Row ${index}`));
}

const frames = async (count = 3) => {
    for (let index = 0; index < count; index++) await nextFrame();
};

/**
 * Whether this runs in a real browser, rather than in a simulated DOM 
 * that a default test setup would pick this file up in.
 */
const realBrowser =
    typeof navigator !== 'undefined' && !/jsdom|happydom/i.test(navigator.userAgent);

let app: ApplicationRef;

function mount<T>(component: Type<T>): { instance: T; host: HTMLElement } {
    const host = document.body.appendChild(document.createElement('div'));
    const ref = createComponent(component, {
        environmentInjector: app.injector,
        hostElement: host
    });
    app.attachView(ref.hostView);
    app.tick();
    return { instance: ref.instance, host };
}

function trigger(text = 'Open', dir?: 'rtl' | 'ltr'): HTMLButtonElement {
    const wrapper = document.body.appendChild(document.createElement('div'));
    if (dir) wrapper.dir = dir;
    wrapper.style.cssText =
        'position: absolute; inset-block-start: 100px; inset-inline-start: 100px';
    const button = wrapper.appendChild(document.createElement('button'));
    button.textContent = text;
    button.style.cssText = 'inline-size: 100px; block-size: 30px';
    return button;
}

function menuPanel(origin: HTMLElement, modal = false): ConnectedPanel {
    return new ConnectedPanel({
        injector: app.injector,
        isBrowser: true,
        animationsDisabled: () => true,
        panelSelector: '.menu',
        content: { component: (): Type<unknown> => BrowserMenu },
        buildConfig: () =>
            modal
                ? modalPanel()
                : anchoredPanel(origin, [
                      { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top' }
                  ])
    });
}

describe.skipIf(!realBrowser)('in a real browser', () => {
    beforeEach(async () => {
        app = await createTestApp();
    });

    afterEach(() => destroyApps());

    it('has the features these checks rely on', () => {
        expect(typeof HTMLElement.prototype.showPopover).toBe('function');
        expect('inert' in HTMLElement.prototype).toBe(true);
    });

    describe('top layer', () => {
        it('shows a panel as an open popover, and hides it again on close', async () => {
            const origin = trigger();
            const panel = menuPanel(origin);
            panel.open();
            app.tick();
            await frames();
            const element = document.querySelector<HTMLElement>(`.${PANEL_CLASS}`);
            expect(element?.matches(':popover-open')).toBe(true);
            expect(app.injector.get(TopLayer).supported).toBe(true);
            panel.close();
            app.tick();
            await frames(5);
            expect(document.querySelector(`.${PANEL_CLASS}:popover-open`)).toBeNull();
            panel.dispose();
        });

        it('makes the page inert under a modal panel, so focus and clicks cannot reach it, and gives it back', async () => {
            const outside = trigger('Outside');
            const panel = menuPanel(outside, true);
            panel.open();
            app.tick();
            await frames();
            outside.focus();
            expect(document.activeElement).not.toBe(outside);
            expect(outside.closest('[inert]')).not.toBeNull();
            panel.close();
            app.tick();
            await frames(5);
            panel.dispose();
            expect(document.querySelectorAll('[inert]')).toHaveLength(0);
            outside.focus();
            expect(document.activeElement).toBe(outside);
        });
    });

    describe('churn', () => {
        it('leaves no panel, popover or inert behind after rapid modal toggles with real frames', async () => {
            const outside = trigger('Outside');
            const panel = menuPanel(outside, true);
            for (let cycle = 0; cycle < 40; cycle++) {
                panel.open();
                if (cycle % 3) app.tick();
                if (cycle % 4 === 0) await nextFrame();
                panel.close();
                if (cycle % 5 === 0) await nextFrame();
            }
            app.tick();
            await frames(8);
            panel.dispose();
            await frames(2);
            expect(document.querySelectorAll(`.${PANEL_CLASS}`)).toHaveLength(0);
            expect(document.querySelectorAll(':popover-open')).toHaveLength(0);
            expect(document.querySelectorAll('[inert]')).toHaveLength(0);
        });
    });

    describe('anchored placement', () => {
        for (const dir of ['ltr', 'rtl'] as const) {
            it(`puts the panel under its trigger, at the start edge in ${dir}`, async () => {
                const origin = trigger('Open', dir);
                const panel = menuPanel(origin);
                panel.open();
                app.tick();
                await frames(4);
                const element = document.querySelector<HTMLElement>(`.${PANEL_CLASS}`);
                const surface = element?.querySelector<HTMLElement>('.menu');
                expect(surface).toBeTruthy();
                const anchorBox = origin.getBoundingClientRect();
                const box = (surface as HTMLElement).getBoundingClientRect();
                expect(Math.abs(box.top - anchorBox.bottom)).toBeLessThanOrEqual(1);
                if (dir === 'ltr')
                    expect(Math.abs(box.left - anchorBox.left)).toBeLessThanOrEqual(1);
                else expect(Math.abs(box.right - anchorBox.right)).toBeLessThanOrEqual(1);
                panel.dispose();
            });
        }

        it('follows its trigger when the trigger moves', async () => {
            const origin = trigger();
            const panel = menuPanel(origin);
            panel.open();
            app.tick();
            await frames(4);
            (origin.parentElement as HTMLElement).style.insetBlockStart = '250px';
            window.dispatchEvent(new Event('resize'));
            await frames(4);
            const surface = document.querySelector<HTMLElement>(
                `.${PANEL_CLASS} .menu`
            ) as HTMLElement;
            expect(
                Math.abs(
                    surface.getBoundingClientRect().top - origin.getBoundingClientRect().bottom
                )
            ).toBeLessThanOrEqual(1);
            panel.dispose();
        });
    });

    describe('structural styles', () => {
        it('inserts a loader stylesheet once it is registered, so the live region is hidden yet read', async () => {
            await app.injector.get(LiveAnnouncer).announce('Saved');
            const region = document.querySelector<HTMLElement>('.dub-live-announcer');
            expect(region).not.toBeNull();
            const style = getComputedStyle(region as HTMLElement);
            expect(style.position).toBe('absolute');
            expect(region?.getBoundingClientRect().width).toBeLessThanOrEqual(1);
            expect(style.display).not.toBe('none');
        });
    });

    describe('focus', () => {
        it('leaves out hidden and invisible controls, in document order', () => {
            const root = document.body.appendChild(document.createElement('div'));
            root.innerHTML = `
                <input id="first">
                <button id="gone" style="display: none">x</button>
                <button id="unseen" style="visibility: hidden">x</button>
                <div style="display: none"><a id="inside-gone" href="#">x</a></div>
                <a id="link" href="#">x</a>
                <button id="last">x</button>`;
            const checker = app.injector.get(InteractivityChecker);
            expect(checker.tabbables(root).map(element => element.id)).toEqual([
                'first',
                'link',
                'last'
            ]);
        });

        it('wraps Tab at both ends of a trap, past a hidden control', () => {
            const root = document.body.appendChild(document.createElement('div'));
            root.innerHTML =
                '<button id="a">a</button><button id="b">b</button><button id="c" style="display: none">c</button>';
            const trap = app.injector.get(FocusTrapFactory).create(root);
            const tab = (shiftKey = false) => {
                const event = new KeyboardEvent('keydown', {
                    key: 'Tab',
                    shiftKey,
                    bubbles: true,
                    cancelable: true
                });
                (document.activeElement as HTMLElement).dispatchEvent(event);
                return event.defaultPrevented;
            };
            (root.querySelector('#b') as HTMLElement).focus();
            expect(tab()).toBe(true);
            expect(document.activeElement?.id).toBe('a');
            expect(tab(true)).toBe(true);
            expect(document.activeElement?.id).toBe('b');
            trap.destroy();
        });
    });

    describe('direction', () => {
        it('reads dir="auto" from the text, as the browser does', () => {
            const hebrew = document.body.appendChild(document.createElement('p'));
            hebrew.dir = 'auto';
            hebrew.textContent = 'שלום world';
            const english = document.body.appendChild(document.createElement('p'));
            english.dir = 'auto';
            english.textContent = 'hello עולם';
            expect(getDirection(hebrew)).toBe(hebrew.matches(':dir(rtl)') ? 'rtl' : 'ltr');
            expect(getDirection(hebrew)).toBe('rtl');
            expect(getDirection(english)).toBe('ltr');
        });

        it('inherits direction into shadow roots and slots', () => {
            const host = document.body.appendChild(document.createElement('div'));
            host.dir = 'rtl';
            const root = host.attachShadow({ mode: 'open' });
            root.innerHTML = '<span id="inner">x</span><slot></slot>';
            const slotted = host.appendChild(document.createElement('b'));
            expect(getDirection(root.querySelector('#inner') as HTMLElement)).toBe('rtl');
            expect(getDirection(slotted)).toBe('rtl');
        });
    });

    describe('scrolling', () => {
        it('finds the scrolling ancestor from inside a shadow root', () => {
            const scroller = document.body.appendChild(document.createElement('div'));
            scroller.style.cssText = 'overflow: auto; block-size: 50px';
            const host = scroller.appendChild(document.createElement('div'));
            const inner = host
                .attachShadow({ mode: 'open' })
                .appendChild(document.createElement('span'));
            expect(scrollableAncestor(inner)).toBe(scroller);
        });

        it('renders only the rows in view, and follows real scrolling to the end', async () => {
            const { host } = mount(BrowserList);
            await frames(4);
            app.tick();
            const viewport = host.querySelector('durusu-virtual-scroll-viewport') as HTMLElement;
            const rows = () => Array.from(host.querySelectorAll<HTMLElement>('.row'));
            expect(rows().length).toBeGreaterThan(0);
            expect(rows().length).toBeLessThan(60);
            expect(rows()[0].textContent?.trim()).toBe('Row 0');
            expect(viewport.scrollHeight).toBe(200_000);

            for (const offset of [5_000, 123_456, 199_800, 0]) {
                viewport.scrollTop = offset;
                await frames(4);
                app.tick();
                await frames(2);
                const visible = rows().filter(row => {
                    const box = row.getBoundingClientRect();
                    const frame = viewport.getBoundingClientRect();
                    return box.bottom > frame.top && box.top < frame.bottom;
                });
                const first = Math.floor(viewport.scrollTop / 20);
                expect(visible.length, `offset ${offset}`).toBeGreaterThan(0);
                expect(visible[0].textContent?.trim(), `offset ${offset}`).toBe(`Row ${first}`);
            }
        });
    });
});
