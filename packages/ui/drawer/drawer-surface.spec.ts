// @vitest-environment jsdom
//
// Animations are off, so an open completes at the next render and a close at once.

import { Component, signal, TemplateRef, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MotionService } from '@durusu/base/motion';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DrawerOptions } from './drawer-config';
import { DrawerModule } from './drawer-module';
import { DrawerContext } from './drawer-ref';
import { DrawerService } from './drawer-service';

@Component({
    selector: 'durusu-surface-host',
    imports: [DrawerModule],
    template: `
        <ng-template #body><h2 drawerTitle>Activity</h2></ng-template>
        <ng-template #form>
            <h2 drawerTitle>Filters</h2>
            <div drawerContent><button id="apply">Apply</button></div>
        </ng-template>
        <durusu-drawer [(open)]="open" enterDuration="400ms" [exitDuration]="150">
            <ng-template><h2 drawerTitle>Order</h2></ng-template>
        </durusu-drawer>
    `
})
class SurfaceHost {
    readonly body = viewChild.required<TemplateRef<DrawerContext>>('body');
    readonly form = viewChild.required<TemplateRef<DrawerContext>>('form');
    readonly open = signal(false);
}

describe("a drawer's surface", () => {
    let fixture: ComponentFixture<SurfaceHost>;

    const ENTER = '--duc-drawer-enter-duration';
    const EXIT = '--duc-drawer-exit-duration';

    const render = () => {
        fixture.detectChanges();
        TestBed.tick();
    };
    const open = (options: DrawerOptions = {}, content = fixture.componentInstance.body()) => {
        TestBed.inject(DrawerService).open(content, options);
        render();
    };
    const required = <T extends Element>(selector: string): T => {
        const element = document.querySelector<T>(selector);
        if (!element) throw Error(`No ${selector}`);
        return element;
    };
    const drawer = () => required<HTMLElement>('.duc-drawer');
    const pane = () => drawer().parentElement as HTMLElement;
    const scrim = () => required<HTMLElement>('.dub-overlay__backdrop');

    /** Puts the pane of the next drawer at a place in a 1265 by 801 viewport. */
    const placePane = (left: number, top: number, width: number, height: number) => {
        const measure = HTMLElement.prototype.getBoundingClientRect;
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
            this: HTMLElement
        ) {
            return this.classList.contains('dub-overlay__panel')
                ? new DOMRect(left, top, width, height)
                : measure.call(this);
        });
        vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1265);
        vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(801);
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [SurfaceHost],
            providers: [
                {
                    provide: MotionService,
                    useValue: {
                        animate: () => false,
                        state: () => 'disabled',
                        disabled: () => true
                    }
                }
            ]
        });
        fixture = TestBed.createComponent(SurfaceHost);
        render();
    });

    afterEach(() => {
        TestBed.inject(DrawerService).closeAll();
        fixture.destroy();
        vi.restoreAllMocks();
        document.body.replaceChildren();
    });

    describe('durations', () => {
        it("leaves the theme's durations alone by default", () => {
            open();

            expect(pane().style.getPropertyValue(ENTER)).toBe('');
            expect(scrim().style.getPropertyValue(EXIT)).toBe('');
        });

        it('writes its own on the pane and the scrim, a number as milliseconds', () => {
            open({ enterDuration: '0.5s', exitDuration: 120 });

            expect(pane().style.getPropertyValue(ENTER)).toBe('max(1ms, 0.5s)');
            expect(pane().style.getPropertyValue(EXIT)).toBe('max(1ms, 120ms)');
            expect(scrim().style.getPropertyValue(ENTER)).toBe('max(1ms, 0.5s)');
            expect(scrim().style.getPropertyValue(EXIT)).toBe('max(1ms, 120ms)');
        });

        it('takes them as inputs of the element', () => {
            fixture.componentInstance.open.set(true);
            render();

            expect(pane().style.getPropertyValue(ENTER)).toBe('max(1ms, 400ms)');
            expect(pane().style.getPropertyValue(EXIT)).toBe('max(1ms, 150ms)');
        });
    });

    describe('on a fraction of a pixel', () => {
        it('moves a bottom drawer down onto whole pixels, towards its edge', () => {
            placePane(0, 160.203, 1265, 640.797);
            open({ position: 'bottom' });

            expect(parseFloat(drawer().style.top)).toBeCloseTo(0.797, 3);
            expect(drawer().style.left).toBe('');
        });

        it('moves an end drawer towards the end edge', () => {
            placePane(632.5, 0, 632.5, 801);
            open({ position: 'end', width: '50%' });

            expect(parseFloat(drawer().style.left)).toBe(0.5);
            expect(drawer().style.top).toBe('');
        });

        it('leaves a drawer on whole pixels where it is', () => {
            placePane(945, 0, 320, 801);
            open();

            expect(drawer().style.left).toBe('');
            expect(drawer().style.top).toBe('');
        });
    });

    describe('focus at open', () => {
        it('starts in the content, before the close button the drawer draws', () => {
            open({}, fixture.componentInstance.form());

            expect(document.activeElement?.id).toBe('apply');
        });

        it('goes to the drawer itself when its close button is all there is', () => {
            open();

            expect(document.activeElement).toBe(drawer());
        });
    });
});
