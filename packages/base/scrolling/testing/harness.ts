import { ComponentFixture } from '@angular/core/testing';
import { nextFrame } from '@durusu/base/testing';

// Helpers for the scrolling specs.

/** A box an element reports, in pixels. A size left out reads as 0. */
interface Box {
    clientHeight?: number;
    clientWidth?: number;
    scrollHeight?: number;
    scrollWidth?: number;
}

/** The box each element reports. */
const boxes = new WeakMap<Element, Box>();

/** The scroll position of each element. */
const scroll = new WeakMap<Element, { top: number; left: number }>();

/** The box every scrolling container reports, unless a test sets its own. */
const scrollerDefaults: Box = {};

/** Sets the box every scrolling container reports, replacing the one before. */
export function setScrollerDefaults(box: Box): void {
    for (const key of Object.keys(scrollerDefaults) as (keyof Box)[]) {
        delete scrollerDefaults[key];
    }
    Object.assign(scrollerDefaults, box);
}

let installed = false;

/** Makes elements report the boxes and scroll positions the tests give them. */
export function installLayoutStubs(): void {
    if (installed) return;
    installed = true;
    for (const prop of ['clientHeight', 'clientWidth', 'scrollHeight', 'scrollWidth'] as const) {
        Object.defineProperty(Element.prototype, prop, {
            configurable: true,
            get(this: Element) {
                const own = boxes.get(this)?.[prop];
                if (own !== undefined) return own;
                // A viewport measures itself in its first render, before a test can reach its
                // element, so scrolling containers have defaults.
                if (this.classList?.contains('dub-virtual-scrollable')) {
                    return scrollerDefaults[prop] ?? 0;
                }
                return 0;
            }
        });
    }
    Object.defineProperty(Element.prototype, 'scrollTop', {
        configurable: true,
        get(this: Element) {
            return scroll.get(this)?.top ?? 0;
        },
        set(this: Element, value: number) {
            scroll.set(this, { left: scroll.get(this)?.left ?? 0, top: value });
        }
    });
    Object.defineProperty(Element.prototype, 'scrollLeft', {
        configurable: true,
        get(this: Element) {
            return scroll.get(this)?.left ?? 0;
        },
        set(this: Element, value: number) {
            scroll.set(this, { top: scroll.get(this)?.top ?? 0, left: value });
        }
    });
}

/** Sets part of the box an element reports, keeping the rest. */
export function setBox(element: Element, box: Box): void {
    boxes.set(element, { ...boxes.get(element), ...box });
}

/** Sets an element's scroll position, and sends the event a real scroll would. */
export function scrollTo(
    target: Element,
    position: { top?: number; left?: number },
    eventTarget: EventTarget = target
): void {
    const current = scroll.get(target) ?? { top: 0, left: 0 };
    scroll.set(target, { top: position.top ?? current.top, left: position.left ?? current.left });
    eventTarget.dispatchEvent(new Event('scroll'));
}

/** Waits for render hooks, the viewport's queued flush, and one frame. */
export async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    await nextFrame();
    fixture.detectChanges();
    await fixture.whenStable();
}

/** Waits a number of milliseconds. */
export function wait(milliseconds: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, milliseconds));
}
