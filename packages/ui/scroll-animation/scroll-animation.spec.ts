import {
    ApplicationRef,
    Component,
    ElementRef,
    PLATFORM_ID,
    signal,
    viewChild
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { required } from '@durusu/base/testing';
import { MotionService } from '@durusu/base/motion';
import { ScrollAnimation } from './scroll-animation';
import { provideScrollAnimationConfig } from './scroll-animation-config';
import { ScrollAnimationGroup } from './scroll-animation-group';
import { ScrollAnimationModule } from './scroll-animation-module';
import { ScrollParallax } from './scroll-parallax';
import { ScrollProgress } from './scroll-progress';
import { ScrollAnimationEffect, ScrollAnimationScrub } from './scroll-animation-types';
import { _scrubAttribute } from './scroll-animation-transforms';
import { _ScrollWatcher } from './scroll-watcher';

/** Stand-in `IntersectionObserver` that reports what a test tells it to. */
class FakeObserver {
    static all: FakeObserver[] = [];
    readonly targets = new Set<Element>();
    constructor(
        readonly callback: IntersectionObserverCallback,
        readonly options: IntersectionObserverInit
    ) {
        FakeObserver.all.push(this);
    }
    observe(target: Element) {
        this.targets.add(target);
    }
    unobserve(target: Element) {
        this.targets.delete(target);
    }
    disconnect() {
        this.targets.clear();
    }
}

/** Observers watching an element. */
const watching = (element: Element) =>
    FakeObserver.all.filter(observer => observer.targets.has(element));

/**
 * Reports an element's place in a 1024 × 768 window: past the line (`in`), scrolled past (`above`),
 * below the line but showing (`line`), or out of sight below (`below`).
 */
function report(element: Element, where: 'in' | 'above' | 'line' | 'below') {
    const top = { in: 300, above: -400, line: 700, below: 1000 }[where];
    const box = { top, bottom: top + 100, left: 0, right: 200, width: 200, height: 100 };
    const entry = {
        target: element,
        isIntersecting: where === 'in' || where === 'above',
        boundingClientRect: box as DOMRect,
        rootBounds: { top: -1_000_000, bottom: 691 } as DOMRect
    } as IntersectionObserverEntry;
    for (const observer of watching(element)) {
        observer.callback([entry], observer as unknown as IntersectionObserver);
    }
}

let frames: FrameRequestCallback[] = [];
const runFrames = () => {
    const due = frames;
    frames = [];
    for (const frame of due) frame(0);
};

let motion: 'enabled' | 'reduced' | 'disabled' = 'enabled';
const animation = {
    provide: MotionService,
    useValue: {
        animate: () => motion === 'enabled',
        state: () => motion,
        disabled: () => motion === 'disabled'
    }
};

let viewTimeline = false;

/** Stand-in Web Animation, which a test finishes or cancels. */
class FakeAnimation extends EventTarget {
    cancelled = false;
    cancel() {
        this.cancelled = true;
        this.dispatchEvent(new Event('cancel'));
    }
    finish() {
        this.dispatchEvent(new Event('finish'));
    }
}

/** What each element was asked to animate, in order. */
let played: Array<{
    element: Element;
    keyframes: Keyframe[];
    options: KeyframeAnimationOptions;
    animation: FakeAnimation;
}> = [];
const playedOn = (element: Element) => played.filter(entry => entry.element === element);

/** Computed style the stylesheet would give: times, curves and the waiting pose. */
const STYLE: Record<string, (element: Element) => string> = {
    '--_scroll-animation-enter-duration': () => '0.8s',
    '--_scroll-animation-enter-easing': () => ' cubic-bezier(0.2, 0, 0, 1)',
    '--_scroll-animation-exit-duration': () => '250ms',
    '--_scroll-animation-exit-easing': () => 'cubic-bezier(0.3, 0, 1, 1)',
    opacity: element => (element.classList.contains('duc-scroll-animation--hidden') ? '0' : '1'),
    translate: element =>
        element.classList.contains('duc-scroll-animation--hidden') ? '0px 32px' : 'none',
    scale: () => 'none',
    rotate: () => 'none',
    filter: () => 'none',
    'clip-path': () => 'none'
};

beforeEach(() => {
    motion = 'enabled';
    viewTimeline = false;
    FakeObserver.all = [];
    frames = [];
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(frame => {
        frames.push(frame);
        return frames.length;
    });
    vi.spyOn(CSS, 'supports').mockImplementation(
        (property: string) => viewTimeline && property.startsWith('animation-timeline')
    );
    played = [];
    Object.defineProperty(HTMLElement.prototype, 'animate', {
        configurable: true,
        value(this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
            const animation = new FakeAnimation();
            played.push({ element: this, keyframes, options, animation });
            return animation;
        }
    });
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation(element => {
        const style = computed(element);
        return new Proxy(style, {
            get(target, key) {
                if (key === 'getPropertyValue') {
                    return (name: string) =>
                        STYLE[name]?.(element) ?? target.getPropertyValue(name);
                }
                const value = Reflect.get(target, key) as unknown;
                return typeof value === 'function' ? value.bind(target) : value;
            }
        });
    });
});

afterEach(() => {
    delete (HTMLElement.prototype as { animate?: unknown }).animate;
    document
        .querySelectorAll('[ng-server-context]')
        .forEach(element => element.removeAttribute('ng-server-context'));
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

@Component({
    imports: [ScrollAnimationModule],
    template: `
        <section
            id="one"
            [durusuScrollAnimation]="attribute()"
            [effect]="effect()"
            [distance]="distance()"
            [offset]="offset()"
            [once]="once()"
            [scrub]="scrub()"
            [delay]="delay()"
            (revealedChange)="changes.push($event)"
            #one="durusuScrollAnimation"
        >
            <button type="button">Inside</button>
        </section>
    `
})
class Single {
    readonly attribute = signal<ScrollAnimationEffect | ''>('');
    readonly effect = signal<ScrollAnimationEffect | undefined>(undefined);
    readonly distance = signal<'small' | 'medium' | 'large' | undefined>(undefined);
    readonly offset = signal<number | string | undefined>(undefined);
    readonly once = signal<boolean | undefined>(undefined);
    readonly scrub = signal<ScrollAnimationScrub | string | undefined>(undefined);
    readonly delay = signal<number | string | undefined>(undefined);
    readonly changes: boolean[] = [];
    readonly animationRef = viewChild.required<ScrollAnimation>('one');
}

async function create<T>(type: new () => T, providers: unknown[] = []) {
    TestBed.configureTestingModule({ providers: [animation, ...(providers as never[])] });
    const fixture = TestBed.createComponent(type);
    await fixture.whenStable();
    return fixture as ComponentFixture<T>;
}

const host = (fixture: ComponentFixture<unknown>, selector = '#one') =>
    required((fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(selector), selector);

describe('ScrollAnimation', () => {
    const HIDDEN = 'duc-scroll-animation--hidden';
    const MOVING = 'duc-scroll-animation--moving';

    it('hides the element until it crosses the line, then plays its arrival', async () => {
        const fixture = await create(Single);
        const element = host(fixture);
        expect(element.classList).toContain('duc-scroll-animation');
        expect(element.classList).toContain('duc-scroll-animation--rise');
        expect(element.classList).toContain('duc-scroll-animation--medium');
        expect(element.classList).toContain(HIDDEN);
        expect(fixture.componentInstance.animationRef().revealed()).toBe(false);

        report(element, 'in');
        await fixture.whenStable();
        expect(element.classList).not.toContain(HIDDEN);
        expect(fixture.componentInstance.changes).toEqual([true]);
        // From the waiting pose, read off the element, to wherever the stylesheet puts it.
        const [arrival] = playedOn(element);
        expect(arrival?.keyframes).toEqual([
            { offset: 0, opacity: '0', translate: '0px 32px', scale: 'none' }
        ]);
        expect(arrival?.options).toEqual({
            duration: 800,
            delay: 0,
            easing: 'cubic-bezier(0.2, 0, 0, 1)',
            fill: 'backwards'
        });
        // Its own transitions stay out of it until it lands.
        expect(element.classList).toContain(MOVING);
        arrival?.animation.finish();
        expect(element.classList).not.toContain(MOVING);
        // Once by default: it stops watching.
        expect(watching(element)).toEqual([]);
    });

    it('reaches the line back past the start edge, and moves the far edge in by the offset', async () => {
        const fixture = await create(Single);
        const element = host(fixture);
        expect(watching(element)[0]?.options.rootMargin).toBe('1000000px 0px -10% 0px');

        fixture.componentInstance.offset.set(80);
        await fixture.whenStable();
        expect(watching(element)[0]?.options.rootMargin).toBe('1000000px 0px -80px 0px');

        fixture.componentInstance.offset.set(0);
        await fixture.whenStable();
        expect(watching(element)[0]?.options.rootMargin).toBe('1000000px 0px 0px 0px');
    });

    it('warns about an offset it cannot use, and keeps the config', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const fixture = await create(Single);
        fixture.componentInstance.offset.set('2rem');
        await fixture.whenStable();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('offset ignored "2rem"'));
        expect(watching(host(fixture))[0]?.options.rootMargin).toBe('1000000px 0px -10% 0px');
    });

    it('shows an element already scrolled past at once, however fast the scroll went', async () => {
        const fixture = await create(Single);
        const element = host(fixture);
        report(element, 'above');
        await fixture.whenStable();
        expect(element.classList).not.toContain(HIDDEN);
        expect(played).toEqual([]);
        expect(fixture.componentInstance.changes).toEqual([true]);
    });

    it('keeps an element below the line hidden', async () => {
        const fixture = await create(Single);
        const element = host(fixture);
        report(element, 'below');
        report(element, 'line');
        await fixture.whenStable();
        expect(element.classList).toContain(HIDDEN);
    });

    it('leaves in reverse when it goes back below the line, unless once', async () => {
        const fixture = await create(Single);
        fixture.componentInstance.once.set(false);
        await fixture.whenStable();
        const element = host(fixture);
        report(element, 'in');
        await fixture.whenStable();
        report(element, 'above');
        await fixture.whenStable();
        expect(element.classList).not.toContain(HIDDEN);

        // Below the line, still showing: it leaves, from where it is, on the exit curve.
        report(element, 'line');
        await fixture.whenStable();
        expect(element.classList).toContain(HIDDEN);
        const departure = playedOn(element)[1];
        expect(departure?.keyframes).toEqual([
            { offset: 0, opacity: '1', translate: 'none', scale: 'none' }
        ]);
        expect(departure?.options.duration).toBe(250);
        expect(departure?.options.easing).toBe('cubic-bezier(0.3, 0, 1, 1)');
        // The arrival it turned back from is gone.
        expect(playedOn(element)[0]?.animation.cancelled).toBe(true);

        report(element, 'in');
        await fixture.whenStable();
        expect(element.classList).not.toContain(HIDDEN);
        expect(fixture.componentInstance.changes).toEqual([true, false, true]);

        // Out of sight below: it hides at once.
        const count = played.length;
        report(element, 'below');
        await fixture.whenStable();
        expect(element.classList).toContain(HIDDEN);
        expect(played.length).toBe(count);
    });

    it('watches no more once revealed for good, though its inputs change', async () => {
        const fixture = await create(Single);
        const element = host(fixture);
        report(element, 'in');
        await fixture.whenStable();
        expect(watching(element)).toEqual([]);
        fixture.componentInstance.offset.set('30%');
        await fixture.whenStable();
        expect(watching(element)).toEqual([]);
        // Revealed by hand before the line, it is let go as it crosses.
        fixture.componentInstance.animationRef().reset();
        await fixture.whenStable();
        expect(watching(element)).toHaveLength(1);
        fixture.componentInstance.animationRef().reveal();
        report(element, 'in');
        expect(watching(element)).toEqual([]);
        expect(element.classList).not.toContain(HIDDEN);
    });

    it('takes the effect from the attribute, and the input over it', async () => {
        const fixture = await create(Single);
        const element = host(fixture);
        fixture.componentInstance.attribute.set('slide-start');
        await fixture.whenStable();
        expect(element.classList).toContain('duc-scroll-animation--slide-start');
        fixture.componentInstance.effect.set('scale');
        fixture.componentInstance.distance.set('large');
        await fixture.whenStable();
        expect(element.classList).toContain('duc-scroll-animation--scale');
        expect(element.classList).toContain('duc-scroll-animation--large');
        expect(element.classList).not.toContain('duc-scroll-animation--slide-start');
        // The waiting pose is the script's, and stays through the template's class changes.
        expect(element.classList).toContain(HIDDEN);
    });

    it('warns about an unknown effect and keeps the default', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const fixture = await create(Single);
        fixture.componentInstance.attribute.set('bounce' as ScrollAnimationEffect);
        await fixture.whenStable();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('effect ignored "bounce"'));
        expect(host(fixture).classList).toContain('duc-scroll-animation--rise');
    });

    it('takes its defaults from the config', async () => {
        const fixture = await create(Single, [
            provideScrollAnimationConfig({ effect: 'fade', distance: 'small', offset: 120 })
        ]);
        const element = host(fixture);
        expect(element.classList).toContain('duc-scroll-animation--fade');
        expect(element.classList).toContain('duc-scroll-animation--small');
        expect(watching(element)[0]?.options.rootMargin).toBe('1000000px 0px -120px 0px');
    });

    it('delays the arrival by its own delay, holding the waiting pose meanwhile', async () => {
        const fixture = await create(Single);
        fixture.componentInstance.delay.set('0.2s');
        await fixture.whenStable();
        const element = host(fixture);
        report(element, 'in');
        await fixture.whenStable();
        expect(playedOn(element)[0]?.options).toEqual(
            expect.objectContaining({ delay: 200, fill: 'backwards' })
        );
    });

    it('shows at once when something inside takes focus, mid-arrival too', async () => {
        const fixture = await create(Single);
        const element = host(fixture);
        required(element.querySelector('button'), 'button').focus();
        await fixture.whenStable();
        expect(element.classList).not.toContain(HIDDEN);
        expect(played).toEqual([]);

        fixture.componentInstance.animationRef().reset();
        await fixture.whenStable();
        report(element, 'in');
        await fixture.whenStable();
        const arrival = playedOn(element)[0];
        element.dispatchEvent(new FocusEvent('focusin'));
        expect(arrival?.animation.cancelled).toBe(true);
        expect(element.classList).not.toContain(MOVING);
    });

    it('reveals and resets on demand', async () => {
        const fixture = await create(Single);
        const directive = fixture.componentInstance.animationRef();
        directive.reveal();
        await fixture.whenStable();
        expect(directive.revealed()).toBe(true);
        directive.reset();
        await fixture.whenStable();
        expect(directive.revealed()).toBe(false);
        expect(fixture.componentInstance.changes).toEqual([true, false]);
        // Watched again, so that it arrives once more however often it was revealed.
        const element = host(fixture);
        expect(watching(element).length).toBe(1);
        report(element, 'in');
        await fixture.whenStable();
        expect(directive.revealed()).toBe(true);
        expect(playedOn(element).length).toBe(2);
    });

    it('stays as it is when it is in view on a page the server rendered', async () => {
        document.body.setAttribute('ng-server-context', 'ssr');
        const fixture = await create(Single);
        const watcher = TestBed.inject(_ScrollWatcher);
        watcher.hydrating = true;
        const element = host(fixture);
        report(element, 'in');
        await fixture.whenStable();
        expect(element.classList).not.toContain(HIDDEN);
        expect(played).toEqual([]);
    });

    it('knows a server-rendered page until the app is stable', async () => {
        document.body.setAttribute('ng-server-context', 'ssr');
        TestBed.configureTestingModule({ providers: [animation] });
        const watcher = TestBed.inject(_ScrollWatcher);
        expect(watcher.hydrating).toBe(true);
        await TestBed.inject(ApplicationRef).whenStable();
        await Promise.resolve();
        expect(watcher.hydrating).toBe(false);
    });

    it('hides nothing with motion off', async () => {
        motion = 'disabled';
        const fixture = await create(Single);
        const element = host(fixture);
        expect(element.classList).not.toContain(HIDDEN);
        expect(watching(element)).toEqual([]);
    });

    it('still hides and fades under reduced motion', async () => {
        motion = 'reduced';
        const fixture = await create(Single);
        expect(host(fixture).classList).toContain(HIDDEN);
    });

    it('hides nothing on the server', async () => {
        const fixture = await create(Single, [{ provide: PLATFORM_ID, useValue: 'server' }]);
        expect(host(fixture).classList).not.toContain(HIDDEN);
        expect(FakeObserver.all).toEqual([]);
    });

    it('hides nothing where the browser cannot observe intersections', async () => {
        vi.stubGlobal('IntersectionObserver', undefined);
        const fixture = await create(Single);
        expect(host(fixture).classList).not.toContain(HIDDEN);
    });

    it('shows at once where the browser cannot animate', async () => {
        delete (HTMLElement.prototype as { animate?: unknown }).animate;
        const fixture = await create(Single);
        const element = host(fixture);
        report(element, 'in');
        await fixture.whenStable();
        expect(element.classList).not.toContain(HIDDEN);
        expect(element.classList).not.toContain(MOVING);
    });

    it('scrubs on a view() timeline where the browser has one', async () => {
        viewTimeline = true;
        const fixture = await create(Single);
        fixture.componentInstance.scrub.set(true);
        await fixture.whenStable();
        const element = host(fixture);
        expect(element.classList).toContain('duc-scroll-animation--scrub');
        expect(element.classList).not.toContain(HIDDEN);
        expect(watching(element).map(observer => observer.options?.rootMargin)).toEqual(['100%']);
    });

    it('runs a scrub timeline only within a screen of view, resting in place beyond it', async () => {
        viewTimeline = true;
        const fixture = await create(Single);
        fixture.componentInstance.scrub.set(true);
        await fixture.whenStable();
        const element = host(fixture);
        const far = (top: number) => {
            const box = { top, bottom: top + 100, left: 0, right: 200, width: 200, height: 100 };
            for (const observer of watching(element)) {
                observer.callback(
                    [
                        {
                            target: element,
                            isIntersecting: false,
                            boundingClientRect: box as DOMRect
                        } as unknown as IntersectionObserverEntry
                    ],
                    observer as unknown as IntersectionObserver
                );
            }
        };
        const classes = () => Array.from(element.classList);

        // Two screens down: waiting in its starting pose, with no timeline.
        far(2000);
        await fixture.whenStable();
        expect(classes()).toContain(HIDDEN);
        expect(classes()).not.toContain('duc-scroll-animation--scrub');

        // Within a screen: the timeline runs it.
        report(element, 'in');
        await fixture.whenStable();
        expect(classes()).not.toContain(HIDDEN);
        expect(classes()).toContain('duc-scroll-animation--scrub');

        // Two screens up, scrolled past: at rest where it arrived.
        far(-2000);
        await fixture.whenStable();
        expect(classes()).not.toContain(HIDDEN);
        expect(classes()).not.toContain('duc-scroll-animation--scrub');
    });

    it('scrubs from script, once per frame while it shows, where there is no timeline', async () => {
        const fixture = await create(Single);
        fixture.componentInstance.scrub.set(true);
        await fixture.whenStable();
        const element = host(fixture);
        expect(element.classList).toContain('duc-scroll-animation--scrub-script');
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
        // The top 140px above the bottom: 140 / (800 + 200) = 0.14, of a 0.35 range = 0.4.
        element.getBoundingClientRect = () =>
            ({ top: 660, bottom: 860, left: 0, right: 100, width: 100, height: 200 }) as DOMRect;
        report(element, 'in');
        runFrames();
        expect(Number(element.style.getPropertyValue('--_scroll-animation-scrub'))).toBeCloseTo(
            0.4
        );
        window.dispatchEvent(new Event('scroll'));
        element.getBoundingClientRect = () =>
            ({ top: 300, bottom: 500, left: 0, right: 100, width: 100, height: 200 }) as DOMRect;
        runFrames();
        expect(element.style.getPropertyValue('--_scroll-animation-scrub')).toBe('1');
    });

    it('lags behind the scroll and catches up when scrub is a time, timeline or not', async () => {
        viewTimeline = true;
        let now = 0;
        vi.spyOn(performance, 'now').mockImplementation(() => now);
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
        const fixture = await create(Single);
        const element = host(fixture);
        // Below the frame as the scrub starts: nothing arrived yet.
        element.getBoundingClientRect = () =>
            ({ top: 1000, bottom: 1200, left: 0, right: 100, width: 100, height: 200 }) as DOMRect;
        fixture.componentInstance.scrub.set('400ms');
        await fixture.whenStable();
        expect(element.classList).toContain('duc-scroll-animation--scrub-script');
        element.getBoundingClientRect = () =>
            ({ top: 300, bottom: 500, left: 0, right: 100, width: 100, height: 200 }) as DOMRect;
        report(element, 'in');
        const value = () => Number(element.style.getPropertyValue('--_scroll-animation-scrub'));
        // The scroll asks for 1; each frame closes part of the gap.
        runFrames();
        const seen: number[] = [];
        for (let frame = 0; frame < 60 && value() < 1; frame++) {
            now += 16;
            runFrames();
            seen.push(value());
        }
        expect(seen[0]).toBeGreaterThan(0);
        expect(seen[0]).toBeLessThan(0.3);
        // Steadily, and there in about the lag.
        expect(seen).toEqual([...seen].sort((first, second) => first - second));
        expect(value()).toBe(1);
        expect(seen.length * 16).toBeLessThanOrEqual(520);
    });

    it('scrubs from script where a clipping parent would take the timeline over', async () => {
        viewTimeline = true;
        const fixture = await create(Single);
        const element = host(fixture);
        const parent = required(element.parentElement, 'parent');
        parent.style.overflow = 'hidden';
        fixture.componentInstance.scrub.set(true);
        await fixture.whenStable();
        expect(element.classList).toContain('duc-scroll-animation--scrub-script');
    });
});

