import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    forwardRef,
    inject,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import {
    injectModalData,
    MODAL_SETTINGS,
    ModalContainer,
    ModalRef,
    ModalSettings
} from '@durusu/base/modal';
import { getDirection } from '@durusu/base/bidi';
import { IconButton } from '@durusu/ui/button';
import { classMap } from '@durusu/ui/common';
import { injectPhotoViewerLabels } from './photo-viewer-config';
import { PhotoViewer } from './photo-viewer';
import {
    DURUSU_PHOTO_VIEWER_FULLSCREEN,
    PhotoViewerFullscreenHost,
    PhotoViewerFullscreenSettings
} from './photo-viewer-types';

/** Settings a full-screen viewer's modal opens with, including its colour scheme. */
type FullscreenModalSettings = ModalSettings & { readonly scheme?: 'dark' | 'inherit' };

/**
 * Full-screen surface in the overlay, which renders the full-screen viewer.
 * @docs-private
 */
@Component({
    selector: 'durusu-photo-viewer-fullscreen-container',
    imports: [NgComponentOutlet, NgTemplateOutlet],
    template: `
        <div class="duc-photo-viewer-fullscreen__surface">
            @if (_template(); as template) {
                <ng-container
                    [ngTemplateOutlet]="template"
                    [ngTemplateOutletContext]="_context()"
                    [ngTemplateOutletInjector]="_injector"
                />
            } @else if (_component(); as component) {
                <ng-container [ngComponentOutlet]="component" />
            }
        </div>
    `,
    styleUrl: './photo-viewer-fullscreen.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [
        { provide: ModalContainer, useExisting: forwardRef(() => PhotoViewerFullscreenContainer) }
    ],
    host: {
        // Static, so it is styled hidden from its first frame.
        class: 'duc-photo-viewer-fullscreen',
        '[class]': '_hostClasses()'
    }
})
export class PhotoViewerFullscreenContainer extends ModalContainer {
    /** The host's classes. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-photo-viewer-fullscreen',
            modifiers: [
                ['open', this.phase() === 'opening' || this.phase() === 'open'],
                ['leaving', this.phase() === 'closing']
            ]
        })
    );

    /** Name of the BEM block content parts class themselves under. */
    readonly _block = 'duc-photo-viewer-fullscreen';

    /** Key of the template context that holds the ref. */
    readonly _refKey = 'photoViewerRef';

    constructor() {
        super();
        // Before the first style, so it never flashes in the page's scheme.
        const settings = inject(MODAL_SETTINGS) as FullscreenModalSettings;
        if (settings.scheme !== 'inherit') {
            inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.classList.add(
                'duc-photo-viewer-fullscreen--dark'
            );
        }
    }
}

/**
 * Full-screen viewer: a bar with the position, zoom and close button, over the photos.
 * @docs-private
 */
@Component({
    selector: 'durusu-photo-viewer-fullscreen',
    imports: [forwardRef(() => PhotoViewer), IconButton],
    template: `
        <div class="duc-photo-viewer-fullscreen__bar">
            @if (_settings.photos.length > 0) {
                <p class="duc-photo-viewer-fullscreen__counter" aria-hidden="true">
                    {{ _settings.index() + 1 }} / {{ _settings.photos.length }}
                </p>
            }
            <div class="duc-photo-viewer-fullscreen__actions">
                @if (_zoomable()) {
                    <button
                        durusuIconButton
                        size="medium"
                        type="button"
                        class="duc-photo-viewer-fullscreen__zoom-out"
                        [disabled]="!_viewer()?.canZoomOut()"
                        disabledInteractive
                        [attr.aria-label]="_labels.zoomOut"
                        (click)="_viewer()?.zoomOut()"
                    >
                        <svg
                            class="duc-photo-viewer__icon"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                            focusable="false"
                        >
                            <circle cx="11" cy="11" r="6.5" />
                            <path d="m20 20-4.4-4.4M8 11h6" />
                        </svg>
                    </button>
                    <button
                        durusuIconButton
                        size="medium"
                        type="button"
                        class="duc-photo-viewer-fullscreen__zoom-in"
                        [disabled]="!_viewer()?.canZoomIn()"
                        disabledInteractive
                        [attr.aria-label]="_labels.zoomIn"
                        (click)="_viewer()?.zoomIn()"
                    >
                        <svg
                            class="duc-photo-viewer__icon"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                            focusable="false"
                        >
                            <circle cx="11" cy="11" r="6.5" />
                            <path d="m20 20-4.4-4.4M8 11h6M11 8v6" />
                        </svg>
                    </button>
                }
                <button
                    durusuIconButton
                    size="medium"
                    type="button"
                    class="duc-photo-viewer-fullscreen__close"
                    [attr.aria-label]="_labels.closeFullscreen"
                    (click)="_close()"
                >
                    <svg
                        class="duc-photo-viewer__icon"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                        focusable="false"
                    >
                        <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                </button>
            </div>
        </div>
        <durusu-photo-viewer
            #viewer
            class="duc-photo-viewer-fullscreen__viewer"
            [photos]="_settings.photos"
            [(index)]="_settings.index"
            [thumbnails]="_settings.thumbnails"
            [thumbnailsPerView]="_settings.thumbnailsPerView"
            [breakpoints]="_settings.breakpoints"
            [captions]="_settings.captions"
            [indicators]="_settings.indicators"
            [loop]="_settings.loop"
            [autoplay]="_settings.autoplay"
            [maxZoom]="_settings.maxZoom"
            fit="contain"
            [fullscreen]="false"
        />
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [
        {
            provide: DURUSU_PHOTO_VIEWER_FULLSCREEN,
            useExisting: forwardRef(() => PhotoViewerFullscreen)
        }
    ],
    host: {
        class: 'duc-photo-viewer-fullscreen__content',
        '(keydown)': '_onKeydown($event)'
    }
})
export class PhotoViewerFullscreen implements PhotoViewerFullscreenHost {
    private readonly _ref = inject<ModalRef<number>>(ModalRef);
    protected readonly _labels = injectPhotoViewerLabels();
    protected readonly _settings = injectModalData<PhotoViewerFullscreenSettings>();
    /** By reference name, not class, since the viewer and full screen import each other. */
    protected readonly _viewer = viewChild<PhotoViewer>('viewer');

    /** @docs-private */
    readonly settings = this._settings;

    protected readonly _zoomable = computed(() => this._settings.maxZoom > 1);

    /** @docs-private */
    readonly element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    constructor() {
        // A stopped slide show opens stopped. Focus goes to the current thumbnail, else the photos.
        afterNextRender(() => {
            if (this._settings.stopped) this._viewer()?.pause();
            const target =
                this.element.querySelector<HTMLElement>('.duc-photo-viewer__thumbnail--current') ??
                this.element.querySelector<HTMLElement>(
                    '.duc-photo-viewer__stage .duc-carousel__viewport'
                );
            if (!target) return;
            if (!target.hasAttribute('tabindex') && target.tabIndex < 0) target.tabIndex = -1;
            target.focus({ preventScroll: true });
        });
    }

    /** Lets the arrow keys from the bar move through the photos. */
    protected _onKeydown(event: KeyboardEvent): void {
        const viewer = this._viewer();
        const target = event.target as HTMLElement | null;
        if (!viewer || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey)
            return;
        if (!target || target.closest('durusu-photo-viewer')) return;
        const rtl = getDirection(this.element) === 'rtl';
        if (event.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) viewer.next();
        else if (event.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) viewer.previous();
        else return;
        event.preventDefault();
    }

    protected _close(): void {
        this._ref.close(this._settings.index());
    }
}
