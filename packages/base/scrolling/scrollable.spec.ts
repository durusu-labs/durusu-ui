import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ExtendedScrollToOptions, Scrollable } from './scrollable';
import { installLayoutStubs, setBox } from './testing/harness';
import { provideDocumentDirection } from '@durusu/base/testing';

afterEach(() => document.documentElement.removeAttribute('dir'));

@Component({
    imports: [Scrollable],
    template: '<div durusuScrollable></div>'
})
class Host {
    readonly scrollable = viewChild.required(Scrollable);
}

/**
 * Creates a scrollable element with 800px of horizontal and 700px of vertical scroll range.
 */
function create(direction: 'ltr' | 'rtl' = 'ltr') {
    installLayoutStubs();
    TestBed.configureTestingModule({ providers: [provideDocumentDirection(direction)] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement.querySelector('div');
    setBox(element, {
        scrollWidth: 1000,
        clientWidth: 200,
        scrollHeight: 800,
        clientHeight: 100
    });
    return { fixture, element, scrollable: fixture.componentInstance.scrollable() };
}

/** Records the options the element's `scrollTo` is called with. */
function captureScrollTo(element: HTMLElement): ScrollToOptions[] {
    const calls: ScrollToOptions[] = [];
    element.scrollTo = ((options: ScrollToOptions) =>
        calls.push(options)) as typeof element.scrollTo;
    return calls;
}

describe('Scrollable', () => {
    describe('scrollTo, LTR', () => {
        const cases: [ExtendedScrollToOptions, ScrollToOptions][] = [
            [{ left: 100 }, { left: 100 }],
            [{ right: 100 }, { left: 700 }],
            [{ start: 100 }, { left: 100 }],
            [{ end: 100 }, { left: 700 }],
            [{ top: 50 }, { top: 50 }],
            [{ bottom: 50 }, { top: 650 }]
        ];
        for (const [given, expected] of cases) {
            it(`maps ${JSON.stringify(given)} to ${JSON.stringify(expected)}`, () => {
                const { element, scrollable } = create();
                const calls = captureScrollTo(element);

                scrollable.scrollTo(given);

                expect(calls).toEqual([expected]);
            });
        }
    });

    // In a right-to-left layout, `scrollLeft` is 0 at the right edge,
    // and negative towards the left.
    describe('scrollTo, RTL', () => {
        const cases: [ExtendedScrollToOptions, ScrollToOptions][] = [
            [{ right: 100 }, { left: -100 }],
            [{ left: 100 }, { left: -700 }],
            [{ start: 100 }, { left: -100 }],
            [{ end: 100 }, { left: -700 }]
        ];
        for (const [given, expected] of cases) {
            it(`maps ${JSON.stringify(given)} to ${JSON.stringify(expected)}`, () => {
                const { element, scrollable } = create('rtl');
                const calls = captureScrollTo(element);

                scrollable.scrollTo(given);

                expect(calls).toEqual([expected]);
            });
        }
    });

    it('passes the behavior through, and omits it when absent', () => {
        const { element, scrollable } = create();
        const calls = captureScrollTo(element);

        scrollable.scrollTo({ top: 10, behavior: 'smooth' });
        scrollable.scrollTo({ top: 10 });

        expect(calls).toEqual([{ behavior: 'smooth', top: 10 }, { top: 10 }]);
    });

    it('falls back to the scroll properties without scrollTo', () => {
        const { element, scrollable } = create();
        Object.defineProperty(element, 'scrollTo', { value: undefined, configurable: true });

        scrollable.scrollTo({ top: 40, left: 30 });

        expect(element.scrollTop).toBe(40);
        expect(element.scrollLeft).toBe(30);
    });

    describe('measureScrollOffset', () => {
        it('measures every edge in LTR', () => {
            const { element, scrollable } = create();
            element.scrollLeft = 300;
            element.scrollTop = 50;

            expect(scrollable.measureScrollOffset('left')).toBe(300);
            expect(scrollable.measureScrollOffset('right')).toBe(500);
            expect(scrollable.measureScrollOffset('start')).toBe(300);
            expect(scrollable.measureScrollOffset('end')).toBe(500);
            expect(scrollable.measureScrollOffset('top')).toBe(50);
            expect(scrollable.measureScrollOffset('bottom')).toBe(650);
        });

        it('measures every horizontal edge in RTL', () => {
            const { element, scrollable } = create('rtl');
            element.scrollLeft = -300;

            expect(scrollable.measureScrollOffset('left')).toBe(500);
            expect(scrollable.measureScrollOffset('right')).toBe(300);
            expect(scrollable.measureScrollOffset('start')).toBe(300);
            expect(scrollable.measureScrollOffset('end')).toBe(500);
        });

        // Whatever `scrollTo` sets, `measureScrollOffset` must read back.
        for (const direction of ['ltr', 'rtl'] as const) {
            it(`round-trips every edge through scrollTo in ${direction.toUpperCase()}`, () => {
                const { element, scrollable } = create(direction);
                Object.defineProperty(element, 'scrollTo', {
                    value: undefined,
                    configurable: true
                });

                for (const edge of ['left', 'right', 'start', 'end'] as const) {
                    scrollable.scrollTo({ [edge]: 120 } as ExtendedScrollToOptions);
                    expect(scrollable.measureScrollOffset(edge)).toBe(120);
                }
                for (const edge of ['top', 'bottom'] as const) {
                    scrollable.scrollTo({ [edge]: 60 } as ExtendedScrollToOptions);
                    expect(scrollable.measureScrollOffset(edge)).toBe(60);
                }
            });
        }
    });

    describe('scroll events', () => {
        it('emits when the host scrolls', () => {
            const { element, scrollable } = create();
            let scrolls = 0;
            scrollable.elementScrolled().listen(() => scrolls++);

            element.dispatchEvent(new Event('scroll'));

            expect(scrolls).toBe(1);
        });

        it('stops and drops its listeners once destroyed', () => {
            const { fixture, element, scrollable } = create();
            let scrolls = 0;
            scrollable.elementScrolled().listen(() => scrolls++);

            fixture.destroy();
            element.dispatchEvent(new Event('scroll'));

            expect(scrolls).toBe(0);
            expect(scrollable.elementScrolled().hasListeners).toBe(false);
        });

        // Clearing the listeners would hide a DOM listener left behind,
        // so a listener added after destruction checks for one.
        it('detaches from the element, not just from its listeners', () => {
            const { fixture, element, scrollable } = create();
            fixture.destroy();
            let scrolls = 0;
            scrollable.elementScrolled().listen(() => scrolls++);

            element.dispatchEvent(new Event('scroll'));

            expect(scrolls).toBe(0);
        });
    });

    it('exposes its host element', () => {
        const { element, scrollable } = create();

        expect(scrollable.getElementRef().nativeElement).toBe(element);
    });
});
