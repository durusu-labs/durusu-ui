import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from '@angular/core';
import { SharedResizeObserver } from './shared-resize-observer';

/**
 * Keeps one line of text inside its parent: a line wider than the parent is scaled down to its
 * width. The `base.fit-text-line` mixin keeps it on one line, and sets how small it may get.
 */
@Directive({ selector: '[durusuFitText]' })
export class FitText {
    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    constructor() {
        const resizes = inject(SharedResizeObserver);
        const destroyRef = inject(DestroyRef);
        afterNextRender(() => {
            const room = this._element.parentElement;
            if (!room) return;
            // Both change size with the text, its styles and its font, and neither with the scale.
            const fit = () => this._fit(room);
            destroyRef.onDestroy(resizes.observe(room, fit));
            destroyRef.onDestroy(resizes.observe(this._element, fit));
        });
    }

    private _fit(room: HTMLElement): void {
        const scale = room.clientWidth / this._element.offsetWidth;
        this._element.style.scale = scale > 0 && scale < 1 ? scale.toFixed(3) : '';
    }
}
