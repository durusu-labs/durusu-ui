// @vitest-environment jsdom
//
// Animations are off, so an open completes at the next render and a close at once.

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import {
    Component,
    Directive,
    inject,
    InjectionToken,
    Injector,
    Provider,
    signal,
    TemplateRef,
    viewChild
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { required } from '@durusu/base/testing';
import { MotionService } from '@durusu/base/motion';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { DialogContext, DialogRef, injectDialogData } from './dialog-ref';
import {
    DialogActions,
    DialogClose,
    DialogContent,
    DialogHeader,
    DialogInitialFocus,
    DialogTitle
} from './dialog-content';
import { Dialog } from './dialog';
import { DialogTrigger } from './dialog-trigger';
import { DialogMaximize } from './dialog-maximize';
import { DialogOptions, provideDialogConfig, provideDialogLabels } from './dialog-config';
import { DialogModule } from './dialog-module';
import { DIALOG_MESSAGE_WIDTH, DIALOG_VIEWPORT_MARGIN, DialogService } from './dialog-service';

const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { animate: () => false, state: () => 'disabled', disabled: () => true }
};

const DURUSU_GREETING = new InjectionToken<string>('DURUSU_GREETING');

interface RenameData {
    name: string;
}

@Component({
    selector: 'durusu-rename-dialog',
    imports: [DialogTitle, DialogContent, DialogActions, DialogClose],
    template: `
        <h2 dialogTitle>Rename {{ data.name }}</h2>
        <div dialogContent>
            <input id="name" [value]="data.name" />
            <p id="greeting">{{ greeting }}</p>
        </div>
        <div dialogActions align="start">
            <button id="cancel" dialogClose>Cancel</button>
            <button id="save" [dialogClose]="'saved'">Save</button>
        </div>
    `
})
class RenameDialog {
    readonly data = injectDialogData<RenameData>();
    readonly ref = inject<DialogRef<string>>(DialogRef);
    readonly greeting = inject(DURUSU_GREETING, { optional: true }) ?? '';
}

@Component({
    selector: 'durusu-focus-dialog',
    imports: [DialogContent, DialogInitialFocus],
    template: `
        <div dialogContent>
            <button id="first">First</button>
            <button id="preferred" dialogInitialFocus>Preferred</button>
            <button id="last">Last</button>
        </div>
    `
})
class FocusDialog {}

@Component({
    selector: 'durusu-plain-dialog',
    template: '<p>Nothing to focus.</p>'
})
class PlainDialog {}

@Component({
    selector: 'durusu-disabled-focus-dialog',
    imports: [DialogInitialFocus],
    template: `
        <button id="enabled">Enabled</button>
        <button id="disabled" disabled dialogInitialFocus>Disabled</button>
    `
})
class DisabledFocusDialog {}

@Component({
    selector: 'durusu-header-dialog',
    imports: [DialogHeader, DialogTitle, DialogClose],
    template: `
        <header dialogHeader>
            <h2 dialogTitle>Settings</h2>
            <button dialogClose aria-label="Close">×</button>
        </header>
    `
})
class HeaderDialog {}

@Component({
    selector: 'durusu-window-dialog',
    imports: [DialogHeader, DialogTitle, DialogClose, DialogMaximize],
    template: `
        <header dialogHeader>
            <h2 dialogTitle class="window-title">Report</h2>
            <!-- It names itself from the labels. -->
            <!-- eslint-disable-next-line @angular-eslint/template/elements-content -->
            <button id="maximize" dialogMaximize></button>
            <button id="close" dialogClose aria-label="Close">×</button>
        </header>
        <p>Body</p>
    `
})
class WindowDialog {}

@Component({
    selector: 'durusu-declarative-host',
    imports: [Dialog, DialogTrigger, DialogTitle, DialogClose, DialogContent],
    template: `
        <button
            id="service-trigger"
            [dialogTriggerFor]="plain"
            [dialogTriggerOptions]="{ width: '40rem' }"
            (dialogClosed)="fromTrigger.set($event)"
        >
            Plain
        </button>
        @if (shown()) {
            <button id="trigger" [dialogTriggerFor]="rename">Rename</button>
            <durusu-dialog
                #rename="durusuDialog"
                [(open)]="open"
                width="24rem"
                [data]="'Roadmap'"
                (closed)="results.push($event)"
            >
                <ng-template let-name let-ref="dialogRef">
                    <h2 dialogTitle>Rename {{ name }}</h2>
                    <p dialogContent class="greeting">{{ greeting }}</p>
                    <button id="cancel" dialogClose>Cancel</button>
                    <button id="save" [dialogClose]="'saved'">Save</button>
                </ng-template>
            </durusu-dialog>
        }
    `,
    providers: [{ provide: DURUSU_GREETING, useValue: 'from the declaring host' }]
})
class DeclarativeHost {
    readonly open = signal(false);
    readonly shown = signal(true);
    readonly results: unknown[] = [];
    readonly fromTrigger = signal<unknown>('unset');
    readonly greeting = inject(DURUSU_GREETING);
    readonly plain = PlainDialog;
}

