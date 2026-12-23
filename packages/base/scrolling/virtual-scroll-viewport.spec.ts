import { Component, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
    provideDocumentDirection,
    installResizeObserverMock,
    ResizeObserverControl,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { FixedSizeVirtualScroll } from './fixed-size-virtual-scroll';
import { Scrollable } from './scrollable';
import { getVirtualForWithoutViewportError, VirtualFor } from './virtual-for-of';
import { VirtualScrollRepeater } from './virtual-scroll-repeater';
import { getMissingVirtualScrollStrategyError } from './virtual-scroll-strategy';
import { VirtualScrollViewport } from './virtual-scroll-viewport';
import { VirtualScrollableElement } from './virtual-scrollable-element';
import { VirtualScrollableWindow } from './virtual-scrollable-window';
import { required } from '@durusu/base/testing';
import {
    installLayoutStubs,
    scrollTo,
    setBox,
    setScrollerDefaults,
    settle,
    wait
} from './testing/harness';

afterEach(() => document.documentElement.removeAttribute('dir'));

const ITEMS = Array.from({ length: 100 }, (_entry, index) => `item ${index}`);

@Component({
    imports: [VirtualScrollViewport, FixedSizeVirtualScroll, VirtualFor],
    template: `
        <durusu-virtual-scroll-viewport
            itemSize="50"
            minBufferPx="0"
            maxBufferPx="0"
            [orientation]="orientation()"
            [appendOnly]="appendOnly()"
            (scrolledIndexChange)="indices.push($event)"
        >
            <div class="row" *durusuVirtualFor="let item of items()">{{ item }}</div>
        </durusu-virtual-scroll-viewport>
    `
})
class Basic {
    readonly items = signal<readonly string[]>(ITEMS);
    readonly orientation = signal<'horizontal' | 'vertical'>('vertical');
    readonly appendOnly = signal(false);
    readonly indices: number[] = [];
    readonly viewport = viewChild.required(VirtualScrollViewport);
    readonly strategy = viewChild.required(FixedSizeVirtualScroll);
}

@Component({
    imports: [VirtualScrollViewport, FixedSizeVirtualScroll, VirtualFor, VirtualScrollableElement],
    template: `
        <div class="scroller" durusuVirtualScrollingElement>
            <durusu-virtual-scroll-viewport itemSize="50" minBufferPx="0" maxBufferPx="0">
                <div class="row" *durusuVirtualFor="let item of items">{{ item }}</div>
            </durusu-virtual-scroll-viewport>
        </div>
    `
})
class InScroller {
    readonly items = ITEMS;
    readonly viewport = viewChild.required(VirtualScrollViewport);
}

@Component({
    imports: [
        VirtualScrollViewport, 
        FixedSizeVirtualScroll, 
        VirtualFor, 
        VirtualScrollableWindow
    ],
    template: `
        <durusu-virtual-scroll-viewport scrollWindow itemSize="50" minBufferPx="0" maxBufferPx="0">
            <div class="row" *durusuVirtualFor="let item of items">{{ item }}</div>
        </durusu-virtual-scroll-viewport>
    `
})
class InWindow {
    readonly items = ITEMS;
    readonly viewport = viewChild.required(VirtualScrollViewport);
}

async function create<T>(
    type: new () => T,
    box: { clientHeight?: number; clientWidth?: number } = { clientHeight: 200 }
) {
    installLayoutStubs();
    setScrollerDefaults(box);
    const fixture = TestBed.createComponent(type);
    await settle(fixture as ComponentFixture<unknown>);
    const element = required(
        fixture.nativeElement.querySelector('durusu-virtual-scroll-viewport') as HTMLElement | null,
        'the viewport'
    );
    return { fixture, element };
}

const texts = (root: Element) =>
    Array.from(root.querySelectorAll('.row')).map(row => row.textContent?.trim());
const spacer = (element: HTMLElement) =>
    required(element.querySelector<HTMLElement>('.dub-virtual-scroll-spacer'), 'the spacer');
const wrapper = (element: HTMLElement) =>
    required(
        element.querySelector<HTMLElement>('.dub-virtual-scroll-content-wrapper'),
        'the wrapper'
    );

async function scrollAndSettle(
    fixture: ComponentFixture<unknown>,
    target: Element,
    position: { top?: number; left?: number },
    eventTarget?: EventTarget
) {
    scrollTo(target, position, eventTarget);
    await settle(fixture);
}

describe('VirtualScrollViewport', () => {
    describe('layout', () => {
        it('scrolls itself when no ancestor does', async () => {
            const { element } = await create(Basic);

            expect(element.classList.contains('dub-virtual-scrollable')).toBe(true);
            expect(element.classList.contains('dub-virtual-scroll-orientation-vertical')).toBe(
                true
            );
        });

        it('sizes the spacer for the whole data set', async () => {
            const { element } = await create(Basic);

            expect(spacer(element).style.height).toBe('5000px');
            expect(spacer(element).style.width).toBe('');
        });

        it('sizes the spacer across when horizontal', async () => {
            const { fixture, element } = await create(Basic, { clientWidth: 200 });
            fixture.componentInstance.orientation.set('horizontal');
            await settle(fixture as ComponentFixture<unknown>);

            expect(element.classList.contains('dub-virtual-scroll-orientation-horizontal')).toBe(
                true
            );
            expect(spacer(element).style.width).toBe('5000px');
            expect(spacer(element).style.height).toBe('');
        });

        it('re-sizes the spacer when the data changes', async () => {
            const { fixture, element } = await create(Basic);

            fixture.componentInstance.items.set(ITEMS.slice(0, 10));
            await settle(fixture as ComponentFixture<unknown>);

            expect(spacer(element).style.height).toBe('500px');
        });
    });

    describe('scrolling', () => {
        it('renders the slice at its true offset', async () => {
            const { fixture, element } = await create(Basic);

            await scrollAndSettle(fixture as ComponentFixture<unknown>, element, { top: 1000 });

            expect(texts(element)).toEqual(['item 20', 'item 21', 'item 22', 'item 23']);
            expect(wrapper(element).style.transform).toBe('translateY(1000px)');
        });

        it('reports the first visible index through its output', async () => {
            const { fixture, element } = await create(Basic);

            await scrollAndSettle(fixture as ComponentFixture<unknown>, element, { top: 150 });

            expect(fixture.componentInstance.indices).toEqual([0, 3]);
        });

        // Many scroll events cause one layout pass.
        it('coalesces scroll events into one update per frame', async () => {
            const { fixture, element } = await create(Basic);
            const strategy = fixture.componentInstance.strategy()._scrollStrategy;
            const onScrolled = vi.spyOn(strategy, 'onContentScrolled');

            for (let top = 10; top <= 50; top += 10) scrollTo(element, { top });
            await settle(fixture as ComponentFixture<unknown>);

            expect(onScrolled).toHaveBeenCalledTimes(1);
        });

        it('scrolls to an index', async () => {
            const { fixture, element } = await create(Basic);
            Object.defineProperty(element, 'scrollTo', { value: undefined, configurable: true });

            fixture.componentInstance.viewport().scrollToIndex(30);

            expect(element.scrollTop).toBe(1500);
        });

        // In a right-to-left layout, the rendered items are anchored at the right, 
        // so they move leftward, and the sign flips with the direction.
        it('mirrors the horizontal offset under RTL', async () => {
            TestBed.configureTestingModule({
                providers: [provideDocumentDirection('rtl')]
            });
            const { fixture, element } = await create(Basic, { clientWidth: 200 });
            fixture.componentInstance.orientation.set('horizontal');
            await settle(fixture as ComponentFixture<unknown>);

            await scrollAndSettle(fixture as ComponentFixture<unknown>, element, { left: -1000 });

            expect(wrapper(element).style.transform).toBe('translateX(-1000px)');
        });

        it('scrolls to a horizontal offset from the start under RTL', async () => {
            TestBed.configureTestingModule({
                providers: [provideDocumentDirection('rtl')]
            });
            const { fixture, element } = await create(Basic, { clientWidth: 200 });
            fixture.componentInstance.orientation.set('horizontal');
            await settle(fixture as ComponentFixture<unknown>);
            Object.defineProperty(element, 'scrollTo', { value: undefined, configurable: true });

            fixture.componentInstance.viewport().scrollToOffset(300);

            expect(element.scrollLeft).toBe(-300);
        });
    });

    describe('appendOnly', () => {
        it('keeps rendered rows and never offsets them', async () => {
            const { fixture, element } = await create(Basic);
            fixture.componentInstance.appendOnly.set(true);
            await settle(fixture as ComponentFixture<unknown>);

            await scrollAndSettle(fixture as ComponentFixture<unknown>, element, { top: 400 });

            expect(texts(element)[0]).toBe('item 0');
            expect(texts(element).slice(-1)[0]).toBe('item 11');
            expect(wrapper(element).style.transform).toBe('translateY(0px)');
        });
    });

    describe('resizing', () => {
        it('re-measures after a window resize when ResizeObserver is absent', async () => {
            const { fixture, element } = await create(Basic);
            setBox(element, { clientHeight: 400 });

            window.dispatchEvent(new Event('resize'));
            await wait(40);
            await settle(fixture as ComponentFixture<unknown>);

            expect(texts(element)).toHaveLength(8);
        });

        describe('with ResizeObserver', () => {
            let resizeObserver: ResizeObserverControl;
            beforeEach(() => {
                resizeObserver = installResizeObserverMock();
            });
            afterEach(uninstallResizeObserverMock);

            it('re-measures when its container resizes', async () => {
                const { fixture, element } = await create(Basic);
                setBox(element, { clientHeight: 400 });

                resizeObserver.resize(element);
                await wait(40);
                await settle(fixture as ComponentFixture<unknown>);

                expect(texts(element)).toHaveLength(8);
            });

            // The strategy only grows a range, so after a shrink, 
            // the rows stay sized for the larger viewport. 
            // The next growth works out the range for the current size again, 
            // so it is bounded by the tallest viewport seen, and is no leak.
            it('keeps the range through a shrink until the next expansion trims it', async () => {
                const { fixture, element } = await create(Basic, { clientHeight: 400 });
                expect(texts(element)).toHaveLength(8);

                setBox(element, { clientHeight: 100 });
                resizeObserver.resize(element);
                await wait(40);
                await settle(fixture as ComponentFixture<unknown>);
                expect(texts(element)).toHaveLength(8);

                await scrollAndSettle(fixture as ComponentFixture<unknown>, element, { top: 400 });
                expect(texts(element)).toEqual(['item 8', 'item 9']);
            });

            it('stops observing once destroyed', async () => {
                const { fixture, element } = await create(Basic);
                expect(resizeObserver.isObserved(element)).toBe(true);

                fixture.destroy();

                expect(resizeObserver.isObserved(element)).toBe(false);
            });
        });
    });

    describe('scroll containers', () => {
        it('lets an ancestor scroll for it', async () => {
            const { fixture } = await create(InScroller);
            const scroller = required(
                fixture.nativeElement.querySelector('.scroller') as HTMLElement | null,
                'scroller'
            );
            const viewport = required(
                fixture.nativeElement.querySelector(
                    'durusu-virtual-scroll-viewport'
                ) as HTMLElement | null,
                'viewport'
            );

            expect(scroller.classList.contains('dub-virtual-scrollable')).toBe(true);
            expect(viewport.classList.contains('dub-virtual-scrollable')).toBe(false);

            // This is what a browser reports for a viewport 300px down the scroller's content:
            // it moves up as the scroller scrolls. 
            // Scrolling 1300px puts 1000px of the viewport's own content above the fold.
            viewport.getBoundingClientRect = () => {
                const top = 300 - scroller.scrollTop;
                return { top, bottom: top + 5000, left: 0, right: 200 } as DOMRect;
            };
            await scrollAndSettle(fixture as ComponentFixture<unknown>, scroller, { top: 1300 });

            expect(texts(viewport)).toEqual(['item 20', 'item 21', 'item 22', 'item 23']);
        });

        // With a header above the list in the same scroller, item 0 is under it, 
        // not at the very top of the scroller.
        it('scrolls an ancestor to an index from where the viewport starts in it', async () => {
            const { fixture } = await create(InScroller);
            const scroller = required(
                fixture.nativeElement.querySelector('.scroller') as HTMLElement | null,
                'scroller'
            );
            const viewport = required(
                fixture.nativeElement.querySelector(
                    'durusu-virtual-scroll-viewport'
                ) as HTMLElement | null,
                'viewport'
            );
            scroller.getBoundingClientRect = () =>
                ({ top: 0, bottom: 200, left: 0, right: 200 }) as DOMRect;
            viewport.getBoundingClientRect = () => {
                const top = 300 - scroller.scrollTop;
                return { top, bottom: top + 5000, left: 0, right: 200 } as DOMRect;
            };
            Object.defineProperty(scroller, 'scrollTo', { value: undefined, configurable: true });

            fixture.componentInstance.viewport().scrollToIndex(20);

            expect(scroller.scrollTop).toBe(1300);
        });

        it('lets the window scroll for it', async () => {
            installLayoutStubs();
            setBox(document.documentElement, { clientHeight: 200 });
            const { fixture, element } = await create(InWindow, {});

            await scrollAndSettle(
                fixture as ComponentFixture<unknown>,
                document.documentElement,
                { top: 1000 },
                document
            );

            expect(texts(element)).toEqual(['item 20', 'item 21', 'item 22', 'item 23']);
            setBox(document.documentElement, { clientHeight: 0 });
            document.documentElement.scrollTop = 0;
        });
    });

    // Without these, Angular's own error would name a private token.
    describe('missing pieces', () => {
        it('says so when the viewport has no strategy', () => {
            @Component({
                imports: [VirtualScrollViewport],
                template: '<durusu-virtual-scroll-viewport />'
            })
            class NoStrategy {}

            expect(() => TestBed.createComponent(NoStrategy)).toThrowError(
                getMissingVirtualScrollStrategyError().message
            );
        });

        it('says so when a repeater is outside a viewport', () => {
            @Component({
                imports: [VirtualFor],
                template: '<div *durusuVirtualFor="let item of items">{{ item }}</div>'
            })
            class NoViewport {
                readonly items = ITEMS;
            }

            expect(() => TestBed.createComponent(NoViewport)).toThrowError(
                getVirtualForWithoutViewportError().message
            );
        });
    });

    describe('teardown', () => {
        it('accepts only one repeater', async () => {
            const { fixture } = await create(Basic);
            const second = {
                dataChanges: { listen: () => () => undefined },
                data: []
            } as unknown as VirtualScrollRepeater<unknown>;

            expect(() => fixture.componentInstance.viewport().attach(second)).toThrowError(
                /already attached/
            );
        });

        it('ignores a scroll that lands after destruction', async () => {
            const { fixture, element } = await create(Basic);
            const strategy = fixture.componentInstance.strategy()._scrollStrategy;
            const onScrolled = vi.spyOn(strategy, 'onContentScrolled');

            scrollTo(element, { top: 500 });
            fixture.destroy();
            await wait(40);

            expect(onScrolled).not.toHaveBeenCalled();
        });

        // The test adds a listener of its own, because the repeater removes its listener itself,
        // which would hide whether the viewport clears the rest.
        it('drops its range listeners', async () => {
            const { fixture } = await create(Basic);
            const viewport = fixture.componentInstance.viewport();
            viewport.renderedRangeChanges.listen(() => undefined);

            fixture.destroy();

            expect(viewport.renderedRangeChanges.hasListeners).toBe(false);
        });
    });
});

describe('Scrollable', () => {
    @Component({
        imports: [Scrollable],
        template: '<div durusuScrollable dir="rtl"></div>'
    })
    class Plain {
        readonly scrollable = viewChild.required(Scrollable);
    }

    it('reads right to left from a plain dir attribute', async () => {
        installLayoutStubs();
        const fixture = TestBed.createComponent(Plain);
        await settle(fixture as ComponentFixture<unknown>);
        const element = required(
            fixture.nativeElement.querySelector('div') as HTMLElement | null,
            'host'
        );
        setBox(element, { scrollWidth: 500, clientWidth: 200 });
        element.setAttribute('dir', 'rtl');
        Object.defineProperty(element, 'scrollTo', { value: undefined, configurable: true });

        fixture.componentInstance.scrollable().scrollTo({ start: 100 });

        expect(element.scrollLeft).toBe(-100);
        expect(fixture.componentInstance.scrollable().measureScrollOffset('start')).toBe(100);
    });

    // This is the one method a subclass overrides to scroll an element other than its host.
    it('reads its element through getElementRef()', async () => {
        installLayoutStubs();
        const fixture = TestBed.createComponent(Plain);
        await settle(fixture as ComponentFixture<unknown>);
        const scrollable = fixture.componentInstance.scrollable();
        const other = document.createElement('div');
        setBox(other, { scrollHeight: 500, clientHeight: 100 });
        other.scrollTop = 40;
        vi.spyOn(scrollable, 'getElementRef').mockReturnValue({ nativeElement: other });

        expect(scrollable.measureScrollOffset('top')).toBe(40);
        expect(scrollable.measureScrollOffset('bottom')).toBe(360);
    });
});

// These tests cover the modes the tests above do not reach: horizontal layout, right to left,
// append-only rendering, and inputs that change during a scroll.

const ITEM_SIZE = 50;

@Component({
    imports: [VirtualScrollViewport, FixedSizeVirtualScroll, VirtualFor],
    template: `
        <durusu-virtual-scroll-viewport
            [itemSize]="itemSize()"
            [minBufferPx]="minBuffer()"
            [maxBufferPx]="maxBuffer()"
            [orientation]="orientation()"
            [appendOnly]="appendOnly()"
        >
            <div
                class="row"
                *durusuVirtualFor="let item of items(); let i = index"
                [attr.data-index]="i"
            >
                {{ item }}
            </div>
        </durusu-virtual-scroll-viewport>
    `
})
class Harder {
    readonly items = signal<readonly string[]>([]);
    readonly itemSize = signal(ITEM_SIZE);
    readonly minBuffer = signal(50);
    readonly maxBuffer = signal(150);
    readonly orientation = signal<'horizontal' | 'vertical'>('vertical');
    readonly appendOnly = signal(false);
    readonly viewport = viewChild.required(VirtualScrollViewport);
}

/** Sets the layout direction on the document. */
async function setDirection(stage: Stage, direction: 'ltr' | 'rtl'): Promise<void> {
    document.documentElement.setAttribute('dir', direction);
    await settle(stage.fixture as ComponentFixture<unknown>);
    await wait(0);
    await settle(stage.fixture as ComponentFixture<unknown>);
}

/** Creates a random number generator from a seed (mulberry32), so a failing seed replays. */
function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let mixed = state;
        mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
        mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
        return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
}

