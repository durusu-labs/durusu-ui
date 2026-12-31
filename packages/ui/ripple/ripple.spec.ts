import { Component, PLATFORM_ID, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { fileURLToPath } from 'node:url';
import { compileString } from 'sass';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StylesRegistry } from '@durusu/base/utils';
import { required } from '@durusu/base/testing';
import { MotionService } from '@durusu/base/motion';
import { Ripple } from './ripple';
import { provideRippleConfig, RippleConfig } from './ripple-config';
import { RIPPLE_ATTRIBUTE, RippleService } from './ripple-service';
import { _RippleStylesLoader } from './ripple-styles-loader';

@Component({
    imports: [Ripple],
    template: `
        <div id="host" durusuRipple [rippleDisabled]="off()" [rippleCentered]="centered()">
            <span id="inner">Press</span>
            <input id="field" />
            <div id="nested" durusuRipple>Nested</div>
        </div>
        <button id="disabled" durusuRipple disabled>Disabled</button>
        <button id="aria-disabled" durusuRipple aria-disabled="true">Aria</button>
        <div inert><button id="inert" durusuRipple>Inert</button></div>
        <button id="key" durusuRipple>Key</button>
        <div aria-disabled="true"><span id="in-disabled" durusuRipple>Row</span></div>
    `
})
class Host {
    readonly off = signal(false);
    readonly centered = signal(false);
}

let fixture: ComponentFixture<Host>;
const byId = (id: string) =>
    required((fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`#${id}`), id);
const layerOf = (element: HTMLElement) =>
    [...element.children].find(child => child.classList.contains('duc-ripple-layer')) as
        HTMLElement | undefined;
/** Circles in a host's layer, oldest first. */
const waves = (element: HTMLElement) =>
    Array.from(layerOf(element)?.querySelectorAll<HTMLElement>('.duc-ripple-wave') ?? []);
/** Newest circle of a host. */
const wave = (element: HTMLElement): HTMLElement | undefined => {
    const all = waves(element);
    return all[all.length - 1];
};
/** Phase of the newest circle: held until it fades, then gone. */
const phase = (element: HTMLElement) => {
    const newest = wave(element);
    return newest ? (newest.dataset['phase'] ?? 'hold') : undefined;
};
/** Width and height of every element's stubbed box. */
const BOX = { width: 200, height: 40 };

/** Time in milliseconds the fake clock takes to draw a frame. */
const FRAME = 16;

/** Centre and diameter in pixels of the newest circle, which is placed as a share of its layer. */
const circle = (element: HTMLElement) => {
    const style = required(wave(element), 'a circle').style;
    const size = (parseFloat(style.width) / 100) * BOX.width;
    return {
        x: (parseFloat(style.left) / 100) * BOX.width + size / 2,
        y: (parseFloat(style.top) / 100) * BOX.height + size / 2,
        size
    };
};

/** Dispatches a pointer event as a mouse event, since jsdom has no `PointerEvent`. */
function pointer(
    target: Element,
    type: string,
    init: { x?: number; y?: number; pointerType?: string; pointerId?: number; button?: number } = {}
): void {
    const event = new MouseEvent(type, {
        bubbles: true,
        composed: true,
        clientX: init.x ?? 30,
        clientY: init.y ?? 10,
        button: init.button ?? 0,
        // Not a screen reader's fake press, which has no buttons and no place.
        buttons: 1,
        detail: 1
    });
    Object.defineProperty(event, 'pointerType', { value: init.pointerType ?? 'mouse' });
    Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 });
    target.dispatchEvent(event);
}

function key(
    target: Element,
    type: 'keydown' | 'keyup',
    name: string,
    init: { repeat?: boolean; isComposing?: boolean } = {}
): void {
    target.dispatchEvent(new KeyboardEvent(type, { key: name, bubbles: true, ...init }));
}

/** Gives every element a box at the page's corner, 200 × 40 unless told otherwise. */
function stubLayout(width = BOX.width, height = BOX.height): void {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        right: width,
        bottom: height,
        width,
        height,
        x: 0,
        y: 0,
        toJSON: () => ({})
    } as DOMRect);
}

