// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { isKeyboardUse, keyedSliderValue, SLIDER_PAGE_STEPS } from './slider-keys';
import { SliderPress } from './slider-press';
import { WheelStepper } from './wheel-stepper';

afterEach(() => {
    for (const element of Array.from(document.body.children)) element.remove();
    vi.restoreAllMocks();
});

const key = (name: string, init: KeyboardEventInit = {}) =>
    new KeyboardEvent('keydown', { key: name, ...init });

/** Fires a pointer event as a MouseEvent, since jsdom has no PointerEvent. */
function pointer(target: HTMLElement, type: string, pointerId = 1, button = 0): PointerEvent {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, button });
    Object.defineProperty(event, 'pointerId', { value: pointerId });
    target.dispatchEvent(event);
    return event as PointerEvent;
}

describe('keyedSliderValue', () => {
    const at = (name: string, init?: KeyboardEventInit) =>
        keyedSliderValue(key(name, init), 40, 0, 100, 5);

    it('steps with the arrows, ten steps with the page keys, and goes to the ends', () => {
        expect(at('ArrowUp')).toBe(45);
        expect(at('ArrowRight')).toBe(45);
        expect(at('ArrowDown')).toBe(35);
        expect(at('ArrowLeft')).toBe(35);
        expect(at('PageUp')).toBe(40 + 5 * SLIDER_PAGE_STEPS);
        expect(at('PageDown')).toBe(40 - 5 * SLIDER_PAGE_STEPS);
        expect(at('Home')).toBe(0);
        expect(at('End')).toBe(100);
    });

    it('leaves other keys, and shortcuts such as Alt and Left, to the browser', () => {
        expect(at('a')).toBeNull();
        expect(at('Tab')).toBeNull();
        expect(at('ArrowLeft', { altKey: true })).toBeNull();
        expect(at('ArrowRight', { ctrlKey: true })).toBeNull();
        expect(at('Home', { metaKey: true })).toBeNull();
        // Shift is no shortcut.
        expect(at('ArrowUp', { shiftKey: true })).toBe(45);
    });
});

describe('isKeyboardUse', () => {
    it('counts a key, but not a modifier alone or a shortcut', () => {
        expect(isKeyboardUse(key('ArrowUp'))).toBe(true);
        expect(isKeyboardUse(key('Tab', { shiftKey: true }))).toBe(true);
        expect(isKeyboardUse(key('Shift'))).toBe(false);
        expect(isKeyboardUse(key('Meta'))).toBe(false);
        expect(isKeyboardUse(key('Tab', { altKey: true }))).toBe(false);
    });
});