@Component({
    imports: [ScrollAnimationModule],
    template: `
        <div #row id="row" [attr.dir]="dir()" style="overflow: auto hidden">
            <div id="card" durusuScrollAnimation="slide-end" [container]="row">Card</div>
        </div>
    `
})
class Sideways {
    readonly dir = signal<'ltr' | 'rtl'>('ltr');
}

describe('ScrollAnimation in a row that scrolls across', () => {
    const across = (row: HTMLElement) => {
        Object.defineProperty(row, 'scrollWidth', { configurable: true, value: 2000 });
        Object.defineProperty(row, 'clientWidth', { configurable: true, value: 500 });
    };

    it('measures the line from the inline end, left to right and right to left', async () => {
        const fixture = await create(Sideways);
        const card = host(fixture, '#card');
        across(host(fixture, '#row'));
        // Watched afresh, now that the row scrolls across.
        const directive = fixture.debugElement
            .query(debug => debug.nativeElement === card)
            .injector.get(ScrollAnimation);
        directive.reveal();
        directive.reset();
        await fixture.whenStable();
        expect(watching(card)[0]?.options.rootMargin).toBe('0px -10% 0px 1000000px');

        fixture.componentInstance.dir.set('rtl');
        await fixture.whenStable();
        directive.reveal();
        directive.reset();
        await fixture.whenStable();
        expect(watching(card)[0]?.options.rootMargin).toBe('0px 1000000px 0px -10%');
    });
});

