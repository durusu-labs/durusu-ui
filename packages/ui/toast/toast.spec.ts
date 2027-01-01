import {
    Component,
    effect,
    EnvironmentInjector,
    Provider,
    runInInjectionContext,
    signal
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveAnnouncer } from '@durusu/base/a11y';
import { MODELESS_ATTRIBUTE, TopLayer } from '@durusu/base/overlay';
import { provideToastConfig, provideToastLabels } from './toast-config';
import { ToastRef } from './toast-ref';
import { ToastService } from './toast-service';
import { ToastPosition } from './toast-types';

@Component({
    selector: 'durusu-toast-test-host',
    template: `<button id="opener" type="button">Save</button>`
})
class ToastTestHost {}

const WORK = { loading: '…', success: '', error: '' };

let toasts: ToastService;
let opened: ToastRef;
let announce: ReturnType<typeof vi.fn>;
let keepOnTop: ReturnType<typeof vi.fn>;
let letGo: ReturnType<typeof vi.fn>;

function setup(providers: Provider[] = []): void {
    TestBed.resetTestingModule();
    announce = vi.fn(() => Promise.resolve());
    letGo = vi.fn();
    keepOnTop = vi.fn(() => letGo);
    TestBed.configureTestingModule({
        imports: [ToastTestHost],
        providers: [
            { provide: LiveAnnouncer, useValue: { announce } },
            { provide: TopLayer, useValue: { keepOnTop } },
            ...providers
        ]
    });
    TestBed.createComponent(ToastTestHost).detectChanges();
    toasts = TestBed.inject(ToastService);
}

function render(): void {
    TestBed.tick();
}

function advance(milliseconds: number): void {
    vi.advanceTimersByTime(milliseconds);
    render();
}

const region = () => document.querySelector<HTMLElement>('.duc-toast-region');
const stack = (position: ToastPosition) =>
    document.querySelector<HTMLElement>(`.duc-toast-stack--${position}`);
const items = (position: ToastPosition = 'top-end') => [
    ...(stack(position)?.querySelectorAll<HTMLElement>('durusu-toast') ?? [])
];
const first = (position: ToastPosition = 'top-end') => {
    const item = items(position)[0];
    if (!item) throw Error('No toast');
    return item;
};
const text = (position: ToastPosition = 'top-end') =>
    items(position).map(item => item.querySelector('.duc-alert__content')?.textContent?.trim());
const dismissButton = (item: Element) => {
    const button = item.querySelector<HTMLButtonElement>('.duc-alert__dismiss button');
    if (!button) throw Error('No dismiss button');
    return button;
};
const actionButton = (item: Element) => {
    const button = item.querySelector<HTMLButtonElement>('.duc-alert__actions button');
    if (!button) throw Error('No action');
    return button;
};

function byId(id: string): HTMLElement {
    const element = document.getElementById(id);
    if (!element) throw Error(`No #${id}`);
    return element;
}

function key(target: Element, name: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    render();
    return event;
}

/** Clicks as a mouse does, whose focus shows no ring. */
function press(target: HTMLElement): void {
    const matches = vi.spyOn(target, 'matches').mockReturnValue(false);
    target.focus();
    matches.mockRestore();
    target.click();
    render();
}

/** Flushes pending promise callbacks. */
async function flush(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
    render();
}

beforeEach(() => {
    vi.useFakeTimers();
    setup();
});

afterEach(() => {
    toasts.clear();
    render();
    TestBed.resetTestingModule();
    vi.useRealTimers();
    for (const element of Array.from(document.querySelectorAll('.duc-toast-region'))) {
        element.remove();
    }
    document.documentElement.removeAttribute('dir');
});

