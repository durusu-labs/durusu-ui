// @vitest-environment jsdom

import { Component, Provider, signal, TemplateRef, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_FLAGS } from '@durusu/base/platform';
import { provideDocumentDirection, required } from '@durusu/base/testing';
import { TransitionPhase, MotionService } from '@durusu/base/motion';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tooltip, TooltipPanel } from './tooltip';
import { provideTooltipConfig } from './tooltip-config';
import { TooltipModule } from './tooltip-module';
import { TooltipPosition, TooltipTrigger } from './tooltip-types';
import { fileURLToPath } from 'node:url';

afterEach(() => document.documentElement.removeAttribute('dir'));

const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { state: () => 'disabled', disabled: () => true, animate: () => false }
};

const HOVER: Provider = { provide: PLATFORM_FLAGS, useValue: { hasHover: true } };

/** Default show delay. */
const SHOW_DELAY = 500;

/** Minimum hide delay of a hoverable tooltip. */
const HOVER_GRACE = 80;

@Component({
    selector: 'durusu-tooltip-host',
    template: `
        <button
            #tip="durusuTooltip"
            [durusuTooltip]="useTemplate() ? tpl : content()"
            [tooltipAriaLabel]="ariaLabel()"
            [tooltipData]="data()"
            [tooltipDisabled]="disabled()"
            [tooltipPosition]="position()"
            [tooltipTrigger]="trigger()"
            [tooltipOpenDelay]="showDelay()"
            [tooltipCloseDelay]="hideDelay()"
            [tooltipHoverable]="hoverable()"
            [tooltipPanelClass]="panelClass()"
            [tooltipShowArrow]="arrow()"
            [tooltipTouchGestures]="touchGestures()"
            [disabled]="nativeDisabled()"
            (tooltipOpened)="shown = shown + 1"
            (tooltipClosed)="hidden = hidden + 1"
        >
            Save
        </button>
        <ng-template #tpl let-whole let-name="name">Hello {{ name ?? whole }}</ng-template>
    `,
    imports: [Tooltip]
})
class TooltipHost {
    readonly tooltip = viewChild.required<Tooltip>('tip');
    readonly template = viewChild.required<TemplateRef<unknown>>('tpl');

    readonly content = signal('Saves your draft');
    readonly useTemplate = signal(false);
    readonly ariaLabel = signal<string | undefined>(undefined);
    readonly data = signal<unknown>(undefined);
    readonly disabled = signal(false);
    readonly position = signal<TooltipPosition>('top');
    readonly trigger = signal<TooltipTrigger | TooltipTrigger[]>(['hover', 'focus']);
    readonly showDelay = signal<number | undefined>(undefined);
    readonly hideDelay = signal<number | undefined>(undefined);
    readonly hoverable = signal<boolean | undefined>(undefined);
    readonly panelClass = signal<string | string[] | undefined>(undefined);
    readonly arrow = signal<boolean | undefined>(undefined);
    readonly touchGestures = signal<boolean | undefined>(undefined);
    readonly nativeDisabled = signal(false);

    shown = 0;
    hidden = 0;
}

/** Host that takes everything from the config. */
@Component({
    selector: 'durusu-config-host',
    template: `<button durusuTooltip="Saves your draft">Save</button>`,
    imports: [Tooltip]
})
class ConfigHost {}

/** Toolbar of two triggers. */
@Component({
    selector: 'durusu-toolbar-host',
    template: `
        <button id="bold" durusuTooltip="Bold">B</button>
        <button id="italic" durusuTooltip="Italic">I</button>
    `,
    imports: [TooltipModule]
})
class ToolbarHost {}

/** Icon button named only by its tooltip. */
@Component({
    selector: 'durusu-icon-host',
    template: `
        <button id="icon" durusuTooltip="Delete">
            <svg aria-hidden="true"><path d="M0 0h1v1H0z" /></svg>
        </button>
        <button id="named" durusuTooltip="Removes the row" aria-label="Delete row">
            <svg aria-hidden="true"><path d="M0 0h1v1H0z" /></svg>
        </button>
        <button id="soft" durusuTooltip="Not now" aria-disabled="true">Later</button>
        <button id="busy" durusuTooltip="Saving" aria-disabled="true" aria-busy="true">Save</button>
    `,
    imports: [Tooltip]
})
class IconHost {}

let fixture: ComponentFixture<TooltipHost>;
let host: TooltipHost;
let trigger: HTMLButtonElement;

function setup(providers: Provider[] = []) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
        imports: [TooltipHost],
        providers: [ANIMATIONS_OFF, HOVER, ...providers]
    });
    fixture = TestBed.createComponent(TooltipHost);
    host = fixture.componentInstance;
    render();
    trigger = fixture.nativeElement.querySelector('button');
}

