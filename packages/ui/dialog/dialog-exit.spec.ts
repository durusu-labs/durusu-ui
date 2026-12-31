// @vitest-environment jsdom
//
// Animations run here, so a dialog stays `closing` until its fade ends:
// the stubbed style reports a transition, and the spec ends it with a `transitionend`.

import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MotionService } from '@durusu/base/motion';
import { DialogModule } from './dialog-module';

@Component({
    selector: 'durusu-exit-content',
    imports: [DialogModule],
    template: `<h2 dialogTitle>Rename</h2>`
})
class ExitContent {}

@Component({
    selector: 'durusu-exit-host',
    imports: [DialogModule],
    template: `
        <button id="trigger" type="button" [dialogTriggerFor]="rename">Rename</button>
        <button
            id="component-trigger"
            type="button"
            [dialogTriggerFor]="content"
            (dialogClosed)="results.push('component')"
        >
            Open
        </button>
        <durusu-dialog #rename="durusuDialog" [(open)]="open" (closed)="results.push('template')">
            <ng-template><h2 dialogTitle>Rename</h2></ng-template>
        </durusu-dialog>
    `
})
class ExitHost {
    readonly open = signal(false);
    readonly content = ExitContent;
    readonly results: string[] = [];
}

describe('a dialog that is leaving', () => {
    let fixture: ComponentFixture<ExitHost>;

    const render = () => {
        fixture.detectChanges();
        TestBed.tick();
    };
    const dialogs = () => Array.from(document.querySelectorAll<HTMLElement>('.duc-dialog'));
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
    /** Ends the fade of every dialog, as the browser would. */
    const endFades = async () => {
        for (const dialog of dialogs()) {
            const event = new Event('transitionend', { bubbles: true }) as TransitionEvent;
            Object.defineProperty(event, 'propertyName', { value: 'opacity' });
            dialog.dispatchEvent(event);
        }
        render();
        await new Promise(resolve => setTimeout(resolve));
        render();
    };

    beforeEach(() => {
        // jsdom computes no transitions, so the dialog's fade is reported here.
        const real = window.getComputedStyle;
        vi.spyOn(window, 'getComputedStyle').mockImplementation((target, pseudo) => {
            const style = real(target, pseudo);
            if (!(target as Element).matches?.('.duc-dialog')) return style;
            const transition: Record<string, string> = {
                transitionProperty: 'opacity',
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
        await endFades();
        expect(fixture.nativeElement.inert).toBe(true);

        escape();

        expect(dialogs()[0]?.classList).toContain('duc-dialog--leaving');
        expect(fixture.nativeElement.inert).toBe(false);
    });

    it('opens <durusu-dialog> again from its trigger during the exit', async () => {
        const host = fixture.componentInstance;
        click(byId('trigger'));
        await endFades();

        escape();
        click(byId('trigger'));
        await endFades();

        expect(host.open()).toBe(true);
        expect(dialogs()).toHaveLength(1);
        expect(dialogs()[0]?.classList).not.toContain('duc-dialog--leaving');
        expect(host.results).toEqual(['template']);
    });

    it('opens <durusu-dialog> again as open goes false then true during the exit', async () => {
        const host = fixture.componentInstance;
        host.open.set(true);
        render();
        await endFades();

        host.open.set(false);
        render();
        host.open.set(true);
        render();
        await endFades();

        expect(host.open()).toBe(true);
        expect(dialogs()).toHaveLength(1);
        expect(host.results).toEqual(['template']);
    });

    it('opens a component again from its trigger during the exit', async () => {
        const host = fixture.componentInstance;
        const trigger = byId('component-trigger');
        click(trigger);
        await endFades();

        escape();
        click(trigger);
        await endFades();

        expect(dialogs()).toHaveLength(1);
        expect(trigger.getAttribute('aria-controls')).toBe(dialogs()[0]?.id);
        expect(host.results).toEqual(['component']);
    });
});
