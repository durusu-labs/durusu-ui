import { InjectionToken, TemplateRef, WritableSignal } from '@angular/core';
import { oneOfAttribute } from '@durusu/base/utils';
import {
    carouselCountAttribute,
    CarouselIndicators,
    CarouselNavigation
} from '@durusu/ui/carousel';

/** One photo of a photo viewer. Only `src` and `alt` are required. */
export interface Photo {
    /** The photo as the viewer shows it. */
    readonly src: string;
    /** Description of the photo. Empty only for a decorative photo. */
    readonly alt: string;
    /** Small version for the thumbnail strip. Defaults to `src`. */
    readonly thumbnail?: string | undefined;
    /** Large version for full screen, where it can be zoomed. Defaults to `src`. */
    readonly fullSrc?: string | undefined;
    /** Versions at other widths, for the browser to choose from, with `sizes`. */
    readonly srcset?: string | undefined;
    /** The widths the photo is shown at, for `srcset`. */
    readonly sizes?: string | undefined;
    /** Natural width and height in pixels, so its shape is known before it loads. */
    readonly width?: number | undefined;
    readonly height?: number | undefined;
    /** The caption's first line. */
    readonly title?: string | undefined;
    /** The caption's second line, under the title. */
    readonly description?: string | undefined;
}

/** Possible places of the thumbnail strip: on a side of the photo, or none. */
export type PhotoViewerThumbnails = 'bottom' | 'top' | 'start' | 'end' | 'none';

/** How many thumbnails the strip shows at once: a number, or `'auto'` for as many as fit. */
export type PhotoViewerThumbnailsPerView = number | 'auto';

/** Possible places of the caption: under the photo, over its foot, or none. */
export type PhotoViewerCaptions = 'below' | 'overlay' | 'none';

/** Possible ways a photo fills the stage: whole with `contain`, or cropped with `cover`. */
export type PhotoViewerFit = 'contain' | 'cover';

/** Possible position readouts under the photo: dots, a counter, or none. */
export type PhotoViewerIndicators = CarouselIndicators;

/** Possible places of the previous and next buttons: over the edges, beside, or none. */
export type PhotoViewerNavigation = CarouselNavigation;

/** Settings that apply from a width of the viewer's own upward, in pixels. */
export interface PhotoViewerBreakpoint {
    /** Where the thumbnail strip goes. */
    thumbnails?: PhotoViewerThumbnails;
    /** How many thumbnails show at once. */
    thumbnailsPerView?: PhotoViewerThumbnailsPerView;
}

/** Settings by the viewer's own width in pixels, each applying from its width upward. */
export type PhotoViewerBreakpoints = Readonly<Record<number, PhotoViewerBreakpoint>>;

/** Context of an `ng-template[photoViewerCaption]`: the caption of one photo, drawn your way. */
export interface PhotoViewerCaptionContext {
    /** The photo. */
    readonly $implicit: Photo;
    /** Its place, from 0. */
    readonly index: number;
    /** The number of photos. */
    readonly count: number;
}

/** Context of an `ng-template[photoViewerThumbnail]`: one thumbnail, drawn your way. */
export interface PhotoViewerThumbnailContext {
    /** The photo. */
    readonly $implicit: Photo;
    /** Its place, from 0. */
    readonly index: number;
    /** Whether it is the photo shown. */
    readonly current: boolean;
}

/** Event emitted once the viewer comes to rest on a new photo. */
export interface PhotoViewerChange {
    /** The photo shown, from 0. */
    readonly index: number;
    /** The photo shown before. */
    readonly previousIndex: number;
    /** The photo itself. */
    readonly photo: Photo;
}

/**
 * Settings a full-screen viewer opens with.
 * @docs-private
 */
export interface PhotoViewerFullscreenSettings {
    readonly photos: readonly Photo[];
    /** The photo shown, which the viewer keeps up to date and the ref reads. */
    readonly index: WritableSignal<number>;
    readonly thumbnails: PhotoViewerThumbnails;
    readonly thumbnailsPerView: PhotoViewerThumbnailsPerView;
    readonly breakpoints: PhotoViewerBreakpoints | null;
    readonly captions: PhotoViewerCaptions;
    readonly indicators: PhotoViewerIndicators;
    readonly loop: boolean;
    readonly autoplay: number | true;
    /** Whether the slide show opens stopped, as the user left it. */
    readonly stopped: boolean;
    readonly maxZoom: number;
    readonly label: string;
    readonly captionTemplate: TemplateRef<PhotoViewerCaptionContext> | null;
    readonly thumbnailTemplate: TemplateRef<PhotoViewerThumbnailContext> | null;
}

/**
 * What a viewer in full screen reads of the screen around it.
 * @docs-private
 */
export interface PhotoViewerFullscreenHost {
    readonly settings: PhotoViewerFullscreenSettings;
    /** The whole full screen, bar included, where the zoom keys work. */
    readonly element: HTMLElement;
}

/**
 * Injection token that tells a viewer it is the one in full screen.
 * @docs-private
 */
export const DURUSU_PHOTO_VIEWER_FULLSCREEN = new InjectionToken<PhotoViewerFullscreenHost>(
    'DURUSU_PHOTO_VIEWER_FULLSCREEN'
);

/** Input value types every transform accepts as unset. */
type Unset = null | undefined;

/** Words a `thumbnails` accepts. */
const THUMBNAILS: Readonly<Record<PhotoViewerThumbnails, true>> = {
    bottom: true,
    top: true,
    start: true,
    end: true,
    none: true
};

/** Words a `captions` accepts. */
const CAPTIONS: Readonly<Record<PhotoViewerCaptions, true>> = {
    below: true,
    overlay: true,
    none: true
};

/** Words a `fit` accepts. */
const FITS: Readonly<Record<PhotoViewerFit, true>> = { contain: true, cover: true };

/**
 * Transforms an input value to a `PhotoViewerThumbnails`, or to `undefined`.
 * @docs-private
 */
export function thumbnailsAttribute(
    value: PhotoViewerThumbnails | Unset
): PhotoViewerThumbnails | undefined {
    return oneOfAttribute(THUMBNAILS, value, 'thumbnails');
}

/**
 * Transforms an input value to a `PhotoViewerCaptions`, or to `undefined`.
 * @docs-private
 */
export function captionsAttribute(
    value: PhotoViewerCaptions | Unset
): PhotoViewerCaptions | undefined {
    return oneOfAttribute(CAPTIONS, value, 'captions');
}

/**
 * Transforms an input value to a `PhotoViewerFit`, or to `undefined`.
 * @docs-private
 */
export function fitAttribute(value: PhotoViewerFit | Unset): PhotoViewerFit | undefined {
    return oneOfAttribute(FITS, value, 'fit');
}

/**
 * Transforms a thumbnail count to a whole number of at least 1, or `'auto'`.
 * @docs-private
 */
export function thumbnailsPerViewAttribute(
    value: PhotoViewerThumbnailsPerView | string | Unset
): PhotoViewerThumbnailsPerView {
    return value === 'auto' ? 'auto' : (carouselCountAttribute(value, 1) ?? 'auto');
}