/** Creates another host, with the same providers as `setup()`. */
function create<T>(type: new () => T, providers: Provider[] = []): ComponentFixture<T> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
        imports: [type],
        providers: [ANIMATIONS_OFF, HOVER, ...providers]
    });
    const created = TestBed.createComponent(type);
    created.detectChanges();
    TestBed.tick();
    return created;
}

/** Flushes bindings, effects and render hooks. */
function render(): void {
    fixture.detectChanges();
    TestBed.tick();
}

/** Advances the timers, then renders. */
async function wait(milliseconds = 0): Promise<void> {
    await vi.advanceTimersByTimeAsync(milliseconds);
    render();
    await vi.advanceTimersByTimeAsync(0);
    render();
}

/** Advances the timers, then renders the whole app. */
async function tick(milliseconds = 0): Promise<void> {
    await vi.advanceTimersByTimeAsync(milliseconds);
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(0);
    TestBed.tick();
}

/** Runs follow-up timers. A zero delay is clamped to 1ms, as in a browser. */
const settle = () => wait(5);

/** Stubs an element's box; jsdom lays nothing out. */
function setRect(
    element: Element,
    box: { left: number; top: number; width: number; height: number }
): void {
    const right = box.left + box.width;
    const bottom = box.top + box.height;
    const rect = { ...box, x: box.left, y: box.top, right, bottom };
    element.getBoundingClientRect = () => ({ ...rect, toJSON: () => ({}) }) as DOMRect;
}

/** Stubs the viewport that the position strategy measures. */
function setViewport(width: number, height: number): void {
    const root = document.documentElement;
    Object.defineProperty(root, 'clientWidth', { value: width, configurable: true });
    Object.defineProperty(root, 'clientHeight', { value: height, configurable: true });
}

const tooltip = () => document.querySelector<HTMLElement>('.duc-tooltip');
const tooltips = () => Array.from(document.querySelectorAll<HTMLElement>('.duc-tooltip--open'));
const pane = () => document.querySelector<HTMLElement>('.dub-overlay__panel');
/** Returns the tooltip, failing when none is rendered. */
const shownTooltip = () => required(tooltip(), 'the tooltip');
/** Returns the overlay pane, failing when none is attached. */
const shownPane = () => required(pane(), 'the overlay pane');
const isShown = () => !!tooltip()?.classList.contains('duc-tooltip--open');

function fire(target: EventTarget, type: string, init: MouseEventInit = {}): void {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, ...init }));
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

function touch(target: EventTarget, type: string, x = 40, y = 30): void {
    const event = new Event(type, { bubbles: true, cancelable: true });
    const points = type === 'touchend' ? [] : [{ clientX: x, clientY: y, identifier: 0 }];
    Object.defineProperty(event, 'touches', { value: points });
    Object.defineProperty(event, 'changedTouches', { value: points });
    target.dispatchEvent(event);
}

async function hoverIn(): Promise<void> {
    fire(trigger, 'mouseenter');
    await wait(SHOW_DELAY);
}

/** Moves the pointer off the trigger, and lets the tooltip hide. */
async function hoverOut(): Promise<void> {
    fire(trigger, 'mouseleave');
    await wait(HOVER_GRACE);
    await settle();
}

