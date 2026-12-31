// @vitest-environment jsdom
//
// Animations are off, so an open completes at the next render and a close at once.

import { Component, TemplateRef, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MotionService } from '@durusu/base/motion';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DialogOptions } from './dialog-config';
import { DialogModule } from './dialog-module';
import { DialogContext, DialogRef } from './dialog-ref';
import { DialogService } from './dialog-service';

@Component({
    selector: 'durusu-scrim-host',
    imports: [DialogModule],
    template: `
        <ng-template #body>
            <h2 dialogTitle>Find</h2>
            <input id="inside" />
        </ng-template>
    `
})
class ScrimHost {
    readonly body = viewChild.required<TemplateRef<DialogContext>>('body');
}

describe('the scrim', () => {
    let fixture: ComponentFixture<ScrimHost>;

    const render = () => {
        fixture.detectChanges();
        TestBed.tick();
    };
    const open = (options: DialogOptions = {}): DialogRef => {
        const ref = TestBed.inject(DialogService).open(fixture.componentInstance.body(), options);
        render();
        return ref;
    };
    const dialogs = () => Array.from(document.querySelectorAll<HTMLElement>('.duc-dialog'));
    const backdrops = () =>
        Array.from(document.querySelectorAll<HTMLElement>('.dub-overlay__backdrop'));
    const escapeFrom = (target: EventTarget) => {
        target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        render();
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [ScrimHost],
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
        fixture = TestBed.createComponent(ScrimHost);
        render();
    });

    afterEach(() => {
        TestBed.inject(DialogService).closeAll();
        fixture.destroy();
        document.body.replaceChildren();
    });

    it('fades out under a dialog opened over it, and back once that one leaves', () => {
        open();
        const upper = open();
        const [lower, top] = backdrops();
        expect(lower?.classList).toContain('dub-overlay__backdrop--covered');
        expect(top?.classList).not.toContain('dub-overlay__backdrop--covered');

        upper.close();
        render();

        expect(backdrops()).toHaveLength(1);
        expect(lower?.classList).not.toContain('dub-overlay__backdrop--covered');
    });

    it('pulses a dialog that refuses to close, on a scrim click and on Escape', () => {
        open({ canDismiss: false });
        const dialog = dialogs()[0];

        backdrops()[0]?.click();
        render();
        expect(dialog?.classList).toContain('duc-dialog--refused');

        dialog?.classList.remove('duc-dialog--refused');
        escapeFrom(document.body);
        expect(dialog?.classList).toContain('duc-dialog--refused');
        expect(dialogs()).toHaveLength(1);
    });

    it('leaves a dialog that closes alone', () => {
        const ref = open();

        backdrops()[0]?.click();
        render();

        expect(ref.state()).not.toBe('open');
        expect(document.querySelector('.duc-dialog--refused')).toBeNull();
    });
});

describe('a dialog that is not modal', () => {
    let fixture: ComponentFixture<ScrimHost>;

    const render = () => {
        fixture.detectChanges();
        TestBed.tick();
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [ScrimHost],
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
        fixture = TestBed.createComponent(ScrimHost);
        render();
    });

    afterEach(() => {
        TestBed.inject(DialogService).closeAll();
        fixture.destroy();
        document.body.replaceChildren();
    });

    it('is a dialog with no scrim, and leaves the page in reach', () => {
        const page = document.body.appendChild(document.createElement('main'));
        TestBed.inject(DialogService).open(fixture.componentInstance.body(), { modal: false });
        render();
        const dialog = document.querySelector<HTMLElement>('.duc-dialog');

        expect(dialog?.getAttribute('role')).toBe('dialog');
        expect(dialog?.hasAttribute('aria-modal')).toBe(false);
        expect(document.querySelector('.dub-overlay__backdrop')).toBeNull();
        expect(page.inert).toBeFalsy();
    });

    it('takes Escape only from inside', () => {
        const ref = TestBed.inject(DialogService).open(fixture.componentInstance.body(), {
            modal: false
        });
        render();

        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        render();
        expect(ref.state()).toBe('open');

        document
            .getElementById('inside')
            ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        render();
        expect(ref.state()).not.toBe('open');
    });
});
