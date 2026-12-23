import { Directive, forwardRef, inject, InjectionToken, Provider, Type } from '@angular/core';
import { Scrollable } from './scrollable';

/** Injection token that provides the scrolling container of the viewports inside an element. */
const VIRTUAL_SCROLLABLE = new InjectionToken<VirtualScrollable>('VirtualScrollable');

/** Provides a directive or component as the scrolling container of the viewports inside it. */
export function provideVirtualScrollable(scrollable: () => Type<VirtualScrollable>): Provider {
    return {
        provide: VIRTUAL_SCROLLABLE,
        useExisting: forwardRef(scrollable)
    };
}

/**
 * Gets the scrolling container provided around the current element, or null when there is none.
 * @docs-private
 */
export function injectVirtualScrollable(): VirtualScrollable | null {
    return inject(VIRTUAL_SCROLLABLE, { optional: true });
}

/** Base class for a `Scrollable` that can be the scrolling container of a viewport. */
@Directive()
export abstract class VirtualScrollable extends Scrollable {
    /** Measures the visible size, in pixels, of the scrolling container along an orientation. */
    measureViewportSize(orientation: 'horizontal' | 'vertical'): number {
        const viewportElement = this.getElementRef().nativeElement;
        return orientation === 'horizontal'
            ? viewportElement.clientWidth
            : viewportElement.clientHeight;
    }

    /** Measures an edge of the container's box, less how far it is scrolled from that edge. */
    abstract measureBoundingClientRectWithScrollOffset(
        from: 'left' | 'top' | 'right' | 'bottom'
    ): number;
}