@Component({
    imports: [ScrollAnimationModule],
    template: `
        <ul scrollAnimationGroup [stagger]="stagger()" effect="scale" [once]="false">
            @for (item of items(); track item) {
                <li durusuScrollAnimation [id]="'item-' + item">{{ item }}</li>
            }
            <li durusuScrollAnimation="fade" id="own">own</li>
        </ul>
    `
})
class Group {
    readonly items = signal([1, 2, 3]);
    readonly stagger = signal<number | undefined>(undefined);
}

describe('ScrollAnimationGroup', () => {
    const delayOf = (fixture: ComponentFixture<unknown>, id: string) =>
        playedOn(host(fixture, `#${id}`))[0]?.options.delay;

    it('gives its members its effect, unless they have their own', async () => {
        const fixture = await create(Group);
        expect(host(fixture, '#item-1').classList).toContain('duc-scroll-animation--scale');
        expect(host(fixture, '#own').classList).toContain('duc-scroll-animation--fade');
    });

    it('staggers the members that arrive together, in document order', async () => {
        const fixture = await create(Group);
        report(host(fixture, '#item-3'), 'in');
        report(host(fixture, '#item-1'), 'in');
        report(host(fixture, '#item-2'), 'in');
        await Promise.resolve();
        await fixture.whenStable();
        expect(delayOf(fixture, 'item-1')).toBe(0);
        expect(delayOf(fixture, 'item-2')).toBe(80);
        expect(delayOf(fixture, 'item-3')).toBe(160);
    });

    it('keeps the spread within 600ms', async () => {
        const fixture = await create(Group);
        fixture.componentInstance.items.set(Array.from({ length: 30 }, (_, index) => index + 1));
        fixture.componentInstance.stagger.set(100);
        await fixture.whenStable();
        for (let index = 1; index <= 30; index++) report(host(fixture, `#item-${index}`), 'in');
        report(host(fixture, '#own'), 'in');
        await Promise.resolve();
        await fixture.whenStable();
        expect(delayOf(fixture, 'item-2')).toBe(20);
        expect(delayOf(fixture, 'own')).toBe(600);
    });

    it('passes once to its members', async () => {
        const fixture = await create(Group);
        const item = host(fixture, '#item-1');
        report(item, 'in');
        await Promise.resolve();
        await fixture.whenStable();
        expect(watching(item).length).toBe(1);
    });
});