/** Renders the host, with ripples on unless the config says otherwise. */
function setup(providers: unknown[] = [], enabled = true): void {
    TestBed.configureTestingModule({
        providers: [
            ...(enabled ? [provideRippleConfig({ enabled: true })] : []),
            ...(providers as never[])
        ] as never[]
    });
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
}

beforeEach(() => {
    vi.useFakeTimers();
    stubLayout();
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
});

describe('a host', () => {
    it('is marked by its attribute: from the pointer, from the middle, or off', () => {
        setup();
        expect(byId('host').getAttribute(RIPPLE_ATTRIBUTE)).toBe('pointer');
        fixture.componentInstance.centered.set(true);
        fixture.detectChanges();
        expect(byId('host').getAttribute(RIPPLE_ATTRIBUTE)).toBe('center');
        fixture.componentInstance.off.set(true);
        fixture.detectChanges();
        expect(byId('host').hasAttribute(RIPPLE_ATTRIBUTE)).toBe(false);
    });

    it('has no layer until it is first pressed, then one, kept, and hidden', () => {
        setup();
        expect(layerOf(byId('host'))).toBeUndefined();
        pointer(byId('inner'), 'pointerdown');
        const layer = required(layerOf(byId('host')), 'the layer');
        expect(layer.getAttribute('aria-hidden')).toBe('true');
        // Last, so the host's own nodes keep their places.
        expect(byId('host').lastElementChild).toBe(layer);
        pointer(byId('inner'), 'pointerup');
        vi.runAllTimers();
        pointer(byId('inner'), 'pointerdown');
        expect([...byId('host').children].filter(child => child === layer)).toHaveLength(1);
        expect(byId('host').querySelectorAll(':scope > .duc-ripple-layer')).toHaveLength(1);
    });
});

