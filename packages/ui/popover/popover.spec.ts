// @vitest-environment jsdom

import { Component, Provider, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideDocumentDirection, required } from '@durusu/base/testing';
import { TransitionPhase, MotionService } from '@durusu/base/motion';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { Popover } from './popover';
import { providePopoverConfig } from './popover-config';
import { PopoverPanel } from './popover-panel';
import { PopoverTrigger } from './popover-trigger';
import { PopoverPosition } from './popover-types';
import { PopoverModule } from './popover-module';
import { fileURLToPath } from 'node:url';

afterEach(() => document.documentElement.removeAttribute('dir'));

const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { state: () => 'disabled', disabled: () => true, animate: () => false }
};

@Component({
    selector: 'durusu-popover-host',
    template: `
        <button
            id="trigger"
            #trigger="popoverTrigger"
            [popoverTriggerFor]="popover"
            [popoverDisabled]="disabled()"
            (popoverOpened)="triggerOpened = triggerOpened + 1"
            (popoverClosed)="triggerClosed = triggerClosed + 1"
        >
            Rename
        </button>
        <button id="outside">Elsewhere</button>

        <durusu-popover
            #popover="durusuPopover"
            [position]="position()"
            [showArrow]="arrow()"
            [panelClass]="panelClass()"
            [aria-label]="label()"
            [aria-labelledby]="labelledby()"
            (opened)="opened = opened + 1"
            (closed)="closed = closed + 1"
        >
            @if (titled()) {
                <h2 popoverTitle>Rename board</h2>
            }
            <p>Everyone on the board sees the new name.</p>
            <input id="name" aria-label="Name" />
            <div popoverActions [align]="align()">
                <button id="cancel" popoverClose>Cancel</button>
                <span id="close-span" popoverClose>Close</span>
            </div>
        </durusu-popover>
    `,
    imports: [PopoverModule]
})
class PopoverHost {
    readonly trigger = viewChild.required<PopoverTrigger>('trigger');
    readonly popover = viewChild.required<Popover>('popover');

    readonly disabled = signal(false);
    readonly position = signal<PopoverPosition>('bottom');
    readonly arrow = signal<boolean | undefined>(undefined);
    readonly panelClass = signal<string | string[] | undefined>(undefined);
    readonly label = signal<string | undefined>(undefined);
    readonly labelledby = signal<string | undefined>(undefined);
    readonly titled = signal(true);
    readonly align = signal<'start' | 'center' | 'end'>('end');

    opened = 0;
    closed = 0;
    triggerOpened = 0;
    triggerClosed = 0;
}

/** Two popovers, the second nested in the first, and a third beside them. */
@Component({
    selector: 'durusu-nested-host',
    template: `
        <button id="outer-trigger" [popoverTriggerFor]="outer">Outer</button>
        <button id="other-trigger" [popoverTriggerFor]="other">Other</button>
        <durusu-popover #outer aria-label="Outer">
            <button id="inner-trigger" [popoverTriggerFor]="inner">Inner</button>
        </durusu-popover>
        <durusu-popover #inner aria-label="Inner">
            <button id="inner-button">Inside inner</button>
        </durusu-popover>
        <durusu-popover #other aria-label="Other">
            <button id="other-button">Inside other</button>
        </durusu-popover>
    `,
    imports: [PopoverModule]
})
class NestedHost {}

/** One popover, shared by two triggers. */
@Component({
    selector: 'durusu-shared-host',
    template: `
        <button id="first" [popoverTriggerFor]="shared">First</button>
        <button id="second" [popoverTriggerFor]="shared">Second</button>
        <durusu-popover #shared aria-label="Shared"><button>Inside</button></durusu-popover>
    `,
    imports: [PopoverModule]
})
class SharedHost {}

/** A popover whose content is rendered at each open. */
@Component({
    selector: 'durusu-lazy-host',
    template: `
        <button id="trigger" [popoverTriggerFor]="lazy">Open</button>
        <durusu-popover #lazy>
            <ng-template popoverContent>
                <h2 popoverTitle>Filters</h2>
                <input id="lazy-input" aria-label="Search" />
            </ng-template>
        </durusu-popover>
    `,
    imports: [PopoverModule]
})
class LazyHost {}

/** A popover written in another's content, with lazy content of its own. */
@Component({
    selector: 'durusu-nested-lazy-host',
    template: `
        <button id="trigger" [popoverTriggerFor]="outer">Open</button>
        <durusu-popover #outer aria-label="Outer">
            <p id="outer-text">Outer</p>
            <button [popoverTriggerFor]="inner">More</button>
            <durusu-popover #inner aria-label="Inner">
                <ng-template popoverContent><p id="inner-text">Inner</p></ng-template>
            </durusu-popover>
        </durusu-popover>
    `,
    imports: [PopoverModule]
})
class NestedLazyHost {}