/** Returns an element's accessible description. */
function description(element: Element = trigger): string {
    const ids = (element.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    return ids.map(id => document.getElementById(id)?.textContent ?? '').join(' ');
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

describe('showing and hiding', () => {
    it('shows on hover once the show delay passes', async () => {
        fire(trigger, 'mouseenter');
        await wait(SHOW_DELAY - 1);
        expect(isShown()).toBe(false);
        await wait(1);
        expect(isShown()).toBe(true);
    });

    it('waits the hover grace before hiding a hoverable tooltip', async () => {
        await hoverIn();
        fire(trigger, 'mouseleave');
        await wait(HOVER_GRACE - 1);
        expect(isShown()).toBe(true);
        await wait(1);
        await settle();
        expect(isShown()).toBe(false);
    });

    it('waits the hide delay before hiding a tooltip that is not hoverable', async () => {
        host.hoverable.set(false);
        host.hideDelay.set(200);
        render();
        await hoverIn();
        fire(trigger, 'mouseleave');
        await wait(199);
        expect(isShown()).toBe(true);
        await wait(1);
        await settle();
        expect(isShown()).toBe(false);
    });

    it('hides at once without a hide delay when it is not hoverable', async () => {
        host.hoverable.set(false);
        render();
        await hoverIn();
        fire(trigger, 'mouseleave');
        await settle();
        expect(isShown()).toBe(false);
    });

    it('takes its own delays over the config', async () => {
        host.showDelay.set(0);
        render();
        fire(trigger, 'mouseenter');
        await wait();
        expect(isShown()).toBe(true);
    });

    it('stays shown when the pointer returns within the grace', async () => {
        await hoverIn();
        fire(trigger, 'mouseleave');
        await wait(40);
        fire(trigger, 'mouseenter');
        await wait(SHOW_DELAY);
        expect(isShown()).toBe(true);
    });

    it('shows on a mouse even where the primary pointer cannot hover, as on a touch laptop', async () => {
        setup([{ provide: PLATFORM_FLAGS, useValue: { hasHover: false } }]);
        await hoverIn();
        expect(isShown()).toBe(true);
    });

    it('ignores the mouse events a touch emulates', async () => {
        setup();
        touch(trigger, 'touchstart');
        touch(trigger, 'touchend');
        await hoverIn();
        expect(isShown()).toBe(false);
    });
});

describe('between tooltips', () => {
    let toolbar: ComponentFixture<ToolbarHost>;
    const button = (id: string) =>
        required(
            (toolbar.nativeElement as HTMLElement).querySelector<HTMLElement>(`#${id}`),
            `#${id}`
        );
    const shownText = () => tooltips().map(element => element.textContent?.trim());

    beforeEach(() => {
        toolbar = create(ToolbarHost);
    });

    afterEach(() => toolbar.destroy());

    it('shows the next tooltip without its delay once one has shown', async () => {
        fire(button('bold'), 'mouseenter');
        await tick(SHOW_DELAY);
        fire(button('bold'), 'mouseleave');
        fire(button('italic'), 'mouseenter');
        await tick();
        expect(shownText()).toEqual(['Italic']);
    });

    it('waits the delay again once the skip window has passed', async () => {
        fire(button('bold'), 'mouseenter');
        await tick(SHOW_DELAY);
        fire(button('bold'), 'mouseleave');
        await tick(HOVER_GRACE + 5);
        await tick(300);
        fire(button('italic'), 'mouseenter');
        await tick();
        expect(shownText()).toEqual([]);
        await tick(SHOW_DELAY);
        expect(shownText()).toEqual(['Italic']);
    });

    it('shows one tooltip at a time', async () => {
        const bold = toolbar.debugElement.children[0].injector.get(Tooltip);
        const italic = toolbar.debugElement.children[1].injector.get(Tooltip);
        bold.show(0);
        await tick();
        italic.show(0);
        await tick(5);
        expect(shownText()).toEqual(['Italic']);
        expect(bold.isVisible()).toBe(false);
    });
});

describe('triggers', () => {
    it('shows at once for keyboard focus, and not for a click', async () => {
        // jsdom matches :focus-visible on every focus, so the heuristic is played here.
        let keyboard = false;
        const matches = trigger.matches.bind(trigger);
        vi.spyOn(trigger, 'matches').mockImplementation(selector =>
            selector === ':focus-visible' ? keyboard && matches(':focus') : matches(selector)
        );
        fire(trigger, 'mousedown', { buttons: 1, detail: 1 });
        trigger.focus();
        await wait(SHOW_DELAY);
        expect(isShown()).toBe(false);

        trigger.blur();
        await wait();
        key(document, 'Tab');
        keyboard = true;
        trigger.focus();
        await wait();
        expect(isShown()).toBe(true);
    });

    it('hides on blur', async () => {
        key(document, 'Tab');
        trigger.focus();
        await wait();
        trigger.blur();
        await settle();
        expect(isShown()).toBe(false);
    });

    it('toggles on click with the click trigger, and ignores hover', async () => {
        host.trigger.set('click');
        render();
        await hoverIn();
        expect(isShown()).toBe(false);

        trigger.click();
        await wait();
        expect(isShown()).toBe(true);
        trigger.click();
        await settle();
        expect(isShown()).toBe(false);
    });

    it('answers only to its methods with the manual trigger', async () => {
        host.trigger.set('manual');
        render();
        await hoverIn();
        expect(isShown()).toBe(false);

        host.tooltip().show(0);
        await wait();
        expect(isShown()).toBe(true);
        expect(host.tooltip().isVisible()).toBe(true);

        host.tooltip().hide(0);
        await settle();
        expect(isShown()).toBe(false);

        host.tooltip().toggle();
        await wait();
        expect(isShown()).toBe(true);
    });
});

describe('dismissal', () => {
    it('hides on Escape at the trigger', async () => {
        await hoverIn();
        key(trigger, 'Escape');
        await settle();
        expect(isShown()).toBe(false);
    });

    // The pointer and focus stay, and a surrounding dialog stays open.
    it('hides on Escape anywhere, and claims it', async () => {
        await hoverIn();
        const bubbled = vi.fn();
        document.body.addEventListener('keydown', bubbled);
        const event = key(document.body, 'Escape');
        await settle();
        expect(isShown()).toBe(false);
        expect(event.defaultPrevented).toBe(true);
        expect(bubbled).not.toHaveBeenCalled();
        document.body.removeEventListener('keydown', bubbled);
    });

    it('leaves Escape alone once it is hidden', async () => {
        await hoverIn();
        await hoverOut();
        const event = key(document.body, 'Escape');
        expect(event.defaultPrevented).toBe(false);
    });

    it('leaves an Escape with a modifier, or one already handled, alone', async () => {
        await hoverIn();
        key(trigger, 'Escape', { shiftKey: true });
        const handled = new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true
        });
        handled.preventDefault();
        trigger.dispatchEvent(handled);
        await wait();
        expect(isShown()).toBe(true);
    });

    it('hides on a wheel elsewhere, not on one over the trigger', async () => {
        await hoverIn();
        fire(trigger, 'wheel');
        await wait();
        expect(isShown()).toBe(true);

        fire(document.body, 'wheel', { clientX: 50, clientY: 50 });
        await settle();
        expect(isShown()).toBe(false);
    });

    it('hides on a press elsewhere, not on one on the trigger', async () => {
        host.trigger.set('click');
        render();
        trigger.click();
        await wait();
        fire(trigger, 'pointerdown');
        await wait();
        expect(isShown()).toBe(true);

        fire(document.body, 'pointerdown');
        await settle();
        expect(isShown()).toBe(false);
    });
});

