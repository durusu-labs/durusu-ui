import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    createPointerEvent,
    installResizeObserverMock,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { provideMotionConfig } from '@durusu/base/motion';
import { PhotoViewer } from './photo-viewer';
import { providePhotoViewerConfig } from './photo-viewer-config';
import { PhotoViewerRef, PhotoViewerService } from './photo-viewer-service';
import { Photo } from './photo-viewer-types';
import { PhotoViewerModule } from './photo-viewer-module';

const PHOTOS: readonly Photo[] = [
    { src: 'a.jpg', alt: 'Lake at dawn', title: 'Naivasha' },
    { src: 'b.jpg', alt: 'Gorge walls', fullSrc: 'b-large.jpg', srcset: 'b-1.jpg 1x' },
    { src: 'c.jpg', alt: 'Snow on the peak' }
];

@Component({
    imports: [PhotoViewerModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-photo-viewer
            aria-label="Trip"
            [photos]="photos"
            [(index)]="index"
            [autoplay]="autoplay()"
            (fullscreenChange)="opened.push($event)"
        />
    `
})
class Host {
    readonly photos = PHOTOS;
    readonly index = signal(1);
    readonly autoplay = signal(0);
    readonly opened: boolean[] = [];
}

let fixture: ComponentFixture<Host>;

async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
}

async function create(providers: unknown[] = []): Promise<void> {
    TestBed.configureTestingModule({
        providers: [provideMotionConfig({ animationsDisabled: true }), ...(providers as never[])]
    });
    fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    await settle();
}

const screen = () =>
    document.querySelector<HTMLElement>('durusu-photo-viewer-fullscreen-container');
/** Presses the slide show's button of the viewer on the page. */
const toggleRotation = () =>
    (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLElement>('.duc-photo-viewer__slide-show')
        ?.click();

const fullViewer = () => screen()?.querySelector<HTMLElement>('durusu-photo-viewer') ?? null;
const inline = () =>
    fixture.debugElement.query(debug => debug.name === 'durusu-photo-viewer')
        .componentInstance as PhotoViewer;
const button = (name: string) =>
    screen()?.querySelector<HTMLButtonElement>(`.duc-photo-viewer-fullscreen__${name}`) ?? null;
const key = (target: Element, name: string) => {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
};

/** Sizes the full-screen frame and its photo, and loads it, as a browser would. */
function lay(frame: HTMLElement, width = 800, height = 600): void {
    Object.defineProperty(frame, 'clientWidth', { configurable: true, value: width });
    Object.defineProperty(frame, 'clientHeight', { configurable: true, value: height });
    frame.getBoundingClientRect = () => new DOMRect(0, 0, width, height);
    const image = frame.querySelector('img');
    if (image) {
        Object.defineProperty(image, 'naturalWidth', { configurable: true, value: 1600 });
        Object.defineProperty(image, 'naturalHeight', { configurable: true, value: 1200 });
        image.dispatchEvent(new Event('load'));
    }
}

/** A finger on the frame, by its id; the first down is the primary one. */
const finger = (frame: Element, type: string, id: number, x: number, y = 300) => {
    const event = createPointerEvent(type, x, y, {
        pointerId: id,
        pointerType: 'touch',
        isPrimary: id === 1
    });
    frame.dispatchEvent(event);
    return event;
};

const rotationLabel = (root: Element | null | undefined) =>
    root?.querySelector('.duc-photo-viewer__slide-show')?.getAttribute('aria-label') ?? null;

const currentFrame = () => {
    const slides = fullViewer()?.querySelectorAll('durusu-carousel-slide');
    const index =
        Number(
            fullViewer()
                ?.querySelector('.duc-photo-viewer__thumbnail--current')
                ?.getAttribute('aria-label')
                ?.match(/(\d+) of/)?.[1] ?? 1
        ) - 1;
    return slides?.[index]?.querySelector<HTMLElement>('.duc-photo-viewer__frame') ?? null;
};

beforeEach(() => installResizeObserverMock());
afterEach(() => {
    vi.restoreAllMocks();
    uninstallResizeObserverMock();
    document.body.replaceChildren();
});

describe('PhotoViewer full screen', () => {
    it('opens from the button as a dialog named as the viewer, on the photo shown', async () => {
        await create();
        fixture.nativeElement.querySelector('.duc-photo-viewer__expand')?.click();
        await settle();
        expect(screen()?.getAttribute('role')).toBe('dialog');
        expect(screen()?.getAttribute('aria-modal')).toBe('true');
        expect(screen()?.getAttribute('aria-label')).toBe('Trip');
        // Named once: the dialog is the landmark, so the viewer isn't a region.
        expect(fullViewer()?.getAttribute('role')).toBeNull();
        expect(fullViewer()?.getAttribute('aria-label')).toBeNull();
        expect(screen()?.classList).toContain('duc-photo-viewer-fullscreen--dark');
        expect(fullViewer()?.classList).toContain('duc-photo-viewer--fullscreen');
        expect(
            screen()?.querySelector('.duc-photo-viewer-fullscreen__counter')?.textContent?.trim()
        ).toBe('2 / 3');
        expect(fixture.componentInstance.opened).toEqual([true]);
        // Its large version, not offered at other widths.
        const image = fullViewer()?.querySelector<HTMLImageElement>('img[src="b-large.jpg"]');
        expect(image).not.toBeNull();
        expect(image?.getAttribute('srcset')).toBeNull();
        // No full-screen button inside full screen.
        expect(fullViewer()?.querySelector('.duc-photo-viewer__expand')).toBeNull();
    });

    it('opens on a press of the photo', async () => {
        await create();
        fixture.nativeElement.querySelector('.duc-photo-viewer__frame')?.click();
        await settle();
        expect(screen()).not.toBeNull();
    });

    it('closes from its button, and the viewer goes on from the photo it showed last', async () => {
        await create();
        const ref = inline().openFullscreen();
        await settle();
        expect(ref).toBeInstanceOf(PhotoViewerRef);
        fullViewer()?.querySelectorAll<HTMLElement>('.duc-photo-viewer__thumbnail')[2]?.click();
        await settle();
        expect(ref?.index()).toBe(2);
        button('close')?.click();
        await settle();
        await ref?.closed;
        await settle();
        expect(screen()).toBeNull();
        expect(fixture.componentInstance.index()).toBe(2);
        expect(fixture.componentInstance.opened).toEqual([true, false]);
    });

    it('closes on Escape', async () => {
        await create();
        const ref = inline().openFullscreen();
        await settle();
        const target = fullViewer();
        if (target) key(target, 'Escape');
        await settle();
        await expect(ref?.closed).resolves.toBe(1);
    });

    it('zooms in and out from its bar, the buttons stopping at the ends', async () => {
        await create();
        inline().openFullscreen();
        await settle();
        const zoomIn = button('zoom-in');
        const zoomOut = button('zoom-out');
        expect(zoomIn?.getAttribute('aria-label')).toBe('Zoom in');
        expect(zoomOut?.getAttribute('aria-disabled')).toBe('true');
        const frame = currentFrame();
        if (frame) lay(frame);
        await settle();
        zoomIn?.click();
        await settle();
        expect(fullViewer()?.classList).toContain('duc-photo-viewer--zoomed');
        expect(frame?.querySelector('img')?.style.transform).toMatch(
            /^translate\(0px(, 0px)?\) scale\(1\.5\)$/
        );
        expect(
            fullViewer()?.querySelector('[aria-live="polite"]:not(.duc-carousel *)')?.textContent
        ).toBe('Zoom 150%');
        for (let step = 0; step < 4; step++) zoomIn?.click();
        await settle();
        expect(frame?.querySelector('img')?.style.transform).toContain('scale(4)');
        expect(zoomIn?.getAttribute('aria-disabled')).toBe('true');
        zoomOut?.click();
        await settle();
        expect(frame?.querySelector('img')?.style.transform).toContain('scale(2.6666');
    });

    it('zooms on +, - and 0, and moves a zoomed photo with the arrows rather than leaving it', async () => {
        await create();
        const ref = inline().openFullscreen();
        await settle();
        const frame = currentFrame();
        if (frame) lay(frame);
        const target = fullViewer()?.querySelector<HTMLElement>('.duc-carousel__viewport');
        if (!target || !frame) throw new Error('no viewport');
        key(target, '+');
        key(target, '+');
        await settle();
        // 2.25 times an 800 x 600 photo in an 800 x 600 frame reaches 500 across and 375 down.
        const moved = key(target, 'ArrowRight');
        await settle();
        expect(moved.defaultPrevented).toBe(true);
        expect(frame.querySelector('img')?.style.transform).toMatch(
            /^translate\(-80px(, 0px)?\) scale\(2\.25\)$/
        );
        expect(ref?.index()).toBe(1);
        key(target, '-');
        await settle();
        expect(frame.querySelector('img')?.style.transform).toMatch(
            /^translate\(-53\.33\d*px(, 0px)?\) scale\(1\.5\)$/
        );
        key(target, '0');
        await settle();
        expect(frame.querySelector('img')?.style.transform).toBe('');
        expect(fullViewer()?.classList).not.toContain('duc-photo-viewer--zoomed');
    });

    it('zooms at the pointer on a double click, and back to fitted on another', async () => {
        await create();
        inline().openFullscreen();
        await settle();
        const frame = currentFrame();
        if (!frame) throw new Error('no frame');
        lay(frame);
        frame.dispatchEvent(
            new MouseEvent('dblclick', { bubbles: true, clientX: 600, clientY: 300 })
        );
        await settle();
        // Twice, about a point 200px right of the centre: the photo moves 200px left.
        expect(frame.querySelector('img')?.style.transform).toMatch(
            /^translate\(-200px(, 0px)?\) scale\(2\)$/
        );
        frame.dispatchEvent(
            new MouseEvent('dblclick', { bubbles: true, clientX: 600, clientY: 300 })
        );
        await settle();
        expect(frame.querySelector('img')?.style.transform).toBe('');
    });

    it('zooms on a pinch of the trackpad, and pans a zoomed photo with the wheel', async () => {
        await create();
        inline().openFullscreen();
        await settle();
        const frame = currentFrame();
        if (!frame) throw new Error('no frame');
        lay(frame);
        const pinch = new WheelEvent('wheel', {
            bubbles: true,
            cancelable: true,
            ctrlKey: true,
            deltaY: -50,
            clientX: 400,
            clientY: 300
        });
        frame.dispatchEvent(pinch);
        await settle();
        expect(pinch.defaultPrevented).toBe(true);
        expect(frame.querySelector('img')?.style.transform).toContain(
            `scale(${Math.exp(0.5)}`.slice(0, 12)
        );
        const wheel = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 40 });
        frame.dispatchEvent(wheel);
        await settle();
        expect(wheel.defaultPrevented).toBe(true);
        expect(frame.querySelector('img')?.style.transform).toMatch(/translate\(0px, -40px\)/);
    });

    it('shows a new photo fitted', async () => {
        await create();
        const ref = inline().openFullscreen();
        await settle();
        const frame = currentFrame();
        if (frame) lay(frame);
        await settle();
        button('zoom-in')?.click();
        await settle();
        fullViewer()?.querySelectorAll<HTMLElement>('.duc-photo-viewer__thumbnail')[0]?.click();
        await settle();
        expect(ref?.index()).toBe(0);
        expect(fullViewer()?.classList).not.toContain('duc-photo-viewer--zoomed');
    });

    it('zooms only a photo that has loaded, not its placeholder or a failure', async () => {
        await create();
        inline().openFullscreen();
        await settle();
        const frame = currentFrame();
        const target = fullViewer()?.querySelector<HTMLElement>('.duc-carousel__viewport');
        if (!frame || !target) throw new Error('no frame');
        expect(button('zoom-in')?.getAttribute('aria-disabled')).toBe('true');
        key(target, '+');
        frame.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, clientX: 400 }));
        await settle();
        expect(fullViewer()?.classList).not.toContain('duc-photo-viewer--zoomed');
        frame.querySelector('img')?.dispatchEvent(new Event('error'));
        await settle();
        key(target, '+');
        await settle();
        expect(button('zoom-in')?.getAttribute('aria-disabled')).toBe('true');
        expect(fullViewer()?.classList).not.toContain('duc-photo-viewer--zoomed');
    });

    it('pinches a fitted photo with two fingers, leaving one finger to the carousel', async () => {
        await create();
        inline().openFullscreen();
        await settle();
        const frame = currentFrame();
        if (!frame) throw new Error('no frame');
        lay(frame);
        await settle();
        const passed: number[] = [];
        frame.parentElement?.addEventListener('pointerdown', event => passed.push(event.pointerId));
        // One finger is the carousel's: it goes on to the slides.
        finger(frame, 'pointerdown', 1, 350);
        finger(frame, 'pointermove', 1, 340);
        // A second finger makes a pinch: from 100px apart to 300px, three times as large.
        finger(frame, 'pointerdown', 2, 440);
        expect(passed).toEqual([1]);
        finger(frame, 'pointermove', 1, 290);
        finger(frame, 'pointermove', 2, 590);
        await settle();
        expect(frame.querySelector('img')?.style.transform).toContain('scale(3)');
        finger(frame, 'pointerup', 2, 590);
        finger(frame, 'pointerup', 1, 290);
        // A finger whose lift was lost to the carousel doesn't make the next touch a pinch.
        finger(frame, 'pointerdown', 3, 100);
        await settle();
        expect(frame.querySelector('img')?.style.transform).toContain('scale(3)');
    });

    it('stops a slide show once a photo is zoomed, rather than take it away', async () => {
        await create([provideMotionConfig({ animationsDisabled: false })]);
        fixture.componentInstance.autoplay.set(5000);
        await settle();
        inline().openFullscreen();
        await settle();
        expect(rotationLabel(fullViewer())).toBe('Stop slide show');
        const frame = currentFrame();
        if (frame) lay(frame);
        await settle();
        button('zoom-in')?.click();
        await settle();
        expect(fullViewer()?.classList).toContain('duc-photo-viewer--zoomed');
        expect(rotationLabel(fullViewer())).toBe('Start slide show');
    });

    it('keeps a slide show the user stopped stopped in full screen, and holds its own meanwhile', async () => {
        await create([provideMotionConfig({ animationsDisabled: false })]);
        fixture.componentInstance.autoplay.set(5000);
        await settle();
        const page = fixture.nativeElement as HTMLElement;
        toggleRotation();
        await settle();
        expect(rotationLabel(page)).toBe('Start slide show');
        const ref = inline().openFullscreen();
        await settle();
        expect(rotationLabel(fullViewer())).toBe('Start slide show');
        ref?.close();
        await settle();
        // Played again, full screen plays, and the one on the page waits under it.
        toggleRotation();
        await settle();
        const again = inline().openFullscreen();
        await settle();
        expect(rotationLabel(fullViewer())).toBe('Stop slide show');
        expect(rotationLabel(page)).toBeNull();
        again?.close();
        await settle();
        await again?.closed;
        await settle();
        expect(rotationLabel(page)).toBe('Stop slide show');
    });

    it('zooms back out on Escape before it closes', async () => {
        await create();
        const ref = inline().openFullscreen();
        await settle();
        const frame = currentFrame();
        const target = fullViewer()?.querySelector<HTMLElement>('.duc-carousel__viewport');
        if (!frame || !target) throw new Error('no frame');
        lay(frame);
        await settle();
        key(target, '+');
        await settle();
        expect(fullViewer()?.classList).toContain('duc-photo-viewer--zoomed');
        key(target, 'Escape');
        await settle();
        expect(fullViewer()?.classList).not.toContain('duc-photo-viewer--zoomed');
        expect(ref?.state()).toBe('open');
        // Held, the same press does not go on to close it.
        target.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'Escape',
                repeat: true,
                bubbles: true,
                cancelable: true
            })
        );
        await settle();
        expect(ref?.state()).toBe('open');
        key(target, 'Escape');
        await settle();
        await expect(ref?.closed).resolves.toBe(1);
    });

    it('leaves zoom out where the config turns it off, and inherits the page’s scheme', async () => {
        await create([providePhotoViewerConfig({ maxZoom: 1, fullscreenScheme: 'inherit' })]);
        inline().openFullscreen();
        await settle();
        expect(button('zoom-in')).toBeNull();
        expect(screen()?.classList).not.toContain('duc-photo-viewer-fullscreen--dark');
        expect(fullViewer()?.classList).not.toContain('duc-photo-viewer--zoomable');
    });
});

describe('PhotoViewerService', () => {
    it('opens any photos full screen, on a photo within them, and resolves with the last', async () => {
        await create();
        const service = TestBed.inject(PhotoViewerService);
        const ref = service.open(PHOTOS, { index: 9, ariaLabel: 'Gallery', thumbnails: 'none' });
        await settle();
        expect(ref.index()).toBe(2);
        expect(screen()?.getAttribute('aria-label')).toBe('Gallery');
        expect(fullViewer()?.querySelector('.duc-photo-viewer__thumbnails')).toBeNull();
        expect(ref.state()).not.toBe('closed');
        ref.close();
        await expect(ref.closed).resolves.toBe(2);
        await settle();
        expect(screen()).toBeNull();
    });

    it('names full screen by the labels when it has no name of its own', async () => {
        await create();
        TestBed.inject(PhotoViewerService).open(PHOTOS);
        await settle();
        expect(screen()?.getAttribute('aria-label')).toBe('Photos');
        expect(
            screen()?.querySelector('.duc-photo-viewer-fullscreen__counter')?.textContent?.trim()
        ).toBe('1 / 3');
    });

    it('counts nothing for no photos, and zooms as configured for an unusable maximum', async () => {
        await create();
        const service = TestBed.inject(PhotoViewerService);
        const counter = () => screen()?.querySelector('.duc-photo-viewer-fullscreen__counter');
        const empty = service.open([]);
        await settle();
        expect(counter()).toBeNull();
        empty.close();
        await settle();
        await empty.closed;
        await settle();
        service.open(PHOTOS, { maxZoom: Number.NaN });
        await settle();
        expect(counter()?.textContent?.trim()).toBe('1 / 3');
        expect(fullViewer()?.classList).toContain('duc-photo-viewer--zoomable');
    });
});
