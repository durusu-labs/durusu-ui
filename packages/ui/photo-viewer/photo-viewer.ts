import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    isDevMode,
    model,
    output,
    PLATFORM_ID,
    signal,
    untracked,
    viewChild,
    viewChildren,
    ViewEncapsulation
} from '@angular/core';
import { isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import { _A11yStylesLoader, IdGenerator } from '@durusu/base/a11y';
import { SharedResizeObserver } from '@durusu/base/observers';
import {
    clamp,
    devWarning,
    StylesRegistry,
    drawnScale,
    optionalBooleanAttribute,
    optionalNumberAttribute,
    parseRatio
} from '@durusu/base/utils';
import { MotionService } from '@durusu/base/motion';
import { getDirection } from '@durusu/base/bidi';
import { isElement } from '@durusu/base/platform';
import { IconButton } from '@durusu/ui/button';
import {
    atWidth,
    Carousel,
    carouselAutoplayAttribute,
    carouselIndicatorsAttribute,
    CarouselModule,
    carouselNavigationAttribute,
    CarouselSlide,
    CarouselSlideChange,
    provideCarouselLabels
} from '@durusu/ui/carousel';
import { classMap } from '@durusu/ui/common';
import { Skeleton } from '@durusu/ui/skeleton';
import { injectPhotoViewerConfig, injectPhotoViewerLabels } from './photo-viewer-config';
import { missingAltWarning, unnamedPhotoViewerWarning } from './photo-viewer-errors';
import { PhotoViewerCaption, PhotoViewerThumbnail } from './photo-viewer-slots';
import { PhotoViewerRef, PhotoViewerService } from './photo-viewer-service';
import {
    captionsAttribute,
    DURUSU_PHOTO_VIEWER_FULLSCREEN,
    fitAttribute,
    Photo,
    PhotoViewerBreakpoints,
    PhotoViewerCaptions,
    PhotoViewerChange,
    PhotoViewerFit,
    PhotoViewerIndicators,
    PhotoViewerNavigation,
    PhotoViewerThumbnails,
    PhotoViewerThumbnailsPerView,
    thumbnailsAttribute,
    thumbnailsPerViewAttribute
} from './photo-viewer-types';
import {
    CENTRE,
    clampPan,
    clampZoom,
    DOUBLE_TAP_ZOOM,
    fittedSize,
    midpoint,
    spread,
    stepZoom,
    wheelZoom,
    zoomAt,
    ZoomBox,
    ZoomPoint
} from './photo-viewer-zoom';

/** Where every key belongs to the control under it, not the zoom. */
const OWN_KEYS = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';

/** Where the arrow keys belong to the control under them, though zoom keys still zoom. */
const OWN_ARROWS = '[role="tablist"], [role="slider"], [role="listbox"], [role="grid"]';

/** How far an arrow key moves a zoomed photo, as a share of the frame. */
const PAN_STEP = 0.1;

/** Outcome of each load, by address. */
type LoadState = 'loaded' | 'error';

/** Pointers on a zoomed photo: one pans it, two pinch it. */
interface Touch {
    readonly pointers: Map<number, ZoomPoint>;
    /** Whether the zoom has the gesture. A lone finger on a fitted photo is the carousel's. */
    claimed: boolean;
    /** Where the gesture started, reset when a finger joins or leaves. */
    startZoom: number;
    startPan: ZoomPoint;
    startSpread: number;
    startCentre: ZoomPoint;
}

/** Component that shows photos one at a time, with thumbnails, captions and full screen. */
@Component({
    selector: 'durusu-photo-viewer',
    exportAs: 'durusuPhotoViewer',
    imports: [CarouselModule, NgTemplateOutlet, Skeleton, IconButton],
    templateUrl: './photo-viewer.html',
    styleUrl: './photo-viewer.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        // In full screen the dialog is the landmark, named once.
        '[attr.role]': "_inFullscreen ? null : 'region'",
        '[style.--_ratio]': '_ratio()',
        '[style.--_thumbnails-per-view]': "_perView() === 'auto' ? null : _perView()"
    }
})
export class PhotoViewer {
    /** The host's classes. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-photo-viewer',
            modifiers: [
                `thumbnails-${this._thumbnails()}`,
                ['fullscreen', this._inFullscreen],
                ['expandable', this._expandable()],
                ['zoomable', this._zoomable()],
                ['zoomed', this._zoom() > 1],
                ['cover', this._fit() === 'cover'],
                ['captions-overlay', this._captions() === 'overlay'],
                ['per-view', this._perView() !== 'auto']
            ]
        })
    );

    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _injector = inject(Injector);
    private readonly _browser = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly _animations = inject(MotionService);
    private readonly _service = inject(PhotoViewerService);
    private readonly _config = injectPhotoViewerConfig();
    protected readonly _labels = injectPhotoViewerLabels();

    /** The full screen this viewer is in, if any. */
    private readonly _fullscreenHost = inject(DURUSU_PHOTO_VIEWER_FULLSCREEN, {
        optional: true,
        skipSelf: true
    });
    protected readonly _inFullscreen = this._fullscreenHost !== null;