/** Exposes the injector of the element it sits on. */
@Directive({ selector: '[injectorProbe]' })
class InjectorProbe {
    readonly injector = inject(Injector);
}

@Component({
    selector: 'durusu-dialog-test-host',
    imports: [InjectorProbe, DialogTitle, DialogContent, DialogClose],
    template: `
        <button id="opener">Open</button>
        <div dir="rtl"><span injectorProbe></span></div>
        <ng-template #confirm let-data let-ref="dialogRef">
            <h2 dialogTitle>Delete {{ data }}?</h2>
            <p dialogContent>This cannot be undone.</p>
            <button id="keep" dialogClose>Keep</button>
            <button id="delete" (click)="ref.close(true)">Delete</button>
        </ng-template>
    `,
    providers: [{ provide: DURUSU_GREETING, useValue: 'from the host' }]
})
class DialogTestHost {
    readonly dialogs = inject(DialogService);
    readonly injector = inject(Injector);
    readonly rtl = viewChild.required(InjectorProbe);
    readonly confirm = viewChild.required<TemplateRef<DialogContext<string, boolean>>>('confirm');
}

let fixture: ComponentFixture<DialogTestHost>;
let host: DialogTestHost;

function render(): void {
    fixture.detectChanges();
    TestBed.tick();
}

function byId(id: string): HTMLElement {
    return required(document.getElementById(id), `#${id}`);
}

/** The item at an index, counting back from the end for a negative one. */
function nth<Item>(list: readonly Item[], index: number): Item | undefined {
    return list[index < 0 ? list.length + index : index];
}

const dialogs = () => [...document.querySelectorAll<HTMLElement>('.duc-dialog')];
const backdrops = () => [...document.querySelectorAll<HTMLElement>('.dub-overlay__backdrop')];

function dialog(index = -1): HTMLElement {
    return required(nth(dialogs(), index), 'the dialog');
}

function pane(index = -1): HTMLElement {
    return required(
        nth([...document.querySelectorAll<HTMLElement>('.dub-overlay__panel')], index),
        'the pane'
    );
}

function backdrop(index = -1): HTMLElement {
    return required(nth(backdrops(), index), 'the backdrop');
}

function key(target: Element, name: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
        ...init
    });
    target.dispatchEvent(event);
    render();
    return event;
}

function click(element: HTMLElement): void {
    element.click();
    render();
}

/** Settles awaited dismissal guards. */
async function flush(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
    render();
}

function openRename(options: DialogOptions<RenameData> = {}): DialogRef<string> {
    const ref = host.dialogs.open<string, RenameData>(RenameDialog, {
        data: { name: 'Roadmap' },
        ...options
    });
    render();
    return ref;
}

function setup(providers: Provider[] = []): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
        imports: [DialogTestHost],
        providers: [ANIMATIONS_OFF, ...providers]
    });
    fixture = TestBed.createComponent(DialogTestHost);
    host = fixture.componentInstance;
    render();
}

beforeEach(() => setup());

afterEach(() => {
    fixture.destroy();
    document.body.replaceChildren();
});