describe('content', () => {
    it('renders text', async () => {
        await hoverIn();
        expect(tooltip()?.textContent?.trim()).toBe('Saves your draft');
    });

    it('renders a template with its data, whole and by key', async () => {
        host.useTemplate.set(true);
        host.data.set('Ada');
        render();
        await hoverIn();
        expect(tooltip()?.textContent?.trim()).toBe('Hello Ada');
        host.data.set({ name: 'Grace' });
        render();
        expect(tooltip()?.textContent?.trim()).toBe('Hello Grace');
    });

    it('never shows for empty or blank text', async () => {
        host.content.set('   ');
        render();
        await hoverIn();
        expect(isShown()).toBe(false);
    });

    it('follows a change of content while shown', async () => {
        await hoverIn();
        host.content.set('Saved');
        render();
        expect(tooltip()?.textContent?.trim()).toBe('Saved');
    });
});

describe('accessibility', () => {
    it('describes the trigger with text content', () => {
        expect(description()).toBe('Saves your draft');
        expect(trigger.hasAttribute('aria-label')).toBe(false);
    });

    it('describes it with the aria label for template content', () => {
        host.useTemplate.set(true);
        host.ariaLabel.set('Greets the user');
        render();
        expect(description()).toBe('Greets the user');
    });

    it('follows a change of content', () => {
        host.content.set('Saves to the cloud');
        render();
        expect(description()).toBe('Saves to the cloud');
    });

    it('withdraws the description while disabled', () => {
        host.disabled.set(true);
        render();
        expect(trigger.hasAttribute('aria-describedby')).toBe(false);
    });

    it('marks the panel as decoration with the tooltip role', async () => {
        await hoverIn();
        const panel = shownTooltip();
        expect(panel.getAttribute('role')).toBe('tooltip');
        expect(panel.closest('[aria-hidden="true"]')).not.toBeNull();
        expect(panel.id).toMatch(/^duc-tooltip/);
    });

    it('removes the description when destroyed', () => {
        fixture.destroy();
        expect(trigger.hasAttribute('aria-describedby')).toBe(false);
    });

    describe('on a host with no name of its own', () => {
        let icons: ComponentFixture<IconHost>;
        const button = (id: string) =>
            required(
                (icons.nativeElement as HTMLElement).querySelector<HTMLElement>(`#${id}`),
                `#${id}`
            );

        beforeEach(() => {
            icons = create(IconHost);
        });

        afterEach(() => icons.destroy());

        it('names an icon button, rather than describing it', () => {
            expect(button('icon').getAttribute('aria-label')).toBe('Delete');
            expect(button('icon').hasAttribute('aria-describedby')).toBe(false);
        });

        it('describes a host that is already named', () => {
            expect(button('named').getAttribute('aria-label')).toBe('Delete row');
            expect(description(button('named'))).toBe('Removes the row');
        });

        it('takes back the name it gave when destroyed', () => {
            const icon = button('icon');
            icons.destroy();
            expect(icon.hasAttribute('aria-label')).toBe(false);
        });
    });
});

