// @vitest-environment jsdom
//
// Animations are off, so an open completes at the next render and a close at once.

import { Component, inject, Provider, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MotionService } from '@durusu/base/motion';
import { required } from '@durusu/base/testing';
import { DIALOG_MESSAGE_WIDTH } from '@durusu/ui/dialog';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AlertDialog } from './alert-dialog';
import { provideAlertDialogLabels } from './alert-dialog-config';
import { AlertDialogModule } from './alert-dialog-module';
import { AlertDialogService } from './alert-dialog-service';

const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { animate: () => false, state: () => 'disabled', disabled: () => true }
};

@Component({
    selector: 'durusu-alert-dialog-test-host',
    imports: [AlertDialogModule],
    template: `
        <button id="trigger" [alertDialogTriggerFor]="discard">Close editor</button>
        <durusu-alert-dialog
            #discard="durusuAlertDialog"
            [(open)]="open"
            [data]="'Roadmap'"
            (closed)="results.push($event)"
        >
            <ng-template let-name>
                <h2 alertDialogTitle>Discard changes to {{ name }}?</h2>
                <p alertDialogDescription>Your edits will be lost.</p>
                <div alertDialogActions>
                    <button id="keep" alertDialogCancel>Keep editing</button>
                    <button id="save" [alertDialogAction]="'save'">Save</button>
                    <button id="discard" alertDialogAction>Discard</button>
                </div>
            </ng-template>
        </durusu-alert-dialog>

        <durusu-alert-dialog
            #focused="durusuAlertDialog"
            enterDuration="400ms"
            [exitDuration]="150"
        >
            <ng-template>
                <h2 alertDialogTitle>Publish?</h2>
                <button id="later" alertDialogCancel>Later</button>
                <button id="publish" alertDialogAction alertDialogInitialFocus>Publish</button>
            </ng-template>
        </durusu-alert-dialog>
    `
})
class AlertDialogTestHost {
    readonly alerts = inject(AlertDialogService);
    readonly open = signal(false);
    readonly results: unknown[] = [];
}

let fixture: ComponentFixture<AlertDialogTestHost>;
let host: AlertDialogTestHost;

function render(): void {
    fixture.detectChanges();
    TestBed.tick();
}

async function settle(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
    render();
}

const byId = (id: string) => required(document.getElementById(id), `#${id}`);
const dialogs = () => [...document.querySelectorAll<HTMLElement>('.duc-dialog')];
const dialog = () => required(dialogs().pop(), 'the alert dialog');
const pane = () =>
    required([...document.querySelectorAll<HTMLElement>('.dub-overlay__panel')].pop(), 'the pane');
const backdrop = () =>
    required(
        [...document.querySelectorAll<HTMLElement>('.dub-overlay__backdrop')].pop(),
        'the backdrop'
    );
const buttons = () => [...dialog().querySelectorAll<HTMLButtonElement>('button')];
const button = (text: string) =>
    required(
        buttons().find(each => each.textContent?.trim() === text),
        `the button ${text}`
    );

function click(element: HTMLElement): void {
    element.click();
    render();
}

function escape(): void {
    dialog().dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    );
    render();
}

function setup(providers: Provider[] = []): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
        imports: [AlertDialogTestHost],
        providers: [ANIMATIONS_OFF, ...providers]
    });
    fixture = TestBed.createComponent(AlertDialogTestHost);
    host = fixture.componentInstance;
    render();
}

beforeEach(() => setup());

afterEach(() => {
    fixture.destroy();
    document.body.replaceChildren();
});

