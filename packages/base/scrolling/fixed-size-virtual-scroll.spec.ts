import { Component, CUSTOM_ELEMENTS_SCHEMA, runInInjectionContext, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
    FixedSizeVirtualScroll,
    FixedSizeVirtualScrollStrategy
} from './fixed-size-virtual-scroll';
import { injectVirtualScrollStrategy, ListRange } from './virtual-scroll-strategy';
import { VirtualScrollViewport } from './virtual-scroll-viewport';
import { required } from '@durusu/base/testing';

/** Creates the part of a viewport the strategy uses, recording what the strategy sets. */
function fakeViewport(init: { size: number; length: number; offset?: number }) {
    const state = {
        range: { start: 0, end: 0 } as ListRange,
        total: 0,
        contentOffset: 0,
        scrollOffset: init.offset ?? 0,
        size: init.size,
        length: init.length,
        scrolledTo: [] as [number, ScrollBehavior][]
    };
    const viewport = {
        getRenderedRange: () => state.range,
        getViewportSize: () => state.size,
        getDataLength: () => state.length,
        measureScrollOffset: () => state.scrollOffset,
        setRenderedRange: (range: ListRange) => (state.range = range),
        setRenderedContentOffset: (offset: number) => (state.contentOffset = offset),
        setTotalContentSize: (size: number) => (state.total = size),
        scrollToOffset: (offset: number, behavior: ScrollBehavior) =>
            state.scrolledTo.push([offset, behavior])
    } as unknown as VirtualScrollViewport;
    return { viewport, state };
}

/**
 * Creates a strategy with 50px items, a 200px viewport of four rows,
 * buffers of 100px and 200px, and 100 items.
 */
function attached(offset = 0, length = 100) {
    const strategy = new FixedSizeVirtualScrollStrategy(50, 100, 200);
    const fake = fakeViewport({ size: 200, length, offset });
    const indices: number[] = [];
    strategy.scrolledIndexChange.listen(index => indices.push(index));
    strategy.attach(fake.viewport);
    return { strategy, ...fake, indices };
}

/** Scrolls the fake viewport to an offset, and tells the strategy. */
function scroll(rig: ReturnType<typeof attached>, offset: number): void {
    rig.state.scrollOffset = offset;
    rig.strategy.onContentScrolled();
}

