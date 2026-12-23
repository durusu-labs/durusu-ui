import { Directive, DOCUMENT, ElementRef, inject } from '@angular/core';
import { provideVirtualScrollable, VirtualScrollable } from './virtual-scrollable';

/** Directive that makes the window the scrolling container of a viewport. */
@Directive({
    // The selector is the `scrollWindow` option consumers write, 
    // scoped to the viewport's element.
    // eslint-disable-next-line @angular-eslint/directive-selector, durusu/selector-matches-class
    selector: 'durusu-virtual-scroll-viewport[scrollWindow]',
    providers: [provideVirtualScrollable(() => VirtualScrollableWindow)]
})
export class VirtualScrollableWindow extends VirtualScrollable {
    private readonly _document = inject(DOCUMENT);

    constructor() {
        super();
        // The window is measured through the root element rather than the host.
        this.elementRef = new ElementRef(this._document.documentElement);
    }

    /**
     * Gets the `Document`, as the window's scrolls are sent there, not to the root element.
     * @docs-private
     */
    protected override resolveScrollElement(): HTMLElement | Document {
        return this._document;
    }

    /**
     * Implemented as part of `VirtualScrollable`.
     * @docs-private
     */
    override measureBoundingClientRectWithScrollOffset(
        from: 'left' | 'top' | 'right' | 'bottom'
    ): number {
        return this.getElementRef().nativeElement.getBoundingClientRect()[from];
    }
}