@Component({
    imports: [ScrollParallax],
    template: `<div id="layer" [scrollParallax]="rate()"></div>`
})
class Parallax {
    readonly rate = signal<number | string>('');
}

@Component({
    imports: [ScrollParallax],
    template: `<div style="overflow: hidden"><div id="clipped" scrollParallax></div></div>`
})
class ClippedParallax {}

describe('ScrollParallax', () => {
    it('lags a fifth behind by default, on a view() timeline where there is one', async () => {
        viewTimeline = true;
        const fixture = await create(Parallax);
        const layer = host(fixture, '#layer');
        expect(layer.classList).toContain('duc-scroll-parallax--timeline');
        expect(layer.style.getPropertyValue('--_parallax-rate')).toBe('0.2');
    });

    it('runs its timeline only within a screen of view, held at an end beyond it', async () => {
        viewTimeline = true;
        const fixture = await create(Parallax);
        const layer = host(fixture, '#layer');
        const observers = watching(layer);
        expect(observers.map(observer => observer.options?.rootMargin)).toEqual(['100%']);
        const tell = (isIntersecting: boolean, top = 300) =>
            observers[0].callback(
                [
                    {
                        target: layer,
                        isIntersecting,
                        boundingClientRect: {
                            top,
                            bottom: top + 100,
                            left: 0,
                            right: 200
                        } as DOMRect
                    } as unknown as IntersectionObserverEntry
                ],
                observers[0] as unknown as IntersectionObserver
            );
        const classes = () => Array.from(layer.classList);
        tell(false, 3000);
        await fixture.whenStable();
        expect(classes()).toContain('duc-scroll-parallax--before');
        tell(true);
        await fixture.whenStable();
        expect(classes()).not.toContain('duc-scroll-parallax--before');
        expect(classes()).not.toContain('duc-scroll-parallax--after');
        tell(false, -3000);
        await fixture.whenStable();
        expect(classes()).toContain('duc-scroll-parallax--after');
    });

    it('holds the rate to -1…1, with a warning', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const fixture = await create(Parallax);
        fixture.componentInstance.rate.set(3);
        await fixture.whenStable();
        expect(host(fixture, '#layer').style.getPropertyValue('--_parallax-rate')).toBe('1');
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('held to -1…1'));
    });

    it('works the pass out from script while it shows, where there is no timeline', async () => {
        const fixture = await create(Parallax);
        const layer = host(fixture, '#layer');
        expect(layer.classList).toContain('duc-scroll-parallax--script');
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
        // Centred: 400 - 100 + 200 / 2 = the middle of an 800 + 200 pass.
        layer.getBoundingClientRect = () => ({ top: 300, bottom: 500, height: 200 }) as DOMRect;
        report(layer, 'in');
        runFrames();
        expect(layer.style.getPropertyValue('--_scroll-animation-progress')).toBe('0.5');
    });

    it('falls back to script under a clipping parent, which a timeline would follow', async () => {
        viewTimeline = true;
        const fixture = await create(ClippedParallax);
        expect(host(fixture, '#clipped').classList).toContain('duc-scroll-parallax--script');
    });

    it('stays put under reduced motion', async () => {
        motion = 'reduced';
        const fixture = await create(Parallax);
        expect(host(fixture, '#layer').className).not.toContain('duc-scroll-parallax--');
    });
});