interface Stage {
    fixture: ComponentFixture<Harder>;
    element: HTMLElement;
    host: Harder;
}

async function build(options: { size?: number; horizontal?: boolean } = {}): Promise<Stage> {
    installLayoutStubs();
    const size = options.size ?? 200;
    setScrollerDefaults(options.horizontal ? { clientWidth: size } : { clientHeight: size });
    const fixture = TestBed.createComponent(Harder);
    if (options.horizontal) fixture.componentInstance.orientation.set('horizontal');
    await settle(fixture as ComponentFixture<unknown>);
    const element = required(
        fixture.nativeElement.querySelector('durusu-virtual-scroll-viewport') as HTMLElement | null,
        'viewport'
    );
    Object.defineProperty(element, 'scrollTo', { value: undefined, configurable: true });
    setBox(element, options.horizontal ? { clientWidth: size } : { clientHeight: size });
    return { fixture, element, host: fixture.componentInstance };
}

function rows(stage: Stage): number[] {
    return Array.from(stage.element.querySelectorAll<HTMLElement>('.row')).map(row =>
        Number(row.dataset['index'])
    );
}

function wrapperTransform(stage: Stage): string {
    return required(
        stage.element.querySelector<HTMLElement>('.dub-virtual-scroll-content-wrapper'),
        'wrapper'
    ).style.transform;
}

