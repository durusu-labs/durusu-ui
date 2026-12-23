import { AutoScroller } from './auto-scroll';

function box(element: HTMLElement, rect: Partial<DOMRect>): void {
    const full = { x: 0, y: 0, top: 0, left: 0, width: 100, height: 20, ...rect } as DOMRect;
    const resolved = {
        ...full,
        right: full.left + full.width,
        bottom: full.top + full.height,
        toJSON: () => full
    } as DOMRect;
    element.getBoundingClientRect = () => resolved;
}

describe('AutoScroller', () => {
    let frames: (() => void)[];
    let scroller: AutoScroller;

    /** Runs the scheduled frames, so no real animation frames are waited on. */
    function runFrames(count = 1): void {
        for (let index = 0; index < count; index++) {
            const next = frames.shift();
            if (next) next();
        }
    }

    function buildScrollable() {
        const element = document.body.appendChild(document.createElement('div'));
        box(element, { left: 0, top: 0, width: 200, height: 200 });
        element.scrollTop = 100;
        element.scrollLeft = 100;
        return element;
    }

    beforeEach(() => {
        frames = [];
        scroller = new AutoScroller({
            edgeRatio: 0.2,
            speed: 10,
            schedule: callback => {
                frames.push(callback);
                return frames.length;
            },
            cancel: () => frames.shift()
        });
    });

    afterEach(() => {
        scroller.stop();
        document.body.replaceChildren();
    });

    it('scrolls down near the bottom edge', () => {
        const element = buildScrollable();

        scroller.update(element, { x: 100, y: 195 });
        runFrames();

        expect(element.scrollTop).toBeGreaterThan(100);
        expect(scroller.step).toEqual({ x: 0, y: 1 });
    });

    it('scrolls up near the top edge', () => {
        const element = buildScrollable();

        scroller.update(element, { x: 100, y: 5 });
        runFrames();

        expect(element.scrollTop).toBeLessThan(100);
    });

    it('scrolls sideways near the left and right edges', () => {
        const element = buildScrollable();

        scroller.update(element, { x: 5, y: 100 });
        runFrames();
        expect(element.scrollLeft).toBeLessThan(100);

        const after = element.scrollLeft;
        scroller.update(element, { x: 195, y: 100 });
        runFrames();
        expect(element.scrollLeft).toBeGreaterThan(after);
    });

    it('stays still in the middle', () => {
        const element = buildScrollable();

        scroller.update(element, { x: 100, y: 100 });

        expect(scroller.isScrolling).toBe(false);
        expect(element.scrollTop).toBe(100);
    });

    // Easing toward the edge should ease the scroll, not switch it on full.
    it('scrolls further the deeper into the edge the pointer is', () => {
        const shallow = buildScrollable();
        scroller.update(shallow, { x: 100, y: 165 });
        runFrames();
        const shallowDistance = shallow.scrollTop - 100;

        scroller.stop();
        const deep = buildScrollable();
        scroller.update(deep, { x: 100, y: 199 });
        runFrames();

        expect(deep.scrollTop - 100).toBeGreaterThan(shallowDistance);
    });

    it('keeps scrolling frame after frame', () => {
        const element = buildScrollable();
        scroller.update(element, { x: 100, y: 195 });

        runFrames();
        const afterOne = element.scrollTop;
        runFrames();

        expect(element.scrollTop).toBeGreaterThan(afterOne);
    });

    it('stops when the pointer leaves the edge', () => {
        const element = buildScrollable();
        scroller.update(element, { x: 100, y: 195 });
        runFrames();

        scroller.update(element, { x: 100, y: 100 });

        expect(scroller.isScrolling).toBe(false);
    });

    it('stops when there is nothing to scroll', () => {
        const element = buildScrollable();
        scroller.update(element, { x: 100, y: 195 });

        scroller.update(null, { x: 100, y: 195 });

        expect(scroller.isScrolling).toBe(false);
    });

    it('stops when asked', () => {
        const element = buildScrollable();
        scroller.update(element, { x: 100, y: 195 });

        scroller.stop();

        expect(scroller.isScrolling).toBe(false);
        expect(scroller.step).toEqual({ x: 0, y: 0 });
    });
});
