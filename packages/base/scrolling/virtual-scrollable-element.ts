import { Directive } from '@angular/core';
import { provideVirtualScrollable, VirtualScrollable } from './virtual-scrollable';

/** Directive that makes its element the scrolling container of a viewport inside it. */
@Directive({
    // The selector names the scrolling element it marks, which reads better than the class name.
    // eslint-disable-next-line durusu/selector-matches-class
    selector: '[durusuVirtualScrollingElement]',
    providers: [provideVirtualScrollable(() => VirtualScrollableElement)],
    host: {
        class: 'dub-virtual-scrollable'
    }
})
export class VirtualScrollableElement extends VirtualScrollable {
    /**
     * Implemented as part of `VirtualScrollable`.
     * @docs-private
     */
    override measureBoundingClientRectWithScrollOffset(
        from: 'left' | 'top' | 'right' | 'bottom'
    ): number {
        return (
            this.getElementRef().nativeElement.getBoundingClientRect()[from] -
            this.measureScrollOffset(from)
        );
    }
}
