import { NgModule } from '@angular/core';
import { PhotoViewer } from './photo-viewer';
import { PhotoViewerCaption, PhotoViewerThumbnail } from './photo-viewer-slots';

/** Module that provides the photo viewer and its parts. */
@NgModule({
    imports: [PhotoViewer, PhotoViewerCaption, PhotoViewerThumbnail],
    exports: [PhotoViewer, PhotoViewerCaption, PhotoViewerThumbnail]
})
export class PhotoViewerModule {}