/** A popover with nothing in it that takes focus. */
@Component({
    selector: 'durusu-plain-host',
    template: `
        <button id="trigger" [popoverTriggerFor]="plain">Info</button>
        <durusu-popover #plain aria-label="About"><p>Read only.</p></durusu-popover>
    `,
    imports: [PopoverModule]
})
class PlainHost {}

let fixture: ComponentFixture<unknown>;
let host: PopoverHost;
let trigger: HTMLButtonElement;

/** Creates `type` with `providers`, and renders it. */
function create<T>(type: new () => T, providers: Provider[] = []): ComponentFixture<T> {
    fixture?.destroy();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [type], providers: [ANIMATIONS_OFF, ...providers] });
    const created = TestBed.createComponent(type);
    // Focus and `relatedTarget` need the elements in the document.
    fixture = created;
    render();
    return created;
}

/** Creates the main host, with `providers`. */
function setup(providers: Provider[] = []): void {
    host = create(PopoverHost, providers).componentInstance;
    trigger = byId<HTMLButtonElement>('trigger');
}

/** Flushes bindings, effects and render hooks, where the entry runs. */
function render(): void {
    fixture.detectChanges();
    TestBed.tick();
}

/** Lets `milliseconds` pass, then renders. */
async function wait(milliseconds = 0): Promise<void> {
    await vi.advanceTimersByTimeAsync(milliseconds);
    render();
    await vi.advanceTimersByTimeAsync(0);
    render();
}

/** Lets follow-up timers run; a zero delay clamps to 1ms, as in a browser. */
const settle = () => wait(5);

/** Stubs an element's box, since jsdom has no layout. */
function setRect(
    element: Element,
    box: { left: number; top: number; width: number; height: number }
): void {
    const right = box.left + box.width;
    const bottom = box.top + box.height;
    const rect = { ...box, x: box.left, y: box.top, right, bottom };
    element.getBoundingClientRect = () => ({ ...rect, toJSON: () => ({}) }) as DOMRect;
}

/** Stubs the viewport the placement measures. */
function setViewport(width: number, height: number): void {
    const root = document.documentElement;
    Object.defineProperty(root, 'clientWidth', { value: width, configurable: true });
    Object.defineProperty(root, 'clientHeight', { value: height, configurable: true });
}

/** Gives every overlay pane a box of `width` by `height`, wherever it is. */
function setPaneSize(width: number, height: number): void {
    const measure = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement
    ) {
        if (!this.classList.contains('dub-overlay__panel')) return measure.call(this);
        return {
            ...{ left: 0, top: 0, width, height },
            x: 0,
            y: 0,
            right: width,
            bottom: height,
            toJSON: () => ({})
        } as DOMRect;
    });
}

const byId = <T extends HTMLElement = HTMLElement>(id: string) =>
    required(document.getElementById(id) as T | null, `#${id}`);
const popoverElement = () => document.querySelector<HTMLElement>('.duc-popover');
const dialog = () => document.querySelector<HTMLElement>('.duc-popover__surface');
const shownDialog = () => required(dialog(), 'the popover dialog');
const pane = () => document.querySelector<HTMLElement>('.dub-overlay__panel');
const shownPane = () => required(pane(), 'the overlay pane');
const isOpen = (element = popoverElement()) => !!element?.classList.contains('duc-popover--open');
const openDialogs = () =>
    Array.from(document.querySelectorAll<HTMLElement>('.duc-popover--open')).map(element =>
        element.querySelector('.duc-popover__surface')?.getAttribute('aria-label')
    );

function fire(target: EventTarget, type: string, init: MouseEventInit = {}): void {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
}

/** Presses and releases the pointer on `target`, as a click does. */
async function click(target: HTMLElement): Promise<void> {
    fire(target, 'pointerdown');
    fire(target, 'mousedown');
    fire(target, 'pointerup');
    fire(target, 'mouseup');
    target.click();
    await settle();
}

function key(target: EventTarget, name: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
        ...init
    });
    target.dispatchEvent(event);
    return event;
}

/** Moves focus from the active element to `next`, as Tab does. */
function tabTo(next: HTMLElement): void {
    const from = document.activeElement as HTMLElement | null;
    from?.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: next }));
    next.focus();
}

async function open(): Promise<void> {
    trigger.focus();
    await click(trigger);
}

beforeEach(() => {
    vi.useFakeTimers();
    setup();
});

afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('opening and closing', () => {
    it('opens on a click of its trigger, and closes on the next', async () => {
        expect(popoverElement()).toBeNull();
        await open();
        expect(isOpen()).toBe(true);
        expect(host.popover().isOpen()).toBe(true);

        await click(trigger);
        expect(isOpen()).toBe(false);
        expect(host.popover().isOpen()).toBe(false);
    });

    it('answers to its methods', async () => {
        const directive = host.trigger();
        directive.open();
        await settle();
        expect(directive.isOpen()).toBe(true);

        directive.toggle();
        await settle();
        expect(directive.isOpen()).toBe(false);

        directive.toggle();
        await settle();
        host.popover().close();
        await settle();
        expect(isOpen()).toBe(false);
    });

    it('creates its pane once and reuses it', async () => {
        await open();
        const first = shownPane();
        await click(trigger);
        await open();
        expect(shownPane()).toBe(first);
    });

    it('emits opened and closed once per cycle, from the trigger and the popover', async () => {
        await open();
        expect([host.opened, host.triggerOpened, host.closed, host.triggerClosed]).toEqual([
            1, 1, 0, 0
        ]);
        await click(trigger);
        expect([host.opened, host.triggerOpened, host.closed, host.triggerClosed]).toEqual([
            1, 1, 1, 1
        ]);
    });

    it('emits neither for a popover closed before it entered', async () => {
        const directive = host.trigger();
        directive.open();
        directive.close();
        await settle();
        expect([host.opened, host.closed]).toEqual([0, 0]);
    });
});

describe('the trigger', () => {
    it('says it opens a dialog, and whether it is open', async () => {
        expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(trigger.hasAttribute('aria-controls')).toBe(false);

        await open();
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(trigger.getAttribute('aria-controls')).toBe(shownDialog().id);
        expect(shownDialog().id).toBe(host.popover().id);
    });

    it('reports itself closed as soon as a close starts', async () => {
        await open();
        host.trigger().close();
        expect(host.trigger().isOpen()).toBe(false);
    });

    describe('while disabled', () => {
        beforeEach(() => {
            host.disabled.set(true);
            render();
        });

        it('ignores a click', async () => {
            await click(trigger);
            expect(isOpen()).toBe(false);
        });

        it('ignores open()', async () => {
            host.trigger().open();
            await settle();
            expect(isOpen()).toBe(false);
        });
    });

    it('closes an open popover when it becomes disabled', async () => {
        await open();
        host.disabled.set(true);
        render();
        await settle();
        expect(isOpen()).toBe(false);
    });
});

describe('dismissal', () => {
    it('closes on Escape, and returns focus to the trigger', async () => {
        await open();
        const event = key(byId('name'), 'Escape');
        await settle();
        expect(event.defaultPrevented).toBe(true);
        expect(isOpen()).toBe(false);
        expect(document.activeElement).toBe(trigger);
    });

    it('closes on Escape at the trigger', async () => {
        await open();
        key(trigger, 'Escape');
        await settle();
        expect(isOpen()).toBe(false);
    });

    it('leaves an Escape with a modifier, or one already handled, alone', async () => {
        await open();
        key(byId('name'), 'Escape', { shiftKey: true });
        const handled = new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true
        });
        handled.preventDefault();
        byId('name').dispatchEvent(handled);
        await settle();
        expect(isOpen()).toBe(true);
    });

    it('leaves Escape alone when the config says so', async () => {
        setup([providePopoverConfig({ closeOnEscape: false })]);
        await open();
        key(byId('name'), 'Escape');
        await settle();
        expect(isOpen()).toBe(true);
    });

    it('closes on a click outside, and leaves focus where the click put it', async () => {
        await open();
        const outside = byId('outside');
        outside.focus();
        await click(outside);
        expect(isOpen()).toBe(false);
        expect(document.activeElement).toBe(outside);
    });

    it('stays open for a click inside', async () => {
        await open();
        await click(byId('name'));
        expect(isOpen()).toBe(true);
    });

    it('stays open for a click outside when the config says so', async () => {
        setup([providePopoverConfig({ closeOnOutsideClick: false })]);
        await open();
        await click(byId('outside'));
        expect(isOpen()).toBe(true);
    });

    it('closes when Tab leaves it, without pulling focus back', async () => {
        await open();
        const outside = byId('outside');
        tabTo(outside);
        await settle();
        expect(isOpen()).toBe(false);
        expect(document.activeElement).toBe(outside);
    });

    it('stays open while focus moves inside it, or back to its trigger', async () => {
        await open();
        tabTo(byId('cancel'));
        tabTo(trigger);
        await settle();
        expect(isOpen()).toBe(true);
    });

    it('closes from a close button, and returns focus to the trigger', async () => {
        await open();
        const cancel = byId('cancel');
        cancel.focus();
        await click(cancel);
        expect(isOpen()).toBe(false);
        expect(document.activeElement).toBe(trigger);
    });

    it('keeps a close button from submitting a form', async () => {
        await open();
        expect(byId('cancel').getAttribute('type')).toBe('button');
        expect(byId('close-span').hasAttribute('type')).toBe(false);
    });

    it('leaves focus alone on close when the config says so', async () => {
        setup([providePopoverConfig({ restoreFocus: false })]);
        await open();
        key(byId('name'), 'Escape');
        await settle();
        expect(isOpen()).toBe(false);
        expect(document.activeElement).not.toBe(trigger);
    });
});

