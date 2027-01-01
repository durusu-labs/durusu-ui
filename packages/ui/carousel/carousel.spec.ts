import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    EnvironmentProviders,
    Provider,
    signal,
    Type
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import {
    createPointerEvent,
    installResizeObserverMock,
    resize,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { provideMotionConfig } from '@durusu/base/motion';
import { Carousel } from './carousel';
import { provideCarouselConfig, provideCarouselLabels } from './carousel-config';
import {
    atWidth,
    distance,
    loopStarts,
    nearest,
    pageOf,
    pageStarts,
    placeOf,
    reachOf,
    rotationFor,
    seamless,
    shorter,
    step,
    within
} from './carousel-layout';
import {
    CAROUSEL_MOTION_TOKENS,
    cubicBezier,
    easing,
    easingCurve,
    glide,
    moveDuration,
    rubberBand,
    VelocityTracker
} from './carousel-motion';
import { CarouselModule } from './carousel-module';
import {
    CarouselBreakpoints,
    CarouselEffect,
    CarouselIndicators,
    CarouselNavigation,
    CarouselSlideChange,
    CarouselSlidesPerView
} from './carousel-types';

// jsdom can't resolve `var()`, so the motion helpers read the inline custom properties.
vi.mock('@durusu/base/motion', async importOriginal => {
    const real = await importOriginal<typeof import('@durusu/base/motion')>();
    const { resolveCssVars } = await import('@durusu/base/testing');
    return {
        ...real,
        resolveTime: (element: Element, value: string, fallback = 0) =>
            real.parseCssTime(resolveCssVars(element, value), fallback),
        resolveEasing: (element: Element, value: string, fallback = 'ease') => {
            const easing = resolveCssVars(element, value);
            return easing.startsWith('var(') ? fallback : easing;
        }
    };
});

beforeEach(() => installResizeObserverMock());
afterEach(() => {
    vi.useRealTimers();
    uninstallResizeObserverMock();
    document.body.replaceChildren();
});

describe('the carousel arithmetic', () => {
    it('starts a page every move, and a last one at the reach', () => {
        expect(pageStarts(6, 3)).toEqual([0, 3, 6]);
        expect(pageStarts(7, 3)).toEqual([0, 3, 6, 7]);
        expect(pageStarts(0, 3)).toEqual([0]);
        expect(pageStarts(4, 1)).toEqual([0, 1, 2, 3, 4]);
        expect(pageStarts(5, 0)).toEqual([0, 1, 2, 3, 4, 5]);
    });

    it('finds the page a slide is on', () => {
        const starts = [0, 3, 6, 7];
        expect([0, 2, 3, 5, 6, 7].map(index => pageOf(index, starts))).toEqual([0, 0, 1, 1, 2, 3]);
    });

    it('steps a page, stopping at the ends or wrapping in a loop', () => {
        const starts = [0, 3, 6];
        expect(step(0, 1, starts, false)).toBe(3);
        expect(step(4, 1, starts, false)).toBe(6);
        expect(step(6, 1, starts, false)).toBe(6);
        expect(step(6, 1, starts, true)).toBe(0);
        expect(step(4, -1, starts, false)).toBe(3);
        expect(step(0, -1, starts, false)).toBe(0);
        expect(step(0, -1, starts, true)).toBe(6);
        expect(step(0, 1, [], true)).toBe(0);
    });

    it('reaches as far as a full view allows, every slide when centred', () => {
        expect(reachOf(9, 3, false)).toBe(6);
        expect(reachOf(12, 1.2, false)).toBe(11);
        expect(reachOf(5, 1, false)).toBe(4);
        expect(reachOf(2, 4, false)).toBe(0);
        expect(reachOf(5, 3, true)).toBe(4);
        expect(reachOf(0, 1, false)).toBe(0);
    });

    it('picks the breakpoint of the largest width at or under the carousel’s', () => {
        const points = { 0: 'a', 600: 'b', 900: 'c' } as unknown as Record<number, object>;
        expect(atWidth(300, points)).toBe('a');
        expect(atWidth(600, points)).toBe('b');
        expect(atWidth(2000, points)).toBe('c');
        expect(atWidth(100, { 200: {} })).toBeNull();
        expect(atWidth(100, null)).toBeNull();
    });

    it('finds the slide nearest the scroll, the earlier on a tie', () => {
        expect(nearest([0, 100, 200], 140)).toBe(1);
        expect(nearest([0, 100, 200], 160)).toBe(2);
        expect(nearest([0, 100, 200], 50)).toBe(0);
    });
});

describe('the loop arithmetic', () => {
    it('starts a loop’s pages every move, the last page shorter', () => {
        expect(loopStarts(9, 3)).toEqual([0, 3, 6]);
        expect(loopStarts(8, 3)).toEqual([0, 3, 6]);
        expect(loopStarts(5, 1)).toEqual([0, 1, 2, 3, 4]);
        expect(loopStarts(0, 2)).toEqual([0]);
    });

    it('loops without a seam only with a page to spare beyond a view', () => {
        expect(seamless(6, 2, 2, false)).toBe(true);
        expect(seamless(4, 3, 2, false)).toBe(false);
        expect(seamless(5, 1, 1, false)).toBe(true);
        expect(seamless(2, 1, 1, false)).toBe(true);
        expect(seamless(1, 1, 1, false)).toBe(false);
        // When centred, one neighbour each side must stay put.
        expect(seamless(4, 1.5, 1, true)).toBe(true);
        expect(seamless(3, 1.5, 1, true)).toBe(false);
    });

    it('counts the way round, either way, and picks the shorter', () => {
        expect(distance(4, 0, 5, 1)).toBe(1);
        expect(distance(0, 4, 5, -1)).toBe(1);
        expect(distance(1, 3, 5, -1)).toBe(3);
        expect(distance(2, 2, 5, 1)).toBe(0);
        expect(shorter(4, 0, 5)).toBe(1);
        expect(shorter(0, 4, 5)).toBe(-1);
        expect(shorter(0, 2, 4)).toBe(1);
    });

    it('lays the slides round so one sits where asked', () => {
        const first = rotationFor(4, 1, 6);
        expect(first).toBe(3);
        expect([0, 1, 2, 3, 4, 5].map(index => placeOf(index, first, 6))).toEqual([
            3, 4, 5, 0, 1, 2
        ]);
        expect(placeOf(4, first, 6)).toBe(1);
    });
});

describe('the carousel’s motion', () => {
    it('reads a CSS easing, ends fixed, in between rising', () => {
        for (const curve of [
            easing('cubic-bezier(0.2, 0, 0, 1)'),
            easing('ease'),
            easing('linear'),
            easing('nonsense')
        ]) {
            expect(curve(0)).toBe(0);
            expect(curve(1)).toBe(1);
            let last = 0;
            for (let time = 0.05; time < 1; time += 0.05) {
                const value = curve(time);
                expect(value).toBeGreaterThanOrEqual(last - 1e-9);
                last = value;
            }
        }
        expect(easing('linear')(0.3)).toBeCloseTo(0.3, 6);
        expect(cubicBezier(0.42, 0, 0.58, 1)(0.5)).toBeCloseTo(0.5, 4);
    });

    it('takes a little longer for a long jump, never more than half again', () => {
        expect(moveDuration(400, 800, 800)).toBe(400);
        expect(moveDuration(400, 1600, 800)).toBeCloseTo(460, 6);
        expect(moveDuration(400, 80000, 800)).toBe(600);
        expect(moveDuration(0, 1600, 800)).toBe(0);
    });

    it('lands a flick sooner, never in under half the time, and a pull the other way not', () => {
        expect(moveDuration(600, 300, 800, 3)).toBe(300);
        expect(moveDuration(600, 300, 800, 0.5)).toBe(600);
        expect(moveDuration(600, 300, 800, -3)).toBe(600);
        expect(moveDuration(600, 300, 800, 0.01)).toBe(600);
    });

    it('reads the control points of an easing, keywords and unknowns too', () => {
        expect(easingCurve('cubic-bezier(0.2, 0, 0, 1)')).toEqual([0.2, 0, 0, 1]);
        expect(easingCurve('linear')).toEqual([0, 0, 1, 1]);
        expect(easingCurve('nonsense')).toEqual([0, 0, 0.58, 1]);
        expect(easingCurve('cubic-bezier(2, 0, -1, 1)')).toEqual([1, 0, 0, 1]);
    });

    it('glides from rest as the theme’s curve, without a first-frame jump', () => {
        const move = glide(0, 100, 400, [0.2, 0, 0, 1]);
        const curve = cubicBezier(0.2, 0, 0, 1);
        for (const time of [0, 50, 200, 350, 400])
            expect(move.at(time)).toBeCloseTo(curve(time / 400) * 100, 6);
        expect(move.velocityAt(0)).toBeCloseTo(0, 6);
        // `easing-enter` starts vertically and would cover a quarter in the first frame.
        const enter = glide(0, 100, 600, [0, 0, 0, 1]);
        expect(cubicBezier(0, 0, 0, 1)(1000 / 60 / 600) * 100).toBeGreaterThan(20);
        expect(enter.at(1000 / 60)).toBeLessThan(10);
        expect(enter.velocityAt(0)).toBeCloseTo((3 * 100) / 600, 3);
        expect(enter.at(600)).toBe(100);
    });

    it('leaves at the speed it is given, either way, and lands at rest', () => {
        for (const speed of [0.5, 2, 20, -1]) {
            const move = glide(0, 300, 600, [0.2, 0, 0, 1], speed);
            expect(move.velocityAt(0)).toBeCloseTo(speed, 3);
            expect(move.at(0)).toBe(0);
            expect(move.at(600)).toBe(300);
            expect(Math.abs(move.velocityAt(599))).toBeLessThan(0.05);
        }
        // Moving the other way, it overshoots a little, then turns.
        const back = glide(0, 300, 600, [0.2, 0, 0, 1], -1);
        expect(back.at(20)).toBeLessThan(0);
        // Nowhere to go: it lands at once.
        expect(glide(5, 5, 600, [0.2, 0, 0, 1], 3).duration).toBe(0);
    });

    it('takes a glide over at its speed: no stop between two moves', () => {
        const first = glide(0, 400, 600, [0, 0, 0, 1]);
        const at = 150;
        const second = glide(first.at(at), 800, 600, [0, 0, 0, 1], first.velocityAt(at));
        expect(second.velocityAt(0)).toBeCloseTo(first.velocityAt(at), 3);
        // A frame later it has moved at least as far, so there's no dip at the handover.
        const frame = 1000 / 60;
        const carriedOn = second.at(frame) - second.at(0);
        const wouldHave = first.at(at + frame) - first.at(at);
        expect(carriedOn / wouldHave).toBeGreaterThan(0.85);
        expect(carriedOn / wouldHave).toBeLessThan(1.6);
    });

    it('gives less the further it is pulled past an end, never its whole size', () => {
        expect(rubberBand(0, 400)).toBe(0);
        expect(rubberBand(100, 400)).toBeGreaterThan(0);
        expect(rubberBand(100, 400)).toBeLessThan(100);
        expect(rubberBand(-100, 400)).toBeCloseTo(-rubberBand(100, 400), 9);
        expect(rubberBand(800, 400) - rubberBand(400, 400)).toBeLessThan(rubberBand(400, 400));
        expect(rubberBand(1e9, 400)).toBeLessThan(400);
        expect(rubberBand(100, 0)).toBe(0);
    });

    it('reads a drag’s speed from its last moments, at rest once held still', () => {
        const tracker = new VelocityTracker();
        for (let time = 0; time <= 160; time += 16) tracker.add(time, time * 2);
        expect(tracker.velocity(160)).toBeCloseTo(2, 6);
        expect(tracker.velocity(260)).toBe(0);
        tracker.reset();
        expect(tracker.velocity(160)).toBe(0);
        tracker.add(0, 0);
        expect(tracker.velocity(0)).toBe(0);
    });
});

describe('the preload arithmetic', () => {
    it('finds the slides within a range of the view, round a loop either way', () => {
        // A view of 2 from slide 3 of 8, preloading 1 either side.
        expect([0, 1, 2, 3, 4, 5, 6, 7].filter(index => within(index, 3, 2, 8, 1, false))).toEqual([
            2, 3, 4, 5
        ]);
        expect([0, 1, 2, 3, 4, 5, 6, 7].filter(index => within(index, 0, 1, 8, 1, true))).toEqual([
            0, 1, 7
        ]);
        expect([0, 1, 2].filter(index => within(index, 0, 1, 3, 0, false))).toEqual([0]);
        expect(within(0, 0, 1, 0, 1, false)).toBe(false);
    });
});

@Component({
    imports: [CarouselModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-carousel
            #carousel="durusuCarousel"
            [attr.aria-label]="name()"
            [slidesPerView]="perView()"
            [slidesPerMove]="perMove()"
            [breakpoints]="breakpoints()"
            [effect]="effect()"
            [loop]="loop()"
            [rewind]="rewind()"
            [autoplay]="autoplay()"
            [navigation]="navigation()"
            [indicators]="indicators()"
            [peek]="peek()"
            [autoHeight]="autoHeight()"
            [(index)]="index"
            (slideChange)="changes.push($event)"
            (rotationChange)="rotations.push($event)"
        >
            @for (slide of slides(); track slide) {
                <durusu-carousel-slide [label]="slide === 'B' ? 'Bravo' : ''"
                    ><a href="#" class="inside">{{ slide }}</a></durusu-carousel-slide
                >
            }
        </durusu-carousel>
    `
})
class Host {
    readonly name = signal<string | null>('Places');
    readonly slides = signal(['A', 'B', 'C', 'D', 'E']);
    readonly perView = signal<CarouselSlidesPerView>(1);
    readonly perMove = signal<number | null>(null);
    readonly breakpoints = signal<CarouselBreakpoints | null>(null);
    readonly effect = signal<CarouselEffect | undefined>(undefined);
    readonly loop = signal(false);
    readonly rewind = signal(false);
    readonly autoplay = signal<number | boolean>(0);
    readonly navigation = signal<CarouselNavigation | undefined>(undefined);
    readonly indicators = signal<CarouselIndicators | undefined>(undefined);
    readonly peek = signal<boolean | undefined>(undefined);
    readonly autoHeight = signal(false);
    readonly index = signal(0);
    readonly changes: CarouselSlideChange[] = [];
    readonly rotations: boolean[] = [];
}

function render<T = Host>(
    component: Type<T> = Host as unknown as Type<T>,
    providers: (Provider | EnvironmentProviders)[] = []
) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers });
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    const root = fixture.nativeElement as HTMLElement;
    const update = () => {
        fixture.detectChanges();
        TestBed.tick();
        fixture.detectChanges();
    };
    update();
    const host = () => root.querySelector<HTMLElement>('durusu-carousel') ?? root;
    const carousel = () =>
        fixture.debugElement.query(
            debugElement => debugElement.componentInstance instanceof Carousel
        ).componentInstance as Carousel;
    const slides = () => [...host().querySelectorAll<HTMLElement>('.duc-carousel-slide')];
    const dots = () => [...host().querySelectorAll<HTMLButtonElement>('.duc-carousel__indicator')];
    const viewport = () => host().querySelector<HTMLElement>('.duc-carousel__viewport');
    const previous = () =>
        host().querySelector<HTMLButtonElement>('.duc-carousel__navigation--previous');
    const next = () => host().querySelector<HTMLButtonElement>('.duc-carousel__navigation--next');
    /** Plays or stops it through its API, as an app's own control would. */
    const toggle = () => {
        const instance = carousel();
        if (instance.playing()) instance.pause();
        else instance.play();
        update();
    };
    const status = () => host().querySelector<HTMLElement>('.dub-assistive-only');
    const current = () =>
        slides().findIndex(slide => slide.classList.contains('duc-carousel-slide--current'));
    const press = (element: Element | null) => {
        (element as HTMLElement | null)?.click();
        update();
    };
    const key = (element: Element | null, name: string, init: KeyboardEventInit = {}) => {
        const event = new KeyboardEvent('keydown', {
            key: name,
            bubbles: true,
            cancelable: true,
            ...init
        });
        element?.dispatchEvent(event);
        update();
        return event;
    };
    const setWidth = (width: number) => {
        Object.defineProperty(host(), 'clientWidth', { value: width, configurable: true });
        resize(host());
        update();
    };
    return {
        fixture,
        app: fixture.componentInstance,
        update,
        host,
        carousel,
        slides,
        dots,
        viewport,
        previous,
        next,
        toggle,
        status,
        current,
        press,
        key,
        setWidth
    };
}

/** Lays the slides out side by side, `width` each, following the viewport's scroll. */
function layOut(viewport: HTMLElement | null, slides: HTMLElement[], width: number): void {
    if (!viewport) return;
    const rect = (left: number) =>
        ({
            left,
            right: left + width,
            top: 0,
            bottom: 200,
            width,
            height: 200,
            x: left,
            y: 0
        }) as DOMRect;
    Object.defineProperty(viewport, 'clientWidth', { value: width, configurable: true });
    Object.defineProperty(viewport, 'scrollWidth', {
        value: width * slides.length,
        configurable: true
    });
    viewport.getBoundingClientRect = () => rect(0);
    slides.forEach((slide, index) => {
        slide.getBoundingClientRect = () => {
            const rtl = viewport.closest('[dir="rtl"]') !== null;
            const at = index * width - (rtl ? -viewport.scrollLeft : viewport.scrollLeft);
            return rect(rtl ? -at : at);
        };
    });
}

describe('the carousel', () => {
    it('is a named region of slides, each a named group', () => {
        const { host, slides } = render();
        expect(host().getAttribute('role')).toBe('region');
        expect(host().getAttribute('aria-roledescription')).toBe('carousel');
        expect(host().getAttribute('aria-label')).toBe('Places');
        expect(slides().map(slide => slide.getAttribute('role'))).toEqual(Array(5).fill('group'));
        expect(slides()[0]?.getAttribute('aria-roledescription')).toBe('slide');
        expect(slides()[0]?.getAttribute('aria-label')).toBe('1 of 5');
        expect(slides()[1]?.getAttribute('aria-label')).toBe('Bravo, 2 of 5');
    });

    it('warns in development when it has no name', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        TestBed.resetTestingModule();
        const fixture = TestBed.createComponent(Host);
        fixture.componentInstance.name.set(null);
        document.body.appendChild(fixture.nativeElement);
        fixture.detectChanges();
        TestBed.tick();
        expect(warn.mock.calls.some(([message]) => String(message).includes('aria-label'))).toBe(
            true
        );
        warn.mockRestore();
    });

    it('draws its dots as a tab list, a tab a slide, the current one selected', () => {
        const { dots, press, current, app, slides, host } = render();
        const list = host().querySelector('.duc-carousel__indicators');
        expect(list?.getAttribute('role')).toBe('tablist');
        expect(list?.getAttribute('aria-label')).toBe('Choose slide');
        expect(dots().length).toBe(5);
        expect(dots().every(dot => dot.getAttribute('role') === 'tab')).toBe(true);
        expect(dots()[0]?.getAttribute('aria-selected')).toBe('true');
        expect(dots()[0]?.getAttribute('aria-label')).toBe('Slide 1 of 5');
        expect(dots()[2]?.getAttribute('aria-controls')).toBe(slides()[2]?.id);
        press(dots()[3] ?? null);
        expect(current()).toBe(3);
        expect(app.index()).toBe(3);
        expect(dots()[3]?.getAttribute('aria-selected')).toBe('true');
        expect(dots()[0]?.getAttribute('aria-selected')).toBe('false');
    });

    it('makes the dots one tab stop, the arrows moving along them', () => {
        const { dots, key, current, host } = render();
        expect(dots().map(dot => dot.tabIndex)).toEqual([0, -1, -1, -1, -1]);
        key(dots()[0] ?? null, 'ArrowRight');
        expect(current()).toBe(1);
        expect(dots().map(dot => dot.tabIndex)).toEqual([-1, 0, -1, -1, -1]);
        key(dots()[1] ?? null, 'End');
        expect(current()).toBe(4);
        key(dots()[4] ?? null, 'ArrowRight');
        expect(current()).toBe(0);
        key(dots()[0] ?? null, 'ArrowLeft');
        expect(current()).toBe(4);
        key(dots()[4] ?? null, 'Home');
        expect(current()).toBe(0);
        host().setAttribute('dir', 'rtl');
        key(dots()[0] ?? null, 'ArrowLeft');
        expect(current()).toBe(1);
    });

    it('leaves modified arrows to the page', () => {
        const { dots, current, key, slides } = render();
        expect(key(dots()[0] ?? null, 'ArrowRight', { altKey: true }).defaultPrevented).toBe(false);
        expect(key(slides()[0] ?? null, 'ArrowRight', { ctrlKey: true }).defaultPrevented).toBe(
            false
        );
        expect(current()).toBe(0);
    });

    it('moves on the arrow keys while focus is anywhere inside', () => {
        const { key, current, slides, host, viewport, app, update } = render();
        const link = slides()[0]?.querySelector('a') ?? null;
        expect(key(link, 'ArrowRight').defaultPrevented).toBe(true);
        expect(current()).toBe(1);
        key(viewport(), 'ArrowLeft');
        expect(current()).toBe(0);
        // At an end, the key still belongs to the carousel.
        expect(key(viewport(), 'ArrowLeft').defaultPrevented).toBe(true);
        expect(current()).toBe(0);
        host().setAttribute('dir', 'rtl');
        key(viewport(), 'ArrowLeft');
        expect(current()).toBe(1);
        host().style.direction = '';
        app.slides.set(['A', 'B', 'C']);
        update();
        const vertical = render(Host, [provideCarouselConfig({ orientation: 'vertical' })]);
        vertical.key(vertical.viewport(), 'ArrowDown');
        expect(vertical.current()).toBe(1);
        vertical.key(vertical.viewport(), 'ArrowRight');
        expect(vertical.current()).toBe(1);
    });

    it('leaves the arrow keys to a field in a slide', () => {
        @Component({
            imports: [CarouselModule],
            template: `<durusu-carousel aria-label="Form">
                <durusu-carousel-slide><input class="field" /></durusu-carousel-slide>
                <durusu-carousel-slide>b</durusu-carousel-slide>
            </durusu-carousel>`
        })
        class Fields {}
        const { host, key, current } = render(Fields);
        const event = key(host().querySelector('.field'), 'ArrowRight');
        expect(event.defaultPrevented).toBe(false);
        expect(current()).toBe(0);
    });

    it('draws raised icon buttons over the edges, disabled at the ends but focusable', () => {
        const { previous, next, press, current, app, update, host, viewport } = render();
        expect(host().classList).toContain('duc-carousel--navigation-overlay');
        expect(previous()?.classList).toContain('duc-button--raised');
        expect(previous()?.classList).toContain('duc-button--icon');
        expect(previous()?.getAttribute('aria-disabled')).toBe('true');
        expect(previous()?.disabled).toBe(false);
        expect(next()?.getAttribute('aria-disabled')).not.toBe('true');
        press(previous());
        expect(current()).toBe(0);
        app.index.set(4);
        update();
        expect(next()?.getAttribute('aria-disabled')).toBe('true');
        press(next());
        expect(current()).toBe(4);
        expect(previous()?.getAttribute('aria-controls')).toBe(viewport()?.id);
    });

    it('puts its buttons beside the slides, or draws none', () => {
        const { app, update, previous, host } = render();
        app.navigation.set('outside');
        update();
        expect(host().classList).toContain('duc-carousel--navigation-outside');
        app.navigation.set('none');
        update();
        expect(previous()).toBeNull();
    });

    it('lays the slides round in a seamless loop, and pages a view at a time round', () => {
        const { app, update, slides, carousel, press, next, current } = render();
        app.slides.set(['1', '2', '3', '4', '5', '6', '7']);
        app.perView.set(3);
        app.loop.set(true);
        update();
        const orders = slides().map(slide => Number(slide.style.order));
        expect([...orders].sort((first, second) => first - second)).toEqual([0, 1, 2, 3, 4, 5, 6]);
        expect(carousel().pageCount()).toBe(3);
        app.index.set(6);
        update();
        expect(current()).toBe(6);
        press(next());
        expect(current()).toBe(0);
    });

    it('runs back to the start, and lays nothing round, with too few slides for a seamless loop', () => {
        const { app, update, slides, carousel, press, next, current } = render();
        app.slides.set(['1', '2', '3', '4']);
        app.perView.set(3);
        app.loop.set(true);
        update();
        expect(slides().every(slide => slide.style.order === '')).toBe(true);
        expect(carousel().pageCount()).toBe(2);
        app.index.set(1);
        update();
        press(next());
        expect(current()).toBe(0);
    });

    it('lays the slides back in order when the loop goes', () => {
        const { app, update, slides } = render();
        app.loop.set(true);
        update();
        app.loop.set(false);
        update();
        expect(slides().every(slide => slide.style.order === '')).toBe(true);
    });

    it('wraps round in a loop', () => {
        const { app, update, previous, next, press, current } = render();
        app.loop.set(true);
        update();
        expect(previous()?.getAttribute('aria-disabled')).not.toBe('true');
        press(previous());
        expect(current()).toBe(4);
        press(next());
        expect(current()).toBe(0);
    });

    it('rewinds: from the last back to the first, laying nothing round', () => {
        const { app, update, previous, next, press, current, slides } = render();
        app.rewind.set(true);
        update();
        expect(previous()?.getAttribute('aria-disabled')).not.toBe('true');
        press(previous());
        expect(current()).toBe(4);
        press(next());
        expect(current()).toBe(0);
        expect(slides().every(slide => slide.style.order === '')).toBe(true);
    });

    it('takes its index two way, clamped', () => {
        const { app, update, current, carousel, press, next } = render();
        app.index.set(2);
        update();
        expect(current()).toBe(2);
        app.index.set(40);
        update();
        expect(current()).toBe(4);
        expect(app.index()).toBe(4);
        app.index.set(-3);
        update();
        expect(app.index()).toBe(0);
        carousel().goTo(Number.NaN);
        update();
        expect(current()).toBe(0);
        press(next());
        expect(app.index()).toBe(1);
    });

    it('says each settled move, with what made it', () => {
        const { app, update, press, next, dots, key, viewport, carousel } = render();
        expect(app.changes).toEqual([]);
        press(next());
        press(dots()[3] ?? null);
        key(viewport(), 'ArrowLeft');
        carousel().goTo(0);
        update();
        app.index.set(4);
        update();
        expect(app.changes).toEqual([
            { index: 1, previousIndex: 0, page: 1, source: 'navigation' },
            { index: 3, previousIndex: 1, page: 3, source: 'indicator' },
            { index: 2, previousIndex: 3, page: 2, source: 'keyboard' },
            { index: 0, previousIndex: 2, page: 0, source: 'api' },
            { index: 4, previousIndex: 0, page: 4, source: 'api' }
        ]);
    });

    it('pages a view at a time, or as many as asked', () => {
        const { app, update, dots, press, next, current, carousel } = render();
        app.slides.set(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
        app.perView.set(3);
        update();
        expect(dots().length).toBe(3);
        expect(dots()[1]?.getAttribute('aria-label')).toBe('Page 2 of 3');
        press(next());
        expect(current()).toBe(3);
        expect(carousel().page()).toBe(1);
        app.perMove.set(1);
        update();
        expect(dots().length).toBe(7);
        expect(carousel().pageCount()).toBe(7);
    });

    it('stops short of an empty end with fractional views', () => {
        const { app, update, carousel } = render();
        app.perView.set(2.5);
        update();
        expect(carousel().pageCount()).toBe(3);
        app.index.set(4);
        update();
        expect(app.index()).toBe(3);
    });

    it('follows its own width through its breakpoints', () => {
        const { app, update, setWidth, dots, host } = render();
        app.slides.set(['1', '2', '3', '4', '5', '6', '7', '8']);
        app.breakpoints.set({
            0: { slidesPerView: 1, peek: false },
            500: { slidesPerView: 2 },
            800: { slidesPerView: 4 }
        });
        update();
        setWidth(300);
        expect(dots().length).toBe(8);
        expect(host().classList).not.toContain('duc-carousel--peek');
        setWidth(600);
        expect(dots().length).toBe(4);
        expect(host().style.getPropertyValue('--_per-view')).toBe('2');
        expect(host().classList).toContain('duc-carousel--peek');
        setWidth(1000);
        expect(dots().length).toBe(2);
    });

    it('peeks at the next slide by default, but not when fading or told not to', () => {
        const { app, update, host } = render();
        expect(host().classList).toContain('duc-carousel--peek');
        app.peek.set(false);
        update();
        expect(host().classList).not.toContain('duc-carousel--peek');
        app.peek.set(true);
        app.effect.set('fade');
        update();
        expect(host().classList).not.toContain('duc-carousel--peek');
        const off = render(Host, [provideCarouselConfig({ peek: false })]);
        expect(off.host().classList).not.toContain('duc-carousel--peek');
    });

    it('keeps its index in range as slides go', () => {
        const { app, update, current } = render();
        app.index.set(4);
        update();
        app.slides.set(['A', 'B']);
        update();
        expect(current()).toBe(1);
        expect(app.index()).toBe(1);
        app.slides.set([]);
        update();
        expect(app.index()).toBe(0);
    });

    it('draws no dots for one page, a counter, or none', () => {
        const { app, update, dots, host } = render();
        app.indicators.set('counter');
        update();
        expect(dots().length).toBe(0);
        expect(host().querySelector('.duc-carousel__counter')?.textContent?.trim()).toBe('1 / 5');
        expect(host().querySelector('.duc-carousel__counter')?.getAttribute('aria-hidden')).toBe(
            'true'
        );
        app.indicators.set('none');
        update();
        expect(host().querySelector('.duc-carousel__counter')).toBeNull();
        app.indicators.set('dots');
        app.slides.set(['A']);
        update();
        expect(dots().length).toBe(0);
    });

    it('says where it is, politely, once a move settles', () => {
        const { status, press, next, app, update } = render();
        expect(status()?.getAttribute('aria-live')).toBe('polite');
        expect(status()?.textContent).toBe('Slide 1 of 5');
        press(next());
        expect(status()?.textContent).toBe('Slide 2 of 5');
        app.slides.set(['1', '2', '3', '4', '5', '6']);
        app.perView.set(3);
        app.index.set(0);
        update();
        expect(status()?.textContent).toBe('Slides 1 to 3 of 6');
    });

    it('fades: one slide shown, the rest out of reach', () => {
        const { app, update, slides, press, next } = render();
        app.effect.set('fade');
        update();
        expect(slides().map(slide => slide.hasAttribute('inert'))).toEqual([
            false,
            true,
            true,
            true,
            true
        ]);
        press(next());
        expect(slides().map(slide => slide.hasAttribute('inert'))).toEqual([
            true,
            false,
            true,
            true,
            true
        ]);
    });

    it('keeps focus in the carousel when the slide holding it fades out', () => {
        const { app, update, slides, key, viewport } = render();
        app.effect.set('fade');
        update();
        const link = slides()[0]?.querySelector<HTMLElement>('a');
        link?.focus();
        key(link ?? null, 'ArrowRight');
        expect(document.activeElement).toBe(viewport());
        expect(viewport()?.getAttribute('tabindex')).toBe('-1');
    });

    it('makes the viewport a tab stop only while nothing in the slides is', async () => {
        const { app, update, slides, viewport } = render();
        const changed = async () => {
            await new Promise(resolve => setTimeout(resolve));
            await new Promise(resolve => requestAnimationFrame(resolve));
            update();
        };
        expect(viewport()?.hasAttribute('tabindex')).toBe(false);
        slides().forEach(slide => slide.querySelector('a')?.removeAttribute('href'));
        await changed();
        expect(viewport()?.getAttribute('tabindex')).toBe('0');
        // A link that arrives later, in any slide.
        slides()[2]?.querySelector('a')?.setAttribute('href', '#');
        await changed();
        expect(viewport()?.hasAttribute('tabindex')).toBe(false);
        // Faded out, that slide's link is out of reach.
        app.effect.set('fade');
        await changed();
        await changed();
        expect(viewport()?.getAttribute('tabindex')).toBe('0');
    });

    it('stays on its slide when the direction changes under it', async () => {
        const { app, update, host, slides, viewport } = render();
        layOut(viewport(), slides(), 400);
        app.index.set(2);
        update();
        await vi.waitFor(() => expect(viewport()?.scrollLeft).toBe(800));
        // The browser holds the scroll to the new direction's range, which starts at 0.
        host().dir = 'rtl';
        const scroller = viewport();
        if (scroller) scroller.scrollLeft = 0;
        scroller?.dispatchEvent(new Event('scroll'));
        await vi.waitFor(() => expect(viewport()?.scrollLeft).toBe(-800));
        expect(app.index()).toBe(2);
    });

    it('reads unusable values as their defaults', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { app, update, host, dots, setWidth } = render();
        app.effect.set('spin' as CarouselEffect);
        app.navigation.set('inside' as CarouselNavigation);
        app.indicators.set('lines' as CarouselIndicators);
        app.perView.set(' ' as 'auto');
        update();
        expect(host().classList).toContain('duc-carousel--slide');
        expect(host().classList).toContain('duc-carousel--navigation-overlay');
        expect(dots()).toHaveLength(5);
        app.breakpoints.set({ 0: { slidesPerView: 0, slidesPerMove: Number.NaN } });
        setWidth(400);
        expect(host().style.getPropertyValue('--_per-view')).toBe('1');
        expect(dots()).toHaveLength(5);
    });

    it('moves focus along its own dots, past those of a carousel in a slide', () => {
        @Component({
            imports: [CarouselModule],
            template: `<durusu-carousel aria-label="Outer">
                @for (slide of [1, 2, 3]; track slide) {
                    <durusu-carousel-slide>
                        <durusu-carousel aria-label="Inner">
                            <durusu-carousel-slide>a</durusu-carousel-slide>
                            <durusu-carousel-slide>b</durusu-carousel-slide>
                        </durusu-carousel>
                    </durusu-carousel-slide>
                }
            </durusu-carousel>`
        })
        class Nested {}
        const { host, key } = render(Nested);
        const own = [...host().querySelectorAll<HTMLElement>(':scope > [role="tablist"] > *')];
        own[0]?.focus();
        key(own[0] ?? null, 'ArrowRight');
        expect(document.activeElement).toBe(own[1]);
    });

    it('numbers each slide’s staggered parts in order, a nested carousel’s apart', () => {
        @Component({
            imports: [CarouselModule],
            template: `<durusu-carousel aria-label="Staggered" effect="fade">
                <durusu-carousel-slide>
                    <h2 carouselStagger>a</h2>
                    <div><p carouselStagger>b</p></div>
                    <ng-template carouselSlideContent><span carouselStagger>c</span></ng-template>
                </durusu-carousel-slide>
                <durusu-carousel-slide>
                    <p carouselStagger>d</p>
                    <durusu-carousel aria-label="Inner">
                        <durusu-carousel-slide><i carouselStagger>e</i></durusu-carousel-slide>
                    </durusu-carousel>
                </durusu-carousel-slide>
                <durusu-carousel-slide>plain</durusu-carousel-slide>
            </durusu-carousel>`
        })
        class Staggered {}
        const { host } = render(Staggered);
        const index = (text: string) =>
            [...host().querySelectorAll<HTMLElement>('.duc-carousel-stagger')]
                .find(element => element.textContent === text)
                ?.style.getPropertyValue('--_stagger-index');
        expect(['a', 'b', 'c', 'd', 'e'].map(index)).toEqual(['0', '1', '2', '0', '0']);
        // A slide with staggered parts fades only those out ahead of it.
        const staggered = [...host().querySelectorAll('durusu-carousel-slide')].map(slide =>
            slide.classList.contains('duc-carousel-slide--staggered')
        );
        expect(staggered).toEqual([true, true, true, false]);
        // Each part follows its own slide, so the inner carousel, which slides, keeps its own shown.
        const states = [...host().querySelectorAll('.duc-carousel-stagger')].map(part =>
            part.className.replace('duc-carousel-stagger', '').trim()
        );
        expect(states.slice(0, 4)).toEqual([
            'duc-carousel-stagger--in',
            'duc-carousel-stagger--in',
            'duc-carousel-stagger--in',
            'duc-carousel-stagger--out'
        ]);
        expect(states[4]).toBe('');
    });

    it('names its effect on the host, and drags under parallax and depth as under slide', () => {
        const { app, update, host } = render();
        for (const effect of ['parallax', 'depth'] as const) {
            app.effect.set(effect);
            update();
            expect(host().classList).toContain(`duc-carousel--${effect}`);
            expect(host().classList).toContain('duc-carousel--draggable');
            expect(host().classList).toContain('duc-carousel--peek');
        }
        app.effect.set('fade');
        update();
        expect(host().classList).not.toContain('duc-carousel--draggable');
    });

    it('tells each slide how far it stands out of view, and gives past an end', () => {
        const { app, update, host, slides, viewport, setWidth } = render();
        app.effect.set('depth');
        app.peek.set(false);
        update();
        layOut(viewport(), slides(), 400);
        setWidth(400);
        const read = (name: string) => slides().map(slide => slide.style.getPropertyValue(name));
        expect(read('--_distance')).toEqual(['0.000', '1.000', '1.000', '1.000', '1.000']);
        expect(read('--_drift').slice(0, 2)).toEqual(['0.0px', '-400.0px']);
        const drag = (fromX: number, toX: number) => {
            viewport()?.dispatchEvent(
                createPointerEvent('pointerdown', fromX, 100, {
                    pointerId: 1,
                    pointerType: 'mouse'
                })
            );
            viewport()?.dispatchEvent(
                createPointerEvent('pointermove', toX, 100, { pointerId: 1, pointerType: 'mouse' })
            );
        };
        // Half a slide on: the first half out at the start, the second in at the end.
        drag(300, 100);
        expect(viewport()?.scrollLeft).toBe(200);
        expect(read('--_distance').slice(0, 3)).toEqual(['0.500', '0.500', '1.000']);
        expect(read('--_drift').slice(0, 2)).toEqual(['200.0px', '-200.0px']);
        viewport()?.dispatchEvent(
            createPointerEvent('pointerup', 100, 100, { pointerId: 1, pointerType: 'mouse' })
        );
        update();
        // Overscroll past the first slide moves the slides within the viewport, which stays put.
        drag(100, 300);
        viewport()?.dispatchEvent(
            createPointerEvent('pointermove', 400, 100, { pointerId: 1, pointerType: 'mouse' })
        );
        const shifts = slides().map(slide => parseFloat(slide.style.translate));
        expect(viewport()?.scrollLeft).toBe(0);
        expect(viewport()?.style.translate).toBe('');
        expect(new Set(shifts).size).toBe(1);
        expect(shifts[0]).toBeGreaterThan(0);
        expect(shifts[0]).toBeLessThan(300);
        expect(read('--_distance')[0]).toBe('0.000');
        host().setAttribute('dir', 'rtl');
        viewport()?.dispatchEvent(
            createPointerEvent('pointermove', 300, 100, { pointerId: 1, pointerType: 'mouse' })
        );
        expect(slides().every(slide => slide.style.translate === '')).toBe(true);
    });

    it('lays a loop round again once a scroll of the user’s comes to rest', () => {
        const { app, update, slides, viewport, setWidth, current } = render();
        app.loop.set(true);
        app.peek.set(false);
        update();
        // Drawn where their order puts them.
        const width = 400;
        const viewportElement = viewport();
        if (!viewportElement) throw new Error('No viewport.');
        const rect = (left: number) =>
            ({ left, right: left + width, top: 0, bottom: 200, width, height: 200 }) as DOMRect;
        Object.defineProperty(viewportElement, 'clientWidth', { value: width, configurable: true });
        Object.defineProperty(viewportElement, 'scrollWidth', {
            value: width * 5,
            configurable: true
        });
        viewportElement.getBoundingClientRect = () => rect(0);
        slides().forEach(slide => {
            slide.getBoundingClientRect = () =>
                rect(Number(slide.style.order || 0) * width - viewportElement.scrollLeft);
        });
        setWidth(width);
        const placeOfCurrent = () => Number(slides()[current()]?.style.order);
        viewportElement.scrollLeft = 2 * width;
        viewportElement.dispatchEvent(new Event('scrollend'));
        update();
        expect(current()).toBe(0);
        expect(placeOfCurrent()).toBe(2);
        // A trackpad scroll to the first laid-out slide reorders it into the middle.
        viewportElement.scrollLeft = 0;
        viewportElement.dispatchEvent(new Event('scrollend'));
        update();
        expect(current()).toBe(3);
        expect(placeOfCurrent()).toBe(2);
        expect(viewportElement.scrollLeft).toBe(2 * width);
    });

    it('fades on a swipe, of a finger or a mouse, but not on a tap or a scroll down', () => {
        const { app, update, current, viewport } = render();
        app.effect.set('fade');
        update();
        const swipe = (fromX: number, toX: number, toY = 100, pointerType = 'touch') => {
            viewport()?.dispatchEvent(
                createPointerEvent('pointerdown', fromX, 100, { pointerId: 1, pointerType })
            );
            viewport()?.dispatchEvent(
                createPointerEvent('pointermove', toX, toY, { pointerId: 1, pointerType })
            );
            viewport()?.dispatchEvent(
                createPointerEvent('pointerup', toX, toY, { pointerId: 1, pointerType })
            );
            update();
        };
        swipe(300, 100);
        expect(current()).toBe(1);
        swipe(100, 300, 100, 'mouse');
        expect(current()).toBe(0);
        swipe(300, 290);
        expect(current()).toBe(0);
        swipe(300, 250, 400);
        expect(current()).toBe(0);
        expect(app.changes.map(change => change.source)).toEqual(['gesture', 'gesture']);
    });

    it('starts no drag from a field in a slide', () => {
        @Component({
            imports: [CarouselModule],
            template: `<durusu-carousel aria-label="Form" effect="fade">
                <durusu-carousel-slide><input class="field" /></durusu-carousel-slide>
                <durusu-carousel-slide>b</durusu-carousel-slide>
            </durusu-carousel>`
        })
        class Fields {}
        const { host, update, current } = render(Fields);
        const field = host().querySelector<HTMLElement>('.field');
        field?.dispatchEvent(
            createPointerEvent('pointerdown', 300, 100, { pointerId: 1, pointerType: 'mouse' })
        );
        field?.dispatchEvent(
            createPointerEvent('pointermove', 100, 100, { pointerId: 1, pointerType: 'mouse' })
        );
        field?.dispatchEvent(
            createPointerEvent('pointerup', 100, 100, { pointerId: 1, pointerType: 'mouse' })
        );
        update();
        expect(current()).toBe(0);
    });

    it('fits its height to the slide in view under autoHeight', () => {
        const { app, update, slides, viewport, press, next, host } = render();
        app.effect.set('fade');
        app.autoHeight.set(true);
        update();
        expect(host().classList).toContain('duc-carousel--auto-height');
        slides().forEach((slide, index) =>
            Object.defineProperty(slide, 'offsetHeight', {
                value: 100 + index * 10,
                configurable: true
            })
        );
        press(next());
        expect(viewport()?.style.getPropertyValue('--_viewport-block-size')).toBe('110px');
        app.autoHeight.set(false);
        update();
        press(next());
        expect(viewport()?.style.getPropertyValue('--_viewport-block-size')).toBe('');
    });

    it('spans a slide over several, and draws a flush one unpadded', () => {
        @Component({
            imports: [CarouselModule],
            template: `<durusu-carousel aria-label="Wide" slidesPerView="3">
                <durusu-carousel-slide span="2" flush>a</durusu-carousel-slide>
                <durusu-carousel-slide span="0">b</durusu-carousel-slide>
                <durusu-carousel-slide>c</durusu-carousel-slide>
            </durusu-carousel>`
        })
        class Wide {}
        const { slides } = render(Wide);
        expect(slides()[0]?.style.getPropertyValue('--_span')).toBe('2');
        expect(slides()[0]?.classList).toContain('duc-carousel-slide--flush');
        expect(slides()[1]?.style.getPropertyValue('--_span')).toBe('');
        expect(slides()[2]?.classList).not.toContain('duc-carousel-slide--flush');
    });

    it('renders lazy content near the view, and keeps it once rendered', () => {
        @Component({
            imports: [CarouselModule],
            template: `<durusu-carousel aria-label="Photos" [preload]="preload()" [(index)]="index">
                @for (n of slides; track n) {
                    <durusu-carousel-slide>
                        <ng-template carouselSlideContent><img [alt]="'Photo ' + n" /></ng-template>
                    </durusu-carousel-slide>
                }
            </durusu-carousel>`
        })
        class Lazy {
            readonly slides = [0, 1, 2, 3, 4, 5];
            readonly preload = signal<number | undefined>(undefined);
            readonly index = signal(0);
        }
        const { slides, app, update } = render(Lazy);
        const rendered = () => slides().map(slide => slide.querySelector('img') !== null);
        expect(rendered()).toEqual([true, true, false, false, false, false]);
        app.index.set(3);
        update();
        expect(rendered()).toEqual([true, true, true, true, true, false]);
        app.preload.set(0);
        app.index.set(5);
        update();
        expect(rendered()).toEqual([true, true, true, true, true, true]);
    });

    it('draws indicators of your own inside its tabs', () => {
        @Component({
            imports: [CarouselModule],
            template: `<durusu-carousel aria-label="Gallery">
                @for (n of [1, 2, 3]; track n) {
                    <durusu-carousel-slide>{{ n }}</durusu-carousel-slide>
                }
                <ng-template carouselIndicator let-page let-current="current" let-start="start">
                    <span class="thumb" [class.on]="current">{{ page }}/{{ start }}</span>
                </ng-template>
            </durusu-carousel>`
        })
        class Thumbs {}
        const { dots, press, host } = render(Thumbs);
        expect(host().querySelector('.duc-carousel__indicators--custom')).not.toBeNull();
        expect(dots().map(dot => dot.textContent?.trim())).toEqual(['0/0', '1/1', '2/2']);
        expect(dots()[0]?.querySelector('.thumb.on')).not.toBeNull();
        press(dots()[2] ?? null);
        expect(dots()[2]?.querySelector('.thumb.on')).not.toBeNull();
        expect(dots()[2]?.getAttribute('aria-label')).toBe('Slide 3 of 3');
    });

    it('keeps the lazy content and indicators of a carousel nested in a slide its own', () => {
        @Component({
            imports: [CarouselModule],
            template: `<durusu-carousel aria-label="Outer">
                <durusu-carousel-slide>
                    <span class="outer">outer</span>
                    <durusu-carousel aria-label="Inner">
                        <durusu-carousel-slide>
                            <ng-template carouselSlideContent
                                ><span class="inner">inner</span></ng-template
                            >
                        </durusu-carousel-slide>
                        <durusu-carousel-slide>b</durusu-carousel-slide>
                        <ng-template carouselIndicator let-page
                            ><span class="thumb">{{ page }}</span></ng-template
                        >
                    </durusu-carousel>
                </durusu-carousel-slide>
                <durusu-carousel-slide>2</durusu-carousel-slide>
            </durusu-carousel>`
        })
        class Nested {}
        const { host } = render(Nested);
        const outer = host();
        // Exactly one copy of the inner carousel's indicators.
        expect(outer.querySelectorAll('.inner').length).toBe(1);
        expect(outer.querySelectorAll('.thumb').length).toBe(2);
        expect(outer.querySelector('durusu-carousel .thumb')).not.toBeNull();
    });

    describe('rotating', () => {
        function rotating(providers: (Provider | EnvironmentProviders)[] = []) {
            vi.useFakeTimers();
            const harness = render(Host, providers);
            harness.app.autoplay.set(1000);
            harness.update();
            return harness;
        }

        it('has no rotation button of its own, and moves on every interval, round from the last', () => {
            const { host, current, update, status, app } = rotating();
            expect(host().querySelector('.duc-carousel__rotation')).toBeNull();
            expect(host().classList).toContain('duc-carousel--autoplay');
            expect(host().classList).toContain('duc-carousel--rotating');
            expect(status()?.getAttribute('aria-live')).toBe('off');
            for (const expected of [1, 2, 3, 4, 0]) {
                vi.advanceTimersByTime(1000);
                update();
                expect(current()).toBe(expected);
            }
            expect(app.changes.every(change => change.source === 'autoplay')).toBe(true);
        });

        it('takes a bare autoplay at the config’s interval, and a duration string', () => {
            vi.useFakeTimers();
            const { app, update, current, host } = render(Host, [
                provideCarouselConfig({ autoplayInterval: 300 })
            ]);
            app.autoplay.set(true);
            update();
            expect(host().style.getPropertyValue('--_autoplay-duration')).toBe('300ms');
            vi.advanceTimersByTime(300);
            update();
            expect(current()).toBe(1);
            (app.autoplay as unknown as { set(value: string): void }).set('2s');
            update();
            expect(host().style.getPropertyValue('--_autoplay-duration')).toBe('2000ms');
        });

        it('stops and starts by pause() and play(), says which in playing, and tells rotationChange', () => {
            const { current, update, host, app, toggle, carousel } = rotating();
            expect(carousel().playing()).toBe(true);
            toggle();
            expect(carousel().playing()).toBe(false);
            expect(host().classList).not.toContain('duc-carousel--rotating');
            vi.advanceTimersByTime(5000);
            update();
            expect(current()).toBe(0);
            toggle();
            vi.advanceTimersByTime(1000);
            update();
            expect(current()).toBe(1);
            // On when autoplay comes in, then off and on through the API.
            expect(app.rotations).toEqual([true, false, true]);
        });

        it('pauses under a mouse, and goes on with what was left of the turn', () => {
            const { host, current, update } = rotating();
            vi.advanceTimersByTime(600);
            host().dispatchEvent(
                createPointerEvent('pointerenter', 0, 0, { pointerType: 'mouse' })
            );
            update();
            vi.advanceTimersByTime(5000);
            update();
            expect(current()).toBe(0);
            host().dispatchEvent(
                createPointerEvent('pointerleave', 0, 0, { pointerType: 'mouse' })
            );
            update();
            vi.advanceTimersByTime(399);
            update();
            expect(current()).toBe(0);
            vi.advanceTimersByTime(2);
            update();
            expect(current()).toBe(1);
        });

        it('still plays while a mouse holds it, stopping at one pause(), and plays under the mouse at play()', () => {
            const { host, current, update, app, toggle, carousel } = rotating();
            const over = () => {
                host().dispatchEvent(
                    createPointerEvent('pointerenter', 0, 0, { pointerType: 'mouse' })
                );
                update();
            };
            const away = () => {
                host().dispatchEvent(
                    createPointerEvent('pointerleave', 0, 0, { pointerType: 'mouse' })
                );
                update();
            };
            over();
            // Hovering holds it without changing `playing`.
            expect(carousel().playing()).toBe(true);
            expect(host().classList).not.toContain('duc-carousel--rotating');
            const told = app.rotations.length;
            vi.advanceTimersByTime(3000);
            update();
            expect(current()).toBe(0);
            // `pause()` stops it, and it stays stopped as the mouse leaves.
            toggle();
            expect(carousel().playing()).toBe(false);
            expect(app.rotations.slice(told)).toEqual([false]);
            away();
            vi.advanceTimersByTime(3000);
            update();
            expect(current()).toBe(0);
            // Played while hovered, it plays.
            over();
            toggle();
            expect(carousel().playing()).toBe(true);
            expect(host().classList).toContain('duc-carousel--rotating');
            vi.advanceTimersByTime(1000);
            update();
            expect(current()).toBe(1);
            // Leaving and coming back holds it again, still playing.
            away();
            over();
            expect(host().classList).not.toContain('duc-carousel--rotating');
            expect(carousel().playing()).toBe(true);
        });

        it('goes on past a wheel or a finger scrolling the page, and stops for one along the slides', () => {
            const { viewport, update, current, carousel } = rotating([
                provideCarouselConfig({ stopOnInteraction: true })
            ]);
            const touch = (type: string, x = 0, y = 0) => {
                const event = new Event(type, { bubbles: true });
                const touches = type === 'touchend' ? [] : [{ clientX: x, clientY: y }];
                Object.defineProperty(event, 'touches', { value: touches });
                viewport()?.dispatchEvent(event);
                update();
            };
            const playing = () => carousel().playing();
            viewport()?.dispatchEvent(new WheelEvent('wheel', { deltaX: 2, deltaY: 120 }));
            update();
            touch('touchstart', 100, 200);
            touch('touchmove', 104, 120);
            touch('touchend');
            expect(playing()).toBe(true);
            vi.advanceTimersByTime(1000);
            update();
            expect(current()).toBe(1);
            touch('touchstart', 200, 100);
            touch('touchmove', 120, 104);
            touch('touchend');
            expect(playing()).toBe(false);
        });

        it('stops for a wheel along the slides, or a mouse wheel turned sideways with Shift', () => {
            for (const init of [
                { deltaX: 80, deltaY: 4 },
                { deltaY: 100, shiftKey: true }
            ]) {
                const { viewport, update, carousel } = rotating([
                    provideCarouselConfig({ stopOnInteraction: true })
                ]);
                viewport()?.dispatchEvent(new WheelEvent('wheel', init));
                update();
                expect(carousel().playing()).toBe(false);
            }
        });

        it('waits while a finger is on the slides, and goes on once it lifts', () => {
            const { viewport, update, current } = rotating();
            const touch = (type: string) => {
                const event = new Event(type, { bubbles: true });
                const touches = type === 'touchend' ? [] : [{ clientX: 10, clientY: 10 }];
                Object.defineProperty(event, 'touches', { value: touches });
                viewport()?.dispatchEvent(event);
                update();
            };
            touch('touchstart');
            vi.advanceTimersByTime(3000);
            update();
            expect(current()).toBe(0);
            touch('touchend');
            vi.advanceTimersByTime(1000);
            update();
            expect(current()).toBe(1);
        });

        it('is not paused by a finger passing over', () => {
            const { host, current, update } = rotating();
            host().dispatchEvent(
                createPointerEvent('pointerenter', 0, 0, { pointerType: 'touch' })
            );
            vi.advanceTimersByTime(1000);
            update();
            expect(current()).toBe(1);
        });

        it('stops for good on a move of the user’s, when the config says so', () => {
            const { next, press, current, update, carousel } = rotating([
                provideCarouselConfig({ stopOnInteraction: true })
            ]);
            press(next());
            expect(current()).toBe(1);
            expect(carousel().playing()).toBe(false);
            vi.advanceTimersByTime(5000);
            update();
            expect(current()).toBe(1);
        });

        it('goes on from the slide a move of the user’s goes to, with a whole turn there', () => {
            const { next, previous, press, update, current, carousel } = rotating();
            vi.advanceTimersByTime(600);
            press(next());
            expect(current()).toBe(1);
            expect(carousel().playing()).toBe(true);
            vi.advanceTimersByTime(999);
            update();
            expect(current()).toBe(1);
            vi.advanceTimersByTime(1);
            update();
            expect(current()).toBe(2);
            press(previous());
            expect(current()).toBe(1);
            vi.advanceTimersByTime(1000);
            update();
            expect(current()).toBe(2);
        });

        it('stops on keyboard focus inside, whatever the config', () => {
            const { host, update, current, carousel } = rotating();
            const link = host().querySelector<HTMLElement>('.inside');
            // jsdom has no :focus-visible, so the link fakes it.
            const matches = link?.matches.bind(link);
            if (link && matches) {
                Object.defineProperty(link, 'matches', {
                    value: (selector: string) => selector === ':focus-visible' || matches(selector)
                });
            }
            link?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
            update();
            expect(carousel().playing()).toBe(false);
            vi.advanceTimersByTime(3000);
            update();
            expect(current()).toBe(0);
        });

        it('pauses while the page is hidden', () => {
            const { current, update } = rotating();
            Object.defineProperty(document, 'visibilityState', {
                value: 'hidden',
                configurable: true
            });
            document.dispatchEvent(new Event('visibilitychange'));
            update();
            vi.advanceTimersByTime(5000);
            update();
            expect(current()).toBe(0);
            Object.defineProperty(document, 'visibilityState', {
                value: 'visible',
                configurable: true
            });
            document.dispatchEvent(new Event('visibilitychange'));
            update();
            vi.advanceTimersByTime(1000);
            update();
            expect(current()).toBe(1);
        });

        it('starts stopped where motion is reduced or off', () => {
            const { host, current, update, carousel } = rotating([
                provideMotionConfig({ animationsDisabled: true })
            ]);
            expect(carousel().playing()).toBe(false);
            expect(host().classList).not.toContain('duc-carousel--rotating');
            // The current pill is drawn full.
            expect(host().classList).toContain('duc-carousel--stopped');
            vi.advanceTimersByTime(5000);
            update();
            expect(current()).toBe(0);
        });

        it('has no rotation for one page', () => {
            const { app, update, host, carousel } = rotating();
            app.slides.set(['A']);
            update();
            expect(carousel().playing()).toBe(false);
            expect(host().classList).not.toContain('duc-carousel--autoplay');
        });

        it('stops when destroyed', () => {
            const { fixture } = rotating();
            fixture.destroy();
            expect(() => vi.advanceTimersByTime(5000)).not.toThrow();
        });
    });

    it('uses the words of its labels provider', () => {
        const { host, next, dots, slides } = render(Host, [
            provideCarouselLabels({
                carousel: 'carrousel',
                slide: 'diapositive',
                next: 'Suivante',
                indicators: 'Choisir la diapositive',
                slideIndicator: (position, total) => `Diapositive ${position} sur ${total}`,
                slideLabel: (position, total) => `${position} sur ${total}`
            })
        ]);
        expect(host().getAttribute('aria-roledescription')).toBe('carrousel');
        expect(slides()[0]?.getAttribute('aria-roledescription')).toBe('diapositive');
        expect(slides()[0]?.getAttribute('aria-label')).toBe('1 sur 5');
        expect(next()?.getAttribute('aria-label')).toBe('Suivante');
        expect(dots()[0]?.getAttribute('aria-label')).toBe('Diapositive 1 sur 5');
        expect(host().querySelector('.duc-carousel__indicators')?.getAttribute('aria-label')).toBe(
            'Choisir la diapositive'
        );
    });

    it('takes defaults from its config provider', () => {
        const { host, previous, dots } = render(Host, [
            provideCarouselConfig({
                navigation: 'none',
                indicators: 'counter',
                effect: 'fade',
                orientation: 'vertical'
            })
        ]);
        expect(previous()).toBeNull();
        expect(dots().length).toBe(0);
        expect(host().classList).toContain('duc-carousel--fade');
        expect(host().classList).toContain('duc-carousel--vertical');
    });

    it('keeps a bad config number at its default, with a warning', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        vi.useFakeTimers();
        const { app, update, current } = render(Host, [
            provideCarouselConfig({ autoplayInterval: -1 })
        ]);
        app.autoplay.set(true);
        update();
        vi.advanceTimersByTime(5000);
        update();
        expect(current()).toBe(1);
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

/** Slide duration and curve as the stylesheet writes them, and the fade's two parts. */
const DURATION = CAROUSEL_MOTION_TOKENS.slideDuration;
const EASING = CAROUSEL_MOTION_TOKENS.slideEasing;
const FADE_OUT = `calc(${DURATION} * 0.35)`;
const FADE_IN = `calc(${DURATION} - ${DURATION} * 0.35)`;

describe('the carousel stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        const logger = { warn: (message: string) => warnings.push(message) };
        css = compile(here('./carousel.scss'), { ...options, logger }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('reads every token through its property', () => {
        for (const token of [
            'slide-gap',
            'slide-padding',
            'slide-border-radius',
            'slide-background-color',
            'peek-size',
            'navigation-inset',
            'indicator-size',
            'current-indicator-width',
            'indicator-gap',
            'indicator-target-size',
            'indicators-margin-block-start',
            'current-indicator-background-color',
            'rotating-indicator-background-color',
            'custom-indicator-border-radius',
            'slide-duration',
            'slide-easing',
            'parallax-amount',
            'depth-scale',
            'depth-opacity',
            'stagger-interval',
            'counter-font'
        ]) {
            expect(css).toContain(`var(--duc-carousel-${token}`);
        }
    });

    it('falls back to the design system’s values', () => {
        expect(css).toContain('var(--duc-carousel-slide-gap, 16px');
        expect(css).toContain('var(--duc-carousel-slide-border-radius, var(--durusu-sys-radius-xl');
        expect(css).toContain('var(--duc-carousel-indicator-gap, 8px');
        expect(css).toContain(
            'var(--duc-carousel-indicator-background-color, var(--durusu-sys-outline)'
        );
        // The script reads the same tokens as the stylesheet.
        expect(css).toContain(DURATION);
        expect(css).toContain(EASING);
        expect(css).not.toMatch(/--_(slide|fade|stagger-delay)/);
        expect(css).not.toMatch(/--durusu-sys-(text|fill|border|overlay)-/);
    });

    it('scrolls with snaps, and keeps edges and dots in forced colours', () => {
        // Scroll anchoring would move the slides again as a loop reorders them.
        expect(css).toContain('overflow-anchor: none');
        expect(css).toContain('scroll-snap-type: x mandatory');
        expect(css).toContain('scroll-snap-type: y mandatory');
        expect(css).toMatch(/forced-colors: active/);
    });

    it('fills the rotating pill from nothing, inside its own dot, over its track, from the right right to left', () => {
        // The fill lies over the track, clipped by the pill's corners.
        expect(css).toMatch(/@keyframes duc-carousel-turn \{\s*from \{\s*background-size: 0 100%/);
        expect(css).toMatch(/:dir\(rtl\)::before \{[^}]*background-position: right center/);
        expect(css).not.toMatch(/duc-carousel__indicator--current::after/);
        expect(css).not.toMatch(/scale: 0 1/);
    });

    it('paints every dot in its colour, so a pill whose turn is done fades to a dot with no flash', () => {
        expect(css).toMatch(
            /\.duc-carousel__indicator::before \{[^}]*color: var\(--duc-carousel-indicator-background-color[^}]*background-color: currentColor;[^}]*transition:[^}]*color var\(--duc-carousel-transition-duration/
        );
        // Only the dot taking its turn fades its background.
        expect(css).not.toMatch(
            /\.duc-carousel__indicator::before \{[^}]*transition:[^}]*background-color var/
        );
        expect(css).toMatch(
            /duc-carousel-turn var\(--_autoplay-duration, 5s\) linear both;[^}]*transition:[^}]*background-color var/
        );
    });

    it('moves the dots aside by transforms and grows the pill by a clip, never laying the row out again', () => {
        expect(css).toMatch(
            /\.duc-carousel__indicator \{\s*transition: translate var\(--duc-carousel-transition-duration, var\(--durusu-sys-duration-400/
        );
        expect(css).toMatch(
            /\.duc-carousel__indicator--current ~ \.duc-carousel__indicator \{\s*translate: calc\(/
        );
        expect(css).toMatch(/clip-path: inset\(0 calc\(/);
        expect(css).not.toMatch(/transition: min-inline-size/);
    });

    it('draws a stopped carousel’s pill whole, and the rotating pill in system colours', () => {
        expect(css).toMatch(
            /\.duc-carousel--stopped > \* > \*\)::before[^{]*\{[^}]*background-color: currentColor/
        );
        expect(css).toMatch(
            /@media \(forced-colors: active\) \{[^@]*duc-carousel__indicator--current::before \{[^}]*color: Highlight;[^}]*linear-gradient\(currentColor, currentColor\)/
        );
    });

    it('holds what it says out of sight within itself, so that right to left the page keeps its width', () => {
        expect(css).toMatch(/\.duc-carousel \{[^}]*position: relative/);
    });

    it('brings staggered parts in after the old words, one after another, each rising alone', () => {
        expect(css).toContain('translate: 0 var(--duc-carousel-stagger-distance, 12px)');
        expect(css).toContain(
            `opacity ${FADE_IN} ${EASING} calc(${DURATION} * 0.35 + var(--_stagger-index, 0) * var(--duc-carousel-stagger-interval, var(--durusu-sys-duration-80)))`
        );
        expect(css).toContain('will-change: opacity, translate');
        // Nothing in a fading slide scales, so a part's rise is its text's only motion.
        const fade = css
            .split('}')
            .filter(rule => rule.includes('.duc-carousel--fade'))
            .join('}');
        expect(fade).not.toMatch(/\bscale:/);
        expect(css).toMatch(
            /data-durusu-motion=reduced\] \.duc-carousel-stagger--out[^{]*\{\s*translate: none/
        );
    });

    it('crosses the slides over the whole time, while their words go through', () => {
        // Old text fades out over the first 35% of the time.
        expect(css).toContain(
            `.duc-carousel--fade > * > * > .duc-carousel-slide:not(.duc-carousel-slide--staggered) > *,\n  .duc-carousel-stagger--out {\n    opacity: 0;\n    transition: opacity ${FADE_OUT} linear;`
        );
        // New text fades in over the rest.
        expect(css).toContain(
            `.duc-carousel-slide--current:not(.duc-carousel-slide--staggered) > * {\n    opacity: 1;\n    transition: opacity ${FADE_IN} ${EASING} ${FADE_OUT};`
        );
        // The two slides cross on one curve and clock, adding up to one whole ground.
        const cross =
            /transition: opacity var\(--duc-carousel-slide-duration[^;]*\)\) var\(--duc-carousel-slide-easing[^;]*\)\),/;
        expect(css).toMatch(
            new RegExp(
                `\\.duc-carousel--fade > \\* > \\* > \\.duc-carousel-slide \\{[^}]*mix-blend-mode: plus-lighter;\\s*${cross.source}`
            )
        );
        expect(css).toMatch(
            /\.duc-carousel--fade > \* > \.duc-carousel__viewport \{[^}]*isolation: isolate/
        );
        expect(css).toContain('data-durusu-motion=reduced');
        expect(css).toMatch(/prefers-reduced-motion: reduce/);
    });
});

describe('carousel overrides', () => {
    const themeOnly = (body: string) =>
        compileString(`@use 'carousel/carousel-theme' as carousel;\n${body}`, options).css;

    it('writes a known token as its property', () => {
        expect(themeOnly(`.t { @include carousel.overrides((slide-gap: 4px)); }`)).toContain(
            '--duc-carousel-slide-gap: 4px'
        );
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of ['gap', 'scroll-duration', 'navigation-size', 'fade-duration']) {
            expect(() =>
                themeOnly(`.t { @include carousel.overrides((${unknown}: red)); }`)
            ).toThrow();
        }
    });

    it('is in the index, as carousel-overrides', () => {
        const themed = compileString(
            `@use 'index' as durusu;\n.t { @include durusu.carousel-overrides((slide-gap: 4px)); }`,
            options
        ).css;
        expect(themed).toContain('--duc-carousel-slide-gap: 4px');
    });
});

/** Whether the page has laid the slides out, which is false during the first change detection. */
let laidOut = false;

@Component({
    imports: [CarouselModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-carousel aria-label="Places" [index]="2">
            @for (slide of ['A', 'B', 'C', 'D', 'E']; track slide) {
                <durusu-carousel-slide>{{ slide }}</durusu-carousel-slide>
            }
        </durusu-carousel>
    `
})
class LateLayoutHost {
    constructor() {
        // Read before the carousel's first render, which finds the slides laid out.
        afterNextRender({ earlyRead: () => (laidOut = true) });
    }
}

describe('the carousel before layout', () => {
    it('opens on the slide asked for, though its slides aren’t laid out as it is created', () => {
        laidOut = false;
        const width = 400;
        const rect = (left: number) =>
            ({ left, right: left + width, top: 0, bottom: 200, width, height: 200 }) as DOMRect;
        const isViewport = (element: Element) =>
            element.classList.contains('duc-carousel__viewport');
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
            this: HTMLElement
        ) {
            return isViewport(this) || this.localName === 'durusu-carousel' ? width : 0;
        });
        vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (
            this: HTMLElement
        ) {
            // Before layout the row is as wide as its view, so there's nowhere to scroll.
            return isViewport(this) ? (laidOut ? width * 5 : width) : 0;
        });
        vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
            this: Element
        ) {
            if (!laidOut || this.localName !== 'durusu-carousel-slide') return rect(0);
            const viewport = this.closest<HTMLElement>('.duc-carousel__viewport');
            const index = [...(this.parentElement?.children ?? [])].indexOf(this);
            return rect(index * width - (viewport?.scrollLeft ?? 0));
        });
        const { current, status, viewport } = render(LateLayoutHost);
        expect(current()).toBe(2);
        expect(viewport()?.scrollLeft).toBe(2 * width);
        expect(status()?.textContent?.trim()).toBe('Slide 3 of 5');
        vi.restoreAllMocks();
    });
});