describe('disabled', () => {
    it('never shows while disabled', async () => {
        host.disabled.set(true);
        render();
        await hoverIn();
        expect(isShown()).toBe(false);
    });

    it('hides a shown tooltip when it becomes disabled', async () => {
        await hoverIn();
        host.disabled.set(true);
        render();
        await settle();
        expect(isShown()).toBe(false);
    });

    it('never shows on a natively disabled host', async () => {
        host.nativeDisabled.set(true);
        render();
        host.tooltip().show(0);
        await wait();
        expect(isShown()).toBe(false);
    });

    it('never shows on a host marked aria-disabled', async () => {
        const icons = create(IconHost);
        const soft = icons.debugElement.children[2].injector.get(Tooltip);
        soft.show(0);
        await tick();
        expect(tooltips()).toEqual([]);
        icons.destroy();
    });

    it('still shows on a busy host, which is aria-disabled only while it works', async () => {
        const icons = create(IconHost);
        const busy = icons.debugElement.children[3].injector.get(Tooltip);
        busy.show(0);
        await tick();
        expect(tooltips()).toHaveLength(1);
        icons.destroy();
    });
});

describe('outputs', () => {
    it('emits shown and hidden once per cycle', async () => {
        await hoverIn();
        await hoverOut();
        expect(host.shown).toBe(1);
        expect(host.hidden).toBe(1);
    });

    it('emits neither for a tooltip hidden before it showed', async () => {
        fire(trigger, 'mouseenter');
        await wait(100);
        fire(trigger, 'mouseleave');
        await wait(SHOW_DELAY);
        expect(host.shown).toBe(0);
        expect(host.hidden).toBe(0);
    });
});

describe('placement', () => {
    it('sits on the preferred side', async () => {
        host.position.set('bottom');
        render();
        await hoverIn();
        expect(tooltip()?.classList.contains('duc-tooltip--bottom')).toBe(true);
    });

    // The offset is the tooltip's padding, so the pane sits flush against its trigger.
    it('repositions against its trigger when the side changes while shown', async () => {
        // Placed by pixel offsets, as without CSS anchor positioning.
        vi.spyOn(window.CSS, 'supports').mockReturnValue(false);
        setViewport(1000, 800);
        setRect(trigger, { left: 400, top: 300, width: 80, height: 30 });
        await hoverIn();
        expect(shownPane().style.bottom).toBe('500px');

        host.position.set('bottom');
        render();
        await settle();

        expect(shownPane().style.top).toBe('330px');
    });

    // Beside the trigger, it would cover its neighbours.
    it('stays on its axis near a viewport edge, pushed into view', async () => {
        vi.spyOn(window.CSS, 'supports').mockReturnValue(false);
        setViewport(1000, 800);
        setRect(trigger, { left: 0, top: 300, width: 40, height: 30 });
        const measure = HTMLElement.prototype.getBoundingClientRect;
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
            this: HTMLElement
        ) {
            if (!this.classList.contains('dub-overlay__panel')) return measure.call(this);
            const box = { left: 0, top: 0, width: 140, height: 40 };
            return { ...box, x: 0, y: 0, right: 140, bottom: 40, toJSON: () => ({}) } as DOMRect;
        });
        await hoverIn();
        expect(tooltip()?.classList.contains('duc-tooltip--top')).toBe(true);
        expect(shownPane().style.left).toBe('8px');
    });

    it('names an inline side logically', async () => {
        host.position.set('end');
        render();
        await hoverIn();
        expect(tooltip()?.classList.contains('duc-tooltip--end')).toBe(true);
    });

    it('keeps the logical name under RTL', async () => {
        setup([provideDocumentDirection('rtl')]);
        host.position.set('start');
        render();
        await hoverIn();
        const classes = shownTooltip().classList;
        expect(classes.contains('duc-tooltip--start')).toBe(true);
        expect(classes.contains('duc-tooltip--left')).toBe(false);
        expect(classes.contains('duc-tooltip--right')).toBe(false);
    });

    it('moves to a new side while shown', async () => {
        await hoverIn();
        expect(tooltip()?.classList.contains('duc-tooltip--top')).toBe(true);

        host.position.set('bottom');
        render();
        await settle();
        expect(isShown()).toBe(true);
        expect(tooltip()?.classList.contains('duc-tooltip--bottom')).toBe(true);
    });

    it('leaves the gap to the theme, with no inline offset', async () => {
        await hoverIn();
        expect(shownTooltip().style.getPropertyValue('--duc-tooltip-offset')).toBe('');
    });
});