function spacerOf(stage: Stage): HTMLElement {
    return required(
        stage.element.querySelector<HTMLElement>('.dub-virtual-scroll-spacer'),
        'spacer'
    );
}

async function scrollBy(stage: Stage, position: number, horizontal = false): Promise<void> {
    if (horizontal) stage.element.scrollLeft = position;
    else stage.element.scrollTop = position;
    stage.element.dispatchEvent(new Event('scroll'));
    await settle(stage.fixture as ComponentFixture<unknown>);
}

function fill(count: number, tag = 'v1'): string[] {
    return Array.from({ length: count }, (_entry, index) => `${tag}:${index}`);
}

describe('virtual scrolling under pressure', () => {
    let resizeObserver: ResizeObserverControl;
    let errors: unknown[];

    beforeEach(() => {
        resizeObserver = installResizeObserverMock();
        errors = [];
        vi.spyOn(console, 'error').mockImplementation(
            (...args: unknown[]) => void errors.push(args)
        );
    });

    afterEach(() => {
        uninstallResizeObserverMock();
        vi.restoreAllMocks();
    });

    describe('horizontal layout', () => {
        it('sizes the spacer along the horizontal axis', async () => {
            const stage = await build({ horizontal: true });
            stage.host.items.set(fill(100));
            await settle(stage.fixture as ComponentFixture<unknown>);

            expect(spacerOf(stage).style.width).toBe(`${100 * ITEM_SIZE}px`);
            expect(spacerOf(stage).style.height).toBe('');
            stage.fixture.destroy();
        });

        it('offsets the content along X, not Y', async () => {
            const stage = await build({ horizontal: true });
            stage.host.items.set(fill(100));
            await settle(stage.fixture as ComponentFixture<unknown>);

            await scrollBy(stage, 20 * ITEM_SIZE, true);

            expect(wrapperTransform(stage)).toMatch(/translateX\(/);
            expect(wrapperTransform(stage)).not.toMatch(/translateY\(/);
            stage.fixture.destroy();
        });

        it('renders the window the horizontal scroll position asks for', async () => {
            const stage = await build({ horizontal: true });
            stage.host.items.set(fill(200));
            await settle(stage.fixture as ComponentFixture<unknown>);

            await scrollBy(stage, 40 * ITEM_SIZE, true);

            const rendered = rows(stage);
            expect(rendered[0]).toBeLessThanOrEqual(40);
            expect(rendered.slice(-1)[0]).toBeGreaterThanOrEqual(43);
            stage.fixture.destroy();
        });

        // The offset must reverse, or the content runs off the wrong edge.
        it('reverses the offset in a right-to-left layout', async () => {
            const stage = await build({ horizontal: true });
            stage.host.items.set(fill(100));
            await settle(stage.fixture as ComponentFixture<unknown>);

            // In a right-to-left layout, `scrollLeft` runs from minus the scroll range to 0.
            await setDirection(stage, 'rtl');
            await scrollBy(stage, -20 * ITEM_SIZE, true);
            const rtl = wrapperTransform(stage);

            await setDirection(stage, 'ltr');
            await scrollBy(stage, 20 * ITEM_SIZE + 1, true);
            await scrollBy(stage, 20 * ITEM_SIZE, true);
            const ltr = wrapperTransform(stage);

            const amount = (value: string) => Number(/-?\d+(\.\d+)?/.exec(value)?.[0] ?? 0);
            expect(amount(rtl)).toBe(-amount(ltr));
            expect(amount(ltr)).toBeGreaterThan(0);
            document.documentElement.removeAttribute('dir');
            stage.fixture.destroy();
        });
    });

    // The transform is only written when it changes, so a change of direction with no scroll after
    // it would otherwise leave the content mirrored.
    it('re-mirrors the content on the next scroll after the direction flips', async () => {
        const stage = await build({ horizontal: true });
        stage.host.items.set(fill(200));
        await settle(stage.fixture as ComponentFixture<unknown>);
        await scrollBy(stage, 20 * ITEM_SIZE, true);
        const before = wrapperTransform(stage);
        expect(before).toMatch(/translateX\(\d/);

        // The browser keeps the same distance from the start, 
        // which reads as negative in a right to left layout.
        await setDirection(stage, 'rtl');
        await scrollBy(stage, -20 * ITEM_SIZE, true);

        expect(wrapperTransform(stage)).toBe(before.replace('translateX(', 'translateX(-'));
        document.documentElement.removeAttribute('dir');
        stage.fixture.destroy();
    });

    it('re-aims the offset when the orientation flips with no scrolling', async () => {
        const stage = await build();
        stage.host.items.set(fill(200));
        await settle(stage.fixture as ComponentFixture<unknown>);
        await scrollBy(stage, 20 * ITEM_SIZE);
        expect(wrapperTransform(stage)).toMatch(/translateY\(/);

        stage.host.orientation.set('horizontal');
        await settle(stage.fixture as ComponentFixture<unknown>);

        expect(wrapperTransform(stage)).toMatch(/translateX\(/);
        stage.fixture.destroy();
    });

    // Only the horizontal axis flips: 
    // a vertical list still runs downward on a right-to-left page.
    it('leaves a vertical viewport alone in a right-to-left layout', async () => {
        const stage = await build();
        stage.host.items.set(fill(200));
        await settle(stage.fixture as ComponentFixture<unknown>);

        await setDirection(stage, 'rtl');
        await scrollBy(stage, 20 * ITEM_SIZE);

        const transform = wrapperTransform(stage);
        expect(transform).toMatch(/translateY\(/);
        expect(transform).not.toMatch(/translateY\(-/);
        document.documentElement.removeAttribute('dir');
        stage.fixture.destroy();
    });

    describe('append-only rendering', () => {
        it('never drops a row it has already rendered', async () => {
            const stage = await build();
            stage.host.appendOnly.set(true);
            stage.host.items.set(fill(400));
            await settle(stage.fixture as ComponentFixture<unknown>);

            let widest = rows(stage).length;
            for (const offset of [20, 60, 120, 60, 10, 200, 5]) {
                await scrollBy(stage, offset * ITEM_SIZE);
                const rendered = rows(stage);
                expect(rendered[0], `offset ${offset}`).toBe(0);
                expect(rendered.length, `offset ${offset}`).toBeGreaterThanOrEqual(widest);
                widest = rendered.length;
            }
            stage.fixture.destroy();
        });

        it('holds the content at the start rather than offsetting it', async () => {
            const stage = await build();
            stage.host.appendOnly.set(true);
            stage.host.items.set(fill(400));
            await settle(stage.fixture as ComponentFixture<unknown>);

            await scrollBy(stage, 100 * ITEM_SIZE);

            expect(wrapperTransform(stage)).toMatch(/translateY\(0(px)?\)/);
            stage.fixture.destroy();
        });

        it('still sizes the spacer for the whole list', async () => {
            const stage = await build();
            stage.host.appendOnly.set(true);
            stage.host.items.set(fill(400));
            await settle(stage.fixture as ComponentFixture<unknown>);
            await scrollBy(stage, 50 * ITEM_SIZE);

            expect(spacerOf(stage).style.height).toBe(`${400 * ITEM_SIZE}px`);
            stage.fixture.destroy();
        });
    });

    describe('inputs changing under a live scroll', () => {
        it('re-renders around the same offset when the item size changes', async () => {
            const stage = await build();
            stage.host.items.set(fill(400));
            await settle(stage.fixture as ComponentFixture<unknown>);
            await scrollBy(stage, 100 * ITEM_SIZE);

            stage.host.itemSize.set(25);
            await settle(stage.fixture as ComponentFixture<unknown>);

            // The offset in pixels is the same, so the first row is the one now there: 
            // 5000px at 25px a row.
            const rendered = rows(stage);
            expect(rendered[0]).toBeLessThanOrEqual(200);
            expect(rendered.slice(-1)[0]).toBeGreaterThanOrEqual(200);
            expect(spacerOf(stage).style.height).toBe(`${400 * 25}px`);
            expect(errors).toEqual([]);
            stage.fixture.destroy();
        });

        it('survives the orientation flipping mid-scroll', async () => {
            const stage = await build();
            stage.host.items.set(fill(300));
            await settle(stage.fixture as ComponentFixture<unknown>);
            await scrollBy(stage, 50 * ITEM_SIZE);

            stage.host.orientation.set('horizontal');
            setBox(stage.element, { clientWidth: 200 });
            await settle(stage.fixture as ComponentFixture<unknown>);
            await scrollBy(stage, 30 * ITEM_SIZE, true);

            expect(spacerOf(stage).style.width).toBe(`${300 * ITEM_SIZE}px`);
            expect(spacerOf(stage).style.height).toBe('');
            expect(wrapperTransform(stage)).toMatch(/translateX\(/);
            expect(errors).toEqual([]);
            stage.fixture.destroy();
        });

        it('takes a buffer change without losing the visible window', async () => {
            const stage = await build();
            stage.host.items.set(fill(400));
            await settle(stage.fixture as ComponentFixture<unknown>);
            await scrollBy(stage, 100 * ITEM_SIZE);

            stage.host.minBuffer.set(200);
            stage.host.maxBuffer.set(400);
            await settle(stage.fixture as ComponentFixture<unknown>);

            const rendered = rows(stage);
            expect(rendered[0]).toBeLessThanOrEqual(100);
            expect(rendered.slice(-1)[0]).toBeGreaterThanOrEqual(103);
            stage.fixture.destroy();
        });
    });

    describe('hostile scroll targets', () => {
        const targets: [string, number][] = [
            ['before the start', -50],
            ['far past the end', 10_000],
            ['not a number', Number.NaN]
        ];

        for (const [name, index] of targets) {
            it(`clamps a jump ${name}`, async () => {
                const stage = await build();
                stage.host.items.set(fill(200));
                await settle(stage.fixture as ComponentFixture<unknown>);

                expect(() => stage.host.viewport().scrollToIndex(index)).not.toThrow();
                await settle(stage.fixture as ComponentFixture<unknown>);

                const rendered = rows(stage);
                for (const row of rendered) {
                    expect(row, `${name}: row out of range`).toBeGreaterThanOrEqual(0);
                    expect(row, `${name}: row out of range`).toBeLessThan(200);
                }
                expect(errors).toEqual([]);
                stage.fixture.destroy();
            });
        }

        const buffers: [string, number, number][] = [
            ['negative', -200, -50],
            ['not a number', Number.NaN, Number.NaN],
            ['infinite', Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY]
        ];

        for (const [name, min, max] of buffers) {
            it(`still renders the visible window with ${name} buffers`, async () => {
                const stage = await build();
                stage.host.minBuffer.set(min);
                stage.host.maxBuffer.set(max);
                stage.host.items.set(fill(400));
                await settle(stage.fixture as ComponentFixture<unknown>);
                await scrollBy(stage, 100 * ITEM_SIZE);

                const rendered = rows(stage);
                // The rows on screen are there, every index is real, 
                // and the rendered set has not run away.
                expect(rendered[0], `${name}: window start`).toBeLessThanOrEqual(100);
                expect(rendered.slice(-1)[0], `${name}: window end`).toBeGreaterThanOrEqual(103);
                for (const row of rendered) {
                    expect(row, `${name}: row out of range`).toBeGreaterThanOrEqual(0);
                    expect(row, `${name}: row out of range`).toBeLessThan(400);
                }
                expect(rendered.length, `${name}: rendered set ran away`).toBeLessThan(400);
                expect(errors, `${name}: console errors`).toEqual([]);
                stage.fixture.destroy();
            });
        }

        // A maximum below the minimum is a contradiction, and saying so is better than quietly
        // rendering something the consumer did not ask for.
        it('complains when the maximum buffer is below the minimum', async () => {
            const stage = await build();
            stage.host.items.set(fill(400));
            await settle(stage.fixture as ComponentFixture<unknown>);

            stage.host.minBuffer.set(400);
            stage.host.maxBuffer.set(10);

            let complaint: unknown;
            try {
                await settle(stage.fixture as ComponentFixture<unknown>);
            } catch (error) {
                complaint = error;
            }

            expect(String(complaint)).toMatch(/maxBufferPx/);
            stage.fixture.destroy();
        });

        it('renders nothing for an empty list, at any offset', async () => {
            const stage = await build();
            stage.host.items.set(fill(100));
            await settle(stage.fixture as ComponentFixture<unknown>);
            await scrollBy(stage, 50 * ITEM_SIZE);

            stage.host.items.set([]);
            await settle(stage.fixture as ComponentFixture<unknown>);

            expect(rows(stage)).toEqual([]);
            expect(spacerOf(stage).style.height).toBe('0px');
            expect(errors).toEqual([]);
            stage.fixture.destroy();
        });

        it('handles a list of one', async () => {
            const stage = await build();
            stage.host.items.set(fill(1));
            await settle(stage.fixture as ComponentFixture<unknown>);

            expect(rows(stage)).toEqual([0]);
            expect(errors).toEqual([]);
            stage.fixture.destroy();
        });
    });

    describe('teardown while work is pending', () => {
        it('survives being destroyed between a scroll and its render', async () => {
            const stage = await build();
            stage.host.items.set(fill(300));
            await settle(stage.fixture as ComponentFixture<unknown>);

            stage.element.scrollTop = 80 * ITEM_SIZE;
            stage.element.dispatchEvent(new Event('scroll'));
            // It is destroyed before the frame's update runs.
            stage.fixture.destroy();
            await wait(40);

            expect(errors).toEqual([]);
        });

        it('survives being destroyed between a resize and its render', async () => {
            const stage = await build();
            stage.host.items.set(fill(300));
            await settle(stage.fixture as ComponentFixture<unknown>);

            setBox(stage.element, { clientHeight: 600 });
            resizeObserver.resize(stage.element);
            stage.fixture.destroy();
            await wait(40);

            expect(errors).toEqual([]);
        });

        it('survives a data change arriving as it is destroyed', async () => {
            const stage = await build();
            stage.host.items.set(fill(300));
            await settle(stage.fixture as ComponentFixture<unknown>);

            stage.host.items.set(fill(10, 'v2'));
            stage.fixture.destroy();
            await wait(40);

            expect(errors).toEqual([]);
        });
    });

    // Random operations, in the modes the other tests do not reach.
    describe('randomized horizontal and append-only churn', () => {
        for (const seed of [3, 17, 271, 1729]) {
            it(`holds up in horizontal mode for seed ${seed}`, async () => {
                const next = seeded(seed);
                const pick = (count: number) => Math.floor(next() * count);
                const stage = await build({ horizontal: true });
                let data = fill(pick(300) + 1);
                stage.host.items.set(data);
                await settle(stage.fixture as ComponentFixture<unknown>);

                for (let step = 0; step < 25; step++) {
                    const where = `seed ${seed} step ${step}`;
                    const operation = pick(4);
                    if (operation === 0) {
                        const max = Math.max(0, data.length * ITEM_SIZE - 200);
                        const rightToLeft = document.documentElement.getAttribute('dir') === 'rtl';
                        const offset = pick(max + 1);
                        await scrollBy(stage, rightToLeft ? -offset : offset, true);
                    } else if (operation === 1) {
                        stage.host.viewport().scrollToIndex(pick(data.length));
                        stage.element.dispatchEvent(new Event('scroll'));
                        await settle(stage.fixture as ComponentFixture<unknown>);
                    } else if (operation === 2) {
                        data = fill(pick(300) + 1, `v${step}`);
                        stage.host.items.set(data);
                        await settle(stage.fixture as ComponentFixture<unknown>);
                    } else {
                        await setDirection(stage, next() < 0.5 ? 'rtl' : 'ltr');
                    }

                    const rendered = rows(stage);
                    for (const row of rendered) {
                        expect(row, `${where}: row out of range`).toBeGreaterThanOrEqual(0);
                        expect(row, `${where}: row out of range`).toBeLessThan(data.length);
                    }
                    rendered.forEach((row, slot) => {
                        if (slot > 0) {
                            expect(row, `${where}: rows not contiguous`).toBe(
                                (rendered[slot - 1] ?? -2) + 1
                            );
                        }
                    });
                    expect(spacerOf(stage).style.width, `${where}: spacer`).toBe(
                        `${data.length * ITEM_SIZE}px`
                    );
                    expect(errors, `${where}: console errors`).toEqual([]);
                }

                document.documentElement.removeAttribute('dir');
                stage.fixture.destroy();
            });
        }

        for (const seed of [5, 23]) {
            it(`only ever grows the rendered set in append-only mode for seed ${seed}`, async () => {
                const next = seeded(seed);
                const pick = (count: number) => Math.floor(next() * count);
                const stage = await build();
                stage.host.appendOnly.set(true);
                const data = fill(500);
                stage.host.items.set(data);
                await settle(stage.fixture as ComponentFixture<unknown>);

                let rendered = rows(stage).length;
                for (let step = 0; step < 20; step++) {
                    await scrollBy(stage, pick(400) * ITEM_SIZE);
                    const now = rows(stage);
                    expect(now[0], `seed ${seed} step ${step}`).toBe(0);
                    expect(now.length, `seed ${seed} step ${step}`).toBeGreaterThanOrEqual(
                        rendered
                    );
                    rendered = now.length;
                }
                expect(errors).toEqual([]);
                stage.fixture.destroy();
            });
        }
    });
});