@Component({
    imports: [ScrollProgress],
    template: `
        <durusu-scroll-progress id="bar" #bar="durusuScrollProgress" [target]="target()" />
        <div id="custom" scrollProgress></div>
        <article #article>Text</article>
    `
})
class Progress {
    readonly article = viewChild.required<ElementRef<HTMLElement>>('article');
    readonly target = signal<ElementRef<HTMLElement> | null>(null);
    readonly bar = viewChild.required<ScrollProgress>('bar');
}

@Component({
    imports: [ScrollProgress],
    template: `
        <div #track id="track" dir="rtl" style="overflow: auto hidden"><p>Long row</p></div>
        @if (ready()) {
            <div id="reading" scrollProgress [container]="track"></div>
        }
    `
})
class SidewaysProgress {
    readonly ready = signal(false);
}

describe('ScrollProgress', () => {
    const scrolling = (top: number) => {
        const page = document.documentElement;
        Object.defineProperty(page, 'scrollHeight', { configurable: true, value: 3000 });
        Object.defineProperty(page, 'clientHeight', { configurable: true, value: 1000 });
        Object.defineProperty(page, 'scrollTop', { configurable: true, value: top });
    };

    it('draws a hidden reading bar as the element, and only sets the value otherwise', async () => {
        const fixture = await create(Progress);
        const bar = host(fixture, '#bar');
        expect(bar.classList).toContain('duc-scroll-progress--bar');
        expect(bar.getAttribute('aria-hidden')).toBe('true');
        const custom = host(fixture, '#custom');
        expect(custom.classList).not.toContain('duc-scroll-progress--bar');
        expect(custom.style.getPropertyValue('--duc-scroll-progress')).toBe('0');
    });

    it('follows the whole scroll, once per frame', async () => {
        scrolling(500);
        const fixture = await create(Progress);
        runFrames();
        expect(fixture.componentInstance.bar().progress()).toBe(0.25);
        scrolling(2000);
        window.dispatchEvent(new Event('scroll'));
        runFrames();
        expect(fixture.componentInstance.bar().progress()).toBe(1);
        expect(host(fixture, '#bar').style.getPropertyValue('--duc-scroll-progress')).toBe('1');
    });

    it('follows a row that scrolls across, right to left too', async () => {
        const fixture = await create(SidewaysProgress);
        const row = host(fixture, '#track');
        Object.defineProperty(row, 'scrollWidth', { configurable: true, value: 3000 });
        Object.defineProperty(row, 'clientWidth', { configurable: true, value: 1000 });
        Object.defineProperty(row, 'scrollLeft', { configurable: true, value: -500 });
        fixture.componentInstance.ready.set(true);
        await fixture.whenStable();
        runFrames();
        expect(host(fixture, '#reading').style.getPropertyValue('--duc-scroll-progress')).toBe(
            '0.25'
        );
    });

    it('follows the reading of a target', async () => {
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
        const fixture = await create(Progress);
        const article = fixture.componentInstance.article();
        fixture.componentInstance.target.set(article);
        await fixture.whenStable();
        // 2000 tall, so 1200 to read; 300 of it gone above the top.
        article.nativeElement.getBoundingClientRect = () =>
            ({ top: -300, bottom: 1700, height: 2000 }) as DOMRect;
        runFrames();
        expect(fixture.componentInstance.bar().progress()).toBe(0.25);
        article.nativeElement.getBoundingClientRect = () =>
            ({ top: 200, bottom: 2200, height: 2000 }) as DOMRect;
        window.dispatchEvent(new Event('scroll'));
        runFrames();
        expect(fixture.componentInstance.bar().progress()).toBe(0);
    });
});

