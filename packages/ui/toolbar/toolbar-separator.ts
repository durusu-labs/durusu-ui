import { computed, Directive, ElementRef, inject } from '@angular/core';
import { DURUSU_TOOLBAR } from './toolbar-slots';

/** Separator between groups of a toolbar's controls. */
@Directive({
    selector: 'durusu-toolbar-separator, [toolbarSeparator]',
    host: {
        class: 'duc-toolbar__separator',
        role: 'separator',
        '[attr.aria-orientation]': '_orientation()'
    }
})
export class ToolbarSeparator {
    /** @docs-private */
    readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    private readonly _toolbar = inject(DURUSU_TOOLBAR, { optional: true });

    /** Orientation, across the toolbar. */
    protected readonly _orientation = computed(() =>
        this._toolbar?._vertical() ? 'horizontal' : 'vertical'
    );
}