describe('focus', () => {
    it('moves to the first element Tab reaches as it opens', async () => {
        await open();
        expect(document.activeElement).toBe(byId('name'));
    });

    it('moves to the dialog itself with autoFocus panel', async () => {
        setup([providePopoverConfig({ autoFocus: 'panel' })]);
        await open();
        expect(document.activeElement).toBe(shownDialog());
    });

    it('stays on the trigger with autoFocus false', async () => {
        setup([providePopoverConfig({ autoFocus: false })]);
        await open();
        expect(document.activeElement).toBe(trigger);
    });

    it('moves to the dialog when nothing in it takes focus', async () => {
        create(PlainHost);
        const plainTrigger = byId('trigger');
        plainTrigger.focus();
        await click(plainTrigger);
        expect(document.activeElement).toBe(shownDialog());
    });

    it('leaves focus that has moved on alone', async () => {
        const outside = byId('outside');
        outside.focus();
        host.trigger().open();
        await settle();
        expect(document.activeElement).toBe(outside);
    });
});

describe('accessibility', () => {
    it('is a dialog, and not a modal one', async () => {
        await open();
        expect(shownDialog().getAttribute('role')).toBe('dialog');
        expect(shownDialog().hasAttribute('aria-modal')).toBe(false);
        expect(shownDialog().getAttribute('tabindex')).toBe('-1');
    });

    it('is named by its title', async () => {
        await open();
        const title = required(
            document.querySelector<HTMLElement>('.duc-popover__title'),
            'the title'
        );
        expect(title.id).toBe(`${host.popover().id}-title`);
        expect(shownDialog().getAttribute('aria-labelledby')).toBe(title.id);
        expect(shownDialog().hasAttribute('aria-label')).toBe(false);
    });

    it('takes its own aria-label over its title', async () => {
        host.label.set('Rename');
        render();
        await open();
        expect(shownDialog().getAttribute('aria-label')).toBe('Rename');
        expect(shownDialog().hasAttribute('aria-labelledby')).toBe(false);
    });

    it('takes its own aria-labelledby over its title', async () => {
        host.labelledby.set('outside');
        render();
        await open();
        expect(shownDialog().getAttribute('aria-labelledby')).toBe('outside');
    });

    it('has no name once its title leaves', async () => {
        host.titled.set(false);
        render();
        await open();
        expect(shownDialog().hasAttribute('aria-labelledby')).toBe(false);
    });

    it('moves its name off the empty declaration', () => {
        host.label.set('Rename');
        render();
        const declaration = required(
            document.querySelector('durusu-popover'),
            'the popover element'
        );
        expect(declaration.hasAttribute('aria-label')).toBe(false);
    });
});

