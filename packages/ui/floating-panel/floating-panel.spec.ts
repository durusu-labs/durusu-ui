// @vitest-environment jsdom
//
// Animations are off, so an open completes at the next render and a close at once. jsdom lays
// nothing out, so the viewport is given a size.

import { Component, Provider, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MotionService } from '@durusu/base/motion';
import { required } from '@durusu/base/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFloatingPanelConfig, provideFloatingPanelLabels } from './floating-panel-config';
import { FloatingPanelModule } from './floating-panel-module';
import {
    FloatingPanelPosition,
    FloatingPanelSize,
    FloatingPanelStage
} from './floating-panel-types';

const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { animate: () => false, state: () => 'disabled', disabled: () => true }
};

@Component({
    selector: 'durusu-floating-panel-test-host',
    imports: [FloatingPanelModule],
    template: `
        <button id="trigger" [floatingPanelTriggerFor]="inspector">Inspector</button>
        <durusu-floating-panel
            #inspector="durusuFloatingPanel"
            label="Inspector"
            [(open)]="open"
            [(position)]="position"
            [(size)]="size"
            [(stage)]="stage"
            [data]="'Hero'"
            [draggable]="draggable()"
            [resizable]="resizable()"
            [minimizable]="minimizable()"
            [maximizable]="maximizable()"
            [closeOnEscape]="closeOnEscape()"
            [maxSize]="maxSize()"
            (closed)="closes = closes + 1"
        >
            <ng-template let-name>
                <div floatingPanelContent>
                    <input id="name" [value]="name" />
                </div>
                <div floatingPanelFooter>Saved</div>
            </ng-template>
        </durusu-floating-panel>
        <durusu-floating-panel #second="durusuFloatingPanel" label="Notes">
            <ng-template><p id="note">Plain</p></ng-template>
        </durusu-floating-panel>
        <button id="second" [floatingPanelTriggerFor]="second">Notes</button>
    `
})
class FloatingPanelTestHost {
    readonly open = signal(false);
    readonly position = signal<FloatingPanelPosition | undefined>(undefined);
    readonly size = signal<FloatingPanelSize>({ width: 400, height: 300 });
    readonly stage = signal<FloatingPanelStage>('default');
    readonly draggable = signal(true);
    readonly resizable = signal(true);
    readonly minimizable = signal(true);
    readonly maximizable = signal(true);
    readonly closeOnEscape = signal(false);
    readonly maxSize = signal<FloatingPanelSize | undefined>(undefined);
    closes = 0;
}

let fixture: ComponentFixture<FloatingPanelTestHost>;
let host: FloatingPanelTestHost;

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
const panels = () => [...document.querySelectorAll<HTMLElement>('.duc-floating-panel')];
const panel = (index = 0) => required(panels()[index], 'the panel');
const pane = (index = 0) => required(panel(index).parentElement, 'the pane');
const header = () =>
    required(panel().querySelector<HTMLElement>('.duc-floating-panel__header'), 'the title bar');
const control = (name: string) =>
    panel().querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
const handle = (edge: string) =>
    required(
        panel().querySelector<HTMLElement>(`.duc-floating-panel__handle--${edge}`),
        `the ${edge} handle`
    );
const box = () => {
    const style = pane().style;
    return [style.left, style.top, style.width, style.height].join(' ');
};

function pointer(target: EventTarget, type: string, x: number, y: number): void {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
    Object.assign(event, { pointerId: 1, isPrimary: true });
    target.dispatchEvent(event);
    render();
}

/** Presses on an element, moves the pointer by a distance, and lets go unless told to hold. */
function drag(target: HTMLElement, deltaX: number, deltaY: number, release = true): void {
    pointer(target, 'pointerdown', 500, 400);
    pointer(document, 'pointermove', 500 + deltaX, 400 + deltaY);
    if (release) pointer(document, 'pointerup', 500 + deltaX, 400 + deltaY);
}

function key(target: EventTarget, name: string, init: KeyboardEventInit = {}): KeyboardEvent {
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

function open(): void {
    host.open.set(true);
    render();
}

function setup(providers: Provider[] = []): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
        imports: [FloatingPanelTestHost],
        providers: [ANIMATIONS_OFF, ...providers]
    });
    fixture = TestBed.createComponent(FloatingPanelTestHost);
    host = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    render();
}

beforeEach(() => {
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1000);
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
    setup();
});

afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

