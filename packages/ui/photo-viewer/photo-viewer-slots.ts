import { Directive, inject, TemplateRef } from '@angular/core';
import { PhotoViewerCaptionContext, PhotoViewerThumbnailContext } from './photo-viewer-types';

/** Directive that draws each photo's caption your way. */
@Directive({ selector: 'ng-template[photoViewerCaption]' })
export class PhotoViewerCaption {
    /** @docs-private */
    readonly template = inject<TemplateRef<PhotoViewerCaptionContext>>(TemplateRef);

    /** Types the template's context for strict templates. */
    static ngTemplateContextGuard(
        _directive: PhotoViewerCaption,
        _context: unknown
    ): _context is PhotoViewerCaptionContext {
        return true;
    }
}

/** Directive that draws each thumbnail your way. The viewer keeps the tab around it. */
@Directive({ selector: 'ng-template[photoViewerThumbnail]' })
export class PhotoViewerThumbnail {
    /** @docs-private */
    readonly template = inject<TemplateRef<PhotoViewerThumbnailContext>>(TemplateRef);

    /** Types the template's context for strict templates. */
    static ngTemplateContextGuard(
        _directive: PhotoViewerThumbnail,
        _context: unknown
    ): _context is PhotoViewerThumbnailContext {
        return true;
    }
}