    /** The photos, in order. */
    readonly photos = input.required<readonly Photo[]>();

    /** The photo shown, from 0. Two-way. */
    readonly index = model(0);

    /** Where the thumbnail strip goes. Defaults to the config's. */
    readonly thumbnails = input<
        PhotoViewerThumbnails | undefined,
        PhotoViewerThumbnails | null | undefined
    >(undefined, {
        transform: thumbnailsAttribute
    });

    /** How many thumbnails show at once, or `'auto'` for as many as fit. */
    readonly thumbnailsPerView = input<
        PhotoViewerThumbnailsPerView,
        PhotoViewerThumbnailsPerView | string | null | undefined
    >('auto', {
        transform: thumbnailsPerViewAttribute
    });

    /** Settings by the viewer's own width, such as `{ 720: { thumbnails: 'end' } }`. */
    readonly breakpoints = input<PhotoViewerBreakpoints | null>(null);

    /** Where the caption goes. Defaults to the config's. */
    readonly captions = input<
        PhotoViewerCaptions | undefined,
        PhotoViewerCaptions | null | undefined
    >(undefined, { transform: captionsAttribute });

    /** Position readout under the photo. Defaults to the config's. */
    readonly indicators = input<
        PhotoViewerIndicators | undefined,
        PhotoViewerIndicators | null | undefined
    >(undefined, { transform: carouselIndicatorsAttribute });

    /** Where the previous and next buttons sit. Defaults to the config's. */
    readonly navigation = input<
        PhotoViewerNavigation | undefined,
        PhotoViewerNavigation | null | undefined
    >(undefined, { transform: carouselNavigationAttribute });

    /** Whether the photos loop at either end. */
    readonly loop = input(false, { transform: booleanAttribute });

    /** Slide show interval in milliseconds, or a duration such as `'6s'`. Bare, 5 seconds. */
    readonly autoplay = input<number | true, number | string | boolean | null | undefined>(0, {
        transform: carouselAutoplayAttribute
    });

    /** How a photo fills the stage. Defaults to the config's. */
    readonly fit = input<PhotoViewerFit | undefined, PhotoViewerFit | null | undefined>(undefined, {
        transform: fitAttribute
    });

    /** Shape of the stage, width to height. Defaults to the config's. */
    readonly aspectRatio = input<string | undefined, number | string | null | undefined>(
        undefined,
        { transform: value => parseRatio(value ?? '') ?? undefined }
    );