describe('opening', () => {
    it('renders the content in a modal dialog over a backdrop', () => {
        openRename();

        expect(dialog().getAttribute('role')).toBe('dialog');
        expect(dialog().getAttribute('aria-modal')).toBe('true');
        expect(byId('name')).toBeTruthy();
        expect(backdrops().length).toBe(1);
        expect(pane().classList.contains('duc-dialog-pane')).toBe(true);
        expect(backdrop().classList).toContain('dub-overlay__backdrop--dim');
        // The scrim takes the dialog's colour and durations from this class.
        expect(backdrop().classList).toContain('duc-dialog-backdrop');
    });

    it('styles the dialog open from its first phase, so that its entrance runs', () => {
        openRename();
        expect(dialog().classList).toContain('duc-dialog--open');
        expect(dialog().querySelector('.duc-dialog__surface')).not.toBeNull();
    });

    it('injects the data and the ref', () => {
        const ref = openRename();
        expect(dialog().querySelector('.duc-dialog__title')?.textContent).toContain('Roadmap');
        expect(ref.id).toBe(dialog().id);
    });

    it('names itself from its title', () => {
        openRename();
        const title = dialog().querySelector('.duc-dialog__title');
        expect(title?.id).toBe(`${dialog().id}-title`);
        expect(dialog().getAttribute('aria-labelledby')).toBe(title?.id);
    });

    it('lays a title row out as its own part', () => {
        host.dialogs.open(HeaderDialog);
        render();
        const header = dialog().querySelector('header');
        expect(header?.classList).toContain('duc-dialog__header');
        expect(dialog().getAttribute('aria-labelledby')).toBe(header?.querySelector('h2')?.id);
    });

    it('prefers a configured name over the title', () => {
        openRename({ ariaLabel: 'Rename board' });
        expect(dialog().getAttribute('aria-label')).toBe('Rename board');
        expect(dialog().hasAttribute('aria-labelledby')).toBe(false);
    });

    it('describes an alert dialog by its content', () => {
        host.dialogs.open(host.confirm(), { role: 'alertdialog', data: 'notes.md' });
        render();

        expect(dialog().getAttribute('role')).toBe('alertdialog');
        const message = dialog().querySelector('.duc-dialog__content');
        expect(message?.textContent).toContain('cannot be undone');
        expect(dialog().getAttribute('aria-describedby')).toBe(message?.id);
    });

    it('leaves a plain dialog undescribed unless told', () => {
        openRename();
        expect(dialog().hasAttribute('aria-describedby')).toBe(false);
        fixture.destroy();
        setup();
        openRename({ ariaDescribedby: 'help' });
        expect(dialog().getAttribute('aria-describedby')).toBe('help');
    });

    it('renders a template with the data and the ref as context', async () => {
        const ref = host.dialogs.open<boolean, string>(host.confirm(), { data: 'notes.md' });
        render();

        expect(dialog().textContent).toContain('Delete notes.md?');
        click(byId('delete'));
        expect(await ref.closed).toBe(true);
    });

    it('resolves content dependencies from the given injector', () => {
        openRename({ injector: host.injector });
        expect(byId('greeting').textContent).toBe('from the host');
    });

    it('takes the direction of the injector it opens with', () => {
        openRename({ injector: host.rtl().injector });
        expect(pane().closest('[dir]')?.getAttribute('dir')).toBe('rtl');
    });

    it('makes the page inert while open', () => {
        const page: HTMLElement = fixture.nativeElement;
        openRename();
        expect(page.inert).toBe(true);
        click(byId('cancel'));
        expect(page.inert).toBe(false);
    });
});

describe('closing', () => {
    it('resolves with the bound result and removes the dialog', async () => {
        const ref = openRename();
        click(byId('save'));

        expect(await ref.closed).toBe('saved');
        expect(dialogs().length).toBe(0);
        // The scrim leaves with the dialog, or fades out on its own.
        expect(
            backdrops().some(each => each.classList.contains('dub-overlay__backdrop--visible'))
        ).toBe(false);
    });

    it('resolves undefined from a bare close', async () => {
        const ref = openRename();
        click(byId('cancel'));
        expect(await ref.closed).toBeUndefined();
    });

    it('closes once', async () => {
        const ref = openRename();
        ref.close('first');
        ref.close('second');
        render();
        expect(await ref.closed).toBe('first');
    });

    it('marks close buttons as buttons, so they never submit a form', () => {
        openRename();
        expect(byId('cancel').getAttribute('type')).toBe('button');
    });

    it('dismisses on Escape', async () => {
        const ref = openRename();
        const event = key(byId('name'), 'Escape');

        expect(event.defaultPrevented).toBe(true);
        expect(await ref.closed).toBeUndefined();
        expect(dialogs().length).toBe(0);
    });

    it('leaves Escape alone with a modifier or once handled', () => {
        openRename();
        key(byId('name'), 'Escape', { shiftKey: true });
        const handled = new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true
        });
        handled.preventDefault();
        byId('name').dispatchEvent(handled);
        render();

        expect(dialogs().length).toBe(1);
    });

    it('dismisses on a backdrop click', async () => {
        const ref = openRename();
        click(backdrop());
        expect(await ref.closed).toBeUndefined();
    });

    it('closes every dialog with closeAll', () => {
        openRename();
        openRename();
        host.dialogs.closeAll();
        render();
        expect(dialogs().length).toBe(0);
    });
});