describe('modal', () => {
    beforeEach(() => setup([providePopoverConfig({ modal: true })]));

    it('marks itself modal, behind a backdrop', async () => {
        await open();
        expect(shownDialog().getAttribute('aria-modal')).toBe('true');
        expect(document.querySelector('.dub-overlay__backdrop')).not.toBeNull();
    });

    it('keeps Tab inside', async () => {
        await open();
        byId('close-span').setAttribute('tabindex', '-1');
        const cancel = byId('cancel');
        cancel.focus();
        const event = key(cancel, 'Tab');
        expect(event.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(byId('name'));
    });

    it('stays open when Tab moves focus out', async () => {
        await open();
        tabTo(byId('outside'));
        await settle();
        expect(isOpen()).toBe(true);
    });

    it('closes on a click of its backdrop', async () => {
        await open();
        const backdrop = required(
            document.querySelector<HTMLElement>('.dub-overlay__backdrop'),
            'the backdrop'
        );
        await click(backdrop);
        expect(isOpen()).toBe(false);
    });
});

describe('one popover at a time', () => {
    const openFrom = async (id: string) => {
        const element = byId(id);
        element.focus();
        element.click();
        await settle();
    };

    beforeEach(() => {
        create(NestedHost);
    });

    it('closes the open popover when another opens', async () => {
        await openFrom('outer-trigger');
        await openFrom('other-trigger');
        expect(openDialogs()).toEqual(['Other']);
    });

    // Opened by code with focus left in place, only the coordinator closes the first.
    it('closes the open popover when another opens by code', async () => {
        const nested = create(NestedHost, [providePopoverConfig({ autoFocus: false })]);
        const directive = (id: string) =>
            nested.debugElement.query(By.css(`#${id}`)).injector.get(PopoverTrigger);
        directive('outer-trigger').open();
        await settle();
        directive('other-trigger').open();
        await settle();
        expect(openDialogs()).toEqual(['Other']);
    });

    it('keeps a parent open for a popover opened inside it', async () => {
        await openFrom('outer-trigger');
        await openFrom('inner-trigger');
        expect(openDialogs().sort()).toEqual(['Inner', 'Outer']);
    });

    it('closes a nested popover with its parent', async () => {
        await openFrom('outer-trigger');
        await openFrom('inner-trigger');
        key(byId('inner-button'), 'Escape');
        await settle();
        key(byId('inner-trigger'), 'Escape');
        await settle();
        expect(openDialogs()).toEqual([]);
    });

    it('stays open while focus moves into a nested popover', async () => {
        await openFrom('outer-trigger');
        await openFrom('inner-trigger');
        tabTo(byId('inner-button'));
        await settle();
        expect(openDialogs().sort()).toEqual(['Inner', 'Outer']);
    });

    it('closes both when another popover opens', async () => {
        await openFrom('outer-trigger');
        await openFrom('inner-trigger');
        await openFrom('other-trigger');
        expect(openDialogs()).toEqual(['Other']);
    });

    it('moves a shared popover to the last trigger that opened it', async () => {
        create(SharedHost);
        await openFrom('first');
        await openFrom('second');
        expect(byId('first').getAttribute('aria-expanded')).toBe('false');
        expect(byId('second').getAttribute('aria-expanded')).toBe('true');
        expect(openDialogs()).toEqual(['Shared']);
    });
});

describe('content', () => {
    it('renders a popoverContent template afresh at each open', async () => {
        create(LazyHost);
        const lazyTrigger = byId('trigger');
        expect(document.getElementById('lazy-input')).toBeNull();

        lazyTrigger.focus();
        await click(lazyTrigger);
        const first = byId('lazy-input');
        expect(document.activeElement).toBe(first);
        // A title in the template names the popover too.
        expect(shownDialog().getAttribute('aria-labelledby')).toMatch(/-title$/);

        key(first, 'Escape');
        await settle();
        expect(document.getElementById('lazy-input')).toBeNull();

        await click(lazyTrigger);
        expect(byId('lazy-input')).not.toBe(first);
    });

    it('keeps a nested popover’s popoverContent its own', async () => {
        create(NestedLazyHost);
        await click(byId('trigger'));
        expect(document.getElementById('outer-text')).not.toBeNull();
        expect(document.getElementById('inner-text')).toBeNull();
    });

    it('aligns its actions at the end by default', async () => {
        await open();
        const actions = required(
            document.querySelector<HTMLElement>('[popoverActions]'),
            'the actions'
        );
        expect(actions.className).toBe('duc-popover__actions duc-popover__actions--align-end');
        host.align.set('start');
        render();
        expect(actions.classList.contains('duc-popover__actions--align-start')).toBe(true);
    });
});

describe('placement', () => {
    it('sits below its trigger by default', async () => {
        await open();
        expect(popoverElement()?.classList.contains('duc-popover--bottom')).toBe(true);
    });

    it('moves to a new side while open', async () => {
        await open();
        host.position.set('top');
        render();
        await settle();
        expect(isOpen()).toBe(true);
        expect(popoverElement()?.classList.contains('duc-popover--top')).toBe(true);
    });

    it('flips to the opposite side when there is no room', async () => {
        // Placed by pixel offsets, as without CSS anchor positioning.
        vi.spyOn(window.CSS, 'supports').mockReturnValue(false);
        setViewport(1000, 800);
        setRect(trigger, { left: 400, top: 700, width: 80, height: 30 });
        setPaneSize(300, 200);
        await open();
        expect(popoverElement()?.classList.contains('duc-popover--top')).toBe(true);
        expect(shownPane().style.bottom).toBe('100px');
    });

    // Beside the trigger it would cover its neighbours.
    it('stays on its axis near a viewport edge, pushed into view', async () => {
        vi.spyOn(window.CSS, 'supports').mockReturnValue(false);
        setViewport(1000, 800);
        setRect(trigger, { left: 0, top: 300, width: 40, height: 30 });
        setPaneSize(300, 120);
        await open();
        expect(popoverElement()?.classList.contains('duc-popover--bottom')).toBe(true);
        expect(shownPane().style.left).toBe('8px');
        expect(shownPane().style.top).toBe('330px');
    });

    // Pushed on-screen it would cover its trigger, so the stylesheet caps it.
    it('shrinks beside its trigger when too tall for either side', async () => {
        vi.spyOn(window.CSS, 'supports').mockReturnValue(false);
        setViewport(1000, 800);
        setRect(trigger, { left: 400, top: 300, width: 80, height: 30 });
        setPaneSize(300, 1200);
        await open();
        expect(popoverElement()?.classList.contains('duc-popover--bottom')).toBe(true);
        expect(shownPane().style.top).toBe('330px');
        expect(shownPane().style.getPropertyValue('--dub-overlay-available-height')).toBe('462px');
    });

    it('keeps the logical name of an inline side under RTL', async () => {
        setup([provideDocumentDirection('rtl')]);
        host.position.set('start');
        render();
        await open();
        expect(popoverElement()?.classList.contains('duc-popover--start')).toBe(true);
    });

    it('leaves the gap to the theme, with no inline offset', async () => {
        await open();
        const element = required(popoverElement(), 'the popover');
        expect(element.style.getPropertyValue('--duc-popover-offset')).toBe('');
        expect(element.hasAttribute('style')).toBe(false);
    });
});

describe('the arrow', () => {
    /** Arrow's offset along the surface, written on the next frame. */
    const arrowOffset = () => shownDialog().style.getPropertyValue('--duc-popover-arrow-offset');

    it('is drawn by default, as on the tooltip', async () => {
        await open();
        expect(popoverElement()?.classList.contains('duc-popover--arrow')).toBe(true);
        expect(document.querySelector('.duc-popover__arrow')?.getAttribute('aria-hidden')).toBe(
            'true'
        );
    });

    it('drops when the popover asks', async () => {
        host.arrow.set(false);
        render();
        await open();
        expect(popoverElement()?.classList.contains('duc-popover--arrow')).toBe(false);
        await wait(32);
        expect(arrowOffset()).toBe('');
    });

    it('drops for a subtree whose config says so, unless the popover asks for it', async () => {
        setup([providePopoverConfig({ showArrow: false })]);
        await open();
        expect(popoverElement()?.classList.contains('duc-popover--arrow')).toBe(false);
        host.arrow.set(true);
        render();
        expect(popoverElement()?.classList.contains('duc-popover--arrow')).toBe(true);
    });

    it('comes and goes while the popover is open', async () => {
        await open();
        host.arrow.set(false);
        render();
        expect(popoverElement()?.classList.contains('duc-popover--arrow')).toBe(false);
        host.arrow.set(undefined);
        render();
        expect(popoverElement()?.classList.contains('duc-popover--arrow')).toBe(true);
    });

    // Pushed along a viewport edge, the arrow stays on the trigger.
    it('points at the centre of the trigger when the popover is pushed along an edge', async () => {
        vi.spyOn(window.CSS, 'supports').mockReturnValue(false);
        setViewport(1000, 800);
        setRect(trigger, { left: 0, top: 300, width: 40, height: 30 });
        setPaneSize(300, 120);
        await open();
        await wait(32);
        // Measured at the viewport's origin, so the offset is the trigger's centre.
        expect(arrowOffset()).toBe('20px');
        expect(popoverElement()?.classList.contains('duc-popover--bottom')).toBe(true);
    });

    // A shrunk popover keeps its side, so the arrow still faces the trigger.
    it('keeps its side when the popover shrinks', async () => {
        vi.spyOn(window.CSS, 'supports').mockReturnValue(false);
        setViewport(1000, 800);
        setRect(trigger, { left: 400, top: 300, width: 80, height: 30 });
        setPaneSize(300, 1200);
        await open();
        await wait(32);
        expect(popoverElement()?.classList.contains('duc-popover--bottom')).toBe(true);
        expect(arrowOffset()).toBe('440px');
    });
});

describe('the pane', () => {
    it('carries the config and consumer classes', async () => {
        setup([providePopoverConfig({ panelClass: 'from-config' })]);
        host.panelClass.set(['from-input', 'second']);
        render();
        await open();
        const classes = shownPane().classList;
        for (const name of ['from-config', 'from-input', 'second']) {
            expect(classes.contains(name)).toBe(true);
        }
    });

    it('replaces the consumer classes when they change while open', async () => {
        host.panelClass.set('first');
        render();
        await open();
        host.panelClass.set('next');
        render();
        expect(shownPane().classList.contains('first')).toBe(false);
        expect(shownPane().classList.contains('next')).toBe(true);
    });

    // Only the surface takes the pointer.
    it('lets the pointer through', async () => {
        await open();
        expect(shownPane().style.pointerEvents).toBe('none');
    });
});

describe('the surface', () => {
    function surface(phase: TransitionPhase): HTMLElement {
        TestBed.resetTestingModule();
        const panel = TestBed.createComponent(PopoverPanel);
        panel.componentRef.setInput('phase', phase);
        panel.detectChanges();
        return panel.nativeElement.querySelector('.duc-popover');
    }

    it('draws its open style from the opening phase', () => {
        expect(surface('opening').classList.contains('duc-popover--open')).toBe(true);
        expect(surface('open').classList.contains('duc-popover--open')).toBe(true);
    });

    it('draws its closed style while closed or closing', () => {
        expect(surface('closed').classList.contains('duc-popover--open')).toBe(false);
        expect(surface('closing').classList.contains('duc-popover--open')).toBe(false);
    });

    // Drawn once without its class, the popover would never fade in.
    it('is drawn closed before its bindings first run', () => {
        TestBed.resetTestingModule();
        const panel = TestBed.createComponent(PopoverPanel);
        const element = required(
            (panel.nativeElement as HTMLElement).querySelector<HTMLElement>('.duc-popover'),
            'the popover element'
        );
        expect(element.className).toBe('duc-popover');
    });

    it('marks its exit, and only its exit, as leaving', () => {
        expect(surface('closing').classList.contains('duc-popover--leaving')).toBe(true);
        for (const phase of ['closed', 'opening', 'open'] as const) {
            expect(surface(phase).classList.contains('duc-popover--leaving')).toBe(false);
        }
    });
});

describe('config', () => {
    it('falls back to the default for an invalid viewport margin', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        vi.spyOn(window.CSS, 'supports').mockReturnValue(false);
        setup([providePopoverConfig({ viewportMargin: -4 })]);
        setViewport(1000, 800);
        setRect(trigger, { left: 0, top: 300, width: 40, height: 30 });
        setPaneSize(300, 120);
        await open();
        expect(warn).toHaveBeenCalled();
        expect(shownPane().style.left).toBe('8px');
    });
});

