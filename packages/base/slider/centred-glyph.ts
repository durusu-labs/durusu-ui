import { observeContent, SharedResizeObserver } from '@durusu/base/observers';
import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from '@angular/core';

/** How much larger than drawn a glyph is measured, as browsers give its edges in whole pixels. */
const MEASURED_SCALE = 20;

/**
 * How far to move a text so that what it draws is centred over its line, in pixels.
 * The line is as tall as the font size.
 */
function glyphShift(
    context: CanvasRenderingContext2D,
    text: string,
    { fontStyle, fontWeight, fontSize, fontFamily }: CSSStyleDeclaration
): { readonly x: number; readonly y: number } {
    const size = parseFloat(fontSize);
    const measure = (pixels: number) => {
        context.font = `${fontStyle} ${fontWeight} ${pixels}px ${fontFamily}`;
        return context.measureText(text);
    };
    const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = measure(size);
    const glyph = measure(size * MEASURED_SCALE);
    const x = glyph.width - glyph.actualBoundingBoxRight + glyph.actualBoundingBoxLeft;
    const y = glyph.actualBoundingBoxAscent - glyph.actualBoundingBoxDescent;
    // The line's middle is halfway between the font's ascent and descent.
    return { x: x / 2 / MEASURED_SCALE, y: y / 2 / MEASURED_SCALE - (ascent - descent) / 2 };
}

/**
 * Centres an emoji or a short text written straight into its element by what is drawn:
 * a font sets its glyphs off the middle of the line, each by its own measure.
 * The element centres its line, with a `line-height` of 1. An element inside,
 * such as an icon or a picture, is left as it is.
 */
@Directive({ selector: '[durusuCentredGlyph]' })
export class CentredGlyph {
    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    constructor() {
        const resizes = inject(SharedResizeObserver);
        const destroyRef = inject(DestroyRef);
        afterNextRender(() => {
            const place = () => this._place();
            place();
            destroyRef.onDestroy(observeContent(this._element, place));
            destroyRef.onDestroy(resizes.observe(this._element, place));
            // A font that arrives later draws elsewhere.
            const fonts = (this._element.ownerDocument as Partial<Document>).fonts;
            fonts?.addEventListener('loadingdone', place);
            destroyRef.onDestroy(() => fonts?.removeEventListener('loadingdone', place));
        });
    }

    private _place(): void {
        const element = this._element;
        const text = element.childElementCount === 0 ? element.textContent.trim() : '';
        const context = text
            ? element.ownerDocument.createElement('canvas').getContext('2d')
            : null;
        if (!context) {
            element.style.translate = '';
            return;
        }
        const { x, y } = glyphShift(context, text, getComputedStyle(element));
        element.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
    }
}
