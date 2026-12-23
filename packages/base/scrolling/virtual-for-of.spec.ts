import { Component, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FixedSizeVirtualScroll } from './fixed-size-virtual-scroll';
import { VirtualFor } from './virtual-for-of';
import { VirtualScrollViewport } from './virtual-scroll-viewport';
import { required } from '@durusu/base/testing';
import { installLayoutStubs, scrollTo, setScrollerDefaults, settle } from './testing/harness';

const ITEMS = Array.from({ length: 100 }, (_entry, index) => `item ${index}`);

// With no buffers, the rendered range is exactly the four visible 50px rows.
@Component({
    imports: [VirtualScrollViewport, FixedSizeVirtualScroll, VirtualFor],
    template: `
        <durusu-virtual-scroll-viewport itemSize="50" minBufferPx="0" maxBufferPx="0">
            <div
                class="row"
                *durusuVirtualFor="
                    let item of items();
                    track track();
                    templateCacheSize: cacheSize();
                    let position = index;
                    let total = count;
                    let isFirst = first;
                    let isLast = last;
                    let isEven = even;
                    let isOdd = odd
                "
                [attr.data-context]="
                    position +
                    '/' +
                    total +
                    '/' +
                    isFirst +
                    '/' +
                    isLast +
                    '/' +
                    isEven +
                    '/' +
                    isOdd
                "
            >
                {{ item }}
            </div>
        </durusu-virtual-scroll-viewport>
    `
})
class Rows {
    readonly items = signal<readonly string[] | null>(ITEMS);
    readonly track = signal<((index: number, item: string) => unknown) | undefined>(undefined);
    readonly cacheSize = signal(20);
    readonly repeater = viewChild.required(VirtualFor);
}

// Text around the element gives root nodes that have no box.
@Component({
    imports: [VirtualScrollViewport, FixedSizeVirtualScroll, VirtualFor],
    template: `
        <durusu-virtual-scroll-viewport itemSize="50" minBufferPx="0" maxBufferPx="0">
            <ng-container *durusuVirtualFor="let item of items">
                text <span class="row">{{ item }}</span> text
            </ng-container>
        </durusu-virtual-scroll-viewport>
    `
})
class TextWrappedRows {
    readonly items = ITEMS;
    readonly repeater = viewChild.required(VirtualFor);
}

// The repeater is inside a block, so that it can be destroyed while the viewport stays.
@Component({
    imports: [VirtualScrollViewport, FixedSizeVirtualScroll, VirtualFor],
    template: `
        <durusu-virtual-scroll-viewport itemSize="50" minBufferPx="0" maxBufferPx="0">
            @if (show()) {
                <div class="row" *durusuVirtualFor="let item of items">{{ item }}</div>
            }
        </durusu-virtual-scroll-viewport>
    `
})
class Toggled {
    readonly items = ITEMS;
    readonly show = signal(true);
    readonly viewport = viewChild.required(VirtualScrollViewport);
}

const byItem = (_index: number, item: string) => item;

async function create<T>(
    type: new () => T
): Promise<{ fixture: ComponentFixture<T>; element: HTMLElement }> {
    installLayoutStubs();
    setScrollerDefaults({ clientHeight: 200 });
    const fixture = TestBed.createComponent(type);
    await settle(fixture as ComponentFixture<unknown>);
    const element = required(
        fixture.nativeElement.querySelector('durusu-virtual-scroll-viewport') as HTMLElement | null,
        'the viewport'
    );
    return { fixture, element };
}

function rows(element: HTMLElement): HTMLElement[] {
    return Array.from(element.querySelectorAll<HTMLElement>('.row'));
}

/** Expects the same elements, not equal ones, since `toEqual` would find two similar rows equal. */
function expectSameElements(
    actual: readonly Element[],
    expected: readonly (Element | undefined)[]
): void {
    expect(actual.length).toBe(expected.length);
    actual.forEach((element, index) => expect(element).toBe(expected[index]));
}

function texts(element: HTMLElement): string[] {
    return rows(element).map(row => row.textContent?.trim() ?? '');
}

