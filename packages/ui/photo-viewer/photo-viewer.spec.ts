import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    installResizeObserverMock,
    resize,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { PhotoViewer } from './photo-viewer';
import { providePhotoViewerConfig, providePhotoViewerLabels } from './photo-viewer-config';
import { PhotoViewerModule } from './photo-viewer-module';
import {
    Photo,
    PhotoViewerBreakpoints,
    PhotoViewerCaptions,
    PhotoViewerChange,
    PhotoViewerThumbnails,
    PhotoViewerThumbnailsPerView
} from './photo-viewer-types';

const PHOTOS: readonly Photo[] = [
    {
        src: 'a.jpg',
        alt: 'Lake at dawn',
        title: 'Naivasha',
        description: 'Flamingos at first light'
    },
    { src: 'b.jpg', alt: 'Gorge walls', thumbnail: 'b-small.jpg', title: 'Hell’s Gate' },
    {
        src: 'c.jpg',
        alt: 'Snow on the peak',
        srcset: 'c-800.jpg 800w, c-1600.jpg 1600w',
        sizes: '50vw'
    },
    { src: 'd.jpg', alt: 'Old town doors', fullSrc: 'd-large.jpg' }
];

@Component({
    imports: [PhotoViewerModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-photo-viewer
            [attr.aria-label]="name()"
            [photos]="photos()"
            [(index)]="index"
            [thumbnails]="thumbnails()"
            [thumbnailsPerView]="perView()"
            [breakpoints]="breakpoints()"
            [captions]="captions()"
            [fullscreen]="fullscreen()"
            (photoChange)="changes.push($event)"
            (fullscreenChange)="opened.push($event)"
        >
            @if (customCaption()) {
                <ng-template photoViewerCaption let-photo let-at="index" let-count="count">
                    <span class="custom-caption">{{ photo.alt }} · {{ at + 1 }}/{{ count }}</span>
                </ng-template>
            }
            @if (customThumbnail()) {
                <ng-template photoViewerThumbnail let-photo let-current="current">
                    <span class="custom-thumb" [class.on]="current">{{ photo.alt }}</span>
                </ng-template>
            }
        </durusu-photo-viewer>
    `
})
class Host {
    readonly name = signal<string | null>('Trip');
    readonly photos = signal<readonly Photo[]>(PHOTOS);
    readonly index = signal(0);
    readonly thumbnails = signal<PhotoViewerThumbnails | undefined>(undefined);
    readonly perView = signal<PhotoViewerThumbnailsPerView>('auto');
    readonly breakpoints = signal<PhotoViewerBreakpoints | null>(null);
    readonly captions = signal<PhotoViewerCaptions | undefined>(undefined);
    readonly fullscreen = signal<boolean | undefined>(undefined);
    readonly customCaption = signal(false);
    readonly customThumbnail = signal(false);
    readonly changes: PhotoViewerChange[] = [];
    readonly opened: boolean[] = [];
}

let fixture: ComponentFixture<Host>;
let host: Host;

async function create(providers: unknown[] = []): Promise<void> {
    TestBed.configureTestingModule({ providers: providers as never[] });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement);
    await settle();
}

async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
}

const viewer = () => fixture.nativeElement.querySelector('durusu-photo-viewer') as HTMLElement;
const instance = () => fixture.debugElement.children[0]?.componentInstance as PhotoViewer;
const thumbs = () => [...viewer().querySelectorAll<HTMLElement>('.duc-photo-viewer__thumbnail')];
const strip = () => viewer().querySelector<HTMLElement>('.duc-photo-viewer__thumbnails');
const key = (target: HTMLElement, name: string) =>
    target.dispatchEvent(
        new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
    );

beforeEach(() => installResizeObserverMock());
afterEach(() => {
    vi.restoreAllMocks();
    uninstallResizeObserverMock();
    document.body.replaceChildren();
});

describe('PhotoViewer', () => {
    it('is a named region holding a carousel of the photos, one slide each', async () => {
        await create();
        expect(viewer().getAttribute('role')).toBe('region');
        expect(viewer().getAttribute('aria-label')).toBe('Trip');
        const carousel = viewer().querySelector('durusu-carousel');
        expect(carousel?.getAttribute('aria-label')).toBe('Photos');
        // One region, the viewer: the row inside is a group.
        expect(carousel?.getAttribute('role')).toBe('group');
        const slides = viewer().querySelectorAll('durusu-carousel-slide');
        expect(slides.length).toBe(4);
        expect(slides[0]?.getAttribute('aria-roledescription')).toBe('photo');
        expect(slides[0]?.getAttribute('aria-label')).toBe('1 / 4');
    });

    it('speaks the viewer’s words through the carousel', async () => {
        await create([
            providePhotoViewerLabels({ previous: 'Photo précédente', next: 'Photo suivante' })
        ]);
        const buttons = [...viewer().querySelectorAll('.duc-carousel__navigation')];
        expect(buttons.map(button => button.getAttribute('aria-label'))).toEqual([
            'Photo précédente',
            'Photo suivante'
        ]);
        expect(viewer().querySelector('.duc-carousel [aria-live]')?.textContent).toBe(
            'Photo 1 of 4'
        );
    });

    it('shows the first photos’ images, alt and srcset, and leaves the far ones for later', async () => {
        await create();
        const images = [...viewer().querySelectorAll<HTMLImageElement>('.duc-photo-viewer__image')];
        // The carousel renders a slide's content once it comes within one of the view.
        expect(images.map(image => image.getAttribute('src'))).toEqual(['a.jpg', 'b.jpg']);
        expect(images[0]?.alt).toBe('Lake at dawn');
        host.index.set(2);
        await settle();
        const third = viewer().querySelector<HTMLImageElement>('img[src="c.jpg"]');
        expect(third?.getAttribute('srcset')).toBe('c-800.jpg 800w, c-1600.jpg 1600w');
        expect(third?.getAttribute('sizes')).toBe('50vw');
    });

    it('stands a placeholder in while a photo loads, and a message where it fails', async () => {
        await create();
        const frames = () => [
            ...viewer().querySelectorAll<HTMLElement>('.duc-photo-viewer__frame')
        ];
        expect(frames()[0]?.getAttribute('aria-busy')).toBe('true');
        expect(frames()[0]?.querySelector('durusu-skeleton')).not.toBeNull();
        frames()[0]?.querySelector('img')?.dispatchEvent(new Event('load'));
        await settle();
        expect(frames()[0]?.getAttribute('aria-busy')).toBeNull();
        expect(frames()[0]?.querySelector('durusu-skeleton')).toBeNull();
        frames()[1]?.querySelector('img')?.dispatchEvent(new Event('error'));
        await settle();
        expect(frames()[1]?.querySelector('img')).toBeNull();
        expect(frames()[1]?.textContent).toContain('This photo could not be loaded');
    });

    it('draws the thumbnails as a tab list, a tab a photo, the current one selected', async () => {
        await create();
        expect(strip()?.getAttribute('role')).toBe('tablist');
        expect(strip()?.getAttribute('aria-label')).toBe('Choose photo');
        expect(strip()?.getAttribute('aria-orientation')).toBe('horizontal');
        expect(thumbs().map(tab => tab.getAttribute('aria-selected'))).toEqual([
            'true',
            'false',
            'false',
            'false'
        ]);
        expect(thumbs().map(tab => tab.tabIndex)).toEqual([0, -1, -1, -1]);
        expect(thumbs()[1]?.getAttribute('aria-label')).toBe('Gorge walls, 2 of 4');
        const slide = viewer().querySelectorAll('durusu-carousel-slide')[1];
        expect(thumbs()[1]?.getAttribute('aria-controls')).toBe(slide?.id);
        // Its own small version where it has one.
        expect(thumbs()[1]?.querySelector('img')?.getAttribute('src')).toBe('b-small.jpg');
        expect(thumbs()[0]?.querySelector('img')?.getAttribute('alt')).toBe('');
    });

    it('goes to a photo from its thumbnail, two-way', async () => {
        await create();
        thumbs()[2]?.click();
        await settle();
        expect(host.index()).toBe(2);
        expect(thumbs()[2]?.getAttribute('aria-selected')).toBe('true');
        host.index.set(1);
        await settle();
        expect(thumbs()[1]?.classList).toContain('duc-photo-viewer__thumbnail--current');
    });

    it('moves along the thumbnails with the arrows, Home and End, wrapping', async () => {
        await create();
        const first = thumbs()[0];
        first?.focus();
        if (first) key(first, 'ArrowRight');
        await settle();
        expect(host.index()).toBe(1);
        expect(document.activeElement).toBe(thumbs()[1]);
        const second = thumbs()[1];
        if (second) key(second, 'End');
        await settle();
        expect(host.index()).toBe(3);
        const last = thumbs()[3];
        if (last) key(last, 'ArrowRight');
        await settle();
        expect(host.index()).toBe(0);
        const back = thumbs()[0];
        if (back) key(back, 'ArrowLeft');
        await settle();
        expect(host.index()).toBe(3);
        // Quick presses count from the tab focused, before the photo has come to rest.
        const start = thumbs()[0];
        start?.focus();
        if (start) key(start, 'ArrowRight');
        const now = document.activeElement;
        if (now instanceof HTMLElement) key(now, 'ArrowRight');
        await settle();
        expect(host.index()).toBe(2);
        expect(document.activeElement).toBe(thumbs()[2]);
    });

    it('places the strip on any side, drawn first where it comes first', async () => {
        await create();
        const order = () =>
            [...viewer().children].map(child =>
                child.classList.contains('duc-photo-viewer__thumbnails')
                    ? 'strip'
                    : child.classList[0]
            );
        expect(order()[0]).toBe('duc-photo-viewer__stage');
        for (const [place, first] of [
            ['top', 'strip'],
            ['start', 'strip'],
            ['end', 'duc-photo-viewer__stage']
        ] as const) {
            host.thumbnails.set(place);
            await settle();
            expect(viewer().classList).toContain(`duc-photo-viewer--thumbnails-${place}`);
            expect(order()[0]).toBe(first);
        }
        expect(strip()?.getAttribute('aria-orientation')).toBe('vertical');
        host.thumbnails.set('none');
        await settle();
        expect(strip()).toBeNull();
    });

    it('drops the strip for a single photo, and says so when there are none', async () => {
        await create();
        host.photos.set(PHOTOS.slice(0, 1));
        await settle();
        expect(strip()).toBeNull();
        host.photos.set([]);
        await settle();
        expect(viewer().querySelector('.duc-photo-viewer__empty')?.textContent).toBe('No photos');
        expect(viewer().querySelector('durusu-carousel')).toBeNull();
    });

    it('fits so many thumbnails to a view, and takes its breakpoints by its own width', async () => {
        await create();
        host.perView.set(3);
        await settle();
        expect(viewer().classList).toContain('duc-photo-viewer--per-view');
        expect(viewer().style.getPropertyValue('--_thumbnails-per-view')).toBe('3');
        host.breakpoints.set({
            0: { thumbnails: 'bottom' },
            700: { thumbnails: 'end', thumbnailsPerView: 'auto' }
        });
        await settle();
        Object.defineProperty(viewer(), 'clientWidth', { configurable: true, value: 900 });
        resize(viewer());
        await settle();
        expect(viewer().classList).toContain('duc-photo-viewer--thumbnails-end');
        expect(viewer().classList).not.toContain('duc-photo-viewer--per-view');
        Object.defineProperty(viewer(), 'clientWidth', { configurable: true, value: 500 });
        resize(viewer());
        await settle();
        expect(viewer().classList).toContain('duc-photo-viewer--thumbnails-bottom');
    });

    it('captions the photo shown under it, over its foot, or not at all', async () => {
        await create();
        const below = () => viewer().querySelector('.duc-photo-viewer__caption--below');
        expect(below()?.querySelector('.duc-photo-viewer__caption-title')?.textContent).toBe(
            'Naivasha'
        );
        expect(below()?.textContent).toContain('Flamingos at first light');
        host.index.set(1);
        await settle();
        expect(below()?.textContent).toContain('Hell’s Gate');
        expect(below()?.querySelector('.duc-photo-viewer__caption-description')).toBeNull();
        host.captions.set('overlay');
        await settle();
        expect(below()).toBeNull();
        const overlays = viewer().querySelectorAll('figcaption.duc-photo-viewer__caption--overlay');
        expect(overlays.length).toBeGreaterThan(0);
        expect(overlays[0]?.closest('figure')).not.toBeNull();
        host.captions.set('none');
        await settle();
        expect(viewer().querySelector('.duc-photo-viewer__caption')).toBeNull();
    });

    it('draws captions and thumbnails your way', async () => {
        await create();
        host.customCaption.set(true);
        host.customThumbnail.set(true);
        await settle();
        expect(viewer().querySelector('.custom-caption')?.textContent).toBe('Lake at dawn · 1/4');
        const custom = [...viewer().querySelectorAll('.custom-thumb')];
        expect(custom.length).toBe(4);
        expect(custom[0]?.classList).toContain('on');
        // The viewer keeps the tab around it.
        expect(custom[1]?.closest('[role="tab"]')?.getAttribute('aria-label')).toBe(
            'Gorge walls, 2 of 4'
        );
    });

    it('emits photoChange once it comes to rest on a new photo', async () => {
        await create();
        instance().next();
        await new Promise(resolve => setTimeout(resolve, 0));
        await settle();
        expect(host.index()).toBe(1);
        expect(host.changes.slice(-1)[0]).toEqual(
            expect.objectContaining({ index: 1, previousIndex: 0, photo: PHOTOS[1] })
        );
    });

    it('offers full screen with a button over the stage, unless told not to', async () => {
        await create();
        const button = () => viewer().querySelector<HTMLButtonElement>('.duc-photo-viewer__expand');
        expect(button()?.getAttribute('aria-label')).toBe('View full screen');
        expect(button()?.getAttribute('aria-haspopup')).toBe('dialog');
        host.fullscreen.set(false);
        await settle();
        expect(button()).toBeNull();
        host.fullscreen.set(undefined);
        await settle();
        expect(button()).not.toBeNull();
    });

    it('takes its defaults from the config', async () => {
        await create([
            providePhotoViewerConfig({
                thumbnails: 'start',
                captions: 'none',
                fullscreen: false,
                aspectRatio: '16 / 9'
            })
        ]);
        expect(viewer().classList).toContain('duc-photo-viewer--thumbnails-start');
        expect(viewer().querySelector('.duc-photo-viewer__caption')).toBeNull();
        expect(viewer().querySelector('.duc-photo-viewer__expand')).toBeNull();
        expect(viewer().style.getPropertyValue('--_ratio')).toBe('16 / 9');
    });

    it('opens full screen by a press on the photo, not on a control in the caption over it', async () => {
        await create();
        host.captions.set('overlay');
        host.customCaption.set(true);
        await settle();
        const caption = viewer().querySelector<HTMLElement>('.custom-caption');
        caption?.click();
        await settle();
        expect(host.opened).toEqual([]);
        viewer().querySelector<HTMLElement>('.duc-photo-viewer__image')?.click();
        await settle();
        expect(host.opened).toEqual([true]);
    });

    it('reads images that finished before it listened', async () => {
        vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
        const sources = vi.spyOn(HTMLImageElement.prototype, 'src', 'set');
        await create();
        // Set once by the template, then again, so the load event comes to a listener.
        expect(sources.mock.calls.filter(([src]) => src === 'a.jpg').length).toBeGreaterThan(1);
    });

    it('reads unusable values as the config’s, and a shape in any way of writing it', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        await create([providePhotoViewerConfig({ aspectRatio: '4:3' })]);
        expect(viewer().style.getPropertyValue('--_ratio')).toBe('4 / 3');
        host.thumbnails.set('left' as PhotoViewerThumbnails);
        host.captions.set('above' as PhotoViewerCaptions);
        host.perView.set(0);
        host.breakpoints.set({
            0: { thumbnails: 'right' as PhotoViewerThumbnails, thumbnailsPerView: Number.NaN }
        });
        await settle();
        expect(viewer().classList).toContain('duc-photo-viewer--thumbnails-bottom');
        expect(viewer().classList).not.toContain('duc-photo-viewer--per-view');
        expect(viewer().querySelector('.duc-photo-viewer__caption--below')).not.toBeNull();
    });

    it('warns in development when it has no name', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        TestBed.configureTestingModule({});
        fixture = TestBed.createComponent(Host);
        fixture.componentInstance.name.set(null);
        document.body.appendChild(fixture.nativeElement);
        await settle();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('aria-label'));
    });
});
