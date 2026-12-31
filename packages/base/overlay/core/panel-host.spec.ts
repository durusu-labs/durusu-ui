import { Location } from '@angular/common';
import { SpyLocation } from '@angular/common/testing';
import {
    ApplicationRef,
    Component,
    ComponentRef,
    createComponent,
    inject,
    Provider,
    ViewContainerRef
} from '@angular/core';
import { ComponentPortal } from '../portal/portal';
import { Placement } from '../position/placement';
import { ScrollPolicy } from '../scroll/scroll-policy';
import { nextFrame } from '@durusu/base/testing';
import { createTestApp, destroyApps } from '../testing/harness';
import { required } from '@durusu/base/testing';
import { StylesRegistry } from '@durusu/base/utils';
import { BACKDROP_CLASS, BACKDROP_DIM_CLASS } from './backdrop-ref';
import { _OverlayStylesLoader } from './overlay-styles-loader';
import { getPanelDisposedError, PanelHost, PanelHostOptions } from './panel-host';

@Component({ selector: 'durusu-test-content', template: '<p>content</p>' })
class TestContent {}

class SpyPlacement implements Placement {
    calls: string[] = [];
    attach = () => void this.calls.push('attach');
    apply = () => void this.calls.push('apply');
    detach = () => void this.calls.push('detach');
    dispose = () => void this.calls.push('dispose');
}

/** A bubbling `transitionend` of a property. */
function transitionEnd(propertyName: string): TransitionEvent {
    const event = new Event('transitionend', { bubbles: true }) as TransitionEvent;
    Object.defineProperty(event, 'propertyName', { value: propertyName });
    return event;
}

/**
 * Emulates the Popover API as far as the host uses it, since jsdom has none.
 *
 * Records the order elements were shown in, as the top layer stacks them.
 */
function emulatePopover(): { shown: HTMLElement[]; restore: () => void } {
    const prototype = HTMLElement.prototype as unknown as {
        showPopover?: () => void;
        hidePopover?: () => void;
        matches: (selector: string) => boolean;
    };
    const shown: HTMLElement[] = [];
    const open = new WeakSet<HTMLElement>();
    const matches = prototype.matches;
    prototype.showPopover = function (this: HTMLElement) {
        open.add(this);
        shown.push(this);
    };
    prototype.hidePopover = function (this: HTMLElement) {
        open.delete(this);
    };
    prototype.matches = function (this: HTMLElement, selector: string) {
        return selector === ':popover-open' ? open.has(this) : matches.call(this, selector);
    };
    return {
        shown,
        restore: () => {
            delete prototype.showPopover;
            delete prototype.hidePopover;
            prototype.matches = matches;
        }
    };
}