describe('opening', () => {
    it('opens from its trigger as a dialog that is not modal, named by its label', () => {
        const trigger = byId('trigger');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        click(trigger);
        expect(host.open()).toBe(true);
        const element = panel();
        expect(element.getAttribute('role')).toBe('dialog');
        expect(element.hasAttribute('aria-modal')).toBe(false);
        const name = element.getAttribute('aria-labelledby') ?? '';
        expect(document.getElementById(name)?.textContent).toBe('Inspector');
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(trigger.getAttribute('aria-controls')).toBe(element.id);
        expect(document.querySelector('.dub-overlay__backdrop')).toBeNull();
    });

    it('renders its template with its data, and takes focus itself', () => {
        open();
        expect((byId('name') as HTMLInputElement).value).toBe('Hero');
        expect(document.activeElement).toBe(panel());
        expect(panel().querySelector('.duc-floating-panel__footer')?.textContent).toBe('Saved');
    });

    it('opens in the middle of the viewport, at its size', () => {
        open();
        expect(box()).toBe('300px 250px 400px 300px');
        expect(host.position()).toBeUndefined();
    });

    it('opens where its position puts it, kept inside the viewport', () => {
        host.position.set({ x: 900, y: 20 });
        open();
        expect(box()).toBe('600px 20px 400px 300px');
    });

    it('the trigger closes an open panel, and the close button does', async () => {
        click(byId('trigger'));
        click(byId('trigger'));
        await settle();
        expect(host.open()).toBe(false);
        expect(panels()).toHaveLength(0);

        open();
        click(required(control('Close'), 'the close button'));
        await settle();
        expect(host.open()).toBe(false);
        expect(host.closes).toBe(2);
    });

    it('comes back where it was left', async () => {
        open();
        drag(header(), -100, -50);
        host.open.set(false);
        render();
        await settle();
        open();
        expect(box()).toBe('200px 200px 400px 300px');
    });

    it('Escape closes it only with closeOnEscape, and only from inside', async () => {
        open();
        key(panel(), 'Escape');
        await settle();
        expect(host.open()).toBe(true);
        host.open.set(false);
        render();
        await settle();

        host.closeOnEscape.set(true);
        open();
        key(document.body, 'Escape');
        await settle();
        expect(host.open()).toBe(true);
        key(byId('name'), 'Escape');
        await settle();
        expect(host.open()).toBe(false);
    });
});

describe('moving', () => {
    it('captures the pointer, so that an embedded page it crosses does not take it', () => {
        open();
        const capture = vi.fn();
        header().setPointerCapture = capture;
        drag(header(), 50, 20);
        expect(capture).toHaveBeenCalledWith(1);
    });

    it('moves by its title bar, and writes the position', () => {
        open();
        drag(header(), 120, -80);
        expect(host.position()).toEqual({ x: 420, y: 170 });
        expect(box()).toBe('420px 170px 400px 300px');
    });

    it('stops at the viewport edges', () => {
        open();
        drag(header(), 5000, 5000);
        expect(host.position()).toEqual({ x: 600, y: 500 });
        drag(header(), -5000, -5000);
        expect(host.position()).toEqual({ x: 0, y: 0 });
    });

    it('does not move from a press on a title bar button, or when not draggable', () => {
        open();
        drag(required(control('Minimize'), 'the minimize button'), 100, 100);
        expect(host.position()).toBeUndefined();
        host.draggable.set(false);
        render();
        drag(header(), 100, 100);
        expect(host.position()).toBeUndefined();
        expect(panel().classList.contains('duc-floating-panel--draggable')).toBe(false);
    });

    it('Escape during a drag puts it back, and does not close it', async () => {
        host.closeOnEscape.set(true);
        host.position.set({ x: 10, y: 10 });
        open();
        drag(header(), 200, 200, false);
        expect(host.position()).toEqual({ x: 210, y: 210 });
        expect(panel().classList.contains('duc-floating-panel--moving')).toBe(true);
        key(panel(), 'Escape');
        await settle();
        expect(host.position()).toEqual({ x: 10, y: 10 });
        expect(host.open()).toBe(true);
        expect(panel().classList.contains('duc-floating-panel--moving')).toBe(false);
    });

    it('the arrow keys move a focused panel, further with Shift', () => {
        open();
        expect(key(panel(), 'ArrowRight').defaultPrevented).toBe(true);
        key(panel(), 'ArrowDown', { shiftKey: true });
        expect(host.position()).toEqual({ x: 310, y: 300 });
    });

    it('leaves the arrow keys to the content', () => {
        open();
        expect(key(byId('name'), 'ArrowRight').defaultPrevented).toBe(false);
        expect(host.position()).toBeUndefined();
    });
});