describe('a press', () => {
    it('grows from where it landed, wide enough to reach the farthest corner', () => {
        setup();
        pointer(byId('inner'), 'pointerdown', { x: 30, y: 10 });
        const { x, y, size } = circle(byId('host'));
        expect(x).toBeCloseTo(30, 2);
        expect(y).toBeCloseTo(10, 2);
        // To (200, 40): √(170² + 30²) ≈ 172.6, doubled.
        expect(size).toBeCloseTo(345.2, 0);
        expect(phase(byId('host'))).toBe('hold');
    });

    it('grows from the middle when centred', () => {
        setup();
        fixture.componentInstance.centered.set(true);
        fixture.detectChanges();
        pointer(byId('inner'), 'pointerdown', { x: 5, y: 5 });
        const { x, y } = circle(byId('host'));
        expect(x).toBeCloseTo(100, 2);
        expect(y).toBeCloseTo(20, 2);
    });

    it('grows in 225ms and fades in 150ms', () => {
        setup();
        pointer(byId('inner'), 'pointerdown', { x: 0, y: 0 });
        const style = required(wave(byId('host')), 'a circle').style;
        expect(style.getPropertyValue('--_ripple-enter')).toBe('225ms');
        expect(style.getPropertyValue('--_ripple-exit')).toBe('150ms');
    });

    it('is held while pressed, fades once grown, and then rests', () => {
        setup();
        pointer(byId('inner'), 'pointerdown', { x: 0, y: 0 });
        vi.advanceTimersByTime(1000);
        expect(phase(byId('host'))).toBe('hold');
        pointer(byId('inner'), 'pointerup');
        vi.advanceTimersByTime(0);
        expect(phase(byId('host'))).toBe('exit');
        vi.advanceTimersByTime(150);
        expect(phase(byId('host'))).toBeUndefined();
        expect(waves(byId('host'))).toHaveLength(0);
    });

    it('lets a quick tap grow whole before it fades', () => {
        setup();
        pointer(byId('inner'), 'pointerdown', { x: 0, y: 0 });
        pointer(byId('inner'), 'pointerup');
        vi.advanceTimersByTime(FRAME + 200);
        expect(phase(byId('host'))).toBe('hold');
        vi.advanceTimersByTime(25);
        expect(phase(byId('host'))).toBe('exit');
    });

    it('starts a new circle on a new press, while the earlier one fades', () => {
        setup();
        pointer(byId('inner'), 'pointerdown');
        pointer(byId('inner'), 'pointerup');
        vi.advanceTimersByTime(300);
        expect(phase(byId('host'))).toBe('exit');
        pointer(byId('inner'), 'pointerdown', { x: 150 });
        const [earlier, newer] = waves(byId('host'));
        expect(earlier?.dataset['phase']).toBe('exit');
        expect(newer?.dataset['phase']).toBeUndefined();
        expect(circle(byId('host')).x).toBeCloseTo(150, 2);
        vi.advanceTimersByTime(1000);
        expect(waves(byId('host'))).toEqual([newer]);
        expect(phase(byId('host'))).toBe('hold');
    });

    it('keeps only the newest circle while held: an earlier one fades once grown', () => {
        setup();
        pointer(byId('inner'), 'pointerdown', { pointerId: 1 });
        pointer(byId('inner'), 'pointerdown', { pointerId: 2, x: 120 });
        vi.advanceTimersByTime(FRAME + 225);
        const [earlier, newer] = waves(byId('host'));
        expect(earlier?.dataset['phase']).toBe('exit');
        expect(newer?.dataset['phase']).toBeUndefined();
        vi.advanceTimersByTime(150);
        expect(waves(byId('host'))).toEqual([newer]);
    });

    it('times its growth from the frame that first draws it, however late that is', () => {
        setup();
        const frames: FrameRequestCallback[] = [];
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback =>
            frames.push(callback)
        );
        pointer(byId('inner'), 'pointerdown');
        pointer(byId('inner'), 'pointerup');
        // The page is busy: no frame is drawn, so the circle has yet to spread.
        vi.advanceTimersByTime(1000);
        expect(phase(byId('host'))).toBe('hold');
        frames.forEach(callback => callback(0));
        vi.advanceTimersByTime(224);
        expect(phase(byId('host'))).toBe('hold');
        vi.advanceTimersByTime(1);
        expect(phase(byId('host'))).toBe('exit');
    });

    it('is placed as a share of its layer, so a scaled host ripples where it was pressed', () => {
        setup();
        pointer(byId('inner'), 'pointerdown', { x: 50, y: 10 });
        const style = required(wave(byId('host')), 'a circle').style;
        expect(style.width.endsWith('%')).toBe(true);
        expect(style.left.endsWith('%')).toBe(true);
        expect(style.top.endsWith('%')).toBe(true);
        expect(style.height).toBe('');
    });

    it('ripples nothing on a host that has no size', () => {
        setup();
        stubLayout(0, 0);
        pointer(byId('inner'), 'pointerdown');
        expect(waves(byId('host'))).toHaveLength(0);
    });

    it.each(['contextmenu', 'dragstart'])('is let go by a %s, whose release never comes', type => {
        setup();
        pointer(byId('inner'), 'pointerdown');
        byId('inner').dispatchEvent(new Event(type, { bubbles: true }));
        vi.advanceTimersByTime(FRAME + 225 + 150);
        expect(waves(byId('host'))).toHaveLength(0);
    });

    it('is let go when the window loses focus', () => {
        setup();
        pointer(byId('inner'), 'pointerdown');
        window.dispatchEvent(new Event('blur'));
        vi.advanceTimersByTime(FRAME + 225 + 150);
        expect(waves(byId('host'))).toHaveLength(0);
    });

    it('shows eight circles on a host at most: one more ends the oldest', () => {
        setup();
        for (let id = 1; id <= 8; id++) pointer(byId('inner'), 'pointerdown', { pointerId: id });
        const [oldest] = waves(byId('host'));
        pointer(byId('inner'), 'pointerdown', { pointerId: 9 });
        expect(waves(byId('host'))).toHaveLength(8);
        expect(waves(byId('host'))).not.toContain(oldest);
    });

    it('is drawn once when a second app on the page has ripples on too', () => {
        setup();
        const second = TestBed.runInInjectionContext(() => new RippleService());
        second.setEnabled(true);
        pointer(byId('inner'), 'pointerdown');
        key(byId('key'), 'keydown', ' ');
        expect(waves(byId('host'))).toHaveLength(1);
        expect(waves(byId('key'))).toHaveLength(1);
        second.setEnabled(false);
    });

    it('belongs to a control inside the host, not to the host, when it lands on one', () => {
        setup();
        pointer(byId('field'), 'pointerdown');
        expect(layerOf(byId('host'))).toBeUndefined();
    });

    it('reaches a host inside a shadow root', () => {
        setup();
        const root = byId('inner').attachShadow({ mode: 'open' });
        const host = document.createElement('div');
        host.setAttribute(RIPPLE_ATTRIBUTE, 'pointer');
        const label = host.appendChild(document.createElement('span'));
        root.appendChild(host);
        pointer(label, 'pointerdown');
        expect(waves(host)).toHaveLength(1);
        expect(layerOf(byId('host'))).toBeUndefined();
    });

    it('goes to the nearest host only', () => {
        setup();
        pointer(byId('nested'), 'pointerdown');
        expect(phase(byId('nested'))).toBe('hold');
        expect(layerOf(byId('host'))).toBeUndefined();
    });

    it('takes no secondary button', () => {
        setup();
        pointer(byId('inner'), 'pointerdown', { button: 2 });
        expect(layerOf(byId('host'))).toBeUndefined();
    });

    it('takes nothing on a disabled, aria-disabled, inert or switched-off host', () => {
        setup();
        for (const id of ['disabled', 'aria-disabled', 'inert', 'in-disabled']) {
            pointer(byId(id), 'pointerdown');
            expect(layerOf(byId(id)), id).toBeUndefined();
        }
        fixture.componentInstance.off.set(true);
        fixture.detectChanges();
        pointer(byId('inner'), 'pointerdown');
        expect(layerOf(byId('host'))).toBeUndefined();
    });
});

