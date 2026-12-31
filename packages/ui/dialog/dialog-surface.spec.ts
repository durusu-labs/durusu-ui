// @vitest-environment jsdom
//
// Animations are off, so an open completes at the next render and a close at once.

import { Component, Provider, TemplateRef, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { required } from '@durusu/base/testing';
import { MotionService } from '@durusu/base/motion';
import { provideDialogConfig, provideDialogLabels } from './dialog-config';
import { DialogContext } from './dialog-ref';
import { DialogService } from './dialog-service';
import { DialogModule } from './dialog-module';

const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { animate: () => false, state: () => 'disabled', disabled: () => true }
};

@Component({
    selector: 'durusu-parts-host',
    imports: [DialogModule],
    template: `
        <ng-template #withFooter let-name let-ref="dialogRef">
            <h2 dialogTitle>Export {{ name }}</h2>
            <div dialogContent>Pick a format.</div>
            <div dialogFooter>
                <label id="remember"><input type="checkbox" /> Remember</label>
                <div dialogActions>
                    <button id="cancel" type="button" (click)="ref.close('by-ref')">Cancel</button>
                    <button type="button" [dialogClose]="'csv'">Export</button>
                </div>
            </div>
        </ng-template>
        <ng-template #flush>
            <h2 dialogTitle>Pick a person</h2>
            <div dialogContent flush>
                <input id="search" />
                <ul id="list">
                    <li>Ada</li>
                </ul>
            </div>
        </ng-template>
        <ng-template #headerClose>
            <div dialogHeader>
                <h2 dialogTitle>Inspector</h2>
                <button id="own-close" type="button" dialogClose aria-label="Close">x</button>
            </div>
            <div dialogContent>Body</div>
        </ng-template>
    `
})
class PartsHost {
    readonly withFooter =
        viewChild.required<TemplateRef<DialogContext<string, string>>>('withFooter');
    readonly flush = viewChild.required<TemplateRef<DialogContext>>('flush');
    readonly headerClose = viewChild.required<TemplateRef<DialogContext>>('headerClose');
}

describe('dialog parts', () => {
    let fixture: ComponentFixture<PartsHost>;

    const setup = (providers: Provider[] = []) => {
        TestBed.configureTestingModule({
            imports: [PartsHost],
            providers: [ANIMATIONS_OFF, ...providers]
        });
        fixture = TestBed.createComponent(PartsHost);
        render();
    };
    const render = () => {
        fixture.detectChanges();
        TestBed.tick();
    };
    const service = () => TestBed.inject(DialogService);
    const dialog = () => required(document.querySelector<HTMLElement>('.duc-dialog'), 'the dialog');
    const closeButton = () => dialog().querySelector<HTMLButtonElement>('.duc-dialog__close');

    afterEach(() => {
        fixture.destroy();
        document.body.replaceChildren();
    });

    it('lays out a footer, with its actions, and gives the template its ref', async () => {
        setup();
        const ref = service().open(fixture.componentInstance.withFooter(), { data: 'Q4' });
        render();
        const footer = required(dialog().querySelector('.duc-dialog__footer'), 'the footer');
        expect(footer.querySelector('#remember')).not.toBeNull();
        expect(footer.querySelector('.duc-dialog__actions')).not.toBeNull();
        expect(dialog().textContent).toContain('Export Q4');
        required(dialog().querySelector<HTMLElement>('#cancel'), 'cancel').click();
        await expect(ref.closed).resolves.toBe('by-ref');
    });

    it('marks flush content, which draws no scroll rules', () => {
        setup();
        service().open(fixture.componentInstance.flush());
        render();
        const content = required(
            dialog().querySelector<HTMLElement>('.duc-dialog__content'),
            'the content'
        );
        expect(content.classList).toContain('duc-dialog__content--flush');
        Object.defineProperty(content, 'scrollHeight', { value: 900, configurable: true });
        Object.defineProperty(content, 'clientHeight', { value: 300, configurable: true });
        content.dispatchEvent(new Event('scroll'));
        render();
        expect(dialog().classList).not.toContain('duc-dialog--content-below');
    });

    it('draws a close button, after the content in the tab order, unless told not to', () => {
        setup();
        const ref = service().open(fixture.componentInstance.flush());
        render();
        const surface = required(dialog().querySelector('.duc-dialog__surface'), 'the surface');
        expect(surface.lastElementChild).toBe(closeButton());
        ref.close();
        render();

        service().open(fixture.componentInstance.flush(), { showCloseButton: false });
        render();
        expect(closeButton()).toBeNull();
    });

    it('draws no close button on a dialog that nothing dismisses, or on a question', () => {
        setup();
        const ref = service().open(fixture.componentInstance.flush(), { canDismiss: false });
        render();
        expect(closeButton()).toBeNull();
        ref.close();
        render();

        void service().prompt({ title: 'Name the board', label: 'Name', confirmLabel: 'Save' });
        render();
        expect(closeButton()).toBeNull();
    });

    it('draws a close button that dismisses, named by the labels', async () => {
        setup([provideDialogLabels({ close: 'Fermer' })]);
        const ref = service().open(fixture.componentInstance.flush(), { showCloseButton: true });
        render();
        const button = required(closeButton(), 'the close button');
        expect(button.getAttribute('aria-label')).toBe('Fermer');
        expect(dialog().querySelector('.duc-dialog__surface--closable')).not.toBeNull();
        button.click();
        render();
        await expect(ref.closed).resolves.toBeUndefined();
    });

    it('draws its close button as a medium text Button, named by closeLabel first', () => {
        setup([provideDialogLabels({ close: 'Fermer' })]);
        service().open(fixture.componentInstance.flush(), {
            showCloseButton: true,
            closeLabel: 'Close the editor'
        });
        render();
        const button = required(closeButton(), 'the close button');
        expect(button.getAttribute('aria-label')).toBe('Close the editor');
        expect(button.classList).toContain('duc-button');
        expect(button.classList).toContain('duc-button--text');
    });

    it('asks canDismiss before its close button closes', () => {
        setup();
        service().open(fixture.componentInstance.flush(), {
            canDismiss: () => false
        });
        render();
        required(closeButton(), 'the close button').click();
        render();
        expect(document.querySelector('.duc-dialog')).not.toBeNull();
    });

    it('takes showCloseButton from the config, and steps aside for a close in the header', () => {
        setup([provideDialogConfig({ showCloseButton: true })]);
        service().open(fixture.componentInstance.headerClose());
        render();
        expect(dialog().querySelector('#own-close')).not.toBeNull();
        expect(closeButton()).toBeNull();
    });
});