describe('dismissal guard', () => {
    it('blocks Escape and the backdrop, never close()', async () => {
        const ref = openRename({ canDismiss: false });
        key(byId('name'), 'Escape');
        click(backdrop());
        expect(dialogs().length).toBe(1);

        click(byId('save'));
        expect(await ref.closed).toBe('saved');
    });

    it('asks a function, which may answer later', async () => {
        let answer: (value: boolean) => void = () => {};
        let asked = 0;
        const ref = openRename({
            canDismiss: () => {
                asked++;
                return new Promise<boolean>(resolve => (answer = resolve));
            }
        });

        key(byId('name'), 'Escape');
        // A second request while the first is pending is the same request.
        click(backdrop());
        expect(asked).toBe(1);

        answer(false);
        await flush();
        expect(dialogs().length).toBe(1);

        key(byId('name'), 'Escape');
        answer(true);
        await flush();
        expect(await ref.closed).toBeUndefined();
    });

    it('is asked by dismiss(), for a Cancel button', async () => {
        const ref = openRename({ canDismiss: false });
        ref.dismiss();
        render();
        expect(dialogs().length).toBe(1);

        ref.canDismiss = true;
        ref.dismiss();
        render();
        expect(await ref.closed).toBeUndefined();
    });

    it('can be changed by the content while open', () => {
        const ref = openRename();
        ref.canDismiss = false;
        key(byId('name'), 'Escape');
        expect(dialogs().length).toBe(1);
    });
});

describe('focus', () => {
    it('moves to the first tabbable element', () => {
        openRename();
        expect(document.activeElement?.id).toBe('name');
    });

    it('prefers the element marked dialogInitialFocus', () => {
        host.dialogs.open(FocusDialog);
        render();
        expect(document.activeElement?.id).toBe('preferred');
    });

    it('falls back to the first tabbable when the marked element cannot take focus', () => {
        host.dialogs.open(DisabledFocusDialog);
        render();
        expect(document.activeElement?.id).toBe('enabled');
    });

    it('moves to the dialog itself when asked, or when nothing inside is tabbable', () => {
        openRename({ autoFocus: 'dialog' });
        expect(document.activeElement).toBe(dialog());

        host.dialogs.open(PlainDialog);
        render();
        expect(document.activeElement).toBe(dialog());
    });

    it('stays put when autoFocus is false', () => {
        const opener = byId('opener');
        opener.focus();
        openRename({ autoFocus: false });
        expect(dialog().contains(document.activeElement)).toBe(false);
    });

    it('returns to the element focused before opening', () => {
        const opener = byId('opener');
        opener.focus();
        openRename();
        click(byId('cancel'));
        expect(document.activeElement).toBe(opener);
    });

    it('does not return when told not to', () => {
        byId('opener').focus();
        openRename({ restoreFocus: false });
        click(byId('cancel'));
        expect(document.activeElement).not.toBe(byId('opener'));
    });

    it('wraps Tab inside the dialog', () => {
        host.dialogs.open(FocusDialog, { showCloseButton: false });
        render();
        byId('last').focus();
        const event = key(byId('last'), 'Tab');

        expect(event.defaultPrevented).toBe(true);
        expect(document.activeElement?.id).toBe('first');
    });
});

describe('stacking', () => {
    it('keeps only the top dialog interactive, and Escape reaches only it', () => {
        openRename();
        const lower = dialog();
        host.dialogs.open(FocusDialog);
        render();

        expect(pane(0).inert).toBe(true);
        key(byId('first'), 'Escape');
        expect(dialogs()).toEqual([lower]);
        expect(pane(0).inert).toBe(false);
    });

    it('returns focus down the stack', () => {
        openRename();
        const name = byId('name');
        host.dialogs.open(FocusDialog);
        render();
        key(byId('first'), 'Escape');

        expect(document.activeElement).toBe(name);
    });

    it('leaves focus alone when a lower dialog closes under another', () => {
        byId('opener').focus();
        const lower = openRename();
        host.dialogs.open(FocusDialog);
        render();
        lower.close();
        render();

        expect(document.activeElement?.id).toBe('preferred');
    });
});