describe('a touch', () => {
    it('waits a moment, and ripples if the finger stays', () => {
        setup();
        pointer(byId('inner'), 'pointerdown', { pointerType: 'touch', pointerId: 7 });
        expect(layerOf(byId('host'))).toBeUndefined();
        vi.advanceTimersByTime(75);
        expect(phase(byId('host'))).toBe('hold');
    });

    it('ripples nothing when the finger moves first: it is scrolling', () => {
        setup();
        pointer(byId('inner'), 'pointerdown', { pointerType: 'touch', pointerId: 7, y: 10 });
        pointer(byId('inner'), 'pointermove', { pointerType: 'touch', pointerId: 7, y: 30 });
        vi.advanceTimersByTime(200);
        expect(layerOf(byId('host'))).toBeUndefined();
    });

    it('ripples nothing when the page scrolls under it', () => {
        setup();
        pointer(byId('inner'), 'pointerdown', { pointerType: 'touch', pointerId: 7 });
        document.dispatchEvent(new Event('scroll'));
        vi.advanceTimersByTime(200);
        expect(layerOf(byId('host'))).toBeUndefined();
    });

    it('ripples a tap shorter than the wait, and fades it', () => {
        setup();
        pointer(byId('inner'), 'pointerdown', { pointerType: 'touch', pointerId: 7 });
        vi.advanceTimersByTime(30);
        pointer(byId('inner'), 'pointerup', { pointerType: 'touch', pointerId: 7 });
        expect(phase(byId('host'))).toBe('hold');
        vi.runAllTimers();
        expect(phase(byId('host'))).toBeUndefined();
    });
});

describe('a key', () => {
    it('presses the focused host from its middle: Space while held', () => {
        setup();
        key(byId('key'), 'keydown', ' ');
        expect(phase(byId('key'))).toBe('hold');
        expect(circle(byId('key')).x).toBeCloseTo(100, 2);
        vi.advanceTimersByTime(1000);
        expect(phase(byId('key'))).toBe('hold');
        key(byId('key'), 'keyup', ' ');
        vi.advanceTimersByTime(0);
        expect(phase(byId('key'))).toBe('exit');
    });

    it('Enter at once, fading when grown', () => {
        setup();
        key(byId('key'), 'keydown', 'Enter');
        vi.advanceTimersByTime(FRAME + 225);
        expect(phase(byId('key'))).toBe('exit');
    });

    it('ignores a held key repeating, other keys, and keys in a field inside a host', () => {
        setup();
        key(byId('key'), 'keydown', ' ', { repeat: true });
        key(byId('key'), 'keydown', 'a');
        key(byId('field'), 'keydown', ' ');
        expect(layerOf(byId('key'))).toBeUndefined();
        expect(layerOf(byId('host'))).toBeUndefined();
    });
});