describe('ToastService', () => {
    describe('the region', () => {
        it('is a labelled landmark on the page that stays usable under a modal', () => {
            toasts.show('Saved');
            render();
            const element = region();
            expect(element?.parentElement).toBe(document.body);
            expect(element?.tagName).toBe('SECTION');
            expect(element?.getAttribute('aria-label')).toBe('Notifications');
            expect(element?.hasAttribute(MODELESS_ATTRIBUTE)).toBe(true);
        });

        it('is kept above every panel, and let go when the app ends', () => {
            toasts.show('Saved');
            render();
            expect(keepOnTop).toHaveBeenCalledWith(region());
            TestBed.resetTestingModule();
            expect(letGo).toHaveBeenCalledOnce();
            expect(region()).toBeNull();
        });

        it('lists the toasts of each position in a stack of their own', () => {
            toasts.show('One');
            toasts.show('Two', { position: 'top-center' });
            render();
            expect(stack('top-end')?.getAttribute('role')).toBe('list');
            expect(first().getAttribute('role')).toBe('listitem');
            expect(stack('top-end')?.classList).toContain('duc-toast-stack--top');
            expect(text()).toEqual(['One']);
            expect(text('top-center')).toEqual(['Two']);
        });

        it('puts the newest first', () => {
            toasts.show('Older');
            toasts.show('Newer');
            render();
            expect(text()).toEqual(['Newer', 'Older']);
        });

        it('takes its position and label from the config', () => {
            setup([
                provideToastConfig({ position: 'bottom-start' }),
                provideToastLabels({ region: 'Alerts (F8)' })
            ]);
            toasts.show('Hello');
            render();
            expect(text('bottom-start')).toEqual(['Hello']);
            expect(region()?.getAttribute('aria-label')).toBe('Alerts (F8)');
        });

        it('creates nothing until a toast is shown', () => {
            expect(region()).toBeNull();
        });
    });

    describe('content', () => {
        it('renders an alert in the status’s colours', () => {
            toasts.danger('The file is too large.', { title: 'Upload failed' });
            render();
            const alert = first().querySelector('durusu-alert');
            expect(alert?.classList).toContain('duc-alert--danger');
            expect(first().classList).toContain('duc-toast--danger');
            expect(alert?.querySelector('.duc-alert__title')?.textContent).toBe('Upload failed');
            expect(alert?.querySelector('.duc-alert__glyph')).not.toBeNull();
        });

        it('leaves the announcing to the toast', () => {
            toasts.danger('Not sent');
            render();
            expect(first().querySelector('durusu-alert')?.hasAttribute('role')).toBe(false);
        });

        it('sets the colour from each shortcut', () => {
            toasts.info('i');
            toasts.success('s');
            toasts.warning('w');
            render();
            const colors = items().map(item =>
                [...(item.querySelector('durusu-alert')?.classList ?? [])].find(name =>
                    /--(info|success|warning|danger)$/.test(name)
                )
            );
            expect(colors).toEqual(['duc-alert--warning', 'duc-alert--success', 'duc-alert--info']);
        });

        it('takes neutral from the config, and shows no icon when told', () => {
            setup([provideToastConfig({ icon: false })]);
            toasts.show('Copied');
            render();
            const alert = first().querySelector('durusu-alert');
            expect(alert?.className).not.toMatch(/--(info|success|warning|danger)/);
            expect(first().className).not.toMatch(/--(info|success|warning|danger)/);
            expect(alert?.querySelector('.duc-alert__icon')).toBeNull();
        });

        it('offers a dismiss button by default, the alert’s small icon button', () => {
            toasts.show('Saved');
            render();
            const button = dismissButton(first());
            expect(button.getAttribute('aria-label')).toBe('Dismiss notification');
            expect(button.classList).toContain('duc-button--icon');
        });

        it('has no dismiss button when it cannot be dismissed', () => {
            toasts.show('Uploading', { dismissible: false });
            render();
            expect(first().querySelector('.duc-alert__dismiss')).toBeNull();
        });

        it('draws its action as a small filled button at the end of its row', () => {
            toasts.show('Archived', { action: { label: 'Undo' } });
            render();
            const button = actionButton(first());
            expect(button.textContent?.trim()).toBe('Undo');
            expect(button.getAttribute('type')).toBe('button');
            expect(button.classList).toContain('duc-button--filled');
            expect(button.classList).toContain('duc-button--small');
            expect(first().querySelector('.duc-alert__actions--end')).not.toBeNull();
        });
    });

    describe('the deck', () => {
        it('decks a stack by default, and opens it while the pointer is on it', () => {
            toasts.show('One');
            toasts.show('Two');
            render();
            const element = stack('top-end');
            expect(element?.classList).toContain('duc-toast-stack--deck');
            expect(element?.classList).not.toContain('duc-toast-stack--open');
            element?.dispatchEvent(new MouseEvent('mouseenter'));
            render();
            expect(element?.classList).toContain('duc-toast-stack--open');
            element?.dispatchEvent(new MouseEvent('mouseleave'));
            render();
            expect(element?.classList).not.toContain('duc-toast-stack--open');
        });

        it('opens while focus is in it', () => {
            toasts.show('Saved');
            render();
            dismissButton(first()).focus();
            render();
            expect(stack('top-end')?.classList).toContain('duc-toast-stack--open');
        });

        it('lists every toast in full when expanded, from the config or at run time', () => {
            setup([provideToastConfig({ expanded: true })]);
            toasts.show('Saved');
            render();
            expect(stack('top-end')?.classList).not.toContain('duc-toast-stack--deck');
            toasts.expanded.set(false);
            render();
            expect(stack('top-end')?.classList).toContain('duc-toast-stack--deck');
        });

        it('marks the toasts behind the front, and those past the third', () => {
            setup([provideToastConfig({ maxVisible: 0 })]);
            for (const message of ['One', 'Two', 'Three', 'Four']) toasts.show(message);
            render();
            const [front, second, third, fourth] = items();
            expect(front?.classList).not.toContain('duc-toast--behind');
            expect(second?.classList).toContain('duc-toast--behind');
            expect(third?.classList).not.toContain('duc-toast--deep');
            expect(fourth?.classList).toContain('duc-toast--deep');
            expect(fourth?.style.getPropertyValue('--_duc-toast-index')).toBe('3');
        });

        it('places a toast once it has rendered, so that it arrives from the edge', () => {
            toasts.show('Saved');
            render();
            expect(first().classList).toContain('duc-toast--mounted');
        });
    });

    describe('swiping', () => {
        /** Creates a pointer event. jsdom has none, so it is a mouse event. */
        function pointer(
            target: Element,
            type: string,
            clientX: number,
            timeStamp = 0,
            pointerType = 'touch'
        ): void {
            const event = new MouseEvent(type, { bubbles: true, clientX, button: 0 });
            Object.defineProperty(event, 'pointerId', { value: 1 });
            Object.defineProperty(event, 'pointerType', { value: pointerType });
            Object.defineProperty(event, 'timeStamp', { value: timeStamp });
            target.dispatchEvent(event);
            render();
        }

        function swipe(target: Element, distance: number, duration: number, type = 'touch') {
            pointer(target, 'pointerdown', 100, 0, type);
            pointer(target, 'pointermove', 100 + distance / 2, duration / 2, type);
            // In a browser, the toast taking the pointer's capture makes the touched text lose its own.
            pointer(target, 'lostpointercapture', 100 + distance / 2, duration / 2, type);
            pointer(target, 'pointermove', 100 + distance, duration, type);
            pointer(target, 'pointerup', 100 + distance, duration, type);
        }

        const content = () => {
            const found = first().querySelector('.duc-alert__content');
            if (!found) throw Error('No toast content');
            return found;
        };

        beforeEach(() => {
            vi.stubGlobal('PointerEvent', MouseEvent);
        });

        afterEach(() => {
            vi.unstubAllGlobals();
        });

        it('follows a touch toward its edge, and dismisses past the distance', async () => {
            const ref = toasts.show('Saved');
            render();
            const target = content();
            pointer(target, 'pointerdown', 100, 0);
            pointer(target, 'pointermove', 130, 500);
            expect(first().classList).toContain('duc-toast--swiping');
            expect(first().style.getPropertyValue('--_duc-toast-swipe')).toBe('30px');
            pointer(target, 'pointermove', 160, 1000);
            pointer(target, 'pointerup', 160, 1000);
            expect(items().length).toBe(0);
            await expect(ref.closed).resolves.toBe('dismiss');
        });

        it('does not move away from its edge', () => {
            toasts.show('Saved');
            render();
            const target = content();
            pointer(target, 'pointerdown', 100, 0);
            pointer(target, 'pointermove', 40, 100);
            expect(first().classList).not.toContain('duc-toast--swiping');
            pointer(target, 'pointerup', 40, 100);
            expect(items().length).toBe(1);
        });

        it('goes toward the start edge from a start stack, mirrored under RTL', () => {
            toasts.show('Saved', { position: 'bottom-start' });
            render();
            swipe(first('bottom-start').querySelector('.duc-alert__content') as Element, -80, 300);
            expect(items('bottom-start').length).toBe(0);

            document.documentElement.setAttribute('dir', 'rtl');
            toasts.show('Saved', { position: 'bottom-start' });
            render();
            const target = first('bottom-start').querySelector('.duc-alert__content') as Element;
            swipe(target, -80, 300);
            expect(items('bottom-start').length).toBe(1);
            swipe(target, 80, 300);
            expect(items('bottom-start').length).toBe(0);
        });

        it('goes either way from a centred stack', () => {
            toasts.show('One', { position: 'top-center' });
            render();
            swipe(first('top-center').querySelector('.duc-alert__content') as Element, -80, 300);
            expect(items('top-center').length).toBe(0);
        });

        it('dismisses a short swipe that is fast enough', () => {
            toasts.show('Saved');
            render();
            swipe(content(), 20, 100);
            expect(items().length).toBe(0);
        });

        it('springs back from a short, slow swipe', () => {
            toasts.show('Saved');
            render();
            swipe(content(), 20, 1000);
            expect(items().length).toBe(1);
            expect(first().classList).not.toContain('duc-toast--swiping');
            expect(first().style.getPropertyValue('--_duc-toast-swipe')).toBe('0px');
        });

        it('is a touch gesture: a mouse drag does not swipe', () => {
            toasts.show('Saved');
            render();
            swipe(content(), 200, 200, 'mouse');
            expect(items().length).toBe(1);
        });

        it('leaves a toast that cannot be dismissed, and presses on buttons', () => {
            toasts.show('Uploading', { dismissible: false });
            render();
            swipe(content(), 200, 200);
            expect(items().length).toBe(1);

            toasts.clear();
            toasts.show('Saved', { action: { label: 'Undo' } });
            render();
            swipe(actionButton(first()), 200, 200);
            expect(items().length).toBe(1);
        });
    });

    describe('timing', () => {
        it('leaves after its duration, closed by timeout', async () => {
            const ref = toasts.show('Saved');
            render();
            advance(4999);
            expect(items().length).toBe(1);
            advance(1);
            expect(items().length).toBe(0);
            await expect(ref.closed).resolves.toBe('timeout');
        });

        it('stays until dismissed with a duration of 0', () => {
            toasts.show('Connection lost', { duration: 0 });
            render();
            advance(60_000);
            expect(items().length).toBe(1);
        });

        it('shows every colour as long, with an action and without', () => {
            for (const color of ['neutral', 'info', 'success', 'warning', 'danger'] as const) {
                for (const extra of [{}, { action: { label: 'Retry' } }]) {
                    toasts.show('Not sent', { color, ...extra });
                    render();
                    advance('action' in extra ? 7999 : 4999);
                    expect(items().length, color).toBe(1);
                    advance(1);
                    expect(items().length, color).toBe(0);
                }
            }
        });

        it('gives a toast with an action longer, to reach it', () => {
            toasts.show('Message archived', { action: { label: 'Undo' } });
            render();
            advance(7999);
            expect(items().length).toBe(1);
            advance(1);
            expect(items().length).toBe(0);
        });

        it('takes its durations from the config', () => {
            setup([provideToastConfig({ duration: 1000, durationWithAction: 2000 })]);
            toasts.show('Saved');
            toasts.show('Archived', { action: { label: 'Undo' } });
            render();
            advance(1000);
            expect(text()).toEqual(['Archived']);
            advance(1000);
            expect(items().length).toBe(0);
        });

        it('waits while the pointer is on the stack, then takes only the time left', () => {
            toasts.show('Saved');
            render();
            advance(3000);
            stack('top-end')?.dispatchEvent(new MouseEvent('mouseenter'));
            render();
            advance(10_000);
            expect(items().length).toBe(1);
            stack('top-end')?.dispatchEvent(new MouseEvent('mouseleave'));
            render();
            advance(1999);
            expect(items().length).toBe(1);
            advance(1);
            expect(items().length).toBe(0);
        });

        it('waits while keyboard focus is in the stack', () => {
            toasts.show('Saved');
            render();
            key(document.body, 'F8');
            dismissButton(first()).focus();
            render();
            advance(10_000);
            expect(items().length).toBe(1);
        });

        it('runs on after a click, whose focus reads nothing', () => {
            toasts.show('Saved', { action: { label: 'Copy', dismissOnClick: false } });
            render();
            press(actionButton(first()));
            advance(8000);
            expect(items().length).toBe(0);
        });

        it('waits while a finger is on the stack, without opening it', () => {
            toasts.show('Saved');
            render();
            stack('top-end')?.dispatchEvent(new Event('pointerenter'));
            render();
            expect(stack('top-end')?.classList).not.toContain('duc-toast-stack--open');
            advance(10_000);
            expect(items().length).toBe(1);
            stack('top-end')?.dispatchEvent(new Event('pointerleave'));
            advance(5000);
            expect(items().length).toBe(0);
        });

        it('waits while the page is hidden', () => {
            toasts.show('Saved');
            render();
            const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
            document.dispatchEvent(new Event('visibilitychange'));
            advance(10_000);
            expect(items().length).toBe(1);
            hidden.mockReturnValue(false);
            document.dispatchEvent(new Event('visibilitychange'));
            advance(5000);
            expect(items().length).toBe(0);
        });

        it('lets the next toast run once the last one held has gone', () => {
            toasts.show('Saved', { duration: 0 });
            render();
            stack('top-end')?.dispatchEvent(new MouseEvent('mouseenter'));
            render();
            dismissButton(first()).click();
            render();
            toasts.show('Sent');
            render();
            advance(5000);
            expect(items().length).toBe(0);
        });
    });

    describe('closing', () => {
        it('closes from its dismiss button', async () => {
            const ref = toasts.show('Saved');
            render();
            dismissButton(first()).click();
            render();
            expect(items().length).toBe(0);
            await expect(ref.closed).resolves.toBe('dismiss');
        });

        it('runs the action, and closes with it', async () => {
            const handler = vi.fn();
            const ref = toasts.show('Archived', { action: { label: 'Undo', handler } });
            render();
            actionButton(first()).click();
            render();
            expect(handler).toHaveBeenCalledOnce();
            expect(items().length).toBe(0);
            await expect(ref.closed).resolves.toBe('action');
        });

        it('closes before its action runs, so that a dialog it opens returns focus', () => {
            const opener = byId('opener');
            opener.focus();
            let focused: Element | null = null;
            const handler = () => (focused = document.activeElement);
            toasts.show('Archived', { action: { label: 'View', handler } });
            render();
            press(actionButton(first()));
            expect(focused).toBe(opener);
        });

        it('stays open after its action when told', () => {
            toasts.show('Copied', { action: { label: 'Copy again', dismissOnClick: false } });
            render();
            actionButton(first()).click();
            render();
            expect(items().length).toBe(1);
        });

        it('closes from its ref, and every toast with clear()', async () => {
            const ref = toasts.show('One');
            toasts.show('Two', { position: 'bottom-end' });
            toasts.show('Three', { position: 'bottom-start' });
            render();
            ref.dismiss();
            render();
            await expect(ref.closed).resolves.toBe('program');
            expect(items().length).toBe(0);
            toasts.clear('bottom-end');
            render();
            expect(items('bottom-end').length).toBe(0);
            expect(items('bottom-start').length).toBe(1);
            toasts.clear();
            render();
            expect(items('bottom-start').length).toBe(0);
        });

        it('makes room past three, oldest first', async () => {
            const oldest = toasts.show('1');
            for (const label of ['2', '3', '4']) toasts.show(label);
            render();
            expect(text()).toEqual(['4', '3', '2']);
            await expect(oldest.closed).resolves.toBe('overflow');
        });

        it('never removes a toast set to stay for newer ones', () => {
            toasts.show('Offline', { duration: 0 });
            for (const label of ['1', '2', '3', '4']) toasts.show(label);
            render();
            expect(text()).toEqual(['4', '3', 'Offline']);
        });

        it('keeps the oldest while the stack is held, and makes room once it is let go', () => {
            for (const label of ['1', '2', '3']) toasts.show(label);
            render();
            stack('top-end')?.dispatchEvent(new MouseEvent('mouseenter'));
            render();
            toasts.show('4');
            render();
            expect(items().length).toBe(4);
            stack('top-end')?.dispatchEvent(new MouseEvent('mouseleave'));
            render();
            expect(text()).toEqual(['4', '3', '2']);
        });

        it('takes its maximum from the config, or none', () => {
            setup([provideToastConfig({ maxVisible: 0 })]);
            for (const label of ['1', '2', '3', '4', '5', '6']) toasts.show(label);
            render();
            expect(items().length).toBe(6);
        });

        it('ignores a ref whose toast has gone', () => {
            const ref = toasts.show('Saved');
            ref.dismiss();
            expect(() => {
                ref.dismiss();
                ref.update({ message: 'Again' });
            }).not.toThrow();
        });
    });

    describe('updating', () => {
        it('changes in place, restarting its time', () => {
            const ref = toasts.show('Uploading…', { duration: 0 });
            render();
            ref.update({ message: 'Uploaded', color: 'success', duration: 3000 });
            render();
            expect(text()).toEqual(['Uploaded']);
            expect(first().querySelector('.duc-alert--success')).not.toBeNull();
            expect(first().classList).toContain('duc-toast--success');
            advance(3000);
            expect(items().length).toBe(0);
        });

        it('keeps the duration it was given', () => {
            const ref = toasts.show('Uploading: 0%', { duration: 0 });
            ref.update({ message: 'Uploading: 50%' });
            advance(60_000);
            expect(text()).toEqual(['Uploading: 50%']);
        });

        it('follows a promise from a spinner to its outcome', async () => {
            let resolve: (value: string) => void = () => undefined;
            const work = new Promise<string>(done => (resolve = done));
            toasts.promise(work, {
                loading: 'Exporting…',
                success: name => `Exported ${name}`,
                error: 'Export failed'
            });
            render();
            expect(text()).toEqual(['Exporting…']);
            expect(first().classList).toContain('duc-toast--busy');
            const spinner = first().querySelector('.duc-alert__icon durusu-circular-progress');
            expect(spinner?.classList).toContain('duc-circular-progress--small');
            advance(60_000);
            expect(items().length).toBe(1);

            resolve('report.csv');
            await flush();
            expect(text()).toEqual(['Exported report.csv']);
            expect(first().querySelector('durusu-circular-progress')).toBeNull();
            expect(first().querySelector('.duc-alert--success .duc-alert__glyph')).not.toBeNull();
            advance(5000);
            expect(items().length).toBe(0);
        });

        it('names its spinner, so that it warns of nothing', () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            toasts.promise(new Promise(() => undefined), {
                loading: 'Exporting…',
                success: '',
                error: ''
            });
            render();
            expect(warn).not.toHaveBeenCalled();
            const spinner = first().querySelector('durusu-circular-progress');
            expect(spinner?.getAttribute('aria-label')).toBe('Exporting…');
            warn.mockRestore();
        });

        it('reports a failure as danger, which goes like the rest, and passes it on', async () => {
            const work = Promise.reject(new Error('disk full'));
            const passed = toasts.promise(work, {
                loading: 'Saving…',
                success: 'Saved',
                error: error => `Not saved: ${(error as Error).message}`
            });
            await expect(passed).rejects.toThrow('disk full');
            await flush();
            expect(text()).toEqual(['Not saved: disk full']);
            expect(first().querySelector('.duc-alert--danger')).not.toBeNull();
            advance(5000);
            expect(items().length).toBe(0);
        });

        it('keeps a toast with work in progress when newer ones need its place', async () => {
            let reject: (error: Error) => void = () => undefined;
            const upload = new Promise<void>((_, fail) => (reject = fail));
            const work = toasts.promise(upload, { loading: '…', success: 'ok', error: 'Failed' });
            for (let count = 0; count < 5; count++) toasts.show(`Message ${count}`);
            render();
            expect(text()).toEqual(['Message 4', 'Message 3', '…']);
            reject(Error('offline'));
            await expect(work).rejects.toThrow('offline');
            await flush();
            expect(text()).toEqual(['Failed', 'Message 4', 'Message 3']);
        });

        it('brings an outcome to the front only once the stack is no longer read', async () => {
            toasts.promise(Promise.resolve(), { ...WORK, success: 'Exported' }, { duration: 0 });
            toasts.show('Saved', { duration: 0 });
            render();
            stack('top-end')?.dispatchEvent(new MouseEvent('mouseenter'));
            await flush();
            expect(text()).toEqual(['Saved', 'Exported']);
            stack('top-end')?.dispatchEvent(new MouseEvent('mouseleave'));
            render();
            expect(text()).toEqual(['Exported', 'Saved']);
        });

        it.each([Infinity, NaN, 2 ** 40])('keeps a toast given %s as its duration', duration => {
            toasts.show('Offline', { duration });
            advance(60_000);
            expect(items().length).toBe(1);
        });

        it('gives a promise’s outcome the duration it was given', async () => {
            toasts.promise(
                Promise.resolve(1),
                { loading: '…', success: 'Done', error: 'No' },
                {
                    duration: 1000
                }
            );
            await flush();
            advance(1000);
            expect(items().length).toBe(0);
        });
    });

    describe('announcing', () => {
        it('announces the title and message, interrupting only for an error', async () => {
            toasts.success('Your changes are live.', { title: 'Published' });
            await flush();
            toasts.warning('Storage is nearly full.', { title: 'Warning:' });
            await flush();
            toasts.danger('Check your connection.', { title: 'Not sent' });
            expect(announce).toHaveBeenNthCalledWith(
                1,
                'Published. Your changes are live.',
                'polite'
            );
            expect(announce).toHaveBeenNthCalledWith(
                2,
                'Warning: Storage is nearly full.',
                'polite'
            );
            expect(announce).toHaveBeenNthCalledWith(
                3,
                'Not sent. Check your connection.',
                'assertive'
            );
        });

        it('adds no full stop to a title that ends in a mark of its own', () => {
            toasts.show('Wait.', { title: 'Exporting…' });
            expect(announce).toHaveBeenLastCalledWith('Exporting… Wait.', 'polite');
            toasts.clear();
            setup();
            toasts.show('نعم', { title: 'هل تحفظ؟' });
            expect(announce).toHaveBeenLastCalledWith('هل تحفظ؟ نعم', 'polite');
        });

        it('announces toasts of the same moment together, interrupting if one does', async () => {
            toasts.danger('Upload failed');
            toasts.info('Copied');
            expect(announce).toHaveBeenLastCalledWith('Upload failed. Copied', 'assertive');
            await flush();
            toasts.info('Saved');
            expect(announce).toHaveBeenLastCalledWith('Saved', 'polite');
        });

        it('announces an update, and nothing when live is off', () => {
            const ref = toasts.show('Saving…', { live: 'off' });
            expect(announce).not.toHaveBeenCalled();
            ref.update({ message: 'Saved', live: 'polite' });
            expect(announce).toHaveBeenCalledWith('Saved', 'polite');
        });

        it('interrupts when told', () => {
            toasts.show('Session ends in 1 minute', { live: 'assertive' });
            expect(announce).toHaveBeenCalledWith('Session ends in 1 minute', 'assertive');
        });
    });

    describe('keyboard and focus', () => {
        it('never takes focus by itself', () => {
            const opener = byId('opener');
            opener.focus();
            toasts.danger('Not sent');
            render();
            expect(document.activeElement).toBe(opener);
            expect(first().getAttribute('tabindex')).toBe('-1');
        });

        it('moves focus to the newest toast on F8, and back when it leaves', () => {
            const opener = byId('opener');
            opener.focus();
            toasts.show('Older', { duration: 0 });
            toasts.show('Newer', { duration: 0 });
            render();
            const event = key(opener, 'F8');
            expect(event.defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(first());

            key(first(), 'Escape');
            expect(document.activeElement).toBe(first());
            expect(text()).toEqual(['Older']);
            key(first(), 'Escape');
            expect(document.activeElement).toBe(opener);
        });

        it('takes its hotkey from the config, and ignores it with a modifier', () => {
            setup([provideToastConfig({ hotkey: 'F6' })]);
            const opener = byId('opener');
            opener.focus();
            toasts.show('Saved');
            render();
            key(opener, 'F8');
            expect(document.activeElement).toBe(opener);
            const event = new KeyboardEvent('keydown', { key: 'F6', ctrlKey: true, bubbles: true });
            opener.dispatchEvent(event);
            expect(document.activeElement).toBe(opener);
            key(opener, 'F6');
            expect(document.activeElement).toBe(first());
        });

        it('leaves its hotkey to an application that handled it', () => {
            toasts.show('Saved');
            render();
            const opener = byId('opener');
            opener.focus();
            opener.addEventListener('keydown', event => event.preventDefault(), { once: true });
            key(opener, 'F8');
            expect(document.activeElement).toBe(opener);
        });

        it('returns focus from a clicked toast, not on to the next, which it would hold', () => {
            const opener = byId('opener');
            opener.focus();
            toasts.show('Older');
            toasts.show('Newer');
            render();
            press(dismissButton(first()));
            expect(document.activeElement).toBe(opener);
            advance(5000);
            expect(items().length).toBe(0);
        });

        it('returns focus only to where it last came from', () => {
            const opener = byId('opener');
            opener.focus();
            toasts.show('Saved', { duration: 0 });
            render();
            key(opener, 'F8');
            // As on a click on the page, which holds no focus.
            first().blur();
            press(dismissButton(first()));
            expect(document.activeElement).toBe(document.body);
        });

        it('keeps focus in a toast whose update removes the focused button', () => {
            const ref = toasts.show('Failed', { action: { label: 'Retry' } });
            render();
            key(document.body, 'F8');
            actionButton(first()).focus();
            ref.update({ message: 'Paid', action: undefined });
            render();
            expect(document.activeElement).toBe(first());

            dismissButton(first()).focus();
            ref.update({ message: 'Closing', dismissible: false });
            render();
            expect(document.activeElement).toBe(first());
        });

        it('keeps Escape in a toast from reaching a dialog under it', () => {
            toasts.show('Saved', { duration: 0 });
            render();
            const event = key(first(), 'Escape');
            expect(event.defaultPrevented).toBe(true);
            expect(items().length).toBe(0);
        });

        it('leaves Escape alone in a toast that cannot be dismissed', () => {
            toasts.show('Uploading', { dismissible: false });
            render();
            const event = key(first(), 'Escape');
            expect(event.defaultPrevented).toBe(false);
            expect(items().length).toBe(1);
        });

        it('returns focus from the action of a toast that leaves', () => {
            const opener = byId('opener');
            opener.focus();
            toasts.show('Archived', { action: { label: 'Undo' } });
            render();
            key(opener, 'F8');
            const action = actionButton(first());
            action.focus();
            action.click();
            render();
            expect(document.activeElement).toBe(opener);
        });
    });
});