describe('_scrubAttribute', () => {
    it('reads true, a lag, or off', () => {
        expect(_scrubAttribute('')).toBe(true);
        expect(_scrubAttribute(true)).toBe(true);
        expect(_scrubAttribute('true')).toBe(true);
        expect(_scrubAttribute(0)).toBe(true);
        expect(_scrubAttribute('0.5s')).toBe(500);
        expect(_scrubAttribute(300)).toBe(300);
        expect(_scrubAttribute('false')).toBe(false);
        expect(_scrubAttribute(false)).toBe(false);
        expect(_scrubAttribute(null)).toBeUndefined();
    });
});

describe('_ScrollWatcher', () => {
    it('hands each element only its latest entry when a fast scroll reports it twice', () => {
        TestBed.configureTestingModule({ providers: [animation] });
        const watcher = TestBed.inject(_ScrollWatcher);
        const element = document.createElement('div');
        const seen: boolean[] = [];
        watcher.observe(element, null, '0px', entry => seen.push(entry.isIntersecting));
        const [observer] = FakeObserver.all;
        const entry = (isIntersecting: boolean) =>
            ({ target: element, isIntersecting }) as unknown as IntersectionObserverEntry;
        observer?.callback(
            [entry(true), entry(false)],
            observer as unknown as IntersectionObserver
        );
        expect(seen).toEqual([false]);
    });

    it('leaves out a listener that an earlier one in the same frame stopped', () => {
        TestBed.configureTestingModule({});
        const watcher = TestBed.inject(_ScrollWatcher);
        const second = vi.fn();
        let stopSecond = () => {};
        const stopFirst = watcher.onScroll(null, () => stopSecond());
        stopSecond = watcher.onScroll(null, second);
        runFrames();
        expect(second).not.toHaveBeenCalled();
        stopFirst();
    });

    it('shares one observer per root and margin, and lets it go with the last element', () => {
        TestBed.configureTestingModule({ providers: [animation] });
        const watcher = TestBed.inject(_ScrollWatcher);
        const stops = Array.from({ length: 200 }, () =>
            watcher.observe(document.createElement('div'), null, '0px', () => undefined)
        );
        expect(FakeObserver.all.length).toBe(1);
        expect(FakeObserver.all[0]?.targets.size).toBe(200);
        for (const stop of stops) stop();
        expect(FakeObserver.all[0]?.targets.size).toBe(0);
    });
});