describe('motion and config', () => {
    it('fades in and out at full size, without spreading, when motion is reduced', () => {
        setup();
        const animations = TestBed.inject(MotionService);
        vi.spyOn(animations, 'state').mockReturnValue('reduced');
        pointer(byId('inner'), 'pointerdown');
        const circleElement = required(wave(byId('host')), 'a circle');
        expect(circleElement.dataset['motion']).toBe('reduced');
        expect(circleElement.style.getPropertyValue('--_ripple-enter')).toBe('100ms');
        expect(circleElement.style.getPropertyValue('--_ripple-exit')).toBe('100ms');
    });

    it('spreads in full for a touch or a pen, whatever the pointer', () => {
        setup();
        pointer(byId('inner'), 'pointerdown', { pointerType: 'pen', pointerId: 4 });
        expect(wave(byId('host'))?.style.getPropertyValue('--_ripple-enter')).toBe('225ms');
        pointer(byId('inner'), 'pointerup', { pointerType: 'pen', pointerId: 4 });
        vi.runAllTimers();
        pointer(byId('inner'), 'pointerdown', { pointerType: 'touch', pointerId: 5 });
        vi.advanceTimersByTime(75);
        const touched = required(wave(byId('host')), 'a circle');
        expect(touched.style.getPropertyValue('--_ripple-enter')).toBe('225ms');
        expect(touched.dataset['motion']).toBeUndefined();
    });

    it('shows while held and goes at once when animations are off', () => {
        setup();
        vi.spyOn(TestBed.inject(MotionService), 'state').mockReturnValue('disabled');
        pointer(byId('inner'), 'pointerdown');
        expect(wave(byId('host'))?.style.getPropertyValue('--_ripple-enter')).toBe('0ms');
        expect(phase(byId('host'))).toBe('hold');
        pointer(byId('inner'), 'pointerup');
        vi.runAllTimers();
        expect(waves(byId('host'))).toHaveLength(0);
    });

    it('marks, loads and listens to nothing while ripples are off, the default', () => {
        const added = vi.spyOn(document, 'addEventListener');
        TestBed.configureTestingModule({});
        const register = vi.spyOn(TestBed.inject(StylesRegistry), 'register');
        fixture = TestBed.createComponent(Host);
        fixture.detectChanges();
        expect(added.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(0);
        expect(register).not.toHaveBeenCalled();
        expect(byId('host').hasAttribute(RIPPLE_ATTRIBUTE)).toBe(false);
        pointer(byId('inner'), 'pointerdown');
        expect(layerOf(byId('host'))).toBeUndefined();
    });

    it('turns on and off while the app runs, and every host follows', () => {
        setup([], false);
        const ripples = TestBed.inject(RippleService);
        expect(ripples.enabled()).toBe(false);
        ripples.setEnabled(true);
        fixture.detectChanges();
        expect(byId('host').getAttribute(RIPPLE_ATTRIBUTE)).toBe('pointer');
        pointer(byId('inner'), 'pointerdown');
        expect(phase(byId('host'))).toBe('hold');

        const removed = vi.spyOn(document, 'removeEventListener');
        ripples.setEnabled(false);
        fixture.detectChanges();
        expect(byId('host').hasAttribute(RIPPLE_ATTRIBUTE)).toBe(false);
        // A ripple in progress ends at once, and nothing listens any more.
        expect(phase(byId('host'))).toBeUndefined();
        expect(removed.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(1);
    });

    it('takes its durations from the config', () => {
        setup([provideRippleConfig({ enabled: true, enterDuration: 400, exitDuration: 500 })]);
        pointer(byId('inner'), 'pointerdown', { x: 0, y: 0 });
        const style = required(wave(byId('host')), 'a circle').style;
        expect(style.getPropertyValue('--_ripple-enter')).toBe('400ms');
        expect(style.getPropertyValue('--_ripple-exit')).toBe('500ms');
    });
});

describe('the rework', () => {
    it('adds each press’s circle without forcing a layout', () => {
        setup();
        const offsetWidth = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get');
        const computed = vi.spyOn(window, 'getComputedStyle');
        pointer(byId('inner'), 'pointerdown');
        pointer(byId('inner'), 'pointerdown', { pointerId: 2 });
        expect(waves(byId('host'))).toHaveLength(2);
        expect(offsetWidth).not.toHaveBeenCalled();
        expect(computed).not.toHaveBeenCalled();
    });

    it('keeps a Space press held when another key is let go', () => {
        setup();
        key(byId('key'), 'keydown', ' ');
        key(byId('key'), 'keyup', 'Shift');
        vi.advanceTimersByTime(1000);
        expect(phase(byId('key'))).toBe('hold');
    });

    it('releases a Space press when the host loses focus', () => {
        setup();
        key(byId('key'), 'keydown', ' ');
        byId('key').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        vi.advanceTimersByTime(300);
        expect(phase(byId('key'))).toBe('exit');
    });

    it('ignores a key typed while composing text', () => {
        setup();
        key(byId('key'), 'keydown', 'Enter', { isComposing: true });
        expect(layerOf(byId('key'))).toBeUndefined();
    });

    it('drops a waiting touch whose host was disabled in the meantime', () => {
        setup();
        pointer(byId('inner'), 'pointerdown', { pointerType: 'touch', pointerId: 7 });
        fixture.componentInstance.off.set(true);
        fixture.detectChanges();
        vi.advanceTimersByTime(200);
        expect(layerOf(byId('host'))).toBeUndefined();
    });

    it('drops a waiting touch whose host was removed in the meantime', () => {
        setup();
        const host = byId('host');
        pointer(byId('inner'), 'pointerdown', { pointerType: 'touch', pointerId: 7 });
        host.remove();
        vi.advanceTimersByTime(200);
        expect(layerOf(host)).toBeUndefined();
    });
});

describe('the config', () => {
    const config = (overrides: Partial<RippleConfig>) => {
        setup([provideRippleConfig({ enabled: true, ...overrides })]);
        pointer(byId('inner'), 'pointerdown', { x: 0, y: 0 });
        return required(wave(byId('host')), 'a circle').style;
    };

    it('falls back to the default for a negative or unreadable duration', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        expect(config({ exitDuration: -5 }).getPropertyValue('--_ripple-exit')).toBe('150ms');
        TestBed.resetTestingModule();
        expect(config({ enterDuration: NaN }).getPropertyValue('--_ripple-enter')).toBe('225ms');
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('"enterDuration"'));
    });
});