/** Counts the views moved in the repeater's container. */
function countMoves(repeater: VirtualFor<unknown>): () => number {
    const container = (
        repeater as unknown as { _viewContainerRef: { move: (...args: unknown[]) => unknown } }
    )._viewContainerRef;
    let moves = 0;
    const move = container.move.bind(container);
    container.move = (...args: unknown[]) => {
        moves++;
        return move(...args);
    };
    return () => moves;
}

async function scrollBy(
    fixture: ComponentFixture<unknown>,
    element: HTMLElement,
    top: number
): Promise<void> {
    scrollTo(element, { top });
    await settle(fixture);
}

describe('VirtualFor', () => {
    describe('rendering', () => {
        it('renders only the visible window', async () => {
            const { element } = await create(Rows);

            expect(texts(element)).toEqual(['item 0', 'item 1', 'item 2', 'item 3']);
        });

        it('fills the context against the full data set', async () => {
            const { fixture, element } = await create(Rows);
            await scrollBy(fixture as ComponentFixture<unknown>, element, 4800);

            const contexts = rows(element).map(row => row.dataset['context']);

            expect(contexts).toEqual([
                '96/100/false/false/true/false',
                '97/100/false/false/false/true',
                '98/100/false/false/true/false',
                '99/100/false/true/false/true'
            ]);
        });

        it('marks the first row', async () => {
            const { element } = await create(Rows);

            expect(rows(element)[0]?.dataset['context']).toBe('0/100/true/false/true/false');
        });

        it('renders nothing for null data', async () => {
            const { fixture, element } = await create(Rows);

            fixture.componentInstance.items.set(null);
            await settle(fixture as ComponentFixture<unknown>);

            expect(rows(element)).toEqual([]);
        });

        it('follows replaced data', async () => {
            const { fixture, element } = await create(Rows);

            fixture.componentInstance.items.set(['a', 'b']);
            await settle(fixture as ComponentFixture<unknown>);

            expect(texts(element)).toEqual(['a', 'b']);
        });
    });

    // By default, the view at a place shows whichever item lands there.
    describe('without a track', () => {
        it('moves no views while scrolling', async () => {
            const { fixture, element } = await create(Rows);
            const moves = countMoves(fixture.componentInstance.repeater());

            await scrollBy(fixture as ComponentFixture<unknown>, element, 50);
            await scrollBy(fixture as ComponentFixture<unknown>, element, 150);

            expect(moves()).toBe(0);
            expect(texts(element)).toEqual(['item 3', 'item 4', 'item 5', 'item 6']);
        });

        it('keeps each element at its slot', async () => {
            const { fixture, element } = await create(Rows);
            const before = rows(element);

            await scrollBy(fixture as ComponentFixture<unknown>, element, 50);

            expectSameElements(rows(element), before);
            expect(before[0]?.textContent?.trim()).toBe('item 1');
        });
    });

    describe('with a track', () => {
        async function keyed() {
            const rig = await create(Rows);
            rig.fixture.componentInstance.track.set(byItem);
            await settle(rig.fixture as ComponentFixture<unknown>);
            return rig;
        }

        it("keeps a row's DOM with its item across a scroll", async () => {
            const { fixture, element } = await keyed();
            const item1 = rows(element)[1];

            await scrollBy(fixture as ComponentFixture<unknown>, element, 50);

            expect(rows(element)[0]).toBe(item1);
            expect(item1?.textContent?.trim()).toBe('item 1');
        });

        it('moves views with their items when the data reorders', async () => {
            const { fixture, element } = await keyed();
            const before = rows(element);

            fixture.componentInstance.items.set(['item 3', 'item 2', 'item 1', 'item 0']);
            await settle(fixture as ComponentFixture<unknown>);

            expectSameElements(rows(element), [...before].reverse());
        });

        // A jump past the whole range keeps no keys, so every view is reused where it is rather
        // than inserted or moved.
        it('repurposes views in place when no key survives', async () => {
            const { fixture, element } = await keyed();
            const before = rows(element);
            const moves = countMoves(fixture.componentInstance.repeater());

            await scrollBy(fixture as ComponentFixture<unknown>, element, 1000);

            expect(moves()).toBe(0);
            expectSameElements(rows(element), before);
            expect(texts(element)).toEqual(['item 20', 'item 21', 'item 22', 'item 23']);
        });

        it('warns about duplicate keys in development', async () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            const { fixture } = await create(Rows);

            fixture.componentInstance.track.set(() => 'same');
            await settle(fixture as ComponentFixture<unknown>);

            expect(warn).toHaveBeenCalledWith(expect.stringContaining('Duplicate track keys'));
            warn.mockRestore();
        });
    });

    describe('view cache', () => {
        it('revives cached views when the window grows back', async () => {
            const { fixture, element } = await create(Rows);
            const before = rows(element);

            fixture.componentInstance.items.set(['only']);
            await settle(fixture as ComponentFixture<unknown>);
            fixture.componentInstance.items.set(ITEMS);
            await settle(fixture as ComponentFixture<unknown>);

            const now = rows(element);
            expect(now).toHaveLength(before.length);
            expect(now.every(row => before.includes(row))).toBe(true);
        });

        it('builds fresh views when caching is off', async () => {
            const { fixture, element } = await create(Rows);
            fixture.componentInstance.cacheSize.set(0);
            await settle(fixture as ComponentFixture<unknown>);
            const before = rows(element);

            fixture.componentInstance.items.set(['only']);
            await settle(fixture as ComponentFixture<unknown>);
            fixture.componentInstance.items.set(ITEMS);
            await settle(fixture as ComponentFixture<unknown>);

            const revived = rows(element).filter(row => before.includes(row));
            expect(revived).toEqual([before[0]]);
        });
    });

    describe('measureRangeSize', () => {
        function layOut(element: HTMLElement): void {
            rows(element).forEach((row, index) => {
                row.getBoundingClientRect = () =>
                    ({ top: index * 50, bottom: index * 50 + 50, left: 0, right: 100 }) as DOMRect;
            });
        }

        it('spans the first to the last rendered element', async () => {
            const { fixture, element } = await create(Rows);
            layOut(element);

            expect(
                fixture.componentInstance
                    .repeater()
                    .measureRangeSize({ start: 0, end: 3 }, 'vertical')
            ).toBe(150);
        });

        // Text nodes have no box, and measuring one would turn the size into a position on the
        // page.
        it('measures elements, not the text around them', async () => {
            const { fixture, element } = await create(TextWrappedRows);
            layOut(element);

            expect(
                fixture.componentInstance
                    .repeater()
                    .measureRangeSize({ start: 1, end: 3 }, 'vertical')
            ).toBe(100);
        });

        it('is zero for an empty range', async () => {
            const { fixture } = await create(Rows);

            expect(
                fixture.componentInstance
                    .repeater()
                    .measureRangeSize({ start: 2, end: 2 }, 'vertical')
            ).toBe(0);
        });

        it('refuses a range that is not rendered', async () => {
            const { fixture } = await create(Rows);

            expect(() =>
                fixture.componentInstance
                    .repeater()
                    .measureRangeSize({ start: 0, end: 10 }, 'vertical')
            ).toThrowError(/not rendered/);
        });
    });

    it('releases the viewport when destroyed, so another repeater can attach', async () => {
        const { fixture, element } = await create(Toggled);
        const viewport = fixture.componentInstance.viewport();
        expect(viewport.getDataLength()).toBe(100);

        fixture.componentInstance.show.set(false);
        await settle(fixture as ComponentFixture<unknown>);

        expect(rows(element)).toEqual([]);
        expect(viewport.getDataLength()).toBe(0);
        const spacer = element.querySelector<HTMLElement>('.dub-virtual-scroll-spacer');
        expect(spacer?.style.height).toBe('0px');

        fixture.componentInstance.show.set(true);
        await settle(fixture as ComponentFixture<unknown>);
        expect(texts(element)).toEqual(['item 0', 'item 1', 'item 2', 'item 3']);
    });
});
