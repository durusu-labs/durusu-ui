import { scrollableAncestor } from './scrollable-ancestor';

describe('scrollableAncestor', () => {
    afterEach(() => document.body.replaceChildren());

    /** Makes an element scrollable, declaring its scroll extent, since jsdom lays nothing out. */
    function makeScrollable(element: HTMLElement, overflow = 'auto'): void {
        element.style.overflowY = overflow;
        Object.defineProperties(element, {
            scrollHeight: { configurable: true, value: 500 },
            clientHeight: { configurable: true, value: 100 }
        });
    }

    it('finds the nearest ancestor that scrolls', () => {
        const outer = document.body.appendChild(document.createElement('div'));
        const middle = outer.appendChild(document.createElement('div'));
        const inner = middle.appendChild(document.createElement('div'));
        makeScrollable(outer);
        makeScrollable(middle);

        expect(scrollableAncestor(inner, { overflowing: true })).toBe(middle);
    });

    // Overflow alone is not enough: there has to be somewhere to scroll to.
    it('skips an ancestor with nothing to scroll', () => {
        const outer = document.body.appendChild(document.createElement('div'));
        const inner = outer.appendChild(document.createElement('div'));
        makeScrollable(outer);
        inner.style.overflowY = 'auto';

        expect(scrollableAncestor(inner, { overflowing: true })).toBe(outer);
    });

    it('skips an ancestor that hides its overflow', () => {
        const outer = document.body.appendChild(document.createElement('div'));
        const middle = outer.appendChild(document.createElement('div'));
        const inner = middle.appendChild(document.createElement('div'));
        makeScrollable(outer);
        makeScrollable(middle, 'hidden');

        expect(scrollableAncestor(inner, { overflowing: true })).toBe(outer);
    });

    it('answers null when nothing scrolls', () => {
        const element = document.body.appendChild(document.createElement('div'));

        expect(scrollableAncestor(element)).toBeNull();
    });

    it('reads overflow alone unless asked for content past the edge', () => {
        const outer = document.body.appendChild(document.createElement('div'));
        const inner = outer.appendChild(document.createElement('div'));
        outer.style.overflowY = 'auto';

        expect(scrollableAncestor(inner)).toBe(outer);
        expect(scrollableAncestor(inner, { overflowing: true })).toBeNull();
    });

    it('counts the element itself only when asked', () => {
        const element = document.body.appendChild(document.createElement('div'));
        makeScrollable(element);

        expect(scrollableAncestor(element)).toBeNull();
        expect(scrollableAncestor(element, { includeSelf: true })).toBe(element);
    });

    // Browsers compute a `visible` axis as `auto` once the other one scrolls, 
    // so the block axis is clipped here.
    it('keeps to the axis asked for', () => {
        const outer = document.body.appendChild(document.createElement('div'));
        const inner = outer.appendChild(document.createElement('div'));
        outer.style.overflowX = 'auto';
        outer.style.overflowY = 'hidden';

        expect(scrollableAncestor(inner, { axis: 'block' })).toBeNull();
        expect(scrollableAncestor(inner, { axis: 'inline' })).toBe(outer);
    });

    it('answers null for nothing', () => {
        expect(scrollableAncestor(null)).toBeNull();
    });
});