describe('the panel', () => {
    it('carries its own class and the config and consumer ones', async () => {
        setup([provideTooltipConfig({ panelClass: 'from-config' })]);
        host.panelClass.set(['from-input', 'second']);
        render();
        await hoverIn();
        const classes = shownPane().classList;
        expect(classes.contains('duc-tooltip__panel')).toBe(true);
        expect(classes.contains('from-input')).toBe(true);
        expect(classes.contains('second')).toBe(true);
        expect(classes.contains('from-config')).toBe(true);
    });

    it('replaces the consumer classes when they change while shown', async () => {
        host.panelClass.set('first');
        render();
        await hoverIn();
        host.panelClass.set('next');
        render();
        expect(shownPane().classList.contains('first')).toBe(false);
        expect(shownPane().classList.contains('next')).toBe(true);
    });

    it('draws its arrow by default', async () => {
        await hoverIn();
        expect(tooltip()?.classList.contains('duc-tooltip--arrow')).toBe(true);
    });

    it('drops its arrow when asked', async () => {
        host.arrow.set(false);
        render();
        await hoverIn();
        expect(tooltip()?.classList.contains('duc-tooltip--arrow')).toBe(false);
    });

    // Only a hoverable tooltip's surface takes the pointer.
    it('lets the pointer through its pane', async () => {
        await hoverIn();
        expect(shownPane().style.pointerEvents).toBe('none');
    });
});

describe('the surface', () => {
    function surface(phase: TransitionPhase): HTMLElement {
        TestBed.resetTestingModule();
        const panel = TestBed.createComponent(TooltipPanel);
        panel.componentRef.setInput('content', 'Tip');
        panel.componentRef.setInput('phase', phase);
        panel.detectChanges();
        return panel.nativeElement.querySelector('.duc-tooltip');
    }

    // Open from `opening`, so the entry has something to run.
    it('draws its open style from the opening phase', () => {
        expect(surface('opening').classList.contains('duc-tooltip--open')).toBe(true);
        expect(surface('open').classList.contains('duc-tooltip--open')).toBe(true);
    });

    it('draws its closed style while closed or closing', () => {
        expect(surface('closed').classList.contains('duc-tooltip--open')).toBe(false);
        expect(surface('closing').classList.contains('duc-tooltip--open')).toBe(false);
    });

    // The pane shows before the bindings run, so the class must be there from the start.
    it('is drawn closed before its bindings first run', () => {
        TestBed.resetTestingModule();
        const panel = TestBed.createComponent(TooltipPanel);
        const element = required(
            (panel.nativeElement as HTMLElement).querySelector<HTMLElement>('[role="tooltip"]'),
            'the tooltip element'
        );
        expect(element.classList.contains('duc-tooltip')).toBe(true);
        expect(element.classList.contains('duc-tooltip--open')).toBe(false);
    });

    // Fades out in place.
    it('marks its exit, and only its exit, as leaving', () => {
        expect(surface('closing').classList.contains('duc-tooltip--leaving')).toBe(true);
        for (const phase of ['closed', 'opening', 'open'] as const) {
            expect(surface(phase).classList.contains('duc-tooltip--leaving')).toBe(false);
        }
    });
});

describe('not hoverable', () => {
    beforeEach(() => {
        host.hoverable.set(false);
        render();
    });

    // Hovering the pane itself must not hold the tooltip open.
    it('hides once the pointer leaves the trigger, even onto the panel', async () => {
        await hoverIn();
        const openPane = shownPane();
        fire(trigger, 'mouseleave');
        fire(openPane, 'mouseenter');
        await wait(500);
        await settle();
        expect(isShown()).toBe(false);
    });

    it('leaves its surface out of the pointer', async () => {
        await hoverIn();
        expect(shownTooltip().classList.contains('duc-tooltip--hoverable')).toBe(false);
    });
});