describe('SliderPress', () => {
    function setup() {
        const element = document.createElement('div');
        document.body.append(element);
        let reads = 0;
        const press = new SliderPress(() => ++reads);
        const events: Record<string, PointerEvent[]> = { down: [], move: [] };
        const started: boolean[] = [];
        element.addEventListener('pointerdown', event => {
            events['down']?.push(event);
            started.push(press.start(event));
        });
        return { element, press, started, reads: () => reads };
    }

    it('takes one pointer with the main button, and ignores every other until it ends', () => {
        const { element, press, started } = setup();
        pointer(element, 'pointerdown', 1, 2);
        expect(started).toEqual([false]);
        expect(press.active).toBe(false);
        const first = pointer(element, 'pointerdown', 1);
        pointer(element, 'pointerdown', 2);
        expect(started).toEqual([false, true, false]);
        expect(press.owns(first)).toBe(true);
        expect(press.owns(pointer(element, 'pointermove', 2))).toBe(false);
        expect(press.moved).toBe(false);
        press.move();
        expect(press.moved).toBe(true);
        press.end();
        expect(press.active).toBe(false);
        expect(press.owns(first)).toBe(false);
        // Ending twice is safe.
        press.end();
        pointer(element, 'pointerdown', 2);
        expect(started).toEqual([false, true, false, true]);
        expect(press.moved).toBe(false);
    });

    it('measures once per press, and again after a scroll or a resize', () => {
        const { element, press, reads } = setup();
        pointer(element, 'pointerdown');
        expect(press.measured()).toBe(1);
        expect(press.measured()).toBe(1);
        // A scroll of any ancestor: it does not bubble, so it is heard as it is captured.
        document.body.dispatchEvent(new Event('scroll'));
        expect(press.measured()).toBe(2);
        window.dispatchEvent(new Event('resize'));
        expect(press.measured()).toBe(3);
        expect(press.measured()).toBe(3);
        press.end();
        // Released: the page is no longer listened to.
        const before = reads();
        pointer(element, 'pointerdown');
        expect(press.measured()).toBe(before + 1);
        press.end();
        window.dispatchEvent(new Event('scroll'));
        expect(reads()).toBe(before + 1);
    });

    it('captures the pointer on the pressed element and releases it', () => {
        const { element, press } = setup();
        const captured = new Set<number>();
        element.setPointerCapture = id => void captured.add(id);
        element.hasPointerCapture = id => captured.has(id);
        element.releasePointerCapture = id => void captured.delete(id);
        pointer(element, 'pointerdown', 7);
        expect([...captured]).toEqual([7]);
        press.end();
        expect(captured.size).toBe(0);
    });

    it('still presses where the pointer cannot be captured', () => {
        const { element, press, started } = setup();
        element.setPointerCapture = () => {
            throw new Error('No active pointer.');
        };
        pointer(element, 'pointerdown');
        expect(started).toEqual([true]);
        expect(() => press.end()).not.toThrow();
    });
});

describe('WheelStepper', () => {
    const wheel = (deltaY: number, timeStamp: number, init: WheelEventInit = {}) => {
        const event = new WheelEvent('wheel', { deltaY, ...init });
        Object.defineProperty(event, 'timeStamp', { value: timeStamp });
        return event;
    };

    it('steps once per notch of a mouse wheel, up raising', () => {
        const stepper = new WheelStepper();
        expect(stepper.steps(wheel(-100, 0))).toBe(1);
        expect(stepper.steps(wheel(-100, 50))).toBe(1);
        expect(stepper.steps(wheel(100, 100))).toBe(-1);
        expect(stepper.steps(wheel(100, 1000))).toBe(-1);
    });

    it('steps at once for the first small event, then adds the rest up', () => {
        const stepper = new WheelStepper();
        const steps = Array.from({ length: 51 }, (_, index) =>
            stepper.steps(wheel(-4, index * 10))
        );
        // The first, then one for each 100 pixels of the 200 that follow.
        expect(steps.filter(Boolean)).toEqual([1, 1, 1]);
        expect(steps[0]).toBe(1);
        expect(steps[25]).toBe(1);
        expect(steps[50]).toBe(1);
    });

    it('starts over after a pause, and when the wheel turns round', () => {
        const stepper = new WheelStepper();
        expect(stepper.steps(wheel(-4, 0))).toBe(1);
        expect(stepper.steps(wheel(-4, 10))).toBe(0);
        expect(stepper.steps(wheel(-4, 500))).toBe(1);
        expect(stepper.steps(wheel(4, 510))).toBe(-1);
        expect(stepper.steps(wheel(4, 520))).toBe(0);
    });

    it('reads lines and pages, a sideways wheel, and ignores no movement', () => {
        const stepper = new WheelStepper();
        expect(stepper.steps(wheel(-3, 0, { deltaMode: 1 }))).toBe(1);
        expect(stepper.steps(wheel(-3, 10, { deltaMode: 1 }))).toBe(1);
        expect(stepper.steps(wheel(-1, 1000, { deltaMode: 2 }))).toBe(8);
        expect(stepper.steps(wheel(0, 2000, { deltaX: 100 }))).toBe(1);
        expect(stepper.steps(wheel(0, 3000))).toBe(0);
    });
});