    /** Whether the viewer offers full screen. */
    readonly fullscreen = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** How far full screen zooms in. Defaults to the config's; 1 turns zoom off. */
    readonly maxZoom = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalNumberAttribute
    });

    /** Emits once the viewer comes to rest on a new photo. */
    readonly photoChange = output<PhotoViewerChange>();

    /** Emits `true` as full screen opens, and `false` once it has closed. */
    readonly fullscreenChange = output<boolean>();

    private readonly _captionPart = contentChild(PhotoViewerCaption);
    private readonly _thumbnailPart = contentChild(PhotoViewerThumbnail);
    private readonly _carousel = viewChild(Carousel);
    private readonly _slides = viewChildren(CarouselSlide);
    private readonly _strip = viewChild<ElementRef<HTMLElement>>('strip');

    /** The carousel's words, from the viewer's. */
    protected readonly _carouselInjector = Injector.create({
        parent: this._injector,
        providers: [
            provideCarouselLabels({
                carousel: 'carousel',
                slide: this._labels.photo,
                previous: this._labels.previous,
                next: this._labels.next,
                indicators: this._labels.indicators,
                slideIndicator: this._labels.indicator,
                pageIndicator: this._labels.indicator,
                slideLabel: (position, total) => `${position} / ${total}`,
                status: (first, _last, total) => this._labels.status(first, total)
            })
        ]
    });

    protected readonly _captionTemplate = computed(
        () =>
            this._captionPart()?.template ?? this._fullscreenHost?.settings.captionTemplate ?? null
    );
    protected readonly _thumbnailTemplate = computed(
        () =>
            this._thumbnailPart()?.template ??
            this._fullscreenHost?.settings.thumbnailTemplate ??
            null
    );

    protected readonly _stripId = `${inject(IdGenerator).nextId('duc-photo-viewer')}-thumbnails`;

    /** The viewer's own width, for its breakpoints. */
    private readonly _width = signal(0);
    private readonly _breakpoint = computed(() => atWidth(this._width(), this.breakpoints()));

    /** Where the strip goes when there are photos to choose from. */
    private readonly _thumbnailsPlace = computed(
        () =>
            thumbnailsAttribute(this._breakpoint()?.thumbnails) ??
            this.thumbnails() ??
            this._config.thumbnails
    );

    protected readonly _count = computed(() => this.photos().length);

    protected readonly _thumbnails = computed<PhotoViewerThumbnails>(() =>
        this._count() < 2 ? 'none' : this._thumbnailsPlace()
    );
    protected readonly _vertical = computed(
        () => this._thumbnails() === 'start' || this._thumbnails() === 'end'
    );
    /** Whether the strip comes before the stage. */
    protected readonly _stripFirst = computed(
        () => this._thumbnails() === 'top' || this._thumbnails() === 'start'
    );
    protected readonly _perView = computed(() => {
        const perView = this._breakpoint()?.thumbnailsPerView;
        return perView == null ? this.thumbnailsPerView() : thumbnailsPerViewAttribute(perView);
    });
    protected readonly _captions = computed(() => this.captions() ?? this._config.captions);
    protected readonly _indicators = computed(() => this.indicators() ?? this._config.indicators);
    protected readonly _navigation = computed(() => this.navigation() ?? this._config.navigation);
    protected readonly _fit = computed<PhotoViewerFit>(() =>
        this._inFullscreen ? 'contain' : (this.fit() ?? this._config.fit)
    );
    protected readonly _ratio = computed(() =>
        this._inFullscreen ? null : (this.aspectRatio() ?? parseRatio(this._config.aspectRatio))
    );
    protected readonly _expandable = computed(
        () =>
            !this._inFullscreen &&
            this._count() > 0 &&
            (this.fullscreen() ?? this._config.fullscreen)
    );
    private readonly _maxZoom = computed(() =>
        this._fullscreenHost
            ? this._fullscreenHost.settings.maxZoom
            : clampZoom(this.maxZoom() ?? this._config.maxZoom, Infinity)
    );
    protected readonly _zoomable = computed(() => this._inFullscreen && this._maxZoom() > 1);
    /** Whether the photo shown can zoom: it has loaded. */
    private readonly _canZoom = computed(() => {
        const photo = this.photo();
        return this._zoomable() && photo !== null && this._load(photo) === 'loaded';
    });

    /** The photo shown, within the photos. */
    protected readonly _current = computed(() =>
        clamp(this.index(), 0, Math.max(0, this._count() - 1))
    );

    /** The photo shown. */
    readonly photo = computed<Photo | null>(() => this.photos()[this._current()] ?? null);

    protected readonly _zoom = signal(1);
    protected readonly _pan = signal<ZoomPoint>(CENTRE);
    /** Whether the zoom eases, after a button, key or double click rather than a finger. */
    protected readonly _easeZoom = signal(false);
    /** Said as the zoom changes, by a button or a key. */
    protected readonly _zoomStatus = signal('');

    /** Zoom level: 1 fitted, up to the maximum. */
    readonly zoom = this._zoom.asReadonly();
    readonly canZoomIn = computed(() => this._canZoom() && this._zoom() < this._maxZoom());
    readonly canZoomOut = computed(() => this._zoomable() && this._zoom() > 1);

    protected readonly _transform = computed(() => {
        const zoom = this._zoom();
        if (zoom === 1) return null;
        const { x, y } = this._pan();
        return `translate(${x}px, ${y}px) scale(${zoom})`;
    });

    /** Each address's load, once it has settled. */
    private readonly _loads = signal<ReadonlyMap<string, LoadState>>(new Map());

    private _touch: Touch | null = null;
    private _fullscreenRef: PhotoViewerRef | null = null;
    /** Whether full screen is open from here, pausing the slide show here. */
    protected readonly _fullscreenOpen = signal(false);
    /** Whether the user stopped the slide show. */
    private readonly _rotationStopped = signal(false);
    private _destroyed = false;

    constructor() {
        inject(StylesRegistry).register(_A11yStylesLoader);

        const stopObserving = inject(SharedResizeObserver).observe(this._host, () => {
            this._width.set(this._host.clientWidth);
            // Measured for the old size, so the zoom resets.
            if (untracked(this._zoom) > 1) this.resetZoom();
        });

        // A new photo shows fitted.
        effect(() => {
            this._current();
            untracked(() => this._resetZoom(false));
        });

        // The current thumbnail comes into the strip's view.
        effect(() => {
            const index = this._current();
            this._thumbnails();
            this._perView();
            untracked(() =>
                afterNextRender(() => this._revealThumbnail(index), { injector: this._injector })
            );
        });

        if (isDevMode()) {
            effect(() => {
                this.photos().forEach((photo, index) => {
                    if (photo.alt == null) devWarning(missingAltWarning(index));
                });
            });
        }

        // In full screen +, - and 0 zoom, and the arrows move a zoomed photo.
        const keys = (event: KeyboardEvent) => this._onZoomKey(event);
        const keyTarget = this._fullscreenHost?.element ?? null;
        keyTarget?.addEventListener('keydown', keys, true);

        afterNextRender(() => {
            this._width.set(this._host.clientWidth);
            this._readEarlyImages();
            this._warnWithoutName();
        });

        inject(DestroyRef).onDestroy(() => {
            this._destroyed = true;
            stopObserving();
            keyTarget?.removeEventListener('keydown', keys, true);
            this._fullscreenRef?.close();
        });
    }

    /** Goes to the next photo, looping when configured. */
    next(): void {
        this._carousel()?.next();
    }

    /** Goes to the previous photo, looping when configured. */
    previous(): void {
        this._carousel()?.previous();
    }

    /** Goes to a photo, from 0. */
    goTo(index: number): void {
        this._carousel()?.goTo(index);
    }

    /** Whether there is a slide show here: autoplay, several photos, and not in full screen. */
    protected readonly _slideShow = computed(
        () =>
            this.autoplay() !== 0 &&
            this._count() > 1 &&
            (this._inFullscreen || !this._fullscreenOpen())
    );

    /** Whether the slide show plays, as its button shows. */
    protected readonly _playing = computed(() => this._carousel()?.playing() ?? false);

    /** Starts the slide show, as its button does. */
    play(): void {
        this._carousel()?.play();
    }

    /** Stops the slide show, as its button does. */
    pause(): void {
        this._carousel()?.pause();
    }

    /** Shows the photos full screen, then returns to the one it last showed. */
    openFullscreen(): PhotoViewerRef | null {
        if (this._inFullscreen || this._count() === 0) return null;
        if (this._fullscreenRef) return this._fullscreenRef;
        const ref = this._service._open(
            this.photos(),
            {
                index: this._current(),
                ariaLabel: this._host.getAttribute('aria-label') || undefined,
                thumbnails: this._thumbnailsPlace(),
                thumbnailsPerView: 'auto',
                // Full screen letterboxes the photo, so a caption goes under it.
                captions: this._captions() === 'none' ? 'none' : 'below',
                indicators: this._indicators(),
                loop: this.loop(),
                autoplay: this.autoplay(),
                maxZoom: this._maxZoom(),
                captionTemplate: this._captionTemplate(),
                thumbnailTemplate: this._thumbnailTemplate(),
                injector: this._injector
            },
            // A slide show the user stopped stays stopped.
            this._rotationStopped()
        );
        this._fullscreenRef = ref;
        this._fullscreenOpen.set(true);
        this.fullscreenChange.emit(true);
        void ref.closed.then(index => {
            this._fullscreenRef = null;
            this._fullscreenOpen.set(false);
            if (this._destroyed) return;
            this.index.set(index);
            this.fullscreenChange.emit(false);
        });
        return ref;
    }

    /** Zooms in a step, about the middle. */
    zoomIn(): void {
        this._step(1);
    }

    /** Zooms out a step. */
    zoomOut(): void {
        this._step(-1);
    }

    /** Shows the photo fitted again. */
    resetZoom(): void {
        this._resetZoom(true);
    }

    /** Returns a photo's address: its large version in full screen. */
    protected _src(photo: Photo): string {
        return this._inFullscreen ? (photo.fullSrc ?? photo.src) : photo.src;
    }

    /** Versions at other widths, unless full screen shows a large version of its own. */
    protected _srcset(photo: Photo): string | null {
        return this._inFullscreen && photo.fullSrc ? null : (photo.srcset ?? null);
    }

    protected _sizes(photo: Photo): string | null {
        if (!photo.srcset || (this._inFullscreen && photo.fullSrc)) return null;
        return this._inFullscreen ? '100vw' : (photo.sizes ?? null);
    }

    protected _load(photo: Photo): LoadState | 'loading' {
        return this._loads().get(this._src(photo)) ?? 'loading';
    }

    protected _onLoad(photo: Photo, state: LoadState): void {
        const src = this._src(photo);
        if (this._loads().get(src) === state) return;
        this._loads.update(loads => new Map(loads).set(src, state));
    }

    /** Shows the strip's background for a failed thumbnail, not a broken image. */
    protected _thumbnailLoad(photo: Photo): LoadState | 'loading' {
        return this._loads().get(photo.thumbnail ?? photo.src) ?? 'loading';
    }

    protected _onThumbnailError(photo: Photo): void {
        const src = photo.thumbnail ?? photo.src;
        this._loads.update(loads => new Map(loads).set(src, 'error'));
    }

    /** Reads the images the server rendered, which can load or fail before anything listens. */
    private _readEarlyImages(): void {
        const images = this._host.querySelectorAll<HTMLImageElement>(
            '.duc-photo-viewer__image, .duc-photo-viewer__thumbnail-image'
        );
        images.forEach(image => {
            const read =
                image.naturalWidth > 0 && !image.closest('.duc-photo-viewer__frame--loading');
            if (!image.complete || read || !image.src) return;
            // Setting the address again loads it from the cache, and the event comes this time.
            image.src = image.getAttribute('src') ?? '';
        });
    }

    protected _thumbnailLabel(index: number, photo: Photo): string {
        return this._labels.thumbnail(index + 1, this._count(), photo.alt ?? '');
    }

    protected _slideId(index: number): string | null {
        return this._slides()[index]?.id ?? null;
    }

    protected _onSlideChange(change: CarouselSlideChange): void {
        const photo = this.photos()[change.index];
        if (!photo) return;
        this.photoChange.emit({
            index: change.index,
            previousIndex: change.previousIndex,
            photo
        });
    }

    /** The slide show stopped or played again, unless full screen took it over. */
    protected _onRotationChange(playing: boolean): void {
        if (!this._fullscreenOpen()) this._rotationStopped.set(!playing);
    }

    protected _onThumbnail(index: number): void {
        // A user's own choice stops a slide show, per the WAI-ARIA carousel pattern.
        if (this.autoplay()) this._carousel()?.pause();
        this.goTo(index);
    }

    /** The thumbnails' tab list keys, counted from the pressed tab, not the photo shown. */
    protected _onThumbnailKeydown(event: KeyboardEvent, from: number): void {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const count = this._count();
        const rtl = !this._vertical() && this._rtl();
        let index = from;
        switch (event.key) {
            case 'ArrowRight':
                index += rtl ? -1 : 1;
                break;
            case 'ArrowLeft':
                index += rtl ? 1 : -1;
                break;
            case 'ArrowDown':
                index += 1;
                break;
            case 'ArrowUp':
                index -= 1;
                break;
            case 'Home':
                index = 0;
                break;
            case 'End':
                index = count - 1;
                break;
            default:
                return;
        }
        event.preventDefault();
        index = (index + count) % count;
        this._onThumbnail(index);
        // At once, so a quick second press counts from the new tab.
        this._host.querySelectorAll<HTMLElement>('.duc-photo-viewer__thumbnail')[index]?.focus();
    }

    /** A press on the photo opens full screen, where it may. */
    protected _onFrameClick(event: MouseEvent): void {
        if (this._expandable() && !this._inCaption(event)) this.openFullscreen();
    }

    /** Whether an event is for a control in the caption over the photo, and not for the photo. */
    private _inCaption(event: Event): boolean {
        return isElement(event.target) && event.target.closest('figcaption') !== null;
    }

    protected _onFrameDoubleClick(event: MouseEvent, index: number): void {
        if (!this._canZoom() || index !== this._current() || this._inCaption(event)) return;
        event.preventDefault();
        if (this._zoom() > 1) {
            this._resetZoom(true);
            return;
        }
        const at = this._pointIn(event, index);
        this._zoomTo(Math.min(DOUBLE_TAP_ZOOM, this._maxZoom()), at, true);
    }

    protected _onFrameWheel(event: WheelEvent, index: number): void {
        if (!this._canZoom() || index !== this._current()) return;
        if (event.ctrlKey || event.metaKey) {
            // A trackpad's pinch, or the wheel with Control held: zoom at the pointer.
            event.preventDefault();
            event.stopPropagation();
            this._zoomTo(
                wheelZoom(this._zoom(), event.deltaY, this._maxZoom()),
                this._pointIn(event, index),
                false
            );
            return;
        }
        if (this._zoom() === 1) return;
        // Zoomed, the wheel moves the photo, not on to the next one.
        event.preventDefault();
        event.stopPropagation();
        this._panBy(-event.deltaX, -event.deltaY, index, false);
    }

    protected _onFramePointerDown(event: PointerEvent, index: number): void {
        if (!this._canZoom() || index !== this._current() || this._inCaption(event)) return;
        // The first pointer down starts afresh, dropping any lost pointers.
        if (event.isPrimary || !this._touch) {
            this._touch = {
                pointers: new Map<number, ZoomPoint>(),
                claimed: false,
                startZoom: 1,
                startPan: CENTRE,
                startSpread: 0,
                startCentre: CENTRE
            };
        }
        const touch = this._touch;
        touch.pointers.set(event.pointerId, this._pointIn(event, index));
        // One pointer on a fitted photo is the carousel's.
        if (touch.pointers.size < 2 && this._zoom() === 1) return;
        touch.claimed = true;
        this._restart(touch);
        event.stopPropagation();
        if (event.pointerType === 'mouse') event.preventDefault();
        try {
            (event.currentTarget as Element | null)?.setPointerCapture?.(event.pointerId);
        } catch {
            // A pointer no longer active: the gesture runs uncaptured.
        }
    }

    protected _onFramePointerMove(event: PointerEvent, index: number): void {
        const touch = this._touch;
        if (!touch?.pointers.has(event.pointerId)) return;
        touch.pointers.set(event.pointerId, this._pointIn(event, index));
        if (!touch.claimed) return;
        event.stopPropagation();
        const points = [...touch.pointers.values()];
        const [first, second] = points;
        if (!first) return;
        if (second && touch.startSpread > 0) {
            const centre = midpoint(first, second);
            const zoom = clampZoom(
                (touch.startZoom * spread(first, second)) / touch.startSpread,
                this._maxZoom()
            );
            // The point under the fingers' start stays under their centre as they spread.
            const pan = zoomAt(touch.startPan, touch.startZoom, zoom, touch.startCentre);
            this._set(
                zoom,
                {
                    x: pan.x + centre.x - touch.startCentre.x,
                    y: pan.y + centre.y - touch.startCentre.y
                },
                index,
                false
            );
            return;
        }
        this._set(
            this._zoom(),
            {
                x: touch.startPan.x + first.x - touch.startCentre.x,
                y: touch.startPan.y + first.y - touch.startCentre.y
            },
            index,
            false
        );
    }

    protected _onFramePointerUp(event: PointerEvent): void {
        const touch = this._touch;
        if (!touch?.pointers.delete(event.pointerId)) return;
        if (!touch.claimed) {
            if (touch.pointers.size === 0) this._touch = null;
            return;
        }
        event.stopPropagation();
        if (touch.pointers.size === 0) {
            this._touch = null;
            // A pinch released near fitted rests fitted.
            if (this._zoom() < 1.05) this._resetZoom(true);
            return;
        }
        this._restart(touch);
    }

    /** The current photo's frame: where its image is, and the size it is drawn at. */
    private _frame(index: number): { element: HTMLElement; box: ZoomBox; content: ZoomBox } | null {
        const element = this._slides()[index]?._element.querySelector<HTMLElement>(
            '.duc-photo-viewer__frame'
        );
        if (!element) return null;
        const box = { width: element.clientWidth, height: element.clientHeight };
        const image = element.querySelector('img');
        const natural =
            image && image.naturalWidth > 0
                ? { width: image.naturalWidth, height: image.naturalHeight }
                : null;
        return { element, box, content: fittedSize(box, natural) };
    }

    /** A pointer's place on a frame, from its centre. */
    private _pointIn(event: MouseEvent, index: number): ZoomPoint {
        const element = this._frame(index)?.element;
        if (!element) return CENTRE;
        const rect = element.getBoundingClientRect();
        return {
            x: event.clientX - rect.left - rect.width / 2,
            y: event.clientY - rect.top - rect.height / 2
        };
    }

    /** Resets the gesture's start when a finger joins or leaves. */
    private _restart(touch: Touch): void {
        const [first, second] = [...touch.pointers.values()];
        touch.startZoom = this._zoom();
        touch.startPan = this._pan();
        touch.startSpread = first && second ? spread(first, second) : 0;
        touch.startCentre = first && second ? midpoint(first, second) : (first ?? CENTRE);
    }

    private _step(direction: 1 | -1): void {
        if (!this._canZoom()) return;
        this._zoomTo(stepZoom(this._zoom(), direction, this._maxZoom()), CENTRE, true);
        this._zoomStatus.set(this._labels.zoomLevel(Math.round(this._zoom() * 100)));
    }

    /** Zooms to a level, keeping the point at `at` where it is. */
    private _zoomTo(next: number, at: ZoomPoint, ease: boolean): void {
        const index = this._current();
        const zoom = this._zoom();
        const target = clampZoom(next, this._maxZoom());
        this._set(target, zoomAt(this._pan(), zoom, target, at), index, ease);
    }

    private _panBy(deltaX: number, deltaY: number, index: number, ease: boolean): void {
        const pan = this._pan();
        this._set(this._zoom(), { x: pan.x + deltaX, y: pan.y + deltaY }, index, ease);
    }

    /** Sets the zoom and the offset, kept within the photo's reach. */
    private _set(zoom: number, pan: ZoomPoint, index: number, ease: boolean): void {
        const frame = this._frame(index);
        // Zooming in is the user's move, so a slide show stops.
        if (zoom > 1 && this._zoom() === 1 && this.autoplay()) this._carousel()?.pause();
        this._easeZoom.set(ease && this._animations.animate());
        this._zoom.set(zoom);
        this._pan.set(frame && zoom > 1 ? clampPan(pan, zoom, frame.box, frame.content) : CENTRE);
    }

    private _resetZoom(ease: boolean): void {
        this._touch = null;
        this._easeZoom.set(ease && this._animations.animate());
        this._zoom.set(1);
        this._pan.set(CENTRE);
    }

    /** Zoom and pan keys; Escape zooms out before it closes. */
    private _onZoomKey(event: KeyboardEvent): void {
        if (
            !this._zoomable() ||
            event.defaultPrevented ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey
        ) {
            return;
        }
        const target = event.target as HTMLElement | null;
        if (target?.closest?.(OWN_KEYS)) return;
        switch (event.key) {
            case '+':
            case '=':
                this.zoomIn();
                break;
            case '-':
            case '_':
                this.zoomOut();
                break;
            case '0':
                if (this._zoom() === 1) return;
                this.resetZoom();
                this._zoomStatus.set(this._labels.zoomLevel(100));
                break;
            case 'Escape':
                // Zoomed, Escape resets to fitted; fitted, a new press closes full screen.
                if (this._zoom() > 1) {
                    this.resetZoom();
                    this._zoomStatus.set(this._labels.zoomLevel(100));
                } else if (!event.repeat) {
                    return;
                }
                event.stopPropagation();
                break;
            case 'ArrowLeft':
            case 'ArrowRight':
            case 'ArrowUp':
            case 'ArrowDown': {
                if (this._zoom() === 1 || target?.closest?.(OWN_ARROWS)) return;
                const frame = this._frame(this._current());
                if (!frame) return;
                const stepX = frame.box.width * PAN_STEP;
                const stepY = frame.box.height * PAN_STEP;
                // The photo moves opposite to the view, as a scroll does.
                const [deltaX, deltaY] =
                    event.key === 'ArrowLeft'
                        ? [stepX, 0]
                        : event.key === 'ArrowRight'
                          ? [-stepX, 0]
                          : event.key === 'ArrowUp'
                            ? [0, stepY]
                            : [0, -stepY];
                this._panBy(deltaX, deltaY, this._current(), true);
                event.stopPropagation();
                break;
            }
            default:
                return;
        }
        event.preventDefault();
    }

    /** Scrolls the strip to centre the current thumbnail. */
    private _revealThumbnail(index: number): void {
        const strip = this._strip()?.nativeElement;
        const thumbnail = strip?.querySelectorAll<HTMLElement>('.duc-photo-viewer__thumbnail')[
            index
        ];
        if (!strip || !thumbnail) return;
        const behavior = this._animations.scrollBehavior();
        const frame = strip.getBoundingClientRect();
        const rect = thumbnail.getBoundingClientRect();
        // The distances are as drawn, so a scaled viewer's are brought back to its own pixels.
        const scale = drawnScale(strip, this._vertical(), frame);
        if (this._vertical()) {
            const away = rect.top - frame.top - (frame.height - rect.height) / 2;
            const top = strip.scrollTop + away / scale;
            strip.scrollTo?.({ top, behavior });
        } else {
            const away = rect.left - frame.left - (frame.width - rect.width) / 2;
            const left = strip.scrollLeft + away / scale;
            strip.scrollTo?.({ left, behavior });
        }
    }

    private _rtl(): boolean {
        return this._browser && getDirection(this._host) === 'rtl';
    }

    private _warnWithoutName(): void {
        if (!isDevMode() || this._inFullscreen) return;
        if (this._host.hasAttribute('aria-label') || this._host.hasAttribute('aria-labelledby')) {
            return;
        }
        devWarning(unnamedPhotoViewerWarning());
    }
}
