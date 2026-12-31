import {
    ApplicationRef,
    Component,
    createComponent,
    inject,
    input,
    Provider,
    TemplateRef,
    viewChild,
    ViewContainerRef
} from '@angular/core';
import { TopLayer } from '../core/top-layer';
import { AnchoredPlacement } from '../position/anchored-placement';
import { CloseOnScroll, CloseWhenAnchorHidden, PageScrollLock } from '../scroll/scroll-policy';
import { cssValue, emulateCssSupports, required } from '@durusu/base/testing';
import { createTestApp, destroyApps, setRect, setViewport } from '../testing/harness';
import { CachedPanel, createCachedPanel } from './create-panel';
import { PanelConfig, providePanelConfig } from './panel-config';
import { anchoredPanel, drawerPanel, modalPanel } from './panel-presets';

afterEach(() => document.documentElement.removeAttribute('dir'));

@Component({ selector: 'durusu-test-panel', template: '<div class="surface">{{ label() }}</div>' })
class TestPanel {
    readonly label = input('panel');
}

@Component({
    selector: 'durusu-test-template-host',
    template: '<ng-template #content>from a template</ng-template>'
})
class TestTemplateHost {
    readonly template = viewChild<TemplateRef<unknown>>('content');
    readonly viewContainer = inject(ViewContainerRef);
}

/**
 * The panel's span less an inset at both ends.
 *
 * Some CSSOMs simplify the `calc()` and some keep it as written,
 * and either is the same length.
 */
const INSET_SPAN = /^calc\(100% - (?:24px|2 \* 12px|2\*12px)\)$/;

