import { Directive, effect, inject, input } from '@angular/core';
import { clamp, Listeners, finiteNumberOr } from '@durusu/base/utils';
import { provideVirtualScrollStrategy, VirtualScrollStrategy } from './virtual-scroll-strategy';
import { VirtualScrollViewport } from './virtual-scroll-viewport';

/** The smallest item size, in pixels, as every range calculation divides by it. */
const MIN_ITEM_SIZE = 1;

/** The defaults, shared so that the directive and the strategy cannot disagree. */
const DEFAULT_ITEM_SIZE = 20;
const DEFAULT_MIN_BUFFER_PX = 100;
const DEFAULT_MAX_BUFFER_PX = 200;

/** Converts an item size to one at least `MIN_ITEM_SIZE`, treating one that is not finite as it. */
function coerceItemSize(itemSize: number): number {
    return Number.isFinite(itemSize) ? Math.max(MIN_ITEM_SIZE, itemSize) : MIN_ITEM_SIZE;
}

/** Converts a buffer to one of 0 or more, treating one that is not finite as 0. */
function coerceBuffer(buffer: number): number {
    return Number.isFinite(buffer) ? Math.max(0, buffer) : 0;
}

/** Creates the error thrown in development when the maximum buffer is below the minimum. */
export function getVirtualScrollBufferError(minBufferPx: number, maxBufferPx: number): Error {
    return Error(
        `[durusu-virtual-scroll-viewport] maxBufferPx (${maxBufferPx}) must be greater than or ` +
            `equal to minBufferPx (${minBufferPx}). Raise maxBufferPx, or lower minBufferPx.`
    );
}

/** A virtual scroll strategy for lists whose items all have the same size. */
export class FixedSizeVirtualScrollStrategy implements VirtualScrollStrategy {
    /** Emits when the index of the first visible item changes. */
    readonly scrolledIndexChange = new Listeners<number>();

    private _viewport: VirtualScrollViewport | null = null;
    private _lastScrolledIndex = -1;
    private _itemSize: number;
    private _minBufferPx: number;
    private _maxBufferPx: number;

    /** The size of each item, in pixels. */
    constructor(
        itemSize: number = DEFAULT_ITEM_SIZE,
        minBufferPx: number = DEFAULT_MIN_BUFFER_PX,
        maxBufferPx: number = DEFAULT_MAX_BUFFER_PX
    ) {
        this._itemSize = coerceItemSize(itemSize);
        this._minBufferPx = coerceBuffer(minBufferPx);
        this._maxBufferPx = Math.max(coerceBuffer(maxBufferPx), this._minBufferPx);
    }

    /**
     * Implemented as part of `VirtualScrollStrategy`.
     * @docs-private
     */
    attach(viewport: VirtualScrollViewport): void {
        this._viewport = viewport;
        this._updateTotalContentSize();
        this._updateRenderedRange();
    }

    /**
     * Implemented as part of `VirtualScrollStrategy`.
     * @docs-private
     */
    detach(): void {
        this._viewport = null;
        this._lastScrolledIndex = -1;
        // The listeners are kept, since the viewport passes them to an output that lasts
        // as long as the viewport, not as long as one attachment.
    }

    /** Changes the item size and the buffers, and renders again. */
    updateItemAndBufferSize(itemSize: number, minBufferPx: number, maxBufferPx: number): void {
        if (maxBufferPx < minBufferPx && typeof ngDevMode !== 'undefined' && ngDevMode) {
            throw getVirtualScrollBufferError(minBufferPx, maxBufferPx);
        }
        // The values are clamped once, so that no range calculation needs a guard.
        this._itemSize = coerceItemSize(itemSize);
        this._minBufferPx = coerceBuffer(minBufferPx);
        this._maxBufferPx = Math.max(coerceBuffer(maxBufferPx), this._minBufferPx);
        this._updateTotalContentSize();
        this._updateRenderedRange();
    }

    /**
     * Implemented as part of `VirtualScrollStrategy`.
     * @docs-private
     */
    onContentScrolled(): void {
        this._updateRenderedRange();
    }

    /**
     * Implemented as part of `VirtualScrollStrategy`.
     * @docs-private
     */
    onDataLengthChanged(): void {
        this._updateTotalContentSize();
        this._updateRenderedRange();
    }

    /**
     * Implemented as part of `VirtualScrollStrategy`.
     * @docs-private
     */
    onContentRendered(): void {
        // Every item has the same size, so what was rendered changes nothing.
    }

    /**
     * Implemented as part of `VirtualScrollStrategy`.
     * @docs-private
     */
    onRenderedOffsetChanged(): void {
        // The offset follows from the item size, so there is nothing to measure.
    }

    /**
     * Implemented as part of `VirtualScrollStrategy`.
     * @docs-private
     */
    scrollToIndex(index: number, behavior: ScrollBehavior): void {
        this._viewport?.scrollToOffset(index * this._itemSize, behavior);
    }

