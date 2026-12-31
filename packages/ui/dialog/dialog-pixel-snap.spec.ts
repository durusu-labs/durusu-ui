// @vitest-environment jsdom
//
// Animations are off, so an open completes at the next render and a close at once.

import { Component, TemplateRef, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MotionService } from '@durusu/base/motion';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogModule } from './dialog-module';
import { DialogContext } from './dialog-ref';
import { DialogService } from './dialog-service';

@Component({
    selector: 'durusu-snap-host',
    imports: [DialogModule],
    template: `<ng-template #body><h2 dialogTitle>Share</h2></ng-template>`
})
class SnapHost {
    readonly body = viewChild.required<TemplateRef<DialogContext>>('body');
}

describe('a dialog centred on a fraction of a pixel', () => {
    let fixture: ComponentFixture<SnapHost>;

    /** Opens a dialog whose pane the layout put at a place in the viewport. */
    const openAt = (left: number, top: number): HTMLElement => {
        const measure = HTMLElement.prototype.getBoundingClientRect;
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
            this: HTMLElement
        ) {
            return this.classList.contains('duc-dialog-pane')
                ? new DOMRect(left, top, 384, 240)
                : measure.call(this);
        });
        TestBed.inject(DialogService).open(fixture.componentInstance.body());
        fixture.detectChanges();
        TestBed.tick();
        const dialog = document.querySelector<HTMLElement>('.duc-dialog');
        if (!dialog) throw Error('No dialog');
        return dialog;
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [SnapHost],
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
        fixture = TestBed.createComponent(SnapHost);
        fixture.detectChanges();
    });

    afterEach(() => {
        TestBed.inject(DialogService).closeAll();
        fixture.destroy();
        vi.restoreAllMocks();
        document.body.replaceChildren();
    });

    it('is offset onto whole pixels', () => {
        const dialog = openAt(440.5, 280.5);

        expect(dialog.style.left).toBe('0.5px');
        expect(dialog.style.top).toBe('0.5px');
    });

    it('stays where it is on whole pixels', () => {
        const dialog = openAt(440, 280);

        expect(dialog.style.left).toBe('');
        expect(dialog.style.top).toBe('');
    });
});