describe('hoverable', () => {
    it('is the default, as the design system asks', async () => {
        await hoverIn();
        expect(shownTooltip().classList.contains('duc-tooltip--hoverable')).toBe(true);
    });

    it('stays open while the pointer moves into the panel', async () => {
        await hoverIn();
        fire(trigger, 'mouseleave');
        await wait(40);
        fire(shownPane(), 'mouseenter');
        await wait(500);
        expect(isShown()).toBe(true);
    });

    it('hides once the pointer leaves the panel', async () => {
        await hoverIn();
        fire(shownPane(), 'mouseenter');
        fire(shownPane(), 'mouseleave');
        await wait(500);
        await settle();
        expect(isShown()).toBe(false);
    });

    it('hides on Escape from inside the panel', async () => {
        await hoverIn();
        key(shownTooltip(), 'Escape');
        await settle();
        expect(isShown()).toBe(false);
    });

    it('keeps a wheel or a press over the panel from dismissing', async () => {
        await hoverIn();
        fire(shownTooltip(), 'wheel');
        fire(shownTooltip(), 'pointerdown');
        await wait();
        expect(isShown()).toBe(true);
    });
});

describe('touch', () => {
    it('shows on a long press and hides on release', async () => {
        touch(trigger, 'touchstart');
        await wait(499);
        expect(isShown()).toBe(false);
        await wait(1);
        expect(isShown()).toBe(true);

        touch(trigger, 'touchend');
        await settle();
        expect(isShown()).toBe(false);
    });

    it('shows nothing for a finger that scrolls the page, however slowly', async () => {
        touch(trigger, 'touchstart', 40, 30);
        await wait(200);
        touch(trigger, 'touchmove', 40, 34);
        await wait(100);
        touch(trigger, 'touchmove', 40, 60);
        await wait(400);
        expect(isShown()).toBe(false);
        touch(trigger, 'touchend');
    });

    it('shows on a long press that drifts no further than a finger does', async () => {
        touch(trigger, 'touchstart', 40, 30);
        touch(trigger, 'touchmove', 43, 33);
        await wait(500);
        expect(isShown()).toBe(true);
        touch(trigger, 'touchend');
        await settle();
    });

    it('ignores touch when its gestures are off', async () => {
        host.touchGestures.set(false);
        render();
        touch(trigger, 'touchstart');
        await wait(600);
        expect(isShown()).toBe(false);
    });
});

describe('config', () => {
    function configure(providers: Provider[]) {
        const configured = create(ConfigHost, providers);
        trigger = configured.nativeElement.querySelector('button');
        return configured;
    }

    it('takes its delays from the config', async () => {
        const configured = configure([provideTooltipConfig({ openDelay: 300 })]);
        fire(trigger, 'mouseenter');
        await tick(299);
        expect(isShown()).toBe(false);
        await tick(1);
        expect(isShown()).toBe(true);
        configured.destroy();
    });

    it('takes the arrow from the config', async () => {
        const configured = configure([provideTooltipConfig({ showArrow: false })]);
        fire(trigger, 'mouseenter');
        await tick(SHOW_DELAY);
        expect(tooltip()?.classList.contains('duc-tooltip--arrow')).toBe(false);
        configured.destroy();
    });

    it('takes hoverable from the config', async () => {
        const configured = configure([provideTooltipConfig({ hoverable: false })]);
        fire(trigger, 'mouseenter');
        await tick(SHOW_DELAY);
        expect(tooltip()?.classList.contains('duc-tooltip--hoverable')).toBe(false);
        configured.destroy();
    });

    it('takes touch gestures from the config', async () => {
        const configured = configure([provideTooltipConfig({ touchGestures: false })]);
        touch(trigger, 'touchstart');
        await tick(600);
        expect(isShown()).toBe(false);
        configured.destroy();
    });

    it('falls back to the default for an invalid delay', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const configured = configure([provideTooltipConfig({ openDelay: -5 })]);
        fire(trigger, 'mouseenter');
        await tick(SHOW_DELAY - 1);
        expect(isShown()).toBe(false);
        await tick(1);
        expect(isShown()).toBe(true);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('[durusuTooltip]'));
        configured.destroy();
        warn.mockRestore();
    });
});

