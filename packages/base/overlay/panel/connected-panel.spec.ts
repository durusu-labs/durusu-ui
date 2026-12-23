import { ApplicationRef, Component, input, Type } from '@angular/core';
import { TransitionPhase } from '@durusu/base/motion';
import { nextFrame } from '@durusu/base/testing';
import { createTestApp, destroyApps } from '../testing/harness';
import {
    ConnectedPanel,
    ConnectedPanelConfig,
    getConnectedPanelDisposedError
} from './connected-panel';
import { PanelConfig } from './panel-config';

@Component({
    selector: 'durusu-test-surface',
    template: '<div class="surface" [attr.data-phase]="phase()">{{ label() }}</div>'
})
class TestSurface {
    readonly label = input('surface');
    readonly phase = input<TransitionPhase>('closed');
}

describe('ConnectedPanel', () => {
    let app: ApplicationRef;
    let calls: string[];
    const panels: ConnectedPanel[] = [];

    beforeEach(async () => {
        calls = [];
        app = await createTestApp();
    });

    afterEach(() => {
        for (const panel of panels.splice(0)) panel.dispose();
        destroyApps();
    });

    function connected(
        config: Partial<ConnectedPanelConfig> = {},
        panelConfig: () => PanelConfig = () => ({ positioning: { global: 'center' } })
    ): ConnectedPanel {
        const panel = new ConnectedPanel({
            injector: app.injector,
            isBrowser: true,
            animationsDisabled: () => true,
            panelSelector: '.surface',
            content: { component: (): Type<unknown> => TestSurface },
            buildConfig: panelConfig,
            onEnter: () => calls.push('enter'),
            onOpened: () => calls.push('opened'),
            onClosed: () => calls.push('closed'),
            ...config
        });
        panels.push(panel);
        return panel;
    }

    /** Renders the application, which runs the panel's render callbacks. */
    async function render(): Promise<void> {
        app.tick();
        await nextFrame();
    }

    describe('opening', () => {
        it('attaches the content, and enters once it has rendered', async () => {
            const panel = connected();

            panel.open();
            expect(panel.isOpen).toBe(true);
            // Drawn in its closed style until it enters.
            expect(panel.animationState()).toBe('closed');
            expect(panel.panelElement?.querySelector('.surface')).not.toBeNull();
            expect(calls).toEqual([]);

            await render();

            expect(panel.animationState()).toBe('open');
            expect(calls).toEqual(['enter', 'opened']);
        });

        it('exposes the component it attached', () => {
            const panel = connected();

            panel.open();

            expect(panel.componentRef?.instance).toBeInstanceOf(TestSurface);
        });

        it('lets the component be set up before the entry', () => {
            const panel = connected({
                onAttach: componentRef => componentRef?.setInput('label', 'ready')
            });

            panel.open();
            panel.componentRef?.changeDetectorRef.detectChanges();

            expect(panel.panelElement?.textContent).toContain('ready');
        });

        it('sizes the panel to the width it is given', () => {
            const panel = connected();

            panel.open({ width: 240 });

            expect(panel.panelElement?.style.width).toBe('240px');
        });

        it('runs the render callback with the entry', async () => {
            const panel = connected();

            panel.open({ afterRender: () => calls.push('rendered') });
            await render();

            expect(calls).toEqual(['enter', 'opened', 'rendered']);
        });

        it('does nothing when opened again while open', async () => {
            const panel = connected();
            panel.open();
            await render();

            panel.open();
            await render();

            expect(calls).toEqual(['enter', 'opened']);
        });

        it('rewinds its exit when opened again while closing', async () => {
            // jsdom computes no transitions, so the surface's is given here.
            vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
                transitionProperty: 'opacity',
                transitionDuration: '0.2s',
                transitionDelay: '0s'
            } as CSSStyleDeclaration);
            const panel = connected({ animationsDisabled: () => false });
            panel.open();
            await render();
            panel.close();
            expect(panel.animationState()).toBe('closing');
            expect(panel.panelElement?.classList).toContain('dub-overlay__panel--leaving');

            panel.open();

            expect(panel.animationState()).toBe('open');
            expect(panel.panelElement?.classList).not.toContain('dub-overlay__panel--leaving');
            expect(calls).not.toContain('closed');
            vi.restoreAllMocks();
        });

        it('passes the animation phase to the component', async () => {
            const panel = connected({ phaseInput: 'phase' });

            panel.open();
            await render();

            expect(panel.panelElement?.querySelector('.surface')?.getAttribute('data-phase')).toBe(
                'open'
            );
        });
    });

    describe('closing', () => {
        it('detaches the content and reports it, once', async () => {
            const panel = connected();
            panel.open();
            await render();

            panel.close();
            panel.close();

            expect(panel.isOpen).toBe(false);
            expect(panel.componentRef).toBeNull();
            expect(panel.animationState()).toBe('closed');
            expect(calls).toEqual(['enter', 'opened', 'closed']);
        });

        it('does nothing while closed', () => {
            connected().close();

            expect(calls).toEqual([]);
        });

        it('finishes the cycle when the panel is detached from outside', async () => {
            const panel = connected({}, () => ({
                positioning: { global: 'center' },
                scroll: 'close'
            }));
            panel.open();
            await render();

            document.dispatchEvent(new Event('scroll'));

            expect(panel.isOpen).toBe(false);
            expect(calls).toEqual(['enter', 'opened', 'closed']);
        });

        it('enters nothing for a cycle closed before it rendered', async () => {
            const panel = connected();
            panel.open();
            panel.close();

            await render();

            expect(calls).toEqual(['closed']);
        });
    });

    describe('the kept panel', () => {
        it('keeps the panel element across opens', async () => {
            const panel = connected();
            panel.open();
            const element = panel.panelElement;
            panel.close();

            panel.open();
            await render();

            expect(panel.panelElement).toBe(element);
        });

        it('creates the panel again at each open, when asked to', () => {
            const panel = connected({ recreateOnOpen: true });
            panel.open();
            const element = panel.panelElement;
            panel.close();

            panel.open();

            expect(panel.panelElement).not.toBe(element);
        });

        it('creates the panel again once the caller reports it stale', () => {
            let stale = false;
            const panel = connected({ isStale: () => stale });
            panel.open();
            const element = panel.panelElement;
            panel.close();

            stale = true;
            panel.open();

            expect(panel.panelElement).not.toBe(element);
        });

        it('runs the stops registered at creation when the panel goes', () => {
            const panel = connected({
                onCreate: (_panelRef, onCurrentStop) => onCurrentStop(() => calls.push('stop'))
            });
            panel.open();
            panel.close();

            panel.dispose();

            expect(calls).toContain('stop');
        });
    });

    describe('dismissing', () => {
        it('dismisses on a backdrop click', () => {
            const panel = connected(
                { lightDismiss: { onDismiss: () => calls.push('dismiss') } },
                () => ({ positioning: { global: 'center' }, backdrop: 'dim' })
            );
            panel.open();

            panel.panelRef?.backdropClicks.emit(new MouseEvent('click'));

            expect(calls).toEqual(['dismiss']);
        });

        it('dismisses on an outside press, except on the elements it excludes', () => {
            const field = document.body.appendChild(document.createElement('input'));
            const panel = connected({
                lightDismiss: {
                    outsidePointer: true,
                    exclude: () => [field],
                    onDismiss: () => calls.push('dismiss')
                }
            });
            panel.open();

            field.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            expect(calls).toEqual([]);

            document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            expect(calls).toEqual(['dismiss']);
        });
    });

    describe('dispose', () => {
        it('refuses to open once disposed', () => {
            const panel = connected();
            panel.dispose();

            expect(() => panel.open()).toThrow(getConnectedPanelDisposedError().message);
        });

        it('removes the panel', () => {
            const panel = connected();
            panel.open();
            const element = panel.panelElement;

            panel.dispose();

            expect(element?.isConnected).toBe(false);
            expect(panel.panelRef).toBeNull();
        });
    });
});