describe('layout', () => {
    it('centers by default and pins to a named anchor, the theme’s margin from the edge', () => {
        openRename({ position: 'top-center' });
        expect(pane().style.getPropertyValue('inset-block-start')).toBe(DIALOG_VIEWPORT_MARGIN);
        expect(pane().style.getPropertyValue('margin-inline-start')).toBe('auto');
    });

    it('takes explicit offsets', () => {
        openRename({ position: { top: '12vh' } });
        expect(pane().style.getPropertyValue('inset-block-start')).toBe('12vh');
    });

    it('sizes the pane', () => {
        openRename({ width: '40rem', maxHeight: '60vh' });
        expect(pane().style.width).toBe('40rem');
        expect(pane().style.maxHeight).toBe('60vh');
    });

    it('adds pane and backdrop classes', () => {
        openRename({ panelClass: 'wide', backdropClass: 'blurred' });
        expect(pane().classList.contains('wide')).toBe(true);
        expect(backdrop().classList.contains('blurred')).toBe(true);
        expect(backdrop().classList.contains('duc-dialog-backdrop')).toBe(true);
    });

    it('aligns the actions', () => {
        openRename();
        const actions = dialog().querySelector('.duc-dialog__actions');
        expect(actions?.classList.contains('duc-dialog__actions--align-start')).toBe(true);
    });
});

describe('configuration', () => {
    it('takes defaults from the injector the dialog opens in', () => {
        fixture.destroy();
        setup([provideDialogConfig({ role: 'alertdialog', panelClass: 'app-dialog' })]);
        openRename();

        expect(dialog().getAttribute('role')).toBe('alertdialog');
        expect(pane().classList.contains('app-dialog')).toBe(true);
    });

    it('lets each call override the defaults, ignoring undefined', () => {
        fixture.destroy();
        setup([provideDialogConfig({ role: 'alertdialog' })]);
        openRename({ role: 'dialog', panelClass: undefined });
        expect(dialog().getAttribute('role')).toBe('dialog');
    });
});

describe('DialogModule', () => {
    it('brings the content parts a dialog renders', async () => {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({ imports: [DialogTestHost], providers: [ANIMATIONS_OFF] });
        TestBed.overrideComponent(RenameDialog, { set: { imports: [DialogModule] } });
        fixture = TestBed.createComponent(DialogTestHost);
        host = fixture.componentInstance;
        render();
        const ref = openRename();
        expect(dialog().querySelector('.duc-dialog__title')?.textContent).toContain('Roadmap');
        expect(dialog().querySelector('.duc-dialog__content')).not.toBeNull();
        click(byId('save'));
        await expect(ref.closed).resolves.toBe('saved');
    });
});

/** A `matchMedia` that answers `matches`, and changes when told. */
function fakeMedia(matches: boolean) {
    const listeners = new Set<() => void>();
    const query = {
        matches,
        addEventListener: (_: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: () => void) => listeners.delete(listener)
    };
    const view = window as unknown as { matchMedia?: unknown };
    const before = view.matchMedia;
    const media = vi.fn(() => query);
    view.matchMedia = media;
    return {
        media,
        listeners,
        change(next: boolean) {
            query.matches = next;
            for (const listener of listeners) listener();
            render();
        },
        restore: () => (view.matchMedia = before)
    };
}

function title(): HTMLElement {
    return required(dialog().querySelector<HTMLElement>('.window-title'), 'the title');
}

function pointer(target: Element, type: string, clientX: number, clientY: number): MouseEvent {
    const event = new MouseEvent(type, {
        button: 0,
        clientX,
        clientY,
        bubbles: true,
        cancelable: true
    });
    target.dispatchEvent(event);
    render();
    return event;
}

describe('width', () => {
    it("sets the pane's width inline, freed from the content-sized maximum", () => {
        openRename({ width: '40rem' });
        expect(pane().style.width).toBe('40rem');
        expect(pane().classList).toContain('duc-dialog-pane--fixed-width');
    });

    it('unset, leaves the pane to its content', () => {
        openRename();
        expect(pane().style.width).toBe('');
        expect(pane().classList).not.toContain('duc-dialog-pane--fixed-width');
    });
});