const BELOW = { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top' } as const;

describe('panel presets', () => {
    const origin = document.createElement('button');

    it('builds an anchored, modeless surface', () => {
        expect(anchoredPanel(origin, [BELOW])).toEqual({
            positioning: { connectedTo: origin, positions: [BELOW] },
            scroll: 'reposition',
            backdrop: 'none'
        });
    });

    it('builds a centred modal', () => {
        expect(modalPanel()).toMatchObject({
            positioning: { global: 'center' },
            scroll: 'block',
            backdrop: 'dim',
            modal: true
        });
    });

    it('builds an edge drawer, sized and inset when asked', () => {
        expect(drawerPanel('start').positioning).toEqual({ edge: 'start' });
        expect(drawerPanel('top', { inset: '1rem' }).positioning).toEqual({
            edge: 'top',
            inset: '1rem'
        });
        expect(drawerPanel('end', { size: '20rem' }).positioning).toEqual({
            edge: 'end',
            size: '20rem'
        });
    });

    it('lets overrides win', () => {
        expect(modalPanel({ backdrop: 'transparent', modal: false })).toMatchObject({
            backdrop: 'transparent',
            modal: false
        });
    });

    it('keeps the size out of the drawer config body', () => {
        expect(drawerPanel('top', { size: '10rem' })).not.toHaveProperty('size');
    });
});

describe('createCachedPanel', () => {
    let app: ApplicationRef;
    const panels: CachedPanel[] = [];

    async function boot(providers: Provider[] = []): Promise<void> {
        app = await createTestApp(providers);
    }

    function create(config: PanelConfig, isBrowser = true): CachedPanel {
        const panel = createCachedPanel(app.injector, isBrowser, config);
        panels.push(panel);
        return panel;
    }

    function open(panel: CachedPanel): void {
        required(panel.attachComponent(TestPanel)).changeDetectorRef.detectChanges();
    }

    /** A panel's inline style, after it has been placed. */
    function placed(panel: CachedPanel): CSSStyleDeclaration {
        open(panel);
        panel.panelRef.reposition();
        return panel.panelRef.panelElement.style;
    }

    const inset = (style: CSSStyleDeclaration, property: string) =>
        style.getPropertyValue(property);

    // The positioning specs read pixels, which a DOM with CSS anchor positioning would not write.
    let restoreSupports: () => void = () => undefined;
    beforeEach(() => (restoreSupports = emulateCssSupports(() => false)));

    afterEach(() => {
        for (const panel of panels.splice(0)) panel.dispose();
        restoreSupports();
        destroyApps();
        vi.restoreAllMocks();
    });

    describe('the panel', () => {
        beforeEach(() => boot());

        it('is one element, the last child of the body, holding the content', () => {
            const panel = create({ positioning: { global: 'center' } });
            open(panel);
            const element = panel.panelRef.panelElement;

            expect(element.parentElement).toBe(document.body);
            expect(document.body.lastElementChild).toBe(element);
            expect(element.classList).toContain('dub-overlay__panel');
            expect(element.querySelector('.surface')?.textContent).toBe('panel');
        });

        it('leaves the page once detached and emptied', () => {
            const panel = create({ positioning: { global: 'center' } });
            open(panel);
            panel.detach();

            expect(panel.panelRef.panelElement.isConnected).toBe(false);
        });
    });

    describe('positioning', () => {
        beforeEach(() => boot());

        it('anchors to an origin', () => {
            setViewport(1000, 800);
            const origin = document.body.appendChild(document.createElement('button'));
            setRect(origin, { left: 100, top: 100, width: 80, height: 30 });
            const panel = create(anchoredPanel(origin, [BELOW]));
            open(panel);
            setRect(panel.panelRef.panelElement, { left: 0, top: 0, width: 200, height: 100 });
            panel.panelRef.reposition();

            expect(panel.panelRef.panelElement.style.top).toBe('130px');
            expect(panel.panelRef.panelElement.style.left).toBe('100px');
        });

        it('passes growth and locking on to the placement', () => {
            const growth = vi.spyOn(AnchoredPlacement.prototype, 'withGrowAfterOpen');
            const locked = vi.spyOn(AnchoredPlacement.prototype, 'withLockedPosition');
            const trigger = document.body.appendChild(document.createElement('button'));

            create(anchoredPanel(trigger, [BELOW]));
            expect(growth).toHaveBeenLastCalledWith(true);
            expect(locked).toHaveBeenLastCalledWith(false);

            create({
                positioning: {
                    connectedTo: trigger,
                    positions: [BELOW],
                    growAfterOpen: false,
                    lockPosition: true
                }
            });
            expect(growth).toHaveBeenLastCalledWith(false);
            expect(locked).toHaveBeenLastCalledWith(true);
        });

        it('centres by default, a margin clear of the edges', () => {
            const style = placed(create(modalPanel({ scroll: 'none', modal: false })));

            expect(inset(style, 'inset-block-start')).toBe('1rem');
            expect(inset(style, 'inset-block-end')).toBe('1rem');
            expect(inset(style, 'margin-block-start')).toBe('auto');
            expect(inset(style, 'margin-inline-end')).toBe('auto');
        });

        it('applies a named global anchor', () => {
            const style = placed(create({ positioning: { global: 'bottom-end', margin: '12px' } }));

            expect(inset(style, 'inset-block-end')).toBe('12px');
            expect(inset(style, 'inset-block-start')).toBe('auto');
            expect(inset(style, 'inset-inline-end')).toBe('12px');
            expect(inset(style, 'inset-inline-start')).toBe('auto');
        });

        it('centres the inline axis of a block-only anchor', () => {
            const style = placed(create({ positioning: { global: 'top-center' } }));

            expect(inset(style, 'inset-block-start')).toBe(cssValue('inset-block-start', '0'));
            expect(inset(style, 'margin-inline-start')).toBe('auto');
            expect(inset(style, 'margin-inline-end')).toBe('auto');
        });

        it('applies explicit offsets, centring the free axis', () => {
            const style = placed(create({ positioning: { offsets: { top: '5px' } } }));

            expect(inset(style, 'inset-block-start')).toBe('5px');
            expect(inset(style, 'margin-inline-start')).toBe('auto');
        });

        it('applies an end offset', () => {
            const style = placed(create({ positioning: { offsets: { end: '5px' } } }));

            expect(inset(style, 'inset-inline-end')).toBe('5px');
            expect(inset(style, 'inset-inline-start')).toBe('auto');
        });

        it('sits flush when the panel is full size', () => {
            const style = placed(
                create({ positioning: { global: 'center', margin: '1rem' }, width: '100%' })
            );

            expect(inset(style, 'inset-inline-start')).toBe(cssValue('inset-inline-start', '0'));
            expect(inset(style, 'inset-block-start')).toBe('1rem');
        });

        it('fills the cross axis of an edge drawer and sizes the main one', () => {
            const style = placed(create(drawerPanel('start', { size: '20rem', modal: false })));

            expect(style.height).toBe('100%');
            expect(style.width).toBe('20rem');
            expect(inset(style, 'inset-inline-start')).toBe(cssValue('inset-inline-start', '0'));
            expect(inset(style, 'inset-block-start')).toBe(cssValue('inset-block-start', '0'));
        });

        it('holds an inset drawer off every edge it would touch', () => {
            const style = placed(create(drawerPanel('end', { inset: '12px', modal: false })));

            expect(style.height).toMatch(INSET_SPAN);
            expect(inset(style, 'inset-block-start')).toBe('12px');
            expect(inset(style, 'inset-inline-end')).toBe('12px');
            expect(inset(style, 'inset-inline-start')).toBe('auto');
        });

        it('holds an inset bottom sheet off the sides and the bottom', () => {
            const style = placed(create(drawerPanel('bottom', { inset: '12px', modal: false })));

            expect(style.width).toMatch(INSET_SPAN);
            expect(inset(style, 'inset-inline-start')).toBe('12px');
            expect(inset(style, 'inset-block-end')).toBe('12px');
        });

        it('fills the width of a top or bottom drawer', () => {
            const style = placed(create(drawerPanel('bottom', { size: '40vh', modal: false })));

            expect(style.width).toBe('100%');
            expect(style.height).toBe('40vh');
        });
    });

    // The inline axis is logical: the panel's `dir` turns it, with no reapply.
    describe('positioning, RTL', () => {
        beforeEach(() => {
            document.documentElement.setAttribute('dir', 'rtl');
            return boot();
        });

        afterEach(() => document.documentElement.removeAttribute('dir'));

        it('carries the direction on the panel', () => {
            const panel = create(drawerPanel('start', { modal: false }));
            open(panel);

            expect(panel.panelRef.panelElement.getAttribute('dir')).toBe('rtl');
        });

        it('follows a change of direction on the next open', () => {
            document.documentElement.setAttribute('dir', 'ltr');
            const panel = create(drawerPanel('start', { modal: false }));
            open(panel);
            panel.detach();

            document.documentElement.setAttribute('dir', 'rtl');
            open(panel);
            panel.panelRef.reposition();

            expect(panel.panelRef.panelElement.getAttribute('dir')).toBe('rtl');
            expect(inset(panel.panelRef.panelElement.style, 'inset-inline-start')).toBe(
                cssValue('inset-inline-start', '0')
            );
        });
    });

    describe('scroll', () => {
        beforeEach(() => boot());

        const origin = () => document.body.appendChild(document.createElement('button'));

        it('maps each behaviour to its policy', () => {
            const lock = vi.spyOn(PageScrollLock.prototype, 'enable');
            const close = vi.spyOn(CloseOnScroll.prototype, 'enable');
            const hidden = vi.spyOn(CloseWhenAnchorHidden.prototype, 'enable');

            open(create({ positioning: { global: 'center' }, scroll: 'block' }));
            expect(lock).toHaveBeenCalledTimes(1);
            open(create({ positioning: { global: 'center' }, scroll: 'close' }));
            expect(close).toHaveBeenCalledTimes(1);
            open(create(anchoredPanel(origin(), [BELOW])));
            expect(hidden).not.toHaveBeenCalled();
            open(create({ ...anchoredPanel(origin(), [BELOW]), closeWhenAnchorHidden: true }));
            expect(hidden).toHaveBeenCalledTimes(1);
        });

        it('uses no scroll handling outside a browser', () => {
            const lock = vi.spyOn(PageScrollLock.prototype, 'enable');
            open(create(modalPanel({ modal: false }), false));

            expect(lock).not.toHaveBeenCalled();
        });
    });

    describe('backdrop', () => {
        beforeEach(() => boot());

        const backdrop = () => document.querySelector('.dub-overlay__backdrop');

        it('has none by default', () => {
            open(create({ positioning: { global: 'center' } }));

            expect(backdrop()).toBeNull();
        });

        it('mounts the backdrop just before its panel', () => {
            const panel = create({ positioning: { global: 'center' }, backdrop: 'dim' });
            open(panel);

            expect(backdrop()?.nextElementSibling).toBe(panel.panelRef.panelElement);
        });

        it('maps the named modes to classes, with extras', () => {
            const classes = (config: Partial<PanelConfig>) => {
                const panel = create({ positioning: { global: 'center' }, ...config });
                open(panel);
                const element = panel.panelRef.panelElement.previousElementSibling;
                const list = [...(element?.classList ?? [])].filter(
                    name => name !== 'dub-overlay__backdrop'
                );
                panel.dispose();
                return list;
            };

            expect(classes({ backdrop: 'dim', backdropClass: 'x' })).toEqual([
                'dub-overlay__backdrop--dim',
                'x'
            ]);
            expect(classes({ backdrop: 'transparent' })).toEqual([
                'dub-overlay__backdrop--transparent'
            ]);
            expect(classes({ backdrop: 'scrim' })).toEqual(['scrim']);
        });
    });

    describe('app-wide options', () => {
        it('merges defaults under the per-call config', async () => {
            await boot([providePanelConfig({ backdrop: 'dim', panelClass: 'app-default' })]);
            const panel = create({ positioning: { global: 'center' }, panelClass: 'mine' });
            open(panel);

            expect(document.querySelector('.dub-overlay__backdrop')).not.toBeNull();
            expect(panel.panelRef.panelElement.classList).toContain('mine');
            expect(panel.panelRef.panelElement.classList).not.toContain('app-default');
        });

        it('has no defaults when none are provided', async () => {
            await boot();
            const panel = create({ positioning: { global: 'center' } });
            open(panel);

            expect(document.querySelector('.dub-overlay__backdrop')).toBeNull();
            expect(panel.panelRef.panelElement.className).toBe('dub-overlay__panel');
        });
    });

    describe('responsive mode', () => {
        let matches: boolean;
        const realMatchMedia = window.matchMedia;

        beforeEach(async () => {
            matches = true;
            window.matchMedia = ((query: string) => ({
                media: query,
                get matches() {
                    return matches;
                }
            })) as unknown as typeof window.matchMedia;
            await boot();
        });

        afterEach(() => {
            window.matchMedia = realMatchMedia;
        });

        it('applies the overrides when the breakpoint matches', () => {
            open(
                create({
                    positioning: { global: 'center' },
                    responsive: { breakpoint: '(max-width: 600px)', backdrop: 'dim' }
                })
            );

            expect(document.querySelector('.dub-overlay__backdrop')).not.toBeNull();
        });

        it('reports itself stale once the breakpoint flips', () => {
            const panel = create({
                positioning: { global: 'center' },
                responsive: { breakpoint: '(max-width: 600px)', backdrop: 'dim' }
            });
            expect(panel.modeStale()).toBe(false);

            matches = false;

            expect(panel.modeStale()).toBe(true);
        });

        it('is never stale without a breakpoint', () => {
            expect(create({ positioning: { global: 'center' } }).modeStale()).toBe(false);
        });
    });

    describe('modal', () => {
        beforeEach(() => boot());

        it('puts the page out of reach while attached', () => {
            const content = document.body.appendChild(document.createElement('main'));
            const panel = create(modalPanel({ scroll: 'none' }));

            open(panel);
            expect(content.inert).toBe(true);

            panel.detach();
            expect(content.inert).toBe(false);
        });

        // Focus going back into an inert page would silently fail.
        it('gives the page back before detachment listeners run', () => {
            const content = document.body.appendChild(document.createElement('main'));
            const panel = create(modalPanel({ scroll: 'none' }));
            let inertDuringListener: boolean | undefined;
            panel.panelRef.detachments.listen(() => (inertDuringListener = content.inert));
            open(panel);

            panel.detach();

            expect(inertDuringListener).toBe(false);
        });

        it('gives the page back on dispose', () => {
            const content = document.body.appendChild(document.createElement('main'));
            const panel = create(modalPanel({ scroll: 'none' }));
            open(panel);

            panel.dispose();
            panels.splice(panels.indexOf(panel), 1);

            expect(content.inert).toBe(false);
            expect(app.injector.get(TopLayer)).toBeDefined();
        });
    });

    describe('transform origin', () => {
        async function tracked(direction: 'ltr' | 'rtl'): Promise<HTMLElement> {
            document.documentElement.setAttribute('dir', direction);
            await boot();
            setViewport(1000, 800);
            const origin = document.body.appendChild(document.createElement('button'));
            setRect(origin, { left: 400, top: 100, width: 80, height: 30 });
            const panel = create({
                positioning: {
                    connectedTo: origin,
                    positions: [BELOW],
                    transformOriginSelector: '.surface'
                }
            });
            open(panel);
            setRect(panel.panelRef.panelElement, { left: 0, top: 0, width: 200, height: 100 });
            panel.panelRef.reposition();
            return required(panel.panelRef.panelElement.querySelector<HTMLElement>('.surface'));
        }

        it('grows from the anchored corner in LTR', async () => {
            expect((await tracked('ltr')).style.transformOrigin).toBe('left top');
        });

        // A start-aligned panel is pinned by its right edge under RTL.
        it('grows from the mirrored corner under RTL', async () => {
            expect((await tracked('rtl')).style.transformOrigin).toBe('right top');
        });
    });

    describe('panelRef', () => {
        beforeEach(() => boot());

        it('reports containment of light-DOM content', () => {
            const panel = create({ positioning: { global: 'center' } });
            open(panel);
            const surface = panel.panelRef.panelElement.querySelector('.surface');

            expect(panel.panelRef.contains(surface)).toBe(true);
            expect(panel.panelRef.contains(document.body)).toBe(false);
            expect(panel.panelRef.contains(null)).toBe(false);
        });

        // Matches the outside-pointer dispatcher, which pierces shadow roots.
        it('sees into a shadow root inside the panel', () => {
            const panel = create({ positioning: { global: 'center' } });
            open(panel);
            const host = document.createElement('div');
            const inner = document.createElement('span');
            host.attachShadow({ mode: 'open' }).append(inner);
            panel.panelRef.panelElement.append(host);

            expect(panel.panelRef.contains(inner)).toBe(true);
        });

        it('forwards width updates', () => {
            const panel = create({ positioning: { global: 'center' } });
            open(panel);

            panel.updateWidth(240);

            expect(panel.panelRef.panelElement.style.width).toBe('240px');
        });

        it('keeps an anchored panel’s margins, however wide its field', () => {
            setViewport(400, 800);
            const origin = document.body.appendChild(document.createElement('button'));
            setRect(origin, { left: 0, top: 10, width: 400, height: 10 });
            const connected = { connectedTo: origin, positions: [BELOW] };
            const maxWidth = (config: PanelConfig) => {
                const panel = create({ width: 400, ...config });
                open(panel);
                return panel.panelRef.panelElement.style.maxWidth;
            };

            expect(maxWidth({ positioning: connected })).toBe('calc(100% - 16px)');
            expect(maxWidth({ positioning: { ...connected, viewportMargin: 20 } })).toBe(
                'calc(100% - 40px)'
            );
            expect(maxWidth({ positioning: connected, maxWidth: 300 })).toBe('300px');
        });

        it('re-anchors and replaces the position chain', () => {
            setViewport(1000, 800);
            const origin = document.body.appendChild(document.createElement('button'));
            setRect(origin, { left: 10, top: 10, width: 10, height: 10 });
            const panel = create({ positioning: { connectedTo: origin, positions: [BELOW] } });
            open(panel);
            setRect(panel.panelRef.panelElement, { left: 0, top: 0, width: 50, height: 50 });

            panel.panelRef.updateAnchor({ x: 300, y: 200 });
            panel.panelRef.reposition();

            expect(panel.panelRef.panelElement.style.left).toBe('300px');
        });
    });

    describe('attachment', () => {
        beforeEach(() => boot());

        it('refuses a second component while attached', () => {
            const panel = create({ positioning: { global: 'center' } });
            open(panel);

            expect(panel.attachComponent(TestPanel)).toBe(null);
        });

        it('attaches a template, and keeps its portal for the next attach', () => {
            const panel = create({ positioning: { global: 'center' } });
            const host = createComponent(TestTemplateHost, { environmentInjector: app.injector });
            host.changeDetectorRef.detectChanges();
            const { template, viewContainer } = host.instance;

            panel.attachTemplate(required(template()), viewContainer);
            panel.attachTemplate(required(template()), viewContainer);
            expect(panel.panelRef.panelElement.textContent).toBe('from a template');

            panel.detach();
            panel.attachTemplate(required(template()), viewContainer);
            expect(panel.panelRef.panelElement.textContent).toBe('from a template');
            host.destroy();
        });

        it('can be re-attached after detach', () => {
            const panel = create({ positioning: { global: 'center' } });
            open(panel);
            panel.detach();

            open(panel);

            expect(panel.panelRef.panelElement.textContent).toContain('panel');
        });
    });
});
