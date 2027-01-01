import { Directive, ElementRef, inject, input } from '@angular/core';
import { trackScrollerTabStop } from '@durusu/base/a11y';

/**
 * Scrolling container of a pane. Becomes focusable when it overflows without tabbable content.
 * @docs-private
 */
@Directive({
    selector: '[splitterPaneScroller]',
    host: {
        '[attr.tabindex]': '_focusable() ? 0 : null',
        '[attr.role]': '_focusable() && label() ? "region" : null',
        '[attr.aria-label]': '_focusable() && label() ? label() : null'
    }
})
export class SplitterPaneScroller {
    /** Label of the region, taken from the pane. */
    readonly label = input('', { alias: 'splitterPaneScroller' });

    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Whether it is a tab stop. Tabbable content already makes it reachable by keyboard. */
    protected readonly _focusable = trackScrollerTabStop(() => this._element);
}