describe('full screen', () => {
    it('fills the screen when told', () => {
        openRename({ fullscreen: true });
        expect(dialog().classList).toContain('duc-dialog--fullscreen');
    });

    it('auto: where the media query holds, followed as it changes', () => {
        const media = fakeMedia(true);
        try {
            openRename({ fullscreen: 'auto' });
            expect(media.media).toHaveBeenCalledWith('(max-width: 37.49em)');
            expect(dialog().classList).toContain('duc-dialog--fullscreen');
            media.change(false);
            expect(dialog().classList).not.toContain('duc-dialog--fullscreen');
            media.change(true);
            expect(dialog().classList).toContain('duc-dialog--fullscreen');
        } finally {
            media.restore();
        }
    });

    it('auto, with a query of its own; and stops listening once closed', async () => {
        const media = fakeMedia(false);
        try {
            const ref = openRename({ fullscreen: 'auto', fullscreenMedia: '(max-width: 40rem)' });
            expect(media.media).toHaveBeenCalledWith('(max-width: 40rem)');
            expect(dialog().classList).not.toContain('duc-dialog--fullscreen');
            expect(media.listeners.size).toBe(1);
            ref.close();
            await ref.closed;
            render();
            expect(media.listeners.size).toBe(0);
        } finally {
            media.restore();
        }
    });

    it('never, by default, and wherever the screen cannot be asked', () => {
        openRename({ fullscreen: 'auto' });
        expect(dialog().classList).not.toContain('duc-dialog--fullscreen');
    });
});

describe('maximizing', () => {
    function openWindow(options: DialogOptions = {}): void {
        host.dialogs.open(WindowDialog, options);
        render();
    }

    it('is a toggle button, named and pressed while maximized', () => {
        openWindow();
        const button = byId('maximize');
        expect(button.getAttribute('type')).toBe('button');
        expect(button.getAttribute('aria-label')).toBe('Maximize');
        expect(button.getAttribute('aria-pressed')).toBe('false');
        expect(button.querySelector('svg')).not.toBeNull();
        click(button);
        expect(button.getAttribute('aria-pressed')).toBe('true');
        expect(dialog().classList).toContain('duc-dialog--maximized');
        click(button);
        expect(dialog().classList).not.toContain('duc-dialog--maximized');
    });

    it('takes its name from the labels', () => {
        fixture.destroy();
        setup([provideDialogLabels({ maximize: 'Agrandir' })]);
        openWindow();
        expect(byId('maximize').getAttribute('aria-label')).toBe('Agrandir');
    });

    it('opens maximized when asked', () => {
        openWindow({ maximized: true });
        expect(dialog().classList).toContain('duc-dialog--maximized');
        expect(byId('maximize').getAttribute('aria-pressed')).toBe('true');
    });

    it('maximizes on a double-click on the header, not on its buttons', () => {
        openWindow();
        title().dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        render();
        expect(dialog().classList).toContain('duc-dialog--maximized');
        byId('close').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        render();
        expect(dialog().classList).toContain('duc-dialog--maximized');
    });

    it('leaves a double-click alone with no button to maximize', () => {
        host.dialogs.open(HeaderDialog);
        render();
        dialog()
            .querySelector('.duc-dialog__title')
            ?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        render();
        expect(dialog().classList).not.toContain('duc-dialog--maximized');
    });

    it('is gone while the dialog fills the screen anyway', () => {
        openWindow({ fullscreen: true });
        expect(byId('maximize').hidden).toBe(true);
        expect(dialog().classList).not.toContain('duc-dialog--maximized');
    });
});

