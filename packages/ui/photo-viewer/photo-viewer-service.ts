import { inject, Injector, Service, Signal, signal, TemplateRef } from '@angular/core';
import { ModalOptions, ModalRef, ModalService, ModalState } from '@durusu/base/modal';
import { PanelConfig } from '@durusu/base/overlay';
import { clamp, normalizeClasses, optionalNumberAttribute } from '@durusu/base/utils';
import { resolvePhotoViewerConfig, resolvePhotoViewerLabels } from './photo-viewer-config';
import { PhotoViewerFullscreen, PhotoViewerFullscreenContainer } from './photo-viewer-fullscreen';
import {
    Photo,
    PhotoViewerBreakpoints,
    PhotoViewerCaptionContext,
    PhotoViewerCaptions,
    PhotoViewerFullscreenSettings,
    PhotoViewerIndicators,
    PhotoViewerThumbnailContext,
    PhotoViewerThumbnails,
    PhotoViewerThumbnailsPerView
} from './photo-viewer-types';

/** Object that can be used to configure one full-screen viewer. */
export interface PhotoViewerOptions {
    /** The photo it opens on, from 0. */
    index?: number | undefined;
    /** Accessible name, announced as it opens. Defaults to the labels' `fullscreen`. */
    ariaLabel?: string | undefined;
    /** Where the thumbnail strip goes. Defaults to the config's. */
    thumbnails?: PhotoViewerThumbnails | undefined;
    /** How many thumbnails show at once. Defaults to `'auto'`. */
    thumbnailsPerView?: PhotoViewerThumbnailsPerView | undefined;
    /** Settings by the viewer's own width. */
    breakpoints?: PhotoViewerBreakpoints | null | undefined;
    /** Where the caption goes. Defaults to the config's. */
    captions?: PhotoViewerCaptions | undefined;
    /** Position readout under the photo. Defaults to the config's. */
    indicators?: PhotoViewerIndicators | undefined;
    /** Whether the photos loop at either end. */
    loop?: boolean | undefined;
    /** Interval of the slide show in milliseconds, or `true` for the carousel's. */
    autoplay?: number | true | undefined;
    /** How far it zooms in. Defaults to the config's; 1 turns zoom off. */
    maxZoom?: number | undefined;
    /** Each photo's caption, drawn your way. */
    captionTemplate?: TemplateRef<PhotoViewerCaptionContext> | null | undefined;
    /** Each thumbnail, drawn your way. */
    thumbnailTemplate?: TemplateRef<PhotoViewerThumbnailContext> | null | undefined;
    /** Classes on the overlay's pane. */
    panelClass?: string | readonly string[] | undefined;
    /** Parent of the viewer's injector. Pass the caller's, so it reaches its providers. */
    injector?: Injector | undefined;
}

/** A full-screen viewer that is open, or was. */
export class PhotoViewerRef {
    /** The photo shown, from 0. */
    readonly index: Signal<number>;
    /** Whether it is opening, open, closing or closed. */
    readonly state: Signal<ModalState>;
    /** Resolves with the photo last shown, once it has closed. */
    readonly closed: Promise<number>;

    constructor(
        private readonly _modal: ModalRef<number>,
        index: Signal<number>
    ) {
        this.index = index;
        this.state = _modal.state;
        this.closed = _modal.closed.then(() => index());
    }

    /** ID of the full-screen element. */
    get id(): string {
        return this._modal.id;
    }

    /** Closes full screen, as its close button and Escape do. */
    close(): void {
        this._modal.close(this.index());
    }
}

/** Service that shows photos full screen. */
@Service()
export class PhotoViewerService {
    private readonly _injector = inject(Injector);
    private readonly _modals = inject(ModalService);

    /** Opens the photos full screen, on `options.index`, and returns its ref. */
    open(photos: readonly Photo[], options: PhotoViewerOptions = {}): PhotoViewerRef {
        return this._open(photos, options, false);
    }

    /**
     * Opens the photos full screen, its slide show stopped as the opener's was.
     * @docs-private
     */
    _open(photos: readonly Photo[], options: PhotoViewerOptions, stopped: boolean): PhotoViewerRef {
        const injector = options.injector ?? this._injector;
        const config = resolvePhotoViewerConfig(injector);
        const labels = resolvePhotoViewerLabels(injector);
        const last = Math.max(0, photos.length - 1);
        const index = signal(clamp(Math.round(options.index ?? 0) || 0, 0, last));
        const settings: PhotoViewerFullscreenSettings = {
            photos,
            index,
            thumbnails: options.thumbnails ?? config.thumbnails,
            thumbnailsPerView: options.thumbnailsPerView ?? 'auto',
            breakpoints: options.breakpoints ?? null,
            captions: options.captions ?? config.captions,
            indicators: options.indicators ?? config.indicators,
            loop: options.loop ?? false,
            autoplay: options.autoplay ?? 0,
            stopped,
            maxZoom: Math.max(1, optionalNumberAttribute(options.maxZoom) ?? config.maxZoom),
            label: options.ariaLabel || labels.fullscreen,
            captionTemplate: options.captionTemplate ?? null,
            thumbnailTemplate: options.thumbnailTemplate ?? null
        };
        const pane: PanelConfig = {
            positioning: { global: 'center', margin: '0' },
            scroll: 'block',
            backdrop: 'dim',
            modal: true,
            panelClass: normalizeClasses(options.panelClass),
            disposeOnNavigation: true
        };
        // The colour scheme rides along with the modal's settings.
        const modalOptions: ModalOptions & { readonly scheme: 'dark' | 'inherit' } = {
            role: 'dialog',
            // The full-screen viewer moves focus to the photos itself.
            autoFocus: false,
            ariaLabel: settings.label,
            restoreFocus: true,
            data: settings,
            injector,
            scheme: config.fullscreenScheme
        };
        const modal = this._modals.open<number>(
            PhotoViewerFullscreen,
            {
                name: 'duc-photo-viewer-fullscreen',
                container: PhotoViewerFullscreenContainer,
                // The fading surface, whose transition ends each phase.
                animated: '.duc-photo-viewer-fullscreen__surface',
                pane
            },
            modalOptions
        );
        return new PhotoViewerRef(modal, index.asReadonly());
    }
}
