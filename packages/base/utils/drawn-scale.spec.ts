import { describe, expect, it, vi } from 'vitest';
import { drawnScale } from './drawn-scale';

/** An element laid out at one size and drawn at another. */
function element(laid: [number, number], drawn: [number, number]): HTMLElement {
    const box = document.createElement('div');
    vi.spyOn(box, 'offsetWidth', 'get').mockReturnValue(laid[0]);
    vi.spyOn(box, 'offsetHeight', 'get').mockReturnValue(laid[1]);
    vi.spyOn(box, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, ...drawn));
    return box;
}

describe('drawnScale', () => {
    it('compares the drawn size with the laid-out one, along either axis', () => {
        const box = element([200, 100], [100, 150]);
        expect(drawnScale(box, false)).toBe(0.5);
        expect(drawnScale(box, true)).toBe(1.5);
    });

    it('is 1 for an element with no size', () => {
        expect(drawnScale(element([0, 0], [0, 0]), false)).toBe(1);
        expect(drawnScale(element([0, 100], [50, 0]), true)).toBe(1);
    });

    it('takes a rectangle that was read already', () => {
        const box = element([200, 100], [100, 150]);
        expect(drawnScale(box, false, new DOMRect(0, 0, 400, 0))).toBe(2);
        expect(box.getBoundingClientRect).not.toHaveBeenCalled();
    });
});