describe('PanelHost', () => {
    let app: ApplicationRef;

    async function boot(providers: Provider[] = []): Promise<void> {
        app = await createTestApp(providers);
    }

    function host(options: PanelHostOptions = {}): PanelHost {
        return new PanelHost(app.injector, options);
    }

    function attach(panel: PanelHost): ComponentRef<TestContent> {
        const componentRef = panel.attach(new ComponentPortal(TestContent));
        componentRef.changeDetectorRef.detectChanges();
        return componentRef;
    }

    afterEach(destroyApps);

    describe('creating', () => {
        beforeEach(() => boot());

        it('makes one panel element, mounted nowhere until attached', () => {
            const panel = host();

            expect(panel.element.classList).toContain('dub-overlay__panel');
            expect(panel.element.id).toMatch(/^dub-overlay-/);
            expect(panel.element.isConnected).toBe(false);
        });

        it('gives every panel its own id', () => {
            expect(host().element.id).not.toBe(host().element.id);
        });

        // What a stylesheet holds depends on how the test runner builds styles, so this checks the
        // loader.
        it('loads the structural styles', () => {
            const register = vi.spyOn(StylesRegistry.prototype, 'register');

            host();

            expect(register).toHaveBeenCalledWith(_OverlayStylesLoader);
            register.mockRestore();
        });
    });

    describe('attach', () => {
        beforeEach(() => boot());

        it('renders the content into the panel, mounted last in the body', () => {
            const panel = host();
            document.body.append(document.createElement('main'));

            attach(panel);

            expect(panel.hasAttached()).toBe(true);
            expect(panel.element.textContent).toContain('content');
            expect(document.body.lastElementChild).toBe(panel.element);
        });

        it('writes direction, size and panel classes', () => {
            const panel = host({
                direction: 'rtl',
                size: { width: 300, maxHeight: '50vh' },
                panelClass: ['menu', 'dense']
            });

            attach(panel);

            expect(panel.element.getAttribute('dir')).toBe('rtl');
            expect(panel.element.style.width).toBe('300px');
            expect(panel.element.style.maxHeight).toBe('50vh');
            expect(panel.element.classList).toContain('menu');
            expect(panel.element.classList).toContain('dense');
        });

        // The page lock measures the page, which gives the new content its
        // first style; a panel class that sets its resting state, as a
        // drawer's off-screen edge, must already be there.
        it('applies the panel classes before the scroll policy runs', () => {
            let classed: boolean | null = null;
            const policy: ScrollPolicy = {
                enable: target => (classed = target.element.classList.contains('edge')),
                disable: () => undefined
            };
            const panel = host({ panelClass: 'edge', scroll: policy });

            attach(panel);

            expect(classed).toBe(true);
        });

        it('attaches the placement and places the panel after render', async () => {
            const placement = new SpyPlacement();
            const panel = host({ placement });

            attach(panel);
            expect(placement.calls).toEqual(['attach']);

            app.tick();
            await nextFrame();

            expect(placement.calls).toContain('apply');
        });

        it('refuses to attach once disposed', () => {
            const panel = host();
            panel.dispose();

            expect(() => panel.attach(new ComponentPortal(TestContent))).toThrow(
                getPanelDisposedError().message
            );
        });

        it('mounts in the open native modal dialog its anchor sits in', () => {
            const dialog = document.body.appendChild(document.createElement('dialog'));
            const trigger = dialog.appendChild(document.createElement('button'));
            dialog.setAttribute('open', '');
            const matches = dialog.matches.bind(dialog);
            Object.defineProperty(dialog, 'matches', {
                value: (selector: string) => selector === ':modal' || matches(selector)
            });
            const panel = host({ anchor: () => trigger });

            attach(panel);

            expect(panel.element.parentElement).toBe(dialog);
        });

        it('stays at the body for a dialog that is not modal', () => {
            const dialog = document.body.appendChild(document.createElement('dialog'));
            const trigger = dialog.appendChild(document.createElement('button'));
            dialog.setAttribute('open', '');
            const panel = host({ anchor: () => trigger });

            attach(panel);

            expect(panel.element.parentElement).toBe(document.body);
        });
    });

    describe('stacking', () => {
        beforeEach(() => boot());

        it('puts the most recently attached panel last', () => {
            const first = host();
            const second = host();
            attach(first);
            attach(second);

            expect(first.element.nextElementSibling).toBe(second.element);
        });

        it('puts a panel attached again above newer ones', () => {
            const first = host();
            const second = host();
            attach(first);
            attach(second);
            first.detach();

            attach(first);

            expect(document.body.lastElementChild).toBe(first.element);
        });
    });

    describe('the top layer', () => {
        let popover: ReturnType<typeof emulatePopover>;

        beforeEach(async () => {
            popover = emulatePopover();
            await boot();
        });

        afterEach(() => popover.restore());

        it('shows the panel as a manual popover', () => {
            const panel = host();

            attach(panel);

            expect(panel.element.getAttribute('popover')).toBe('manual');
            expect(popover.shown).toEqual([panel.element]);
        });

        it('shows the backdrop first, so the panel stacks over it', () => {
            const panel = host({ backdropClass: [BACKDROP_DIM_CLASS] });

            attach(panel);

            expect(popover.shown).toEqual([panel.backdropElement, panel.element]);
            expect(panel.backdropElement?.getAttribute('popover')).toBe('manual');
        });

        it('shows a panel attached again on top again', () => {
            const first = host();
            const second = host();
            attach(first);
            attach(second);
            first.detach();
            attach(first);

            expect(popover.shown.slice(-1)[0]).toBe(first.element);
        });

        it('takes the panel out once detached and emptied', () => {
            const panel = host();
            attach(panel);

            panel.detach();

            expect(panel.element.matches(':popover-open')).toBe(false);
            expect(panel.element.isConnected).toBe(false);
        });

        it('stays an ordinary element without the Popover API', () => {
            popover.restore();
            const panel = host();

            attach(panel);

            expect(panel.element.hasAttribute('popover')).toBe(false);
            expect(panel.element.isConnected).toBe(true);
        });
    });

    describe('backdrop', () => {
        beforeEach(() => boot());

        it('mounts the backdrop just before the panel', () => {
            const panel = host({ backdropClass: [BACKDROP_DIM_CLASS] });

            attach(panel);

            expect(panel.backdropElement?.nextElementSibling).toBe(panel.element);
            expect(panel.backdropElement?.classList).toContain(BACKDROP_DIM_CLASS);
        });

        it('forwards backdrop clicks', () => {
            const panel = host({ backdropClass: [BACKDROP_DIM_CLASS] });
            const clicks: MouseEvent[] = [];
            panel.backdropClicks.listen(event => clicks.push(event));
            attach(panel);

            panel.backdropElement?.click();

            expect(clicks.length).toBe(1);
        });

        it('lets the backdrop fade out', () => {
            const panel = host({ backdropClass: [BACKDROP_DIM_CLASS] });
            attach(panel);
            const backdrop = required(panel.backdropElement, 'the backdrop');
            // jsdom computes no stylesheet transitions, so the backdrop's is given here.
            backdrop.style.transitionProperty = 'opacity';
            backdrop.style.transitionDuration = '200ms';

            panel.detachBackdrop();

            expect(panel.backdropElement).toBeNull();
            expect(backdrop.isConnected).toBe(true);
            expect(backdrop.style.pointerEvents).toBe('none');

            // A transition of one of its children does not end the fade.
            const child = backdrop.appendChild(document.createElement('span'));
            child.dispatchEvent(transitionEnd('opacity'));
            expect(backdrop.isConnected).toBe(true);

            backdrop.dispatchEvent(transitionEnd('opacity'));
            expect(backdrop.isConnected).toBe(false);
        });

        it('removes a backdrop that does not fade at once', () => {
            const panel = host({ backdropClass: [BACKDROP_DIM_CLASS] });
            attach(panel);
            const backdrop = required(panel.backdropElement, 'the backdrop');
            backdrop.style.transitionDuration = '0s';

            panel.detachBackdrop();

            expect(backdrop.isConnected).toBe(false);
        });

        it('shows and leaves at once with motion off, without waiting for a fade', () => {
            let motionOff = true;
            const panel = host({
                backdropClass: [BACKDROP_DIM_CLASS],
                animationsDisabled: () => motionOff
            });
            attach(panel);
            const backdrop = required(panel.backdropElement, 'the backdrop');
            // Shown in the same frame, rather than on the next one, so that no fade-in runs.
            expect(backdrop.classList).toContain(`${BACKDROP_CLASS}--visible`);
            // A transition the stylesheet would still give it is not waited for.
            backdrop.style.transitionProperty = 'opacity';
            backdrop.style.transitionDuration = '200ms';

            panel.detachBackdrop();

            expect(panel.backdropElement).toBeNull();
            expect(backdrop.isConnected).toBe(false);

            // Read at each show: with motion back on, the next one fades in on the next frame.
            panel.detach();
            motionOff = false;
            attach(panel);
            expect(panel.backdropElement?.classList).not.toContain(`${BACKDROP_CLASS}--visible`);
        });

        it('has none unless asked', () => {
            const panel = host();
            attach(panel);

            expect(panel.backdropElement).toBeNull();
        });
    });

    describe('detach', () => {
        beforeEach(() => boot());

        it('removes the content and announces the detachment', () => {
            const panel = host();
            let detached = 0;
            panel.detachments.listen(() => detached++);
            attach(panel);

            panel.detach();

            expect(panel.hasAttached()).toBe(false);
            expect(panel.element.textContent).toBe('');
            expect(detached).toBe(1);
        });

        it('stops the panel from catching pointers', () => {
            const panel = host();
            attach(panel);

            panel.detach();

            expect(panel.element.style.pointerEvents).toBe('none');
        });

        it('clears the panel classes once it leaves', () => {
            const panel = host({ panelClass: 'menu' });
            attach(panel);

            panel.detach();

            expect(panel.element.classList).not.toContain('menu');
        });

        it('detaches the placement and the scroll policy', () => {
            const placement = new SpyPlacement();
            const calls: string[] = [];
            const panel = host({
                placement,
                scroll: { enable: () => calls.push('enable'), disable: () => calls.push('disable') }
            });
            attach(panel);

            panel.detach();

            expect(placement.calls).toContain('detach');
            expect(calls).toEqual(['enable', 'disable']);
        });

        it('is a no-op when nothing is attached', () => {
            const panel = host();
            let detached = 0;
            panel.detachments.listen(() => detached++);

            panel.detach();

            expect(detached).toBe(0);
        });

        // Content in an outside view container dies with that view.
        it('detaches when its content is destroyed outside', async () => {
            @Component({ selector: 'durusu-test-outlet', template: '' })
            class TestOutlet {
                readonly viewContainer = inject(ViewContainerRef);
            }
            const outlet = createComponent(TestOutlet, {
                environmentInjector: app.injector
            });
            const panel = host();
            const ref = panel.attach(
                new ComponentPortal(TestContent, outlet.instance.viewContainer)
            );
            ref.changeDetectorRef.detectChanges();

            outlet.instance.viewContainer.clear();
            await Promise.resolve();

            expect(panel.hasAttached()).toBe(false);
            outlet.destroy();
        });
    });

    describe('routing', () => {
        beforeEach(() => boot());

        it('routes body keydowns to the attached panel', () => {
            const panel = host();
            const keys: string[] = [];
            panel.keydownEvents.listen(event => keys.push(event.key));
            attach(panel);

            document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

            expect(keys).toEqual(['Escape']);
        });

        it('stops routing after detach', () => {
            const panel = host();
            const keys: string[] = [];
            panel.keydownEvents.listen(event => keys.push(event.key));
            attach(panel);
            panel.detach();

            document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

            expect(keys).toEqual([]);
        });

        it('keeps routing when attached again from a detachments listener', () => {
            const panel = host();
            const keys: string[] = [];
            panel.keydownEvents.listen(event => keys.push(event.key));
            attach(panel);
            const stop = panel.detachments.listen(() => {
                stop();
                attach(panel);
            });

            panel.detach();
            document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));

            expect(keys).toEqual(['Tab']);
        });
    });

    describe('updates', () => {
        beforeEach(() => boot());

        it('places the panel again on demand', () => {
            const placement = new SpyPlacement();
            const panel = host({ placement });
            attach(panel);

            panel.updatePosition();

            expect(placement.calls.filter(call => call === 'apply').length).toBe(1);
        });

        it('resizes the panel', () => {
            const panel = host();
            attach(panel);

            panel.updateSize({ width: '20rem' });

            expect(panel.element.style.width).toBe('20rem');
        });

        it('follows a live direction at each attach', () => {
            let current: 'ltr' | 'rtl' = 'ltr';
            const panel = host({ direction: () => current });
            attach(panel);
            panel.detach();

            current = 'rtl';
            attach(panel);

            expect(panel.element.getAttribute('dir')).toBe('rtl');
        });
    });

    describe('dispose', () => {
        beforeEach(() => boot());

        it('removes the panel and announces a live detachment', () => {
            const panel = host();
            let detached = 0;
            panel.detachments.listen(() => detached++);
            attach(panel);

            panel.dispose();

            expect(panel.element.isConnected).toBe(false);
            expect(detached).toBe(1);
        });

        it('does not announce a detachment when nothing was attached', () => {
            const panel = host();
            let detached = 0;
            panel.detachments.listen(() => detached++);

            panel.dispose();

            expect(detached).toBe(0);
        });

        it('disposes the placement and drops the backdrop', () => {
            const placement = new SpyPlacement();
            const panel = host({ placement, backdropClass: [BACKDROP_DIM_CLASS] });
            attach(panel);
            const backdrop = panel.backdropElement;

            panel.dispose();

            expect(placement.calls).toContain('dispose');
            expect(backdrop?.isConnected).toBe(false);
        });

        it('drops every listener', () => {
            const panel = host();
            let calls = 0;
            panel.keydownEvents.listen(() => calls++);
            attach(panel);

            panel.dispose();
            panel.keydownEvents.emit(new KeyboardEvent('keydown'));

            expect(calls).toBe(0);
        });

        it('is idempotent', () => {
            const panel = host();
            attach(panel);

            panel.dispose();

            expect(() => panel.dispose()).not.toThrow();
        });

        it('leaves nothing behind when the app goes', () => {
            const panel = host({ backdropClass: [BACKDROP_DIM_CLASS] });
            attach(panel);
            // A fading backdrop holds on: the app's end takes it anyway.
            panel.detachBackdrop();

            app.destroy();

            expect(document.querySelector('.dub-overlay__backdrop')).toBeNull();
        });
    });

    describe('navigation', () => {
        const FakeLocation = { provide: Location, useClass: SpyLocation };

        /** Attaches a panel on a page, and gets the location that navigates away from it. */
        async function onPage(path: string): Promise<{ panel: PanelHost; location: SpyLocation }> {
            await boot([FakeLocation]);
            const location = app.injector.get(Location) as SpyLocation;
            location.go(path);
            const panel = host({ disposeOnNavigation: true });
            attach(panel);
            return { panel, location };
        }

        it('disposes as the user goes through the history', async () => {
            const { panel, location } = await onPage('/orders');
            location.simulateUrlPop('/orders');
            expect(panel.element.isConnected).toBe(false);
        });

        it('disposes as a router goes to another path', async () => {
            const { panel, location } = await onPage('/orders?tab=open');
            location.go('/orders/7');
            expect(panel.element.isConnected).toBe(false);
        });

        it('stays as the query or the fragment changes', async () => {
            const { panel, location } = await onPage('/orders?tab=open');
            location.go('/orders?tab=paid');
            location.replaceState('/orders');
            expect(panel.element.isConnected).toBe(true);
        });

        it('stops watching navigation after detach', async () => {
            const { panel, location } = await onPage('/orders');
            panel.detach();
            const dispose = vi.spyOn(panel, 'dispose');
            location.go('/customers');
            location.simulateUrlPop('/orders');
            expect(dispose).not.toHaveBeenCalled();
        });
    });
});