@Component({
    imports: [CarouselModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-carousel class="outer" aria-label="Outer">
            <durusu-carousel-slide>
                <durusu-carousel class="inner" aria-label="Inner">
                    @for (slide of ['a', 'b', 'c']; track slide) {
                        <durusu-carousel-slide
                            ><span class="inner-slide">{{ slide }}</span></durusu-carousel-slide
                        >
                    }
                </durusu-carousel>
            </durusu-carousel-slide>
            <durusu-carousel-slide>B</durusu-carousel-slide>
        </durusu-carousel>
    `
})
class NestedHost {}

describe('the carousel under stress', () => {
    it('goes on with a finger’s swipe when the finger’s own capture lets go to it', () => {
        const { app, update, current, viewport } = render();
        app.effect.set('fade');
        update();
        const child = viewport()?.querySelector('.inside');
        const touch = { pointerId: 7, pointerType: 'touch' };
        child?.dispatchEvent(createPointerEvent('pointerdown', 300, 100, touch));
        child?.dispatchEvent(createPointerEvent('pointermove', 280, 100, touch));
        // The viewport takes the finger from the element first touched.
        child?.dispatchEvent(createPointerEvent('lostpointercapture', 280, 100, touch));
        child?.dispatchEvent(createPointerEvent('pointermove', 100, 100, touch));
        child?.dispatchEvent(createPointerEvent('pointerup', 100, 100, touch));
        update();
        expect(current()).toBe(1);
        // Losing the viewport's own capture ends a gesture.
        viewport()?.dispatchEvent(createPointerEvent('pointerdown', 300, 100, touch));
        viewport()?.dispatchEvent(createPointerEvent('pointermove', 280, 100, touch));
        viewport()?.dispatchEvent(createPointerEvent('lostpointercapture', 280, 100, touch));
        viewport()?.dispatchEvent(createPointerEvent('pointermove', 100, 100, touch));
        viewport()?.dispatchEvent(createPointerEvent('pointerup', 100, 100, touch));
        update();
        expect(current()).toBe(1);
    });

    it('leaves a drag in a carousel nested in a slide to that one', () => {
        const { host, update } = render(NestedHost);
        const outer = host();
        const inner = outer.querySelector<HTMLElement>('.inner');
        const slide = inner?.querySelector('.inner-slide');
        const mouse = { pointerId: 1, pointerType: 'mouse' };
        slide?.dispatchEvent(createPointerEvent('pointerdown', 300, 100, mouse));
        slide?.dispatchEvent(createPointerEvent('pointermove', 200, 100, mouse));
        update();
        expect(inner?.classList).toContain('duc-carousel--dragging');
        expect(outer.classList).not.toContain('duc-carousel--dragging');
        slide?.dispatchEvent(createPointerEvent('pointerup', 200, 100, mouse));
        update();
    });

    it('lands on the new last slide when every slide is replaced by fewer', () => {
        const { app, update, current, status } = render();
        app.index.set(4);
        update();
        app.slides.set(['V', 'W', 'X']);
        update();
        expect(current()).toBe(2);
        expect(app.index()).toBe(2);
        expect(status()?.textContent?.trim()).toBe('Slide 3 of 3');
    });

    it('measures slides that change size together once, after the last', async () => {
        const { app, update, slides, carousel } = render();
        app.autoHeight.set(true);
        update();
        const measured = vi.spyOn(carousel() as unknown as { _measure(): unknown }, '_measure');
        resize(...slides());
        expect(measured).not.toHaveBeenCalled();
        await Promise.resolve();
        expect(measured).toHaveBeenCalledTimes(1);
    });

    it('measures where the slides rest in a parent scaled by a transform', () => {
        const { app, update, slides, viewport, setWidth, carousel } = render(Host, [
            provideMotionConfig({ animationsDisabled: true })
        ]);
        app.peek.set(false);
        update();
        const width = 400;
        const scale = 0.5;
        const viewportElement = viewport();
        if (!viewportElement) throw new Error('No viewport.');
        // Drawn at half size; laid out and scrolled at full size.
        const rect = (left: number, size: number) =>
            ({
                left,
                right: left + size,
                top: 0,
                bottom: 100,
                width: size,
                height: 100
            }) as DOMRect;
        Object.defineProperty(viewportElement, 'clientWidth', { value: width, configurable: true });
        Object.defineProperty(viewportElement, 'offsetWidth', { value: width, configurable: true });
        Object.defineProperty(viewportElement, 'scrollWidth', {
            value: width * 5,
            configurable: true
        });
        viewportElement.getBoundingClientRect = () => rect(0, width * scale);
        slides().forEach((slide, index) => {
            Object.defineProperty(slide, 'offsetWidth', { value: width, configurable: true });
            slide.getBoundingClientRect = () =>
                rect((index * width - viewportElement.scrollLeft) * scale, width * scale);
        });
        setWidth(width);
        carousel().goTo(3);
        update();
        expect(viewportElement.scrollLeft).toBe(3 * width);
    });
});

describe('the carousel in real-world use', () => {
    /** Lays the slides out `width` each in CSS `order`. `width` is read each call. */
    function layOutByOrder(
        viewport: HTMLElement | null,
        slides: HTMLElement[],
        width: () => number
    ) {
        if (!viewport) throw new Error('No viewport.');
        const rect = (left: number) =>
            ({
                left,
                right: left + width(),
                top: 0,
                bottom: 200,
                width: width(),
                height: 200
            }) as DOMRect;
        Object.defineProperty(viewport, 'clientWidth', { get: width, configurable: true });
        Object.defineProperty(viewport, 'scrollWidth', {
            get: () => width() * slides.length,
            configurable: true
        });
        viewport.getBoundingClientRect = () => rect(0);
        slides.forEach((slide, index) => {
            Object.defineProperty(slide, 'offsetWidth', { get: width, configurable: true });
            slide.getBoundingClientRect = () =>
                rect(Number(slide.style.order || index) * width() - viewport.scrollLeft);
        });
    }

    it('keeps its slide when a resize scrolls the row before it hears of the resize', () => {
        const { app, update, slides, viewport, setWidth, carousel, current } = render(Host, [
            provideMotionConfig({ animationsDisabled: true })
        ]);
        app.peek.set(false);
        update();
        let width = 400;
        const viewportElement = viewport();
        if (!viewportElement) throw new Error('No viewport.');
        layOutByOrder(viewportElement, slides(), () => width);
        setWidth(width);
        carousel().goTo(3);
        update();
        expect(viewportElement.scrollLeft).toBe(1200);
        // Narrower: the browser snaps the scroll to another slide before the resize callback runs.
        width = 300;
        viewportElement.scrollLeft = 600;
        viewportElement.dispatchEvent(new Event('scrollend'));
        update();
        expect(current()).toBe(3);
        expect(app.index()).toBe(3);
        expect(viewportElement.scrollLeft).toBe(900);
        expect(app.changes.map(change => change.index)).toEqual([3]);
    });

    it('keeps its slide when the loop goes, though it was measured laid round', () => {
        const { app, update, slides, viewport, setWidth, current } = render(Host, [
            provideMotionConfig({ animationsDisabled: true })
        ]);
        app.slides.set(['1', '2', '3', '4', '5', '6', '7']);
        app.peek.set(false);
        app.loop.set(true);
        update();
        const viewportElement = viewport();
        layOutByOrder(viewportElement, slides(), () => 400);
        setWidth(400);
        app.index.set(4);
        update();
        expect(slides()[0]?.style.order).not.toBe('0');
        app.loop.set(false);
        update();
        expect(current()).toBe(4);
        expect(app.index()).toBe(4);
        expect(viewportElement?.scrollLeft).toBe(1600);
    });

    it('moves on its arrow keys and drags inside a grid, a list box or a tab list of the page', () => {
        @Component({
            imports: [CarouselModule],
            template: `<div role="grid">
                <durusu-carousel aria-label="In a cell" [peek]="false">
                    <durusu-carousel-slide><a href="#" class="inside">a</a></durusu-carousel-slide>
                    <durusu-carousel-slide>b</durusu-carousel-slide>
                    <durusu-carousel-slide>c</durusu-carousel-slide>
                </durusu-carousel>
            </div>`
        })
        class InGrid {}
        const { host, key, current, update, viewport, slides } = render(InGrid, [
            provideMotionConfig({ animationsDisabled: true })
        ]);
        key(host().querySelector('.inside'), 'ArrowRight');
        expect(current()).toBe(1);
        layOutByOrder(viewport(), slides(), () => 400);
        const mouse = { pointerId: 1, pointerType: 'mouse' };
        const slide = slides()[1];
        slide?.dispatchEvent(createPointerEvent('pointerdown', 300, 100, mouse));
        slide?.dispatchEvent(createPointerEvent('pointermove', 200, 100, mouse));
        update();
        expect(host().classList).toContain('duc-carousel--dragging');
        slide?.dispatchEvent(createPointerEvent('pointerup', 100, 100, mouse));
        update();
    });

    it('is not stopped by keyboard focus while it has no rotation, so rotation added later plays', () => {
        vi.useFakeTimers();
        const { app, host, update, current, carousel } = render();
        const link = host().querySelector<HTMLElement>('.inside');
        const matches = link?.matches.bind(link);
        if (link && matches) {
            Object.defineProperty(link, 'matches', {
                value: (selector: string) => selector === ':focus-visible' || matches(selector)
            });
        }
        link?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        update();
        app.autoplay.set(1000);
        update();
        expect(carousel().playing()).toBe(true);
        vi.advanceTimersByTime(1000);
        update();
        expect(current()).toBe(1);
    });

    describe('keeping its turn in step with the rotating pill', () => {
        function rotating() {
            vi.useFakeTimers();
            const harness = render();
            harness.app.autoplay.set(1000);
            harness.update();
            return harness;
        }
        const hover = (host: HTMLElement, type: 'pointerenter' | 'pointerleave') =>
            host.dispatchEvent(createPointerEvent(type, 0, 0, { pointerType: 'mouse' }));

        it('keeps the turn run when its own dot is pressed during a hold', () => {
            const { host, update, current, dots, press } = rotating();
            vi.advanceTimersByTime(600);
            hover(host(), 'pointerenter');
            update();
            press(dots()[0] ?? null);
            hover(host(), 'pointerleave');
            update();
            vi.advanceTimersByTime(399);
            update();
            expect(current()).toBe(0);
            vi.advanceTimersByTime(2);
            update();
            expect(current()).toBe(1);
        });

        it('counts a new interval from the time the turn has run, as the pill does', () => {
            const { app, update, current } = rotating();
            vi.advanceTimersByTime(600);
            app.autoplay.set(2000);
            update();
            vi.advanceTimersByTime(1399);
            update();
            expect(current()).toBe(0);
            vi.advanceTimersByTime(2);
            update();
            expect(current()).toBe(1);
            // Shorter than the time already run: the turn ends at once.
            vi.advanceTimersByTime(1500);
            app.autoplay.set(1000);
            update();
            vi.advanceTimersByTime(0);
            update();
            expect(current()).toBe(2);
        });
    });
});

describe('the carousel while hidden', () => {
    it('goes where it is moved while hidden, and opens there', () => {
        const { app, update, slides, viewport, setWidth, carousel, current } = render(Host, [
            provideMotionConfig({ animationsDisabled: true })
        ]);
        app.peek.set(false);
        update();
        const viewportElement = viewport();
        if (!viewportElement) throw new Error('No viewport.');
        layOut(viewportElement, slides(), 400);
        setWidth(400);
        // In a closed tab: no size, and the scroll stays at 0.
        Object.defineProperty(viewportElement, 'clientWidth', { value: 0, configurable: true });
        Object.defineProperty(viewportElement, 'scrollLeft', {
            get: () => 0,
            set: () => undefined,
            configurable: true
        });
        carousel().next();
        carousel().next();
        update();
        expect(current()).toBe(2);
        expect(app.index()).toBe(2);
        viewportElement.dispatchEvent(new Event('scrollend'));
        update();
        expect(current()).toBe(2);
        Reflect.deleteProperty(viewportElement, 'scrollLeft');
        layOut(viewportElement, slides(), 400);
        setWidth(400);
        expect(current()).toBe(2);
        expect(viewportElement.scrollLeft).toBe(800);
    });
});
