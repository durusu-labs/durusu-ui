import { inject, InjectionToken, Provider } from '@angular/core';
import { Listeners } from '@durusu/base/utils';
import { VirtualScrollViewport } from './virtual-scroll-viewport';
/** A range of indices into a list, from start up to but not including end. */
export interface ListRange {
    /** The first index in the range. */
    start: number;
    /** The index after the last one in the range. */
    end: number;
}

/** Injection token that provides the virtual scroll strategy of a viewport. */
const VIRTUAL_SCROLL_STRATEGY = new InjectionToken<VirtualScrollStrategy>('VirtualScrollStrategy');

/**
 * Provides the virtual scroll strategy of the viewports in an injector and the injectors below it.
 */
export function provideVirtualScrollStrategy(factory: () => VirtualScrollStrategy): Provider {
    return { provide: VIRTUAL_SCROLL_STRATEGY, useFactory: factory };
}

/** Creates the error thrown when a viewport has no virtual scroll strategy. */
export function getMissingVirtualScrollStrategyError(): Error {
    return Error(
        '[durusu-virtual-scroll-viewport] The viewport has no scroll strategy. Give it `itemSize`, ' +
            'or provide one with `provideVirtualScrollStrategy()`.'
    );
}

/**
 * Gets the virtual scroll strategy provided for the current element, 
 * and throws when there is none.
 * @docs-private
 */
export function injectVirtualScrollStrategy(): VirtualScrollStrategy {
    const strategy = inject(VIRTUAL_SCROLL_STRATEGY, { optional: true });
    if (!strategy) throw getMissingVirtualScrollStrategyError();
    return strategy;
}

/** A strategy that decides which items a virtual scroll viewport renders. */
export interface VirtualScrollStrategy {
    /** Emits when the index of the first visible item changes. */
    scrolledIndexChange: Listeners<number>;

    /** Attaches the strategy to a viewport. */
    attach(viewport: VirtualScrollViewport): void;

    /** Detaches the strategy from its viewport. */
    detach(): void;

    /** Called when the viewport has scrolled, at most once a frame. */
    onContentScrolled(): void;

    /** Called when the number of items has changed, or the viewport has been resized. */
    onDataLengthChanged(): void;

    /** Called once the rendered range has changed in the DOM. */
    onContentRendered(): void;

    /** Called once the offset of the rendered items has changed. */
    onRenderedOffsetChanged(): void;

    /** Scrolls to the offset of an item. */
    scrollToIndex(index: number, behavior: ScrollBehavior): void;
}