describe('teardown', () => {
    it('removes its panel when destroyed', async () => {
        await hoverIn();
        fixture.destroy();
        expect(tooltip()).toBeNull();
    });

    it('emits nothing once destroyed', async () => {
        await hoverIn();
        const logged = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
        fixture.destroy();
        expect(logged.flatMap(spy => spy.mock.calls).join(' ')).not.toContain('NG0953');
        logged.forEach(spy => spy.mockRestore());
    });

    it('listens on the document only while shown', async () => {
        const added = vi.spyOn(document, 'addEventListener');
        const removed = vi.spyOn(document, 'removeEventListener');
        setup();
        const count = (spy: typeof added, type: string) =>
            spy.mock.calls.filter(([name]) => name === type).length;
        expect(count(added, 'wheel')).toBe(0);

        await hoverIn();
        for (const type of ['wheel', 'pointerdown', 'keydown']) {
            expect(count(added, type)).toBeGreaterThanOrEqual(1);
        }
        await hoverOut();
        expect(count(removed, 'wheel')).toBe(1);
        expect(count(removed, 'pointerdown')).toBe(1);
        added.mockRestore();
        removed.mockRestore();
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the tooltip stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./tooltip.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    // An unknown token has no fallback, so the property silently drops.
    it('reads only tokens it defines', () => {
        const unset = css.match(/var\(--duc-tooltip-[a-z0-9-]+\)/g) ?? [];
        expect(unset.filter(reference => !reference.includes('arrow-size'))).toEqual([]);
    });

    it('takes its values from the design system spec', () => {
        for (const reference of [
            'var(--duc-tooltip-max-width, 15rem)',
            'var(--duc-tooltip-padding-block, 8px)',
            'var(--duc-tooltip-padding-inline, 12px)',
            'var(--duc-tooltip-border-radius, var(--durusu-sys-radius-md))',
            'var(--duc-tooltip-elevation-shadow, var(--durusu-sys-elevation-3))',
            'var(--duc-tooltip-offset, 8px)',
            'var(--duc-tooltip-background-color, var(--durusu-sys-surface-inverse))',
            'var(--duc-tooltip-text-color, var(--durusu-sys-on-surface-inverse))',
            'var(--duc-tooltip-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-small-font-size)/var(--durusu-sys-body-small-line-height) var(--durusu-sys-font-family))',
            'var(--duc-tooltip-enter-duration, var(--durusu-sys-duration-150))',
            'var(--duc-tooltip-exit-duration, var(--durusu-sys-duration-80))'
        ]) {
            expect(css).toContain(reference);
        }
    });

    it('fades in from the opening phase, with no zoom', () => {
        expect(css).toMatch(/\.duc-tooltip--open \{\s*opacity: 1;/);
        expect(css).not.toContain('scale(');
    });

    it('slides in from its trigger, by the enter distance', () => {
        const distance = 'var(--duc-tooltip-enter-distance, 6px)';
        const negative = `calc(-1 * ${distance})`;
        const side = (selector: string, translate: string) =>
            expect(css).toContain(
                `:where(${selector}) .duc-tooltip__content {\n    translate: ${translate};`
            );
        // Above the trigger it slides up; below, down.
        side('.duc-tooltip--top', `0px ${distance}`);
        side('.duc-tooltip--bottom', `0px ${negative}`);
        side('.duc-tooltip--start', `${distance} 0px`);
        side('.duc-tooltip--end', `${negative} 0px`);
        side('.duc-tooltip--start:dir(rtl)', `${negative} 0px`);
        side('.duc-tooltip--end:dir(rtl)', `${distance} 0px`);
        expect(css).not.toMatch(/--_duc-tooltip/);
        expect(css).toMatch(
            /\.duc-tooltip--open \.duc-tooltip__content \{\s*transition: translate var\(--duc-tooltip-enter-duration, var\(--durusu-sys-duration-150\)\) var\(--duc-tooltip-enter-easing, var\(--durusu-sys-easing-enter\)\);/
        );
    });

    it('holds its place while it fades out', () => {
        expect(css).toMatch(
            /\.duc-tooltip--open \.duc-tooltip__content, \.duc-tooltip--leaving \.duc-tooltip__content \{\s*translate: 0px 0px;/
        );
        // Only the opacity moves on exit.
        expect(css).toMatch(
            /\.duc-tooltip \{[^}]*transition: opacity var\(--duc-tooltip-exit-duration/
        );
    });

    it('keeps only the fade under reduced or disabled motion', () => {
        expect(css).toMatch(
            /@media \(prefers-reduced-motion: reduce\) \{\s*:root:not\(\[data-durusu-motion\]\) \.duc-tooltip__content \{\s*translate: none;/
        );
        expect(css).toContain(
            ':root[data-durusu-motion=reduced] .duc-tooltip__content, :root[data-durusu-motion=disabled] .duc-tooltip__content {\n    translate: none;'
        );
    });
});

describe('tooltip overrides', () => {
    const themed = (body: string) =>
        compileString(`@use 'tooltip/tooltip-theme' as tooltip;\n${body}`, options).css;

    it('sets a token on the scope itself, since tooltips render in the overlay', () => {
        const css = themed(`:root { @include tooltip.overrides((max-width: 20rem)); }`);
        expect(css).toMatch(/:root \{\s*--duc-tooltip-max-width: 20rem;/);
    });

    it('fails the build on a name it does not know', () => {
        expect(() =>
            themed(`.x { @include tooltip.overrides((container-max-width: 1px)); }`)
        ).toThrow(/is not one of the component's tokens/);
    });
});