describe('AlertDialogService', () => {
    it('confirm: a modal alertdialog, message-wide, named by its title and described by its message', () => {
        void host.alerts.confirm({
            title: 'Publish?',
            message: 'Everyone will see it.',
            confirmLabel: 'Publish'
        });
        render();
        const element = dialog();
        expect(element.getAttribute('role')).toBe('alertdialog');
        expect(element.getAttribute('aria-modal')).toBe('true');
        expect(pane().style.width).toBe(DIALOG_MESSAGE_WIDTH);
        expect(pane().classList.contains('duc-alert-dialog-pane')).toBe(true);
        const name = element.getAttribute('aria-labelledby') ?? '';
        expect(document.getElementById(name)?.textContent).toBe('Publish?');
        const description = element.getAttribute('aria-describedby') ?? '';
        expect(document.getElementById(description)?.textContent).toContain('Everyone');
        expect(element.querySelector('.duc-dialog__close')).toBeNull();
    });

    it('confirm: true to go ahead, false for Cancel and for Escape', async () => {
        let answer = host.alerts.confirm({ title: 'Publish?', confirmLabel: 'Publish' });
        render();
        expect(document.activeElement).toBe(button('Publish'));
        click(button('Publish'));
        await expect(answer).resolves.toBe(true);

        answer = host.alerts.confirm({ title: 'Publish?', confirmLabel: 'Publish' });
        render();
        click(button('Cancel'));
        await expect(answer).resolves.toBe(false);

        answer = host.alerts.confirm({ title: 'Publish?', confirmLabel: 'Publish' });
        render();
        escape();
        await expect(answer).resolves.toBe(false);
    });

    it('a click outside does not dismiss it', async () => {
        let settled = false;
        const answer = host.alerts.confirm({ title: 'Publish?', confirmLabel: 'Publish' });
        void answer.then(() => (settled = true));
        render();
        click(backdrop());
        await settle();
        expect(settled).toBe(false);
        expect(dialogs()).toHaveLength(1);
        click(button('Cancel'));
        await expect(answer).resolves.toBe(false);
    });

    it('confirm, destructive: the danger color, focus on Cancel, the action last', () => {
        void host.alerts.confirm({ title: 'Delete?', confirmLabel: 'Delete', destructive: true });
        render();
        expect(document.activeElement).toBe(button('Cancel'));
        expect(button('Delete').className).toContain('danger');
        expect(buttons().map(each => each.textContent?.trim())).toEqual(['Cancel', 'Delete']);
    });

    it('alert: one focused button, and it resolves however it closed', async () => {
        const done = host.alerts.alert({ title: 'Session expired', message: 'Sign in again.' });
        render();
        expect(buttons().map(each => each.textContent?.trim())).toEqual(['OK']);
        expect(document.activeElement).toBe(button('OK'));
        click(button('OK'));
        await expect(done).resolves.toBeUndefined();
    });

    it('takes a width it is given over the message width', () => {
        void host.alerts.alert({ title: 'Saved', width: '30rem' });
        render();
        expect(pane().style.width).toBe('30rem');
    });

    it('canDismiss: false refuses Escape too', async () => {
        let settled = false;
        const answer = host.alerts.confirm({
            title: 'Delete?',
            confirmLabel: 'Delete',
            canDismiss: false
        });
        void answer.then(() => (settled = true));
        render();
        escape();
        await settle();
        expect(settled).toBe(false);
        click(button('Delete'));
        await expect(answer).resolves.toBe(true);
    });

    it('takes its words from the labels', () => {
        fixture.destroy();
        setup([provideAlertDialogLabels({ ok: 'D’accord', cancel: 'Non' })]);
        void host.alerts.confirm({ title: 'Continuer ?', confirmLabel: 'Continuer' });
        render();
        expect(buttons().map(each => each.textContent?.trim())).toEqual(['Non', 'Continuer']);
        click(button('Non'));
        void host.alerts.alert({ title: 'Enregistré' });
        render();
        expect(buttons().map(each => each.textContent?.trim())).toEqual(['D’accord']);
    });
});

describe('<durusu-alert-dialog>', () => {
    it('opens from its trigger, with its data, and focus starts on Cancel', () => {
        const trigger = byId('trigger');
        expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        click(trigger);
        expect(host.open()).toBe(true);
        expect(dialog().getAttribute('role')).toBe('alertdialog');
        expect(dialog().textContent).toContain('Discard changes to Roadmap?');
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(trigger.getAttribute('aria-controls')).toBe(dialog().id);
        expect(document.activeElement).toBe(byId('keep'));
        const description = dialog().getAttribute('aria-describedby') ?? '';
        expect(document.getElementById(description)?.textContent).toBe('Your edits will be lost.');
    });

    it('emits true from the action, false from Cancel, and a bound value', async () => {
        host.open.set(true);
        render();
        click(byId('discard'));
        await settle();
        expect(host.open()).toBe(false);

        host.open.set(true);
        render();
        click(byId('keep'));
        await settle();

        host.open.set(true);
        render();
        click(byId('save'));
        await settle();
        expect(host.results).toEqual([true, false, 'save']);
    });

    it('stays open on a click outside, and Escape closes it with no answer', async () => {
        host.open.set(true);
        render();
        click(backdrop());
        await settle();
        expect(host.open()).toBe(true);
        escape();
        await settle();
        expect(host.open()).toBe(false);
        expect(host.results).toEqual([undefined]);
    });

    it('an element marked for it takes the first focus from Cancel, and durations are its own', () => {
        const focused = fixture.debugElement.children
            .map(child => child.componentInstance as unknown)
            .filter((each): each is AlertDialog => each instanceof AlertDialog)[1];
        required(focused, 'the second alert dialog').show();
        render();
        expect(document.activeElement).toBe(byId('publish'));
        const style = pane().style;
        expect(style.getPropertyValue('--duc-dialog-enter-duration')).toBe('max(1ms, 400ms)');
        expect(style.getPropertyValue('--duc-dialog-exit-duration')).toBe('max(1ms, 150ms)');
    });
});