describe('destruction', () => {
    it('removes its pane', async () => {
        await open();
        fixture.destroy();
        expect(pane()?.isConnected ?? false).toBe(false);
    });

    it('emits nothing once destroyed', async () => {
        await open();
        fixture.destroy();
        expect(host.closed).toBe(0);
        expect(host.triggerClosed).toBe(0);
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the popover stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./popover.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    // A slot that names no token has no fallback, so the property drops.
    it('reads only tokens it defines', () => {
        const unset = css.match(/var\(--duc-popover-[a-z0-9-]+\)/g) ?? [];
        expect(unset.filter(reference => !reference.includes('arrow-size'))).toEqual([]);
    });

    it('takes its values from the design system spec', () => {
        for (const reference of [
            'var(--duc-popover-background-color, var(--duc-panel-background-color, var(--durusu-sys-surface-overlay)))',
            'var(--duc-popover-border-color, var(--duc-panel-border-color, var(--durusu-sys-outline-subtle)))',
            'var(--duc-popover-elevation-shadow, var(--duc-panel-elevation-shadow, var(--durusu-sys-elevation-2)))',
            'var(--duc-popover-border-radius, var(--duc-panel-border-radius, var(--durusu-sys-radius-xl)))',
            'var(--duc-popover-padding, 16px)',
            'var(--duc-popover-gap, 8px)',
            'var(--duc-popover-width, 18rem)',
            'var(--duc-popover-offset, 4px)',
            'var(--duc-popover-title-font, var(--durusu-sys-font-weight-semibold) var(--durusu-sys-title-small-font-size)/var(--durusu-sys-title-small-line-height) var(--durusu-sys-font-family))',
            'var(--duc-popover-title-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-popover-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-small-font-size)/var(--durusu-sys-body-small-line-height) var(--durusu-sys-font-family))',
            'var(--duc-popover-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-popover-enter-duration, var(--durusu-sys-duration-150))',
            'var(--duc-popover-enter-easing, var(--durusu-sys-easing-enter))',
            'var(--duc-popover-exit-duration, var(--durusu-sys-duration-80))',
            'var(--duc-popover-exit-easing, var(--durusu-sys-easing-exit))'
        ]) {
            expect(css).toContain(reference);
        }
    });

    it('draws no zoom', () => {
        expect(css).not.toContain('scale(');
    });

    it('sizes its arrow from its token, only while it has one', () => {
        expect(css).toMatch(/\.duc-popover \{\s*--duc-popover-arrow-size: 0px;/);
        expect(css).toContain(
            '.duc-popover--arrow {\n    --duc-popover-arrow-size: var(--duc-popover-arrow-height, 8px);'
        );
        expect(css).toMatch(
            /\.duc-popover:not\(\.duc-popover--arrow\) \.duc-popover__arrow \{\s*display: none;/
        );
    });

    it('reserves the offset and the arrow around its surface', () => {
        expect(css).toContain(
            'padding: calc(var(--duc-popover-arrow-size) + var(--duc-popover-offset, 4px));'
        );
    });

    it('fills its arrow with its surface, and traces it with its hairline', () => {
        expect(css).toMatch(
            /\.duc-popover__surface \.duc-popover__arrow-fill \{\s*fill: var\(--duc-popover-background-color/
        );
        expect(css).toMatch(
            /\.duc-popover__surface \.duc-popover__arrow-outline \{\s*stroke: var\(--duc-popover-border-color/
        );
    });

    // The arrow sits outside the scrolling body, so a shrunk popover keeps it.
    it('scrolls its body, not the surface that holds the arrow', () => {
        expect(css).toMatch(/\.duc-popover__body \{[^}]*overflow: auto;/);
        expect(css).not.toMatch(/\.duc-popover__surface \{[^}]*overflow: auto;/);
    });

    it('fades in from the opening phase', () => {
        expect(css).toMatch(/\.duc-popover--open \{\s*opacity: 1;/);
    });

    it('slides in from its trigger, by the enter distance', () => {
        const distance = 'var(--duc-popover-enter-distance, 6px)';
        const negative = `calc(-1 * ${distance})`;
        const side = (selector: string, translate: string) =>
            expect(css).toContain(
                `:where(${selector}) .duc-popover__surface {\n    translate: ${translate};`
            );
        side('.duc-popover--top', `0px ${distance}`);
        side('.duc-popover--bottom', `0px ${negative}`);
        side('.duc-popover--start', `${distance} 0px`);
        side('.duc-popover--end', `${negative} 0px`);
        side('.duc-popover--start:dir(rtl)', `${negative} 0px`);
        side('.duc-popover--end:dir(rtl)', `${distance} 0px`);
        expect(css).not.toMatch(/--_duc-popover/);
    });

    it('holds its place while it fades out', () => {
        expect(css).toMatch(
            /\.duc-popover--open \.duc-popover__surface, \.duc-popover--leaving \.duc-popover__surface \{\s*translate: 0px 0px;/
        );
    });

    it('takes the pointer only while open', () => {
        expect(css).toMatch(/\.duc-popover \{[^}]*pointer-events: none;/);
        expect(css).toMatch(
            /\.duc-popover--open \.duc-popover__surface \{\s*pointer-events: auto;/
        );
    });

    it('shrinks to the room the overlay leaves it', () => {
        expect(css).toContain('max-block-size: calc(var(--dub-overlay-available-height, 100vh)');
        expect(css).toContain('max-inline-size: calc(var(--dub-overlay-available-width, 100vw)');
    });

    it('keeps only the fade under reduced or disabled motion', () => {
        expect(css).toMatch(
            /@media \(prefers-reduced-motion: reduce\) \{\s*:root:not\(\[data-durusu-motion\]\) \.duc-popover__surface \{\s*translate: none;/
        );
        expect(css).toContain(
            ':root[data-durusu-motion=reduced] .duc-popover__surface, :root[data-durusu-motion=disabled] .duc-popover__surface {\n    translate: none;'
        );
    });
});

describe('popover overrides', () => {
    const themed = (body: string) =>
        compileString(`@use 'popover/popover-theme' as popover;\n${body}`, options).css;

    it('sets a token on the scope itself, since popovers render in the overlay', () => {
        const css = themed(`:root { @include popover.overrides((width: 24rem)); }`);
        expect(css).toMatch(/:root \{\s*--duc-popover-width: 24rem;/);
    });

    it('fails the build on a name it does not know', () => {
        expect(() =>
            themed(`.x { @include popover.overrides((container-max-width: 1px)); }`)
        ).toThrow(/is not one of the component's tokens/);
    });
});
