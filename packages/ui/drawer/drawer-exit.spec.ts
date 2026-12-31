// @vitest-environment jsdom
//
// Animations run here, so a drawer stays `closing` until its slide ends: the stubbed style reports
// a transition, and the spec ends it with a `transitionend`.

import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MotionService } from '@durusu/base/motion';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DrawerModule } from './drawer-module';

@Component({
    selector: 'durusu-exit-content',
    imports: [DrawerModule],
    template: `<h2 drawerTitle>Rename</h2>`
})
class ExitContent {}

@Component({
    selector: 'durusu-exit-host',
    imports: [DrawerModule],
    template: `
        <button id="trigger" type="button" [drawerTriggerFor]="rename">Rename</button>
        <button
            id="component-trigger"
            type="button"
            [drawerTriggerFor]="content"
            (drawerClosed)="results.push('component')"
        >
            Open
        </button>
        <durusu-drawer #rename="durusuDrawer" [(open)]="open" (closed)="results.push('template')">
            <ng-template><h2 drawerTitle>Rename</h2></ng-template>
        </durusu-drawer>
    `
})
class ExitHost {
    readonly open = signal(false);
    readonly content = ExitContent;
    readonly results: string[] = [];
}

describe('a drawer that is leaving', () => {
    let fixture: ComponentFixture<ExitHost>;

    const render = () => {
        fixture.detectChanges();
        TestBed.tick();
    };
    const surfaces = () =>
        Array.from(document.querySelectorAll<HTMLElement>('.duc-drawer__surface'));
    const byId = (id: string) => {
        const found = document.getElementById(id);
        if (!found) throw Error(`No #${id}`);
        return found;
    };
    const click = (element: HTMLElement) => {
        element.click();
        render();
    };
    const escape = () => {
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        render();
    };
    /** Ends the slide of every drawer, as the browser would. */
    const endSlides = async () => {
        for (const drawer of surfaces()) {
            const event = new Event('transitionend', { bubbles: true }) as TransitionEvent;
            Object.defineProperty(event, 'propertyName', { value: 'transform' });
            drawer.dispatchEvent(event);
        }
        render();
        await new Promise(resolve => setTimeout(resolve));
        render();
    };

    beforeEach(() => {
        // jsdom computes no transitions, so the drawer's slide is reported here.
        const real = window.getComputedStyle;
        vi.spyOn(window, 'getComputedStyle').mockImplementation((target, pseudo) => {
            const style = real(target, pseudo);
            if (!(target as Element).matches?.('.duc-drawer__surface')) return style;
            const transition: Record<string, string> = {
                transitionProperty: 'transform',
                transitionDuration: '0.2s',
                transitionDelay: '0s'
            };
            return new Proxy(style, {
                get: (real, key) => {
                    if (typeof key === 'string' && key in transition) return transition[key];
                    const value: unknown = Reflect.get(real, key);
                    return typeof value === 'function' ? value.bind(real) : value;
                }
            });
        });
        TestBed.configureTestingModule({
            imports: [ExitHost],
            providers: [
                {
                    provide: MotionService,
                    useValue: { animate: () => true, state: () => 'enabled', disabled: () => false }
                }
            ]
        });
        fixture = TestBed.createComponent(ExitHost);
        render();
    });

    afterEach(() => {
        fixture.destroy();
        vi.restoreAllMocks();
        document.body.replaceChildren();
    });

    it('lets the page take a click during the exit', async () => {
        click(byId('trigger'));
        await endSlides();
        expect(fixture.nativeElement.inert).toBe(true);

        escape();

        expect(surfaces()[0]?.closest('.duc-drawer')?.classList).toContain('duc-drawer--leaving');
        expect(fixture.nativeElement.inert).toBe(false);
    });

    it('opens <durusu-drawer> again from its trigger during the exit', async () => {
        const host = fixture.componentInstance;
        click(byId('trigger'));
        await endSlides();

        escape();
        click(byId('trigger'));
        await endSlides();

        expect(host.open()).toBe(true);
        expect(surfaces()).toHaveLength(1);
        expect(surfaces()[0]?.closest('.duc-drawer')?.classList).not.toContain(
            'duc-drawer--leaving'
        );
        expect(host.results).toEqual(['template']);
    });

    it('opens <durusu-drawer> again as open goes false then true during the exit', async () => {
        const host = fixture.componentInstance;
        host.open.set(true);
        render();
        await endSlides();

        host.open.set(false);
        render();
        host.open.set(true);
        render();
        await endSlides();

        expect(host.open()).toBe(true);
        expect(surfaces()).toHaveLength(1);
        expect(host.results).toEqual(['template']);
    });

    it('opens a component again from its trigger during the exit', async () => {
        const host = fixture.componentInstance;
        const trigger = byId('component-trigger');
        click(trigger);
        await endSlides();

        escape();
        click(trigger);
        await endSlides();

        expect(surfaces()).toHaveLength(1);
        expect(trigger.getAttribute('aria-controls')).toBe(
            surfaces()[0]?.closest('.duc-drawer')?.id
        );
        expect(host.results).toEqual(['component']);
    });
});
