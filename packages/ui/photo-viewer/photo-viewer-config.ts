import { defineConfig } from '@durusu/base/config';
import {
    PhotoViewerCaptions,
    PhotoViewerFit,
    PhotoViewerIndicators,
    PhotoViewerNavigation,
    PhotoViewerThumbnails
} from './photo-viewer-types';

/** Object that can be used to configure the default options for photo viewers. */
export interface PhotoViewerConfig {
    /** Where the thumbnail strip goes: `bottom`, `top`, `start`, `end` or `none`. */
    thumbnails: PhotoViewerThumbnails;
    /** Where the caption goes: `below` the photo, `overlay` over its foot, or `none`. */
    captions: PhotoViewerCaptions;
    /** Position readout under the photo: `dots`, `counter` or `none`. */
    indicators: PhotoViewerIndicators;
    /** Where the previous and next buttons sit: `overlay`, `outside` or `none`. */
    navigation: PhotoViewerNavigation;
    /** How a photo fills the stage: whole with `contain`, or cropped with `cover`. */
    fit: PhotoViewerFit;
    /** Shape of the stage, width to height, such as `'3 / 2'`. */
    aspectRatio: string;
    /** Whether the viewer offers full screen. */
    fullscreen: boolean;
    /** How far full screen zooms in, as a multiple of the fitted size. 1 turns zoom off. */
    maxZoom: number;
    /** Colour scheme of full screen: `dark`, or `inherit` for the page's. */
    fullscreenScheme: 'dark' | 'inherit';
}

/** Text used by photo viewers, provided separately for localization. */
export interface PhotoViewerLabels {
    /** The photos' row, and each photo's role description. */
    photos: string;
    photo: string;
    previous: string;
    next: string;
    /** The slide show's button while it plays, and once it is stopped. */
    stop: string;
    start: string;
    /** The name of the thumbnails' tab list. */
    thumbnails: string;
    /** A thumbnail's name: the photo's description and where it stands. */
    thumbnail: (position: number, total: number, alt: string) => string;
    /** The name of the dots' tab list, and of each dot. */
    indicators: string;
    indicator: (position: number, total: number) => string;
    /** Said once a move settles: "Photo 3 of 12". */
    status: (position: number, total: number) => string;
    /** The button that opens full screen, and the one that closes it. */
    openFullscreen: string;
    closeFullscreen: string;
    /** Full screen's name when the viewer has none of its own. */
    fullscreen: string;
    zoomIn: string;
    zoomOut: string;
    /** Said as the zoom changes: "Zoom 200%". */
    zoomLevel: (percent: number) => string;
    /** Shown in place of a photo that failed to load. */
    error: string;
    /** Shown when there are no photos. */
    empty: string;
}

/** Default options, matching the design system's viewer. */
const DEFAULTS: PhotoViewerConfig = {
    thumbnails: 'bottom',
    captions: 'below',
    indicators: 'none',
    navigation: 'overlay',
    fit: 'contain',
    aspectRatio: '3 / 2',
    fullscreen: true,
    maxZoom: 4,
    fullscreenScheme: 'dark'
};

/** Config definition for photo viewers. */
const photoViewerConfig = defineConfig<PhotoViewerConfig>('PhotoViewerConfig', DEFAULTS, config =>
    Number.isFinite(config.maxZoom) && config.maxZoom >= 1
        ? config
        : { ...config, maxZoom: DEFAULTS.maxZoom }
);

/** Label definition for photo viewers. */
const photoViewerLabels = defineConfig<PhotoViewerLabels>('PhotoViewerLabels', {
    photos: 'Photos',
    photo: 'photo',
    previous: 'Previous photo',
    next: 'Next photo',
    stop: 'Stop slide show',
    start: 'Start slide show',
    thumbnails: 'Choose photo',
    thumbnail: (position, total, alt) =>
        alt ? `${alt}, ${position} of ${total}` : `Photo ${position} of ${total}`,
    indicators: 'Choose photo',
    indicator: (position, total) => `Photo ${position} of ${total}`,
    status: (position, total) => `Photo ${position} of ${total}`,
    openFullscreen: 'View full screen',
    closeFullscreen: 'Close full screen',
    fullscreen: 'Photos',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    zoomLevel: percent => `Zoom ${percent}%`,
    error: 'This photo could not be loaded',
    empty: 'No photos'
});

/** Provides the default options for photo viewers. Nested providers merge with their parents. */
export const providePhotoViewerConfig = photoViewerConfig.provide;

/** Provides the photo viewer labels. Nested providers merge with their parents. */
export const providePhotoViewerLabels = photoViewerLabels.provide;

/**
 * Injects the current photo viewer config.
 * @docs-private
 */
export const injectPhotoViewerConfig = photoViewerConfig.inject;

/**
 * Resolves the photo viewer config of an injector.
 * @docs-private
 */
export const resolvePhotoViewerConfig = photoViewerConfig.resolve;

/**
 * Injects the current photo viewer labels.
 * @docs-private
 */
export const injectPhotoViewerLabels = photoViewerLabels.inject;

/**
 * Resolves the photo viewer labels of an injector.
 * @docs-private
 */
export const resolvePhotoViewerLabels = photoViewerLabels.resolve;