    /** Sets the size of the content to the size of every item. */
    private _updateTotalContentSize(): void {
        if (!this._viewport) return;
        this._viewport.setTotalContentSize(this._viewport.getDataLength() * this._itemSize);
    }

    /** Sets the rendered range for the scroll position. */
    private _updateRenderedRange(): void {
        const viewport = this._viewport;
        if (!viewport) return;

        const renderedRange = viewport.getRenderedRange();
        const newRange = { start: renderedRange.start, end: renderedRange.end };
        const viewportSize = viewport.getViewportSize();
        const dataLength = viewport.getDataLength();
        let scrollOffset = viewport.measureScrollOffset();
        let firstVisibleIndex = scrollOffset / this._itemSize;

        // The data shrank below the rendered range, or the scroll position read is past the
        // content's end, as it is until the new size renders,
        // so the first visible index is worked out again against the new length.
        const lastOffset = Math.max(0, dataLength * this._itemSize - viewportSize);
        if (newRange.end > dataLength || scrollOffset > lastOffset) {
            const maxVisibleItems = Math.ceil(viewportSize / this._itemSize);
            const newVisibleIndex = Math.max(
                0,
                Math.min(firstVisibleIndex, dataLength - maxVisibleItems)
            );
            if (firstVisibleIndex !== newVisibleIndex) {
                firstVisibleIndex = newVisibleIndex;
                scrollOffset = newVisibleIndex * this._itemSize;
                newRange.start = Math.floor(firstVisibleIndex);
            }
            newRange.end = clamp(newRange.start + maxVisibleItems, 0, dataLength);
        }

        const startBuffer = scrollOffset - newRange.start * this._itemSize;
        if (startBuffer < this._minBufferPx && newRange.start !== 0) {
            const expandStart = Math.ceil((this._maxBufferPx - startBuffer) / this._itemSize);
            newRange.start = Math.max(0, newRange.start - expandStart);
            newRange.end = Math.min(
                dataLength,
                Math.ceil(firstVisibleIndex + (viewportSize + this._minBufferPx) / this._itemSize)
            );
        } else {
            const endBuffer = newRange.end * this._itemSize - (scrollOffset + viewportSize);
            if (endBuffer < this._minBufferPx && newRange.end !== dataLength) {
                const expandEnd = Math.ceil((this._maxBufferPx - endBuffer) / this._itemSize);
                if (expandEnd > 0) {
                    newRange.end = Math.min(dataLength, newRange.end + expandEnd);
                    newRange.start = Math.max(
                        0,
                        Math.floor(firstVisibleIndex - this._minBufferPx / this._itemSize)
                    );
                }
            }
        }

        // A range never runs backwards or past the data, whatever the scroll position said.
        newRange.end = clamp(newRange.end, 0, dataLength);
        newRange.start = clamp(newRange.start, 0, newRange.end);
        viewport.setRenderedRange(newRange);
        viewport.setRenderedContentOffset(Math.round(this._itemSize * newRange.start));

        const scrolledIndex = Math.floor(firstVisibleIndex);
        if (scrolledIndex !== this._lastScrolledIndex) {
            this._lastScrolledIndex = scrolledIndex;
            this.scrolledIndexChange.emit(scrolledIndex);
        }
    }
}

/**
 * Directive that gives a viewport the fixed size strategy, for items that all have the same size.
 */
@Directive({
    // The selector is the `itemSize` option consumers write, scoped to the viewport's element.
    // eslint-disable-next-line @angular-eslint/directive-selector, durusu/selector-matches-class
    selector: 'durusu-virtual-scroll-viewport[itemSize]',
    // The viewport is given the strategy the directive created.
    providers: [provideVirtualScrollStrategy(() => inject(FixedSizeVirtualScroll)._scrollStrategy)]
})
export class FixedSizeVirtualScroll {
    /** The size of each item, in pixels. */
    readonly itemSize = input(DEFAULT_ITEM_SIZE, { transform: finiteNumberOr(DEFAULT_ITEM_SIZE) });

    /** The least that is rendered beyond the viewport, in pixels, before more is rendered. */
    readonly minBufferPx = input(DEFAULT_MIN_BUFFER_PX, {
        transform: finiteNumberOr(DEFAULT_MIN_BUFFER_PX)
    });

    /** How much is rendered beyond the viewport, in pixels, when more is. */
    readonly maxBufferPx = input(DEFAULT_MAX_BUFFER_PX, {
        transform: finiteNumberOr(DEFAULT_MAX_BUFFER_PX)
    });

    /**
     * The strategy the viewport is given.
     * @docs-private
     */
    readonly _scrollStrategy = new FixedSizeVirtualScrollStrategy();

    constructor() {
        effect(() => {
            this._scrollStrategy.updateItemAndBufferSize(
                this.itemSize(),
                this.minBufferPx(),
                this.maxBufferPx()
            );
        });
    }
}
