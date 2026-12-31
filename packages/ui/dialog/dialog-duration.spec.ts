// @vitest-environment jsdom
//
// Animations are off, so an open completes at the next render and a close at once.

import { Component, signal, TemplateRef, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MotionService } from '@durusu/base/motion';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DialogOptions } from './dialog-config';
import { DialogModule } from './dialog-module';
import { DialogContext } from './dialog-ref';
import { DialogService } from './dialog-service';

@Component({
    selector: 'durusu-duration-host',
    imports: [DialogModule],
    template: `
        <ng-template #body><h2 dialogTitle>Publish</h2></ng-template>
        <durusu-dialog [(open)]="open" enterDuration="400ms" [exitDuration]="150">
            <ng-template><h2 dialogTitle>Share</h2></ng-template>
        </durusu-dialog>
    `
})
class DurationHost {
    readonly body = viewChild.required<TemplateRef<DialogContext>>('body');
    readonly open = signal(false);
}

describe("a dialog's durations", () => {
    let fixture: ComponentFixture<DurationHost>;

    const ENTER = '--duc-dialog-enter-duration';
    const EXIT = '--duc-dialog-exit-duration';

    const render = () => {
        fixture.detectChanges();
        TestBed.tick();
    };
    const open = (options: DialogOptions = {}) => {
        TestBed.inject(DialogService).open(fixture.componentInstance.body(), options);
        render();
    };
    const styleOf = (selector: string) => {
        const element = document.querySelector<HTMLElement>(selector);
        if (!element) throw Error(`No ${selector}`);
        return element.style;
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [DurationHost],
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
        fixture = TestBed.createComponent(DurationHost);
        render();
    });

    afterEach(() => {
        TestBed.inject(DialogService).closeAll();
        fixture.destroy();
        document.body.replaceChildren();
    });

    it("leaves the theme's durations alone by default", () => {
        open();

        expect(styleOf('.duc-dialog-pane').getPropertyValue(ENTER)).toBe('');
        expect(styleOf('.duc-dialog-backdrop').getPropertyValue(EXIT)).toBe('');
    });

    it('sets them on the pane and on the scrim, which fades with it', () => {
        open({ enterDuration: '0.6s', exitDuration: '400ms' });

        for (const selector of ['.duc-dialog-pane', '.duc-dialog-backdrop']) {
            expect(styleOf(selector).getPropertyValue(ENTER)).toBe('max(1ms, 0.6s)');
            expect(styleOf(selector).getPropertyValue(EXIT)).toBe('max(1ms, 400ms)');
        }
    });

    it('reads a number as milliseconds, and keeps a transition for no time at all', () => {
        open({ enterDuration: 300, exitDuration: 0 });

        expect(styleOf('.duc-dialog-pane').getPropertyValue(ENTER)).toBe('max(1ms, 300ms)');
        expect(styleOf('.duc-dialog-pane').getPropertyValue(EXIT)).toBe('max(1ms, 0ms)');
    });

    it('takes them as inputs in a template', () => {
        fixture.componentInstance.open.set(true);
        render();

        expect(styleOf('.duc-dialog-pane').getPropertyValue(ENTER)).toBe('max(1ms, 400ms)');
        expect(styleOf('.duc-dialog-pane').getPropertyValue(EXIT)).toBe('max(1ms, 150ms)');
    });
});