describe('on the server', () => {
    it('loads the styles, so a host is laid out as it will be, but listens to nothing', () => {
        const added = vi.spyOn(document, 'addEventListener');
        TestBed.configureTestingModule({
            providers: [
                provideRippleConfig({ enabled: true }),
                { provide: PLATFORM_ID, useValue: 'server' }
            ]
        });
        const register = vi.spyOn(TestBed.inject(StylesRegistry), 'register');
        fixture = TestBed.createComponent(Host);
        fixture.detectChanges();
        expect(register).toHaveBeenCalledWith(_RippleStylesLoader);
        expect(added.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(0);
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

describe('ripple-overrides()', () => {
    const themed = (body: string) =>
        compileString(`@use 'ripple/ripple-theme' as ripple;\n${body}`, {
            loadPaths: [here('../../../node_modules'), here('..')]
        }).css;

    it('sets the token on the scope itself, for every host beneath it and the scope', () => {
        const css = themed(`.brand { @include ripple.overrides((color: red)); }`);
        expect(css).toMatch(/\.brand \{\s*--duc-ripple-color: red;/);
        expect(css).not.toContain('.brand .duc-ripple');
    });

    it('fails the build on a name it does not know', () => {
        expect(() => themed(`.x { @include ripple.overrides((radius: 4px)); }`)).toThrow(
            /is not one of the component's tokens/
        );
    });
});