describe('in an effect', () => {
    it.each<[string, () => unknown]>([
        ['show()', () => toasts.show('Failed', { duration: 0 })],
        ['promise()', () => toasts.promise(new Promise(() => undefined), WORK)],
        ['update()', () => opened.update({ message: 'Failed' })],
        ['dismiss()', () => opened.dismiss()],
        ['clear()', () => toasts.clear()]
    ])('%s depends on no toast, so it runs once for each change', (_, call) => {
        opened = toasts.show('Open', { duration: 0 });
        const source = signal(0);
        let runs = 0;
        runInInjectionContext(TestBed.inject(EnvironmentInjector), () =>
            effect(() => {
                source();
                // Stops a loop, so that it fails rather than hangs.
                if (++runs < 5) call();
            })
        );
        render();
        toasts.show('Another');
        render();
        toasts.clear();
        render();
        expect(runs).toBe(1);
    });
});

describe('the stylesheet', () => {
    const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
    const compiled = (path: string) =>
        compile(here(path), { loadPaths: [here('../../../node_modules'), here('..')] }).css;

    it('keeps the toasts where they are while a dialog takes the page scrollbar away', () => {
        const region = /\.duc-toast-region \{([^}]*)\}/.exec(compiled('./toast.scss'))?.[1];
        expect(region).toMatch(/inset: 0;\s*right: var\(--dub-scrollbar-width, 0px\)/);
    });

    it('caps a toast at the viewport, where it scrolls, and leaves it out of print', () => {
        const css = compiled('./toast.scss');
        const container = /\.duc-toast \.duc-alert__container \{([^}]*)\}/.exec(css)?.[1];
        expect(container).toContain('max-block-size: calc(100dvh - ');
        expect(container).toContain('overflow-y: auto');
        // A scroll container starts afresh, so without it the browser takes a swipe for a scroll.
        expect(container).toContain('touch-action: pan-y');
        expect(css).toMatch(/@media print \{\s*\.duc-toast-region \{\s*display: none/);
    });

    it('colours each status as the tonal alert', () => {
        const toast = compiled('./toast.scss');
        const alert = compiled('../alert/alert.scss');
        for (const status of ['info', 'success', 'warning', 'danger']) {
            const value = (css: string, component: string, token: string) =>
                new RegExp(
                    `\\.duc-${component}--${status} \\{[^}]*--duc-${component}-${token}: ([^;]*);`
                ).exec(css)?.[1];
            const ground = value(alert, 'alert', 'tonal-background-color');
            const text = value(alert, 'alert', 'tonal-text-color');
            expect(ground, status).toBeTruthy();
            expect(text, status).toBeTruthy();
            expect(value(toast, 'toast', 'background-color'), status).toBe(ground);
            for (const token of ['title-text-color', 'text-color']) {
                expect(value(toast, 'toast', token), `${status} ${token}`).toBe(text);
            }
        }
    });
});