describe('FixedSizeVirtualScrollStrategy', () => {
    describe('attach', () => {
        it('sizes the content for the whole data set', () => {
            expect(attached().state.total).toBe(5000);
        });

        // Four visible rows and the 200px end buffer make eight rows.
        it('renders the visible rows and the end buffer', () => {
            const { state } = attached();

            expect(state.range).toEqual({ start: 0, end: 8 });
            expect(state.contentOffset).toBe(0);
        });

        it('reports the first visible index', () => {
            expect(attached().indices).toEqual([0]);
        });
    });

    describe('scrolling', () => {
        it('keeps the range while the buffer still covers the scroll', () => {
            const rig = attached();

            scroll(rig, 50);

            expect(rig.state.range).toEqual({ start: 0, end: 8 });
        });

        // At 300px the first visible row is 6. The end buffer ran short,
        // so the range grows by the maximum buffer,
        // and is trimmed to the minimum buffer behind.
        it('extends forward in a chunk once the end buffer runs short', () => {
            const rig = attached();

            scroll(rig, 300);

            expect(rig.state.range).toEqual({ start: 4, end: 14 });
            expect(rig.state.contentOffset).toBe(200);
        });

        it('extends backward once the start buffer runs short', () => {
            const rig = attached();
            scroll(rig, 300);

            scroll(rig, 150);

            expect(rig.state.range).toEqual({ start: 0, end: 9 });
        });

        it('never renders past the data', () => {
            const rig = attached();

            scroll(rig, 4800);

            expect(rig.state.range.end).toBe(100);
        });

        it('always covers the visible rows', () => {
            const rig = attached();

            for (const offset of [0, 60, 310, 990, 2500, 4800, 1200, 40]) {
                scroll(rig, offset);
                const first = Math.floor(offset / 50);
                const last = Math.min(100, Math.ceil((offset + 200) / 50));
                expect(rig.state.range.start).toBeLessThanOrEqual(first);
                expect(rig.state.range.end).toBeGreaterThanOrEqual(last);
            }
        });
    });

    describe('scrolled index', () => {
        it('reports each change once', () => {
            const rig = attached();

            scroll(rig, 50);
            scroll(rig, 60);
            scroll(rig, 120);

            expect(rig.indices).toEqual([0, 1, 2]);
        });

        it('reports again after a re-attach', () => {
            const rig = attached();
            rig.strategy.detach();

            rig.strategy.attach(rig.viewport);

            expect(rig.indices).toEqual([0, 0]);
        });

        // The viewport passes these to its own output for as long as it lasts.
        it('keeps its listeners across detach', () => {
            const rig = attached();

            rig.strategy.detach();

            expect(rig.strategy.scrolledIndexChange.hasListeners).toBe(true);
        });
    });

    describe('data changes', () => {
        it('re-sizes the content when the length changes', () => {
            const rig = attached();
            rig.state.length = 10;

            rig.strategy.onDataLengthChanged();

            expect(rig.state.total).toBe(500);
        });

        // When a list shrinks below the range while scrolled deep into it,
        // the first visible index is worked out again against the new length,
        // rather than left past the end.
        it('re-clamps the range when the data shrinks beneath it', () => {
            const rig = attached();
            scroll(rig, 4000);
            rig.state.length = 10;

            rig.strategy.onDataLengthChanged();

            expect(rig.state.range).toEqual({ start: 2, end: 10 });
            expect(rig.indices.slice(-1)[0]).toBe(6);
        });

        it('renders nothing for empty data', () => {
            const rig = attached(0, 0);

            expect(rig.state.range).toEqual({ start: 0, end: 0 });
            expect(rig.state.total).toBe(0);
        });
    });

    describe('scrollToIndex', () => {
        it('scrolls to the index offset with the given behavior', () => {
            const rig = attached();

            rig.strategy.scrollToIndex(12, 'smooth');

            expect(rig.state.scrolledTo).toEqual([[600, 'smooth']]);
        });

        it('does nothing while detached', () => {
            const rig = attached();
            rig.strategy.detach();

            rig.strategy.scrollToIndex(12, 'auto');

            expect(rig.state.scrolledTo).toEqual([]);
        });
    });

    describe('sizes', () => {
        // The eight rendered rows are now 800px, which still covers the view,
        // so the range stays and only the content size changes.
        it('re-sizes the content for a new item size', () => {
            const rig = attached();

            rig.strategy.updateItemAndBufferSize(100, 100, 200);

            expect(rig.state.total).toBe(10000);
            expect(rig.state.range).toEqual({ start: 0, end: 8 });
        });

        // Every range calculation divides by the item size.
        it('clamps an unusable item size to one pixel', () => {
            for (const itemSize of [0, -5, Number.NaN]) {
                const strategy = new FixedSizeVirtualScrollStrategy(itemSize, 0, 0);
                const { viewport, state } = fakeViewport({ size: 10, length: 3 });

                strategy.attach(viewport);

                expect(state.total).toBe(3);
            }
        });

        it('clamps negative buffers to zero', () => {
            const strategy = new FixedSizeVirtualScrollStrategy(50, -100, -100);
            const { viewport, state } = fakeViewport({ size: 200, length: 100 });

            strategy.attach(viewport);

            expect(state.range).toEqual({ start: 0, end: 4 });
        });

        it('raises a smaller max buffer to the min at construction', () => {
            const strategy = new FixedSizeVirtualScrollStrategy(50, 200, 100);
            const { viewport, state } = fakeViewport({ size: 200, length: 100 });

            strategy.attach(viewport);

            // A 200px maximum buffer gives the same eight rows as the defaults.
            expect(state.range).toEqual({ start: 0, end: 8 });
        });

        it('rejects a max buffer below the min in development', () => {
            const rig = attached();

            expect(() => rig.strategy.updateItemAndBufferSize(50, 300, 200)).toThrowError(
                /maxBufferPx \(200\) must be greater than or equal to minBufferPx \(300\)/
            );
        });
    });

    it('stops updating once detached', () => {
        const rig = attached();
        rig.strategy.detach();

        scroll(rig, 1000);

        expect(rig.state.range).toEqual({ start: 0, end: 8 });
    });
});

describe('FixedSizeVirtualScroll', () => {
    // The bare element, so that the strategy is tested without a real viewport.
    @Component({
        imports: [FixedSizeVirtualScroll],
        schemas: [CUSTOM_ELEMENTS_SCHEMA],
        template: `<durusu-virtual-scroll-viewport
            itemSize="30"
            minBufferPx="10"
            maxBufferPx="40"
        />`
    })
    class Host {
        readonly directive = viewChild.required(FixedSizeVirtualScroll);
    }

    it('provides its strategy as the viewport strategy', () => {
        const fixture = TestBed.createComponent(Host);
        fixture.detectChanges();
        const element = required(fixture.debugElement.children[0], 'the viewport element');

        expect(runInInjectionContext(element.injector, injectVirtualScrollStrategy)).toBe(
            fixture.componentInstance.directive()._scrollStrategy
        );
    });

    // Field initializers run before the inputs are bound,
    // so the strategy is created with the defaults,
    // and the bound values must reach it through the effect.
    it('carries the bound sizes into the strategy', () => {
        const fixture = TestBed.createComponent(Host);
        fixture.detectChanges();
        const strategy = fixture.componentInstance.directive()._scrollStrategy;
        const { viewport, state } = fakeViewport({ size: 90, length: 10 });

        strategy.attach(viewport);

        expect(state.total).toBe(300);
    });
});
