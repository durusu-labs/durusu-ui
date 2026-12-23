import { afterEach, describe, expect, it } from 'vitest';
import { arrowPath } from './arrow-path';
import { ArrowTracker } from './arrow-tracker';

const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
const realRatio = window.devicePixelRatio;

function setRatio(ratio: number): void {
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: ratio });
}

/** Stubs an element's layout box; this environment lays nothing out. */
function layout(element: HTMLElement, parent: HTMLElement, box: Record<string, number>): void {
    const values = { offsetParent: parent, ...box };
    for (const [key, value] of Object.entries(values)) {
        Object.defineProperty(element, key, { configurable: true, value });
    }
}

/** An arrow `<svg>` with paths in the given roles, sized by its style. */
function arrowRig(
    surface: HTMLElement,
    width: string,
    height: string,
    roles = ['fill', 'line', 'line']
): SVGSVGElement {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const role of roles) {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.dataset['arrow'] = role;
        svg.append(path);
    }
    svg.style.width = width;
    svg.style.height = height;
    surface.append(svg);
    return svg;
}

const roleOf = (arrow: SVGSVGElement, role: string) =>
    Array.from(arrow.querySelectorAll(`[data-arrow="${role}"]`));

/**
 * A pane at the viewport origin. Inside it, a panel padded 8px all round
 * holds the 300×100 surface the arrow is drawn on.
 */
function rig() {
    const overlay = document.body.appendChild(document.createElement('div'));
    const panel = overlay.appendChild(document.createElement('div'));
    const surface = panel.appendChild(document.createElement('div'));
    overlay.getBoundingClientRect = () =>
        ({ left: 0, top: 0, right: 316, bottom: 116, width: 316, height: 116 }) as DOMRect;
    layout(panel, overlay, { offsetLeft: 0, offsetTop: 0 });
    layout(surface, panel, { offsetLeft: 8, offsetTop: 8, offsetWidth: 300, offsetHeight: 100 });
    const tracker = new ArrowTracker(document, '--arrow-offset');
    const offset = () => surface.style.getPropertyValue('--arrow-offset');
    return { overlay, surface, tracker, offset };
}

afterEach(() => {
    setRatio(realRatio);
    document.body.replaceChildren();
});

describe('ArrowTracker', () => {
    // Measured from the surface, past the panel's padding.
    it('centres the arrow on the anchor', async () => {
        const { overlay, surface, tracker, offset } = rig();
        tracker.update('bottom', { x: 120, y: 0 }, overlay, surface);
        await nextFrame();

        expect(offset()).toBe('112px');
    });

    // Corner clearance depends on the corner radius and the arrow size, both
    // tokens; the stylesheet clamps, so the tracker reports the anchor as is.
    it('reports an anchor beyond the surface unclamped', async () => {
        const { overlay, surface, tracker, offset } = rig();
        tracker.update('bottom', { x: 2, y: 0 }, overlay, surface);
        await nextFrame();
        expect(offset()).toBe('-6px');

        tracker.update('bottom', { x: 400, y: 0 }, overlay, surface);
        await nextFrame();
        expect(offset()).toBe('392px');
    });

    it('measures down the surface for an inline side', async () => {
        const { overlay, surface, tracker, offset } = rig();
        tracker.update('end', { x: 0, y: 40 }, overlay, surface);
        await nextFrame();

        expect(offset()).toBe('32px');
    });

    // A scale transform on the panel, mid-entrance, must not skew the result.
    it('ignores transforms on the way to the surface', async () => {
        const { overlay, surface, tracker, offset } = rig();
        surface.getBoundingClientRect = () =>
            ({ left: 20, top: 20, right: 308, bottom: 116, width: 288, height: 96 }) as DOMRect;
        tracker.update('bottom', { x: 120, y: 0 }, overlay, surface);
        await nextFrame();

        expect(offset()).toBe('112px');
    });

    // An arrow off the pixel grid draws blurred edges.
    it('snaps to whole device pixels', async () => {
        setRatio(1);
        const one = rig();
        one.tracker.update('bottom', { x: 120.5, y: 0 }, one.overlay, one.surface);
        await nextFrame();
        expect(one.offset()).toBe('113px');

        setRatio(2);
        const two = rig();
        two.tracker.update('bottom', { x: 120.5, y: 0 }, two.overlay, two.surface);
        await nextFrame();
        expect(two.offset()).toBe('112.5px');
    });

    // The arrow's shape is drawn from its measured box, so it stays exact at
    // any arrow size the tokens give.
    it('draws the arrow to its measured box', async () => {
        const { overlay, surface, tracker } = rig();
        const arrow = arrowRig(surface, '22px', '9px');
        tracker.update('bottom', { x: 120, y: 0 }, overlay, surface, arrow);
        await nextFrame();

        const expected = arrowPath(22, 9);
        expect(arrow.getAttribute('viewBox')).toBe(expected.viewBox);
        expect(roleOf(arrow, 'fill')[0]?.getAttribute('d')).toBe(expected.fill);
        for (const line of roleOf(arrow, 'line')) {
            expect(line.getAttribute('d')).toBe(expected.stroke);
        }
    });

    // The outline is stroked over an underlay of the same line in the surface
    // colour; both are lines, found by role, so their order and number cannot
    // leave one undrawn.
    it('draws every path by its role, in any order', async () => {
        const { overlay, surface, tracker } = rig();
        const arrow = arrowRig(surface, '22px', '9px', ['line', 'fill', 'line']);
        tracker.update('bottom', { x: 120, y: 0 }, overlay, surface, arrow);
        await nextFrame();

        const expected = arrowPath(22, 9);
        expect(roleOf(arrow, 'fill')[0]?.getAttribute('d')).toBe(expected.fill);
        expect(roleOf(arrow, 'line').map(line => line.getAttribute('d'))).toEqual([
            expected.stroke,
            expected.stroke
        ]);
    });

    it('leaves the arrow alone while its box cannot be measured', async () => {
        const { overlay, surface, tracker } = rig();
        // `auto` computes to no length, as a box not yet laid out does.
        const arrow = arrowRig(surface, 'auto', '9px');
        tracker.update('bottom', { x: 120, y: 0 }, overlay, surface, arrow);
        await nextFrame();

        expect(arrow.hasAttribute('viewBox')).toBe(false);
    });
});