@Component({
    imports: [ScrollAnimationModule],
    template: `
        @for (item of items(); track item) {
            <p durusuScrollAnimation [id]="'line-' + item">{{ item }}</p>
        }
    `
})
class Growing {
    readonly items = signal([1]);
}

describe('ScrollAnimation with content that comes later', () => {
    it('watches what is added, and lets go of what is removed', async () => {
        const fixture = await create(Growing);
        fixture.componentInstance.items.set([1, 2, 3]);
        await fixture.whenStable();
        const third = host(fixture, '#line-3');
        expect(third.classList).toContain('duc-scroll-animation--hidden');
        expect(watching(third).length).toBe(1);
        fixture.componentInstance.items.set([1]);
        await fixture.whenStable();
        expect(watching(third)).toEqual([]);
    });
});

/** Resolves a path beside this spec, for Sass to load from. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('scroll animation styles', () => {
    it('compiles, with the tokens on system tokens', () => {
        const css = compile(here('scroll-animation.scss'), sassOptions).css;
        expect(css).toContain('var(--durusu-sys-duration-800)');
        expect(css).toContain('var(--durusu-sys-easing-move)');
        expect(css).toContain('var(--durusu-sys-duration-250)');
        expect(css).toContain('var(--durusu-sys-easing-exit)');
        expect(css).toContain('animation-timeline: view()');
        expect(css).toContain('animation-timeline: view(inline)');
        // The element's own transitions never take over the move.
        expect(css).toMatch(/\.duc-scroll-animation--moving \{\s*transition: none !important/);
        expect(css).toContain(
            ':root[data-durusu-motion=reduced] :where(.duc-scroll-animation).duc-scroll-animation--hidden'
        );
    });
});

describe('scroll-animation-overrides()', () => {
    it('scopes the tokens to the animations and the reading bars, and rejects unknown names', () => {
        const source = (tokens: string) =>
            `@use 'scroll-animation/scroll-animation-theme' as theme;\n` +
            `.story { @include theme.overrides((${tokens})); }`;
        const css = compileString(source('progress-bar-color: red'), sassOptions).css;
        expect(css).toContain('.story .duc-scroll-animation');
        expect(css).toContain('.story .duc-scroll-progress');
        expect(css).toContain('--duc-scroll-animation-progress-bar-color: red');
        expect(() => compileString(source('speed: 2'), sassOptions)).toThrow(
            /not one of the component's tokens/
        );
    });
});

describe('ScrollAnimationModule', () => {
    it('brings every directive', () => {
        const module = ScrollAnimationModule as unknown as { ɵinj: { imports: unknown[] } };
        expect(module.ɵinj.imports.flat()).toEqual(
            expect.arrayContaining([
                ScrollAnimation,
                ScrollAnimationGroup,
                ScrollParallax,
                ScrollProgress
            ])
        );
    });
});
