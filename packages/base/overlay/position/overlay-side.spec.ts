import { afterEach, describe, expect, it } from 'vitest';
import { inferSideFromGeometry, resolveOverlaySide } from './overlay-side';

function boxed(left: number, top: number, width: number, height: number): HTMLElement {
    const element = document.body.appendChild(document.createElement('div'));
    const rect = { left, top, width, height, x: left, y: top };
    element.getBoundingClientRect = () =>
        ({ ...rect, right: left + width, bottom: top + height, toJSON: () => ({}) }) as DOMRect;
    return element;
}

afterEach(() => document.body.replaceChildren());

describe('inferSideFromGeometry', () => {
    const anchor = () => boxed(400, 400, 40, 20);

    it('reads the block side as it is', () => {
        expect(inferSideFromGeometry(anchor(), boxed(380, 300, 80, 40), 'ltr')).toBe('top');
        expect(inferSideFromGeometry(anchor(), boxed(380, 460, 80, 40), 'rtl')).toBe('bottom');
    });

    it('names the inline side through the direction', () => {
        const left = () => boxed(200, 390, 80, 40);
        const right = () => boxed(600, 390, 80, 40);

        expect(inferSideFromGeometry(anchor(), left(), 'ltr')).toBe('start');
        expect(inferSideFromGeometry(anchor(), right(), 'ltr')).toBe('end');
        expect(inferSideFromGeometry(anchor(), left(), 'rtl')).toBe('end');
        expect(inferSideFromGeometry(anchor(), right(), 'rtl')).toBe('start');
    });

    it('breaks an exact tie on the axis of the side asked for', () => {
        // The panel's centre is 20px left of and 20px above the anchor's.
        const panel = () => boxed(380, 370, 40, 40);

        expect(inferSideFromGeometry(anchor(), panel(), 'ltr')).toBe('top');
        expect(inferSideFromGeometry(anchor(), panel(), 'ltr', { preferred: 'bottom' })).toBe(
            'top'
        );
        expect(inferSideFromGeometry(anchor(), panel(), 'ltr', { preferred: 'end' })).toBe('start');
    });

    it('has no answer for a panel that is not laid out, or a detached anchor', () => {
        expect(inferSideFromGeometry(anchor(), boxed(0, 0, 0, 0), 'ltr')).toBeNull();
        expect(
            inferSideFromGeometry(document.createElement('div'), boxed(0, 0, 10, 10), 'ltr')
        ).toBeNull();
    });
});

describe('resolveOverlaySide', () => {
    it('falls back to the applied position, still logical', () => {
        const side = resolveOverlaySide({
            anchor: { x: 10, y: 10 },
            panel: null,
            preferred: 'top',
            direction: 'rtl',
            appliedPosition: {
                originX: 'end',
                originY: 'center',
                overlayX: 'start',
                overlayY: 'center'
            }
        });

        expect(side).toBe('end');
    });

    it('falls back to the side asked for', () => {
        const side = resolveOverlaySide({
            anchor: { x: 0, y: 0 },
            panel: null,
            preferred: 'start',
            direction: 'rtl'
        });

        expect(side).toBe('start');
    });
});