describe('resizing', () => {
    it('has a handle on every edge and corner', () => {
        open();
        expect(
            [...panel().querySelectorAll('.duc-floating-panel__handle')].map(each =>
                each.className.replace(/.*--/, '')
            )
        ).toEqual(['n', 'e', 's', 'w', 'ne', 'se', 'sw', 'nw']);
    });

    it('resizes from a corner, and writes the size', () => {
        open();
        drag(handle('se'), 60, 40);
        expect(host.size()).toEqual({ width: 460, height: 340 });
        expect(box()).toBe('300px 250px 460px 340px');
    });

    it('resizes from the west and north, with the far edges still', () => {
        open();
        drag(handle('nw'), -100, -50);
        expect(host.size()).toEqual({ width: 500, height: 350 });
        expect(host.position()).toEqual({ x: 200, y: 200 });
    });

    it('stops at the smallest and the largest size', () => {
        host.maxSize.set({ width: 480, height: 400 });
        open();
        drag(handle('se'), 5000, 5000);
        expect(host.size()).toEqual({ width: 480, height: 400 });
        drag(handle('se'), -5000, -5000);
        expect(host.size()).toEqual({ width: 200, height: 120 });
    });

    it('Alt and an arrow key resize a focused panel', () => {
        open();
        key(panel(), 'ArrowRight', { altKey: true });
        key(panel(), 'ArrowUp', { altKey: true, shiftKey: true });
        expect(host.size()).toEqual({ width: 410, height: 250 });
    });

    it('has no handles when it is not resizable', () => {
        host.resizable.set(false);
        open();
        expect(panel().querySelector('.duc-floating-panel__handle')).toBeNull();
        key(panel(), 'ArrowRight', { altKey: true });
        expect(host.size()).toEqual({ width: 400, height: 300 });
    });
});

describe('stages', () => {
    it('minimizes to its title bar, keeping its content', () => {
        open();
        (byId('name') as HTMLInputElement).value = 'Typed';
        click(required(control('Minimize'), 'the minimize button'));
        expect(host.stage()).toBe('minimized');
        expect(panel().getAttribute('data-stage')).toBe('minimized');
        expect(pane().style.height).toBe('');
        expect(pane().style.width).toBe('400px');
        const body = required(
            panel().querySelector<HTMLElement>('.duc-floating-panel__body'),
            'body'
        );
        expect(body.hidden).toBe(true);
        expect((byId('name') as HTMLInputElement).value).toBe('Typed');
        expect(control('Minimize')).toBeNull();
        expect(control('Restore')).not.toBeNull();
        expect(panel().querySelector('.duc-floating-panel__handle')).toBeNull();
    });

    it('maximizes over the viewport, and restores its box', () => {
        open();
        click(required(control('Maximize'), 'the maximize button'));
        expect(host.stage()).toBe('maximized');
        expect(box()).toBe('   ');
        expect(panel().classList.contains('duc-floating-panel--maximized')).toBe(true);
        expect(control('Maximize')).toBeNull();
        drag(header(), 50, 50);
        expect(host.position()).toBeUndefined();
        click(required(control('Restore'), 'the restore button'));
        expect(host.stage()).toBe('default');
        expect(box()).toBe('300px 250px 400px 300px');
    });

    it('a double-click on the title bar maximizes and restores', () => {
        open();
        header().dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        render();
        expect(host.stage()).toBe('maximized');
        header().dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        render();
        expect(host.stage()).toBe('default');
    });

    it('follows a stage set from outside', () => {
        host.stage.set('minimized');
        open();
        expect(panel().classList.contains('duc-floating-panel--minimized')).toBe(true);
    });

    it('leaves out the buttons it is told to', () => {
        host.minimizable.set(false);
        host.maximizable.set(false);
        open();
        expect(control('Minimize')).toBeNull();
        expect(control('Maximize')).toBeNull();
        expect(control('Close')).not.toBeNull();
        header().dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        render();
        expect(host.stage()).toBe('default');
    });
});

describe('several panels and configuration', () => {
    it('opens several at once, each with its own content', () => {
        open();
        click(byId('second'));
        expect(panels()).toHaveLength(2);
        expect(byId('note').textContent).toBe('Plain');
        // Content with no parts is padded and scrolled by the body.
        expect(byId('note').closest('.duc-floating-panel__body')).not.toBeNull();
    });

    it('takes its defaults from the config and its words from the labels', () => {
        fixture.destroy();
        setup([
            provideFloatingPanelConfig({ size: { width: 300, height: 200 } }),
            provideFloatingPanelLabels({ close: 'Funga', minimize: 'Punguza' })
        ]);
        click(byId('second'));
        expect(box()).toBe('350px 300px 300px 200px');
        expect(control('Funga')).not.toBeNull();
        expect(control('Punguza')).not.toBeNull();
    });

    it('closes when its element is destroyed', async () => {
        open();
        fixture.destroy();
        await Promise.resolve();
        expect(panels()).toHaveLength(0);
        // The teardown destroys it again.
        setup();
    });
});