describe('dragging', () => {
    function openWindow(options: DialogOptions = {}): void {
        host.dialogs.open(WindowDialog, { draggable: true, ...options });
        render();
    }

    it('marks its header as a handle only when draggable', () => {
        openWindow({ draggable: false });
        expect(dialog().classList).not.toContain('duc-dialog--draggable');
        host.dialogs.closeAll();
        render();
        openWindow();
        expect(dialog().classList).toContain('duc-dialog--draggable');
    });

    it('moves the pane with the pointer, over its placement', () => {
        openWindow();
        const down = pointer(title(), 'pointerdown', 10, 10);
        expect(down.defaultPrevented).toBe(true);
        expect(dialog().classList).toContain('duc-dialog--dragging');
        pointer(title(), 'pointermove', 110, 60);
        expect(pane().style.getPropertyValue('left')).toBe('100px');
        expect(pane().style.getPropertyValue('top')).toBe('50px');
        expect(pane().style.getPropertyPriority('left')).toBe('important');
        expect(pane().style.getPropertyValue('right')).toBe('auto');
        pointer(title(), 'pointerup', 110, 60);
        expect(dialog().classList).not.toContain('duc-dialog--dragging');
        pointer(title(), 'pointermove', 300, 300);
        expect(pane().style.getPropertyValue('left')).toBe('100px');
    });

    it('keeps it in the viewport', () => {
        openWindow();
        pointer(title(), 'pointerdown', 10, 10);
        pointer(title(), 'pointermove', -500, 99_999);
        expect(pane().style.getPropertyValue('left')).toBe('0px');
        expect(pane().style.getPropertyValue('top')).toBe(`${window.innerHeight}px`);
    });

    it('does not drag from the header’s buttons, nor when not draggable', () => {
        openWindow();
        pointer(byId('close'), 'pointerdown', 10, 10);
        pointer(byId('close'), 'pointermove', 50, 50);
        expect(pane().style.getPropertyValue('left')).toBe('');
        host.dialogs.closeAll();
        render();
        openWindow({ draggable: false });
        pointer(title(), 'pointerdown', 10, 10);
        pointer(title(), 'pointermove', 50, 50);
        expect(pane().style.getPropertyValue('left')).toBe('');
    });

    it('lets a maximized dialog fill the viewport, then goes back to where it was dragged', () => {
        openWindow();
        pointer(title(), 'pointerdown', 0, 0);
        pointer(title(), 'pointermove', 40, 30);
        pointer(title(), 'pointerup', 40, 30);
        click(byId('maximize'));
        expect(pane().style.getPropertyValue('left')).toBe('');
        expect(dialog().classList).not.toContain('duc-dialog--draggable');
        click(byId('maximize'));
        expect(pane().style.getPropertyValue('left')).toBe('40px');
    });
});

describe('prompt', () => {
    const buttons = () => [...dialog().querySelectorAll<HTMLButtonElement>('button')];
    const button = (text: string) =>
        required(
            buttons().find(each => each.textContent?.trim() === text),
            `the button ${text}`
        );

    it('prompt: the text typed, once valid; null for Cancel', async () => {
        let answer = host.dialogs.prompt({
            title: 'Rename',
            label: 'Name',
            value: 'Q4',
            required: true,
            confirmLabel: 'Rename',
            validate: value => (value.includes('/') ? 'No slashes.' : null)
        });
        render();
        expect(dialog().getAttribute('role')).toBe('dialog');
        expect(pane().style.width).toBe(DIALOG_MESSAGE_WIDTH);
        const field = required(dialog().querySelector<HTMLInputElement>('input'), 'the field');
        expect(document.activeElement).toBe(field);
        expect(field.value).toBe('Q4');

        const type = (text: string) => {
            field.value = text;
            field.dispatchEvent(new Event('input', { bubbles: true }));
            render();
        };
        type('');
        click(button('Rename'));
        expect(dialogs()).toHaveLength(1);
        expect(dialog().textContent).toContain('Enter a value.');
        expect(field.getAttribute('aria-invalid')).toBe('true');

        type('a/b');
        click(button('Rename'));
        expect(dialog().textContent).toContain('No slashes.');

        type('Q5');
        field.form?.requestSubmit();
        render();
        await expect(answer).resolves.toBe('Q5');

        answer = host.dialogs.prompt({ title: 'Rename', label: 'Name', confirmLabel: 'Rename' });
        render();
        click(button('Cancel'));
        await expect(answer).resolves.toBeNull();
    });

    it('takes its words from the labels', () => {
        fixture.destroy();
        setup([provideDialogLabels({ cancel: 'Non' })]);
        void host.dialogs.prompt({ title: 'Nom', label: 'Nom', confirmLabel: 'Continuer' });
        render();
        expect(buttons().map(each => each.textContent?.trim())).toEqual(['Non', 'Continuer']);
    });

    it('a scrim click is refused with closeOnBackdropClick off, and Escape still closes', async () => {
        const ref = openRename({ closeOnBackdropClick: false });
        click(backdrop());
        expect(ref.state()).toBe('open');
        key(dialog(), 'Escape');
        await expect(ref.closed).resolves.toBeUndefined();
    });
});

describe('<durusu-dialog>', () => {
    let declared: ComponentFixture<DeclarativeHost>;

    function mount(): DeclarativeHost {
        fixture.destroy();
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            imports: [DeclarativeHost],
            providers: [ANIMATIONS_OFF]
        });
        declared = TestBed.createComponent(DeclarativeHost);
        fixture = declared as unknown as ComponentFixture<DialogTestHost>;
        declared.detectChanges();
        TestBed.tick();
        return declared.componentInstance;
    }

    it('opens while open is true, its template with its data and its providers', () => {
        const page = mount();
        expect(dialogs()).toHaveLength(0);
        expect(document.querySelector('durusu-dialog')?.hasAttribute('hidden')).toBe(true);
        page.open.set(true);
        render();
        expect(dialog().querySelector('.duc-dialog__title')?.textContent).toContain('Roadmap');
        expect(dialog().querySelector('.greeting')?.textContent).toBe('from the declaring host');
        expect(pane().style.width).toBe('24rem');
    });

    it('sets open back and emits the result once closed', async () => {
        const page = mount();
        page.open.set(true);
        render();
        click(byId('save'));
        await flush();
        expect(page.open()).toBe(false);
        expect(page.results).toEqual(['saved']);
        expect(dialogs()).toHaveLength(0);
    });

    it('closes as open is set to false, and as it is destroyed', async () => {
        const page = mount();
        page.open.set(true);
        render();
        page.open.set(false);
        render();
        await flush();
        expect(dialogs()).toHaveLength(0);
        expect(page.results).toEqual([undefined]);

        page.open.set(true);
        render();
        page.shown.set(false);
        render();
        await flush();
        expect(dialogs()).toHaveLength(0);
    });

    it('opens from a trigger, which says what it opens and whether it is open', async () => {
        const page = mount();
        const trigger = byId('trigger');
        expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(trigger.hasAttribute('aria-controls')).toBe(false);
        click(trigger);
        expect(page.open()).toBe(true);
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(trigger.getAttribute('aria-controls')).toBe(dialog().id);
        click(byId('cancel'));
        await flush();
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
    });

    it('opens a component from a trigger, with its options, and emits its result', async () => {
        const page = mount();
        const trigger = byId('service-trigger');
        click(trigger);
        expect(dialogs()).toHaveLength(1);
        expect(pane().style.width).toBe('40rem');
        expect(trigger.getAttribute('aria-controls')).toBe(dialog().id);
        click(trigger);
        expect(dialogs()).toHaveLength(1);
        key(dialog(), 'Escape');
        await flush();
        expect(page.fromTrigger()).toBeUndefined();
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
    });
});

describe('the dialog stylesheet', () => {
    const here = (path: string) => resolve(dirname(fileURLToPath(import.meta.url)), path);
    let css = '';

    beforeAll(() => {
        css = compile(here('./dialog.scss'), {
            loadPaths: [here('../../../node_modules'), here('..')]
        }).css;
    });

    it('lets the service write the sizing tokens inline as the theme writes them, with no private copy', () => {
        const slots = compileString(
            `@use '@durusu/theming/component';
            @use 'dialog/dialog-tokens';
            .margin { slot: component.slot(viewport-margin, dialog-tokens.all-tokens(), dialog); }
            .width { slot: component.slot(message-width, dialog-tokens.all-tokens(), dialog); }`,
            { loadPaths: [here('../../../node_modules'), here('..')] }
        ).css;
        expect(slots).toContain(`slot: ${DIALOG_VIEWPORT_MARGIN};`);
        expect(slots).toContain(`slot: ${DIALOG_MESSAGE_WIDTH};`);
        expect(css).not.toMatch(/--_duc-dialog-(viewport-margin|message-width)/);
    });

    it('draws the one scrollbar: greyed at rest, stronger over the area, muted ink on the thumb', () => {
        const thumb = `var(--duc-scrollbar-thumb-color, color-mix(in oklch, var(--durusu-sys-on-surface) 18%, transparent))`;
        expect(css).toContain(`.duc-dialog__content::-webkit-scrollbar-thumb {`);
        expect(css).toContain(`background-color: ${thumb};`);
        expect(css).toContain(
            `.duc-dialog__content:hover::-webkit-scrollbar-thumb {\n      background-color: var(--duc-scrollbar-hover-thumb-color, color-mix(in oklch, var(--durusu-sys-on-surface) 40%, transparent));`
        );
        expect(css).toContain(
            'background-color: var(--duc-scrollbar-active-thumb-color, var(--durusu-sys-on-surface-muted))'
        );
        expect(css).toMatch(
            /@supports not selector\(::-webkit-scrollbar\) \{[^@]*scrollbar-width: thin;/
        );
    });
});
