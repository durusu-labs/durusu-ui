import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { FixedSizeVirtualScroll, VirtualFor, VirtualScrollViewport } from '@durusu/base/scrolling';
import { createPointerEvent } from '@durusu/base/testing';
import { ScrollArea } from './scroll-area';
import { provideScrollAreaConfig } from './scroll-area-config';
import { ScrollAreaModule } from './scroll-area-module';
import { ScrollAreaButtons, ScrollAreaTrackPress, ScrollAreaVisibility } from './scroll-area-types';

afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
});

const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));

/** Returns `value`, or fails the test naming what was missing. */
function present<T>(value: T | null | undefined, what: string): T {
    if (value === null || value === undefined) throw new Error(`Expected ${what}, found none.`);
    return value;
}

@Component({
    imports: [ScrollArea],
    template: `
        <durusu-scroll-area
            #area="durusuScrollArea"
            [visibility]="visibility()"
            [hideDelay]="hideDelay()"
            [showShadows]="shadows()"
            [focusable]="focusable()"
            [stickToBottom]="stick()"
            [bottomThreshold]="threshold()"
            [aria-label]="label()"
            [scrollButtons]="buttons()"
            [trackPress]="trackPress()"
            (reachedBottom)="bottoms = bottoms + 1"
        >
            <p>Line one</p>
            @if (button()) {
                <button type="button">Inside</button>
            }
        </durusu-scroll-area>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Host {
    readonly visibility = signal<ScrollAreaVisibility | undefined>(undefined);
    readonly hideDelay = signal<number | undefined>(undefined);
    readonly shadows = signal<boolean | undefined>(undefined);
    readonly focusable = signal<boolean | undefined>(undefined);
    readonly stick = signal(false);
    readonly threshold = signal<number | undefined>(0);
    readonly label = signal<string | undefined>('Order history');
    readonly button = signal(false);
    readonly buttons = signal<ScrollAreaButtons | undefined>(undefined);
    readonly trackPress = signal<ScrollAreaTrackPress | undefined>(undefined);
    bottoms = 0;
}

/** Lays the viewport out by hand, since jsdom has no layout. */
interface Layout {
    height?: number;
    width?: number;
    scrollHeight?: number;
    scrollWidth?: number;
}

function layOut(viewport: HTMLElement, layout: Layout) {
    let top = 0;
    let left = 0;
    const height = layout.height ?? 200;
    const width = layout.width ?? 300;
    const scrollHeight = layout.scrollHeight ?? height;
    const scrollWidth = layout.scrollWidth ?? width;
    const define = (name: string, get: () => number, set?: (value: number) => void) =>
        Object.defineProperty(
            viewport,
            name,
            set ? { configurable: true, get, set } : { configurable: true, get }
        );
    define('clientHeight', () => height);
    define('clientWidth', () => width);
    define('scrollHeight', () => scrollHeight);
    define('scrollWidth', () => scrollWidth);
    define(
        'scrollTop',
        () => top,
        value => (top = Math.max(0, Math.min(scrollHeight - height, value)))
    );
    define(
        'scrollLeft',
        () => left,
        value => (left = Math.max(-(scrollWidth - width), Math.min(scrollWidth - width, value)))
    );
    viewport.scrollTo = ((options: ScrollToOptions) => {
        if (options.top !== undefined) viewport.scrollTop = options.top;
        if (options.left !== undefined) viewport.scrollLeft = options.left;
    }) as typeof viewport.scrollTo;
}

function render<T>(component: Type<T>, layout: Layout = {}, providers: unknown[] = []) {
    TestBed.configureTestingModule({ providers: providers as never[] });
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const host = () => root.querySelector('durusu-scroll-area') as HTMLElement;
    const viewport = () => root.querySelector('.duc-scroll-area__viewport') as HTMLElement;
    layOut(viewport(), layout);
    const scroll = (top: number, left = 0) => {
        viewport().scrollTop = top;
        viewport().scrollLeft = left;
        viewport().dispatchEvent(new Event('scroll'));
        fixture.detectChanges();
    };
    // The first measure, as a scroll would make it.
    scroll(0);
    const set = (update: (host: T) => void) => {
        update(fixture.componentInstance);
        fixture.detectChanges();
    };
    return { fixture, root, host, viewport, scroll, set };
}

const TALL = { height: 200, scrollHeight: 1000 };

describe('a scroll area', () => {
    it('wraps its content in a viewport, and draws no scrollbar with nothing to scroll', () => {
        const { host, viewport } = render(Host);
        expect(host().classList).toContain('duc-scroll-area');
        expect(viewport().querySelector('.duc-scroll-area__content p')?.textContent).toBe(
            'Line one'
        );
        expect(host().querySelector('.duc-scroll-area__scrollbar')).toBeNull();
        expect(viewport().hasAttribute('tabindex')).toBe(false);
    });

    it('is a named region with a name, and no region without one', () => {
        const { host, viewport, set } = render(Host);
        expect(viewport().getAttribute('role')).toBe('region');
        expect(viewport().getAttribute('aria-label')).toBe('Order history');
        expect(host().hasAttribute('aria-label')).toBe(false);
        set(component => component.label.set(undefined));
        expect(viewport().hasAttribute('role')).toBe(false);
        expect(viewport().hasAttribute('aria-label')).toBe(false);
    });

    it('draws a scrollbar on each axis that overflows, and only there', () => {
        const { host } = render(Host, TALL);
        expect(host().querySelector('.duc-scroll-area__scrollbar--vertical')).not.toBeNull();
        expect(host().querySelector('.duc-scroll-area__scrollbar--horizontal')).toBeNull();
        expect(
            host().querySelector('.duc-scroll-area__scrollbar')?.getAttribute('aria-hidden')
        ).toBe('true');
    });

    it('sizes and places the thumb by the share in view and the share scrolled past', () => {
        const { host, scroll } = render(Host, TALL);
        const thumb = () =>
            present(host().querySelector<HTMLElement>('.duc-scroll-area__thumb'), 'a thumb');
        // 200 of 1000 in view, on a 200px track: 40px.
        expect(thumb().style.blockSize).toBe('40px');
        // jsdom writes a zero with or without its unit, and drops a zero y.
        const moved = () => thumb().style.translate.replace(/^0px\b/, '0');
        expect(['0 0px', '0']).toContain(moved());
        scroll(800);
        expect(moved()).toBe('0 160px');
    });

    it('keeps a thumb grabbable over very long content, at the thumb-min-length token', () => {
        const { host } = render(Host, { height: 200, scrollHeight: 100_000 });
        expect(
            present(host().querySelector<HTMLElement>('.duc-scroll-area__thumb'), 'a thumb').style
                .blockSize
        ).toBe('32px');
    });

    it('takes the thumb’s shortest length from its theme', async () => {
        const { host, fixture, set } = render(Host, { height: 200, scrollHeight: 100_000 });
        vi.spyOn(window, 'getComputedStyle').mockReturnValue({
            minHeight: '48px',
            direction: 'ltr'
        } as CSSStyleDeclaration);
        // Content changes measure again next frame, reading the token then.
        set(component => component.button.set(true));
        await nextFrame();
        await nextFrame();
        fixture.detectChanges();
        expect(
            present(host().querySelector<HTMLElement>('.duc-scroll-area__thumb'), 'a thumb').style
                .blockSize
        ).toBe('48px');
    });

    it('says where it stands', () => {
        const { fixture, scroll } = render(Host, { ...TALL, width: 300, scrollWidth: 600 });
        const area = () =>
            present(fixture.debugElement.children[0], 'the scroll area').injector.get(ScrollArea);
        expect(area().position()).toEqual({
            atTop: true,
            atBottom: false,
            atStart: true,
            atEnd: false
        });
        scroll(800, 300);
        expect(area().position()).toEqual({
            atTop: false,
            atBottom: true,
            atStart: false,
            atEnd: true
        });
    });
});

describe('the keyboard', () => {
    it('can reach it while it scrolls with nothing focusable inside', () => {
        const { viewport } = render(Host, TALL);
        expect(viewport().getAttribute('tabindex')).toBe('0');
    });

    it('leaves it out while its content holds something focusable, which scrolls it instead', async () => {
        const { viewport, set, fixture } = render(Host, TALL);
        set(component => component.button.set(true));
        await fixture.whenStable();
        await nextFrame();
        fixture.detectChanges();
        expect(viewport().hasAttribute('tabindex')).toBe(false);
    });

    it('follows a control inside as it is disabled and enabled', async () => {
        const { fixture, viewport, root, set } = render(Host, TALL);
        const settle = async () => {
            await nextFrame();
            fixture.detectChanges();
        };
        set(component => component.button.set(true));
        await settle();
        expect(viewport().getAttribute('tabindex')).toBeNull();
        const button = present(root.querySelector('button'), 'the button');
        button.disabled = true;
        await settle();
        expect(viewport().getAttribute('tabindex')).toBe('0');
        button.disabled = false;
        await settle();
        expect(viewport().getAttribute('tabindex')).toBeNull();
    });

    it('leaves it out with focusable off, from the input or the config', () => {
        const { viewport, set } = render(Host, TALL);
        set(component => component.focusable.set(false));
        expect(viewport().hasAttribute('tabindex')).toBe(false);
        TestBed.resetTestingModule();
        const configured = render(Host, TALL, [provideScrollAreaConfig({ focusable: false })]);
        expect(configured.viewport().hasAttribute('tabindex')).toBe(false);
    });

    it('warns in development when it is a tab stop with no name', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { set, fixture } = render(Host, TALL);
        set(component => component.label.set(undefined));
        await fixture.whenStable();
        expect(warn).toHaveBeenCalledTimes(1);
        expect(String(present(warn.mock.calls[0], 'a warning')[0])).toContain(
            '[durusu-scroll-area]'
        );
    });
});

describe('visibility', () => {
    it('is hover by default, with no class for it', () => {
        const { host } = render(Host, TALL);
        for (const mode of ['hover', 'scroll', 'always']) {
            expect(host().classList).not.toContain(`duc-scroll-area--${mode}`);
        }
    });

    it('marks always and scroll on the host', () => {
        const { host, set } = render(Host, TALL);
        set(component => component.visibility.set('always'));
        expect(host().classList).toContain('duc-scroll-area--always');
        set(component => component.visibility.set('scroll'));
        expect(host().classList).toContain('duc-scroll-area--scroll');
    });

    it('marks it scrolling until the hide delay has passed', () => {
        vi.useFakeTimers();
        const { host, scroll, set, fixture } = render(Host, TALL);
        set(component => component.hideDelay.set(300));
        scroll(100);
        expect(host().classList).toContain('duc-scroll-area--scrolling');
        vi.advanceTimersByTime(299);
        fixture.detectChanges();
        expect(host().classList).toContain('duc-scroll-area--scrolling');
        vi.advanceTimersByTime(1);
        fixture.detectChanges();
        expect(host().classList).not.toContain('duc-scroll-area--scrolling');
    });

    it('takes its default from the config', () => {
        const { host } = render(Host, TALL, [provideScrollAreaConfig({ visibility: 'always' })]);
        expect(host().classList).toContain('duc-scroll-area--always');
    });
});

describe('options', () => {
    it('drops a value that is none of its own, with a warning', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { host, set } = render(Host, TALL);
        set(component => {
            component.visibility.set('sometimes' as ScrollAreaVisibility);
            component.buttons.set('often' as ScrollAreaButtons);
            component.trackPress.set('skip' as ScrollAreaTrackPress);
        });
        expect(host().className).not.toMatch(/sometimes|buttons/);
        for (const input of ['visibility', 'scrollButtons', 'trackPress']) {
            expect(warn).toHaveBeenCalledWith(expect.stringContaining(`${input} ignored`));
        }
    });

    it('falls back to the defaults for config numbers that are none', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { host, viewport } = render(Host, TALL, [
            provideScrollAreaConfig({ scrollButtons: 'always', scrollStep: Number.NaN })
        ]);
        present(host().querySelector('.duc-scroll-area__button--down'), 'a button').dispatchEvent(
            createPointerEvent('pointerdown', 0, 0, { pointerId: 1 })
        );
        expect(viewport().scrollTop).toBe(40);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('scrollStep'));
    });
});

describe('shadows', () => {
    it('are off by default', () => {
        const { host } = render(Host, TALL);
        expect(host().querySelector('.duc-scroll-area__shadow')).toBeNull();
    });

    it('mark each edge with more beyond it', () => {
        const { host, set, scroll } = render(Host, { ...TALL, width: 300, scrollWidth: 600 });
        set(component => component.shadows.set(true));
        expect(host().querySelectorAll('.duc-scroll-area__shadow').length).toBe(4);
        expect(host().classList).toContain('duc-scroll-area--more-bottom');
        expect(host().classList).toContain('duc-scroll-area--more-end');
        expect(host().classList).not.toContain('duc-scroll-area--more-top');
        scroll(400, 150);
        for (const edge of ['top', 'bottom', 'start', 'end']) {
            expect(host().classList).toContain(`duc-scroll-area--more-${edge}`);
        }
        scroll(800, 300);
        expect(host().classList).not.toContain('duc-scroll-area--more-bottom');
        expect(host().classList).not.toContain('duc-scroll-area--more-end');
    });
});

describe('reachedBottom', () => {
    it('fires once as the bottom comes into view, and again after leaving it', () => {
        const { fixture, scroll } = render(Host, TALL);
        fixture.componentInstance.bottoms = 0;
        scroll(800);
        scroll(800);
        expect(fixture.componentInstance.bottoms).toBe(1);
        scroll(100);
        scroll(800);
        expect(fixture.componentInstance.bottoms).toBe(2);
    });

    it('fires within the threshold of the bottom', () => {
        const { fixture, scroll, set } = render(Host, TALL);
        fixture.componentInstance.bottoms = 0;
        set(component => component.threshold.set(100));
        scroll(699);
        expect(fixture.componentInstance.bottoms).toBe(0);
        scroll(700);
        expect(fixture.componentInstance.bottoms).toBe(1);
    });

    it('fires again as content grows while still too short to scroll', async () => {
        const { fixture, root, scroll, set } = render(Host);
        const content = present(
            root.querySelector<HTMLElement>('.duc-scroll-area__content'),
            'the content'
        );
        let height = 100;
        Object.defineProperty(content, 'offsetHeight', { get: () => height });
        scroll(0);
        fixture.componentInstance.bottoms = 0;
        // Another page that still leaves the viewport unfilled.
        height = 160;
        set(component => component.button.set(true));
        await nextFrame();
        expect(fixture.componentInstance.bottoms).toBe(1);
        // Nothing more came, so it is not asked for again.
        scroll(0);
        expect(fixture.componentInstance.bottoms).toBe(1);
    });

    it('fires at once for content too short to scroll: its end is already read', () => {
        const { fixture } = render(Host);
        expect(fixture.componentInstance.bottoms).toBe(1);
    });
});

describe('scrolling by code', () => {
    it('goes to the top and the bottom', () => {
        const { fixture, viewport } = render(Host, TALL);
        const area = present(fixture.debugElement.children[0], 'the scroll area').injector.get(
            ScrollArea
        );
        area.scrollToBottom();
        expect(viewport().scrollTop).toBe(800);
        area.scrollToTop();
        expect(viewport().scrollTop).toBe(0);
        expect(area.viewport).toBe(viewport());
    });

    it('scrolls an element into view, moving only itself', () => {
        const { fixture, viewport, root } = render(Host, TALL);
        const area = present(fixture.debugElement.children[0], 'the scroll area').injector.get(
            ScrollArea
        );
        const line = present(root.querySelector('p'), 'a line');
        vi.spyOn(viewport(), 'getBoundingClientRect').mockReturnValue(
            new DOMRect(0, 100, 300, 200)
        );
        // 500px down the content: the viewport's top at 100, scrolled by 0.
        vi.spyOn(line, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 600, 300, 40));
        area.scrollIntoView(line);
        expect(viewport().scrollTop).toBe(340);
        viewport().scrollTop = 0;
        area.scrollIntoView(line, { block: 'center' });
        expect(viewport().scrollTop).toBe(420);
        viewport().scrollTop = 0;
        area.scrollIntoView(line, { block: 'start' });
        expect(viewport().scrollTop).toBe(500);
    });

    it('leaves an element already in view where it is, scrolled the least', () => {
        const { fixture, viewport, root } = render(Host, TALL);
        const area = present(fixture.debugElement.children[0], 'the scroll area').injector.get(
            ScrollArea
        );
        const line = present(root.querySelector('p'), 'a line');
        viewport().scrollTop = 200;
        vi.spyOn(viewport(), 'getBoundingClientRect').mockReturnValue(
            new DOMRect(0, 100, 300, 200)
        );
        vi.spyOn(line, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 150, 300, 40));
        area.scrollIntoView(line);
        expect(viewport().scrollTop).toBe(200);
    });

    it('shows the start of an element wider than the view, the right in RTL', () => {
        const { host, root, viewport, fixture } = render(Host, { width: 300, scrollWidth: 1500 });
        host().setAttribute('dir', 'rtl');
        const element = present(root.querySelector('p'), 'a paragraph');
        vi.spyOn(viewport(), 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 200));
        // 1000px wide, its right edge 200px left of the view's.
        vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(-900, 0, 1000, 20));
        vi.spyOn(window, 'getComputedStyle').mockReturnValue({
            direction: 'rtl'
        } as CSSStyleDeclaration);
        const area = fixture.debugElement.query(
            candidate => candidate.name === 'durusu-scroll-area'
        ).componentInstance as ScrollArea;
        area.scrollIntoView(element);
        expect(viewport().scrollLeft).toBe(-200);
    });

    it('ignores an element outside it', () => {
        const { fixture, viewport } = render(Host, TALL);
        const area = present(fixture.debugElement.children[0], 'the scroll area').injector.get(
            ScrollArea
        );
        area.scrollIntoView(document.body);
        expect(viewport().scrollTop).toBe(0);
    });

    it('stays at the bottom as content is added there, with stickToBottom', async () => {
        const { fixture, viewport, set } = render(Host, TALL);
        set(component => component.stick.set(true));
        viewport().scrollTop = 800;
        viewport().dispatchEvent(new Event('scroll'));
        // More content: the viewport's height grows, and a mutation asks for a measure.
        layOut(viewport(), { height: 200, scrollHeight: 1200 });
        viewport().scrollTop = 800;
        set(component => component.button.set(true));
        await fixture.whenStable();
        await nextFrame();
        expect(viewport().scrollTop).toBe(1000);
    });

    it('does not jump to the bottom when stickToBottom is turned on elsewhere', async () => {
        const { fixture, viewport, set } = render(Host, TALL);
        set(component => component.stick.set(true));
        set(component => component.button.set(true));
        await fixture.whenStable();
        await nextFrame();
        expect(viewport().scrollTop).toBe(0);
    });

    // The browser's order: content grows, then the last scroll event reads a stale position.
    it('stays pinned when the content grew before its last scroll event came', async () => {
        const { fixture, viewport, set } = render(Host, TALL);
        set(component => component.stick.set(true));
        viewport().scrollTop = 800;
        viewport().dispatchEvent(new Event('scroll'));
        layOut(viewport(), { height: 200, scrollHeight: 5000 });
        viewport().scrollTop = 800;
        viewport().dispatchEvent(new Event('scroll'));
        set(component => component.button.set(true));
        await fixture.whenStable();
        await nextFrame();
        expect(viewport().scrollTop).toBe(4800);
    });

    it('stays put when scrolled up, with stickToBottom', async () => {
        const { fixture, viewport, set, scroll } = render(Host, TALL);
        set(component => component.stick.set(true));
        scroll(300);
        layOut(viewport(), { height: 200, scrollHeight: 1200 });
        viewport().scrollTop = 300;
        set(component => component.button.set(true));
        await fixture.whenStable();
        await nextFrame();
        expect(viewport().scrollTop).toBe(300);
    });
});

describe('the pointer on a scrollbar', () => {
    const down = (element: Element, clientX: number, clientY: number, button = 0) =>
        element.dispatchEvent(
            createPointerEvent('pointerdown', clientX, clientY, { button, pointerId: 1 })
        );
    const move = (element: Element, clientX: number, clientY: number) =>
        element.dispatchEvent(
            createPointerEvent('pointermove', clientX, clientY, { pointerId: 1 })
        );
    const up = (element: Element) =>
        element.dispatchEvent(createPointerEvent('pointerup', 0, 0, { pointerId: 1 }));

    it('drags the thumb, scrolling the content by its distance per track pixel', () => {
        const { host, viewport, fixture } = render(Host, TALL);
        const thumb = present(host().querySelector('.duc-scroll-area__thumb'), 'a thumb');
        down(thumb, 0, 10);
        fixture.detectChanges();
        expect(host().classList).toContain('duc-scroll-area--dragging');
        // 800px of content over 160px of travel: 5px a pixel.
        move(thumb, 0, 30);
        expect(viewport().scrollTop).toBe(100);
        up(thumb);
        fixture.detectChanges();
        expect(host().classList).not.toContain('duc-scroll-area--dragging');
    });

    it('ignores any button but the main one', () => {
        const { host, fixture } = render(Host, TALL);
        down(present(host().querySelector('.duc-scroll-area__thumb'), 'a thumb'), 0, 10, 2);
        fixture.detectChanges();
        expect(host().classList).not.toContain('duc-scroll-area--dragging');
    });

    it('jumps the thumb under a press on the track', () => {
        const { host, viewport } = render(Host, TALL);
        const bar = present(
            host().querySelector<HTMLElement>('.duc-scroll-area__scrollbar'),
            'a scrollbar'
        );
        vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue(new DOMRect(290, 0, 10, 200));
        // The thumb, 40px, centred at 120: its start at 100 of 160's travel.
        down(bar, 295, 120);
        expect(viewport().scrollTop).toBe(500);
    });

    it('keeps the thumb under the pointer in a scaled panel', () => {
        const { host, viewport } = render(Host, TALL);
        Object.defineProperty(viewport(), 'offsetHeight', { value: 200 });
        // Drawn at half its size.
        vi.spyOn(viewport(), 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 150, 100));
        const thumb = present(host().querySelector('.duc-scroll-area__thumb'), 'a thumb');
        down(thumb, 0, 10);
        // 10 pixels on the screen are 20 of the track's, at 5px of content each.
        move(thumb, 0, 20);
        expect(viewport().scrollTop).toBe(100);
        up(thumb);
        const bar = present(host().querySelector('.duc-scroll-area__scrollbar'), 'a scrollbar');
        vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue(new DOMRect(145, 0, 5, 100));
        down(bar, 147, 60);
        expect(viewport().scrollTop).toBe(500);
    });

    it('leaves a drag to the finger that started it', () => {
        const { host, viewport, fixture } = render(Host, TALL);
        const thumb = present(host().querySelector('.duc-scroll-area__thumb'), 'a thumb');
        const second = (type: string, clientY: number) =>
            thumb.dispatchEvent(
                createPointerEvent(type, 0, clientY, { pointerId: 2, isPrimary: false })
            );
        down(thumb, 0, 10);
        second('pointerdown', 100);
        second('pointermove', 150);
        expect(viewport().scrollTop).toBe(0);
        second('pointerup', 150);
        move(thumb, 0, 30);
        expect(viewport().scrollTop).toBe(100);
        up(thumb);
        fixture.detectChanges();
        expect(host().classList).not.toContain('duc-scroll-area--dragging');
    });

    it('ends a drag whose scrollbar goes away, and takes the next press', async () => {
        const { host, viewport, fixture, scroll } = render(Host, TALL);
        const thumb = () => present(host().querySelector('.duc-scroll-area__thumb'), 'a thumb');
        down(thumb(), 0, 10);
        layOut(viewport(), {});
        scroll(0);
        expect(host().classList).not.toContain('duc-scroll-area--dragging');
        layOut(viewport(), TALL);
        scroll(0);
        down(thumb(), 0, 10);
        fixture.detectChanges();
        expect(host().classList).toContain('duc-scroll-area--dragging');
    });

    it('scrolls its content by a wheel turned over a scrollbar', () => {
        const { host, viewport } = render(Host, { ...TALL, scrollWidth: 1500 });
        const wheel = (name: string, init: WheelEventInit) => {
            const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init });
            present(
                host().querySelector(`.duc-scroll-area__scrollbar--${name}`),
                name
            ).dispatchEvent(event);
            return event.defaultPrevented;
        };
        expect(wheel('vertical', { deltaY: 60 })).toBe(true);
        expect(viewport().scrollTop).toBe(60);
        // Lines, as some mice count.
        wheel('vertical', { deltaY: 3, deltaMode: 1 });
        expect(viewport().scrollTop).toBe(108);
        wheel('horizontal', { deltaY: 40 });
        expect([viewport().scrollTop, viewport().scrollLeft]).toEqual([108, 40]);
        // Ctrl and a wheel zoom the page.
        expect(wheel('vertical', { deltaY: 60, ctrlKey: true })).toBe(false);
        expect(viewport().scrollTop).toBe(108);
    });

    it('measures a press on the track from the right, right to left', () => {
        const { host, viewport, fixture } = render(Host, {
            height: 200,
            width: 300,
            scrollWidth: 1500
        });
        host().setAttribute('dir', 'rtl');
        fixture.detectChanges();
        vi.spyOn(window, 'getComputedStyle').mockReturnValue({
            direction: 'rtl'
        } as CSSStyleDeclaration);
        const bar = present(
            host().querySelector<HTMLElement>('.duc-scroll-area__scrollbar--horizontal'),
            'the horizontal scrollbar'
        );
        vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 190, 300, 10));
        // 60px thumb; a press 30px in from the right: the very start.
        down(bar, 270, 195);
        expect(viewport().scrollLeft).toBe(0);
        // A press 30px in from the left: the very end, scrollLeft negative.
        down(bar, 30, 195);
        expect(viewport().scrollLeft).toBe(-1200);
    });
});

describe('step buttons', () => {
    const down = (element: Element, button = 0) =>
        element.dispatchEvent(createPointerEvent('pointerdown', 0, 0, { button, pointerId: 1 }));
    const up = (element: Element) =>
        element.dispatchEvent(createPointerEvent('pointerup', 0, 0, { pointerId: 1 }));
    const button = (host: HTMLElement, name: string) =>
        present(
            host.querySelector<HTMLElement>(`.duc-scroll-area__button--${name}`),
            `the ${name} button`
        );

    it('are off by default, and drawn on each overflowing axis when asked', () => {
        const { host, set } = render(Host, { ...TALL, scrollWidth: 900 });
        expect(host().querySelector('.duc-scroll-area__button')).toBeNull();
        expect(host().classList).not.toContain('duc-scroll-area--buttons');
        set(component => component.buttons.set('always'));
        for (const name of ['up', 'down', 'start', 'end']) {
            expect(button(host(), name).getAttribute('aria-hidden')).toBe('true');
        }
        expect(host().classList).toContain('duc-scroll-area--buttons');
        expect(host().classList).not.toContain('duc-scroll-area--buttons-hover');
        set(component => component.buttons.set('hover'));
        expect(host().classList).toContain('duc-scroll-area--buttons-hover');
    });

    it('draws none on an axis that does not overflow', () => {
        const { host, set } = render(Host, TALL);
        set(component => component.buttons.set('always'));
        expect(host().querySelector('.duc-scroll-area__button--up')).not.toBeNull();
        expect(host().querySelector('.duc-scroll-area__button--start')).toBeNull();
    });

    it('take the attribute alone as always, and false as none', () => {
        @Component({
            imports: [ScrollArea],
            template: `<durusu-scroll-area scrollButtons aria-label="A"
                    ><p>x</p></durusu-scroll-area
                >
                <durusu-scroll-area [scrollButtons]="false" aria-label="B"
                    ><p>x</p></durusu-scroll-area
                >`
        })
        class Attribute {}
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(Attribute);
        fixture.detectChanges();
        const [on, off] = Array.from(
            (fixture.nativeElement as HTMLElement).querySelectorAll('durusu-scroll-area')
        );
        expect(on?.classList).toContain('duc-scroll-area--buttons');
        expect(off?.classList).not.toContain('duc-scroll-area--buttons');
    });

    it('come from the config', () => {
        const { host } = render(Host, TALL, [provideScrollAreaConfig({ scrollButtons: 'always' })]);
        expect(host().querySelector('.duc-scroll-area__button--down')).not.toBeNull();
    });

    it('scroll a step each press, and are disabled at the edge they scroll towards', () => {
        const { host, viewport, fixture, set } = render(Host, TALL);
        set(component => component.buttons.set('always'));
        expect(button(host(), 'up').classList).toContain('duc-scroll-area__button--disabled');
        down(button(host(), 'down'));
        up(button(host(), 'down'));
        expect(viewport().scrollTop).toBe(40);
        viewport().dispatchEvent(new Event('scroll'));
        fixture.detectChanges();
        expect(button(host(), 'up').classList).not.toContain('duc-scroll-area__button--disabled');
        down(button(host(), 'up'));
        up(button(host(), 'up'));
        expect(viewport().scrollTop).toBe(0);
    });

    it('take the step from the config', () => {
        const { host, viewport, set } = render(Host, TALL, [
            provideScrollAreaConfig({ scrollStep: 25 })
        ]);
        set(component => component.buttons.set('always'));
        down(button(host(), 'down'));
        expect(viewport().scrollTop).toBe(25);
    });

    it('repeat while held, after the delay, and stop when let go', () => {
        vi.useFakeTimers();
        const { host, viewport, fixture, set } = render(Host, TALL);
        set(component => component.buttons.set('always'));
        const downButton = button(host(), 'down');
        down(downButton);
        fixture.detectChanges();
        expect(host().classList).toContain('duc-scroll-area--holding');
        expect(downButton.classList).toContain('duc-scroll-area__button--active');
        expect(viewport().scrollTop).toBe(40);
        vi.advanceTimersByTime(399);
        expect(viewport().scrollTop).toBe(40);
        vi.advanceTimersByTime(1);
        expect(viewport().scrollTop).toBe(80);
        vi.advanceTimersByTime(100);
        expect(viewport().scrollTop).toBe(160);
        up(downButton);
        fixture.detectChanges();
        vi.advanceTimersByTime(500);
        expect(viewport().scrollTop).toBe(160);
        expect(host().classList).not.toContain('duc-scroll-area--holding');
    });

    it('stop repeating at the edge', () => {
        vi.useFakeTimers();
        const { host, viewport, fixture, set } = render(Host, { height: 200, scrollHeight: 300 });
        set(component => component.buttons.set('always'));
        down(button(host(), 'down'));
        vi.advanceTimersByTime(2000);
        fixture.detectChanges();
        expect(viewport().scrollTop).toBe(100);
        expect(host().classList).not.toContain('duc-scroll-area--holding');
    });

    it('do nothing at the edge, and for any button but the main one', () => {
        const { host, viewport, fixture, set } = render(Host, TALL);
        set(component => component.buttons.set('always'));
        down(button(host(), 'up'));
        fixture.detectChanges();
        expect(host().classList).not.toContain('duc-scroll-area--holding');
        down(button(host(), 'down'), 2);
        expect(viewport().scrollTop).toBe(0);
    });

    it('keep focus where it is', () => {
        const { host, set } = render(Host, TALL);
        set(component => component.buttons.set('always'));
        const event = createPointerEvent('pointerdown', 0, 0, { button: 0, pointerId: 1 });
        button(host(), 'down').dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
    });

    it('scroll sideways towards the start and the end, right to left as well', () => {
        const { host, viewport, set } = render(Host, { height: 200, width: 300, scrollWidth: 900 });
        set(component => component.buttons.set('always'));
        down(button(host(), 'end'));
        up(button(host(), 'end'));
        expect(viewport().scrollLeft).toBe(40);
        host().setAttribute('dir', 'rtl');
        viewport().scrollLeft = 0;
        viewport().dispatchEvent(new Event('scroll'));
        down(button(host(), 'end'));
        up(button(host(), 'end'));
        // The end, right to left, is the negative way.
        expect(viewport().scrollLeft).toBe(-40);
    });

    it('shorten the track by their room: the thumb measures the bar it is given', () => {
        const { host, viewport, fixture, set } = render(Host, { height: 200, scrollHeight: 500 });
        set(component => component.buttons.set('always'));
        const bar = present(
            host().querySelector<HTMLElement>('.duc-scroll-area__scrollbar--vertical'),
            'a scrollbar'
        );
        // The stylesheet leaves the bar 160px between two 20px buttons.
        Object.defineProperty(bar, 'clientHeight', { configurable: true, value: 160 });
        viewport().dispatchEvent(new Event('scroll'));
        fixture.detectChanges();
        const thumb = present(
            host().querySelector<HTMLElement>('.duc-scroll-area__thumb'),
            'a thumb'
        );
        // 200 of 500 in view, on 160px: 64px.
        expect(thumb.style.blockSize).toBe('64px');
    });
});

describe('paging on the track', () => {
    const down = (element: Element, clientX: number, clientY: number) =>
        element.dispatchEvent(
            createPointerEvent('pointerdown', clientX, clientY, { button: 0, pointerId: 1 })
        );
    const move = (element: Element, clientX: number, clientY: number) =>
        element.dispatchEvent(
            createPointerEvent('pointermove', clientX, clientY, { pointerId: 1 })
        );
    const up = (element: Element) =>
        element.dispatchEvent(createPointerEvent('pointerup', 0, 0, { pointerId: 1 }));

    function paged() {
        vi.useFakeTimers();
        const rendered = render(Host, TALL);
        rendered.set(component => component.trackPress.set('page'));
        const bar = present(
            rendered.host().querySelector<HTMLElement>('.duc-scroll-area__scrollbar'),
            'a scrollbar'
        );
        vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue(new DOMRect(290, 0, 10, 200));
        return { ...rendered, bar };
    }

    it('jumps by default', () => {
        const { host, viewport } = render(Host, TALL);
        const bar = present(
            host().querySelector<HTMLElement>('.duc-scroll-area__scrollbar'),
            'a scrollbar'
        );
        vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue(new DOMRect(290, 0, 10, 200));
        down(bar, 295, 120);
        expect(viewport().scrollTop).toBe(500);
    });

    it('pages towards the pointer, a little of the last page kept in view', () => {
        const { viewport, bar } = paged();
        down(bar, 295, 190);
        // 87.5% of 200.
        expect(viewport().scrollTop).toBe(175);
        up(bar);
    });

    it('repeats while held, until the thumb is under the pointer, never turning back', () => {
        const { viewport, bar, host, fixture } = paged();
        // The pointer at 100: the thumb, 40px on 160px of travel, reaches it at 60 of travel.
        down(bar, 295, 100);
        vi.advanceTimersByTime(5000);
        fixture.detectChanges();
        const thumbStart = (viewport().scrollTop / 800) * 160;
        expect(thumbStart).toBeLessThanOrEqual(100);
        expect(thumbStart + 40).toBeGreaterThanOrEqual(100);
        expect(host().classList).not.toContain('duc-scroll-area--holding');
    });

    it('follows the pointer moved along the track while held', () => {
        const { viewport, bar } = paged();
        down(bar, 295, 60);
        const first = viewport().scrollTop;
        move(bar, 295, 199);
        vi.advanceTimersByTime(5000);
        expect(viewport().scrollTop).toBeGreaterThan(first);
        expect(viewport().scrollTop).toBe(800);
    });

    it('pages back above the thumb, and stops when let go', () => {
        const { viewport, bar, scroll } = paged();
        scroll(800);
        down(bar, 295, 10);
        expect(viewport().scrollTop).toBe(625);
        up(bar);
        vi.advanceTimersByTime(2000);
        expect(viewport().scrollTop).toBe(625);
    });

    it('takes the config', () => {
        const { host, viewport } = render(Host, TALL, [
            provideScrollAreaConfig({ trackPress: 'page' })
        ]);
        const bar = present(
            host().querySelector<HTMLElement>('.duc-scroll-area__scrollbar'),
            'a scrollbar'
        );
        vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue(new DOMRect(290, 0, 10, 200));
        down(bar, 295, 190);
        expect(viewport().scrollTop).toBe(175);
    });
});

describe('a virtual list inside', () => {
    @Component({
        imports: [ScrollArea, VirtualScrollViewport, FixedSizeVirtualScroll, VirtualFor],
        template: `
            <durusu-scroll-area aria-label="Contacts">
                <durusu-virtual-scroll-viewport itemSize="50">
                    <div class="row" *durusuVirtualFor="let item of items">{{ item }}</div>
                </durusu-virtual-scroll-viewport>
            </durusu-scroll-area>
        `
    })
    class Virtual {
        readonly items = Array.from({ length: 1000 }, (_, i) => `Contact ${i}`);
    }

    it('scrolls with the scroll area, under its scrollbars, not on its own', async () => {
        const { fixture, viewport } = render(Virtual, TALL);
        await fixture.whenStable();
        const inner = present(
            fixture.debugElement.query(node => node.name === 'durusu-virtual-scroll-viewport'),
            'the virtual viewport'
        ).injector.get(VirtualScrollViewport);
        const area = present(fixture.debugElement.children[0], 'the scroll area').injector.get(
            ScrollArea
        );
        expect(inner.scrollable).toBe(area);
        expect(area.getElementRef().nativeElement).toBe(viewport());
        expect(
            present(
                fixture.nativeElement.querySelector(
                    'durusu-virtual-scroll-viewport'
                ) as HTMLElement | null,
                'its element'
            ).classList
        ).not.toContain('dub-virtual-scrollable');
    });

    it('takes the base’s logical scrolls: to the bottom, and from the start', () => {
        const { fixture, viewport } = render(Host, {
            height: 200,
            scrollHeight: 1000,
            width: 300,
            scrollWidth: 600
        });
        const area = present(fixture.debugElement.children[0], 'the scroll area').injector.get(
            ScrollArea
        );
        area.scrollTo({ bottom: 0, start: 50 });
        expect(viewport().scrollTop).toBe(800);
        expect(viewport().scrollLeft).toBe(50);
        expect(area.measureScrollOffset('bottom')).toBe(0);
    });
});

describe('ScrollAreaModule', () => {
    it('brings the scroll area', () => {
        @Component({
            imports: [ScrollAreaModule],
            template: `<durusu-scroll-area aria-label="Notes"><p>Notes</p></durusu-scroll-area>`
        })
        class ModuleHost {}
        const { host } = render(ModuleHost);
        expect(host().classList).toContain('duc-scroll-area');
    });
});

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the scroll area stylesheet', () => {
    let css = '';
    const warnings: string[] = [];

    beforeAll(() => {
        css = compile(here('./scroll-area.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-scroll-area-[a-z0-9-]+\)/);
    });

    it('hides the native scrollbars, and brings them back in forced colours', () => {
        expect(css).toMatch(/\.duc-scroll-area__viewport \{[^}]*scrollbar-width: none/);
        expect(css).toMatch(
            /forced-colors: active[\s\S]*__viewport \{\s*scrollbar-width: auto[\s\S]*display: none/
        );
    });

    it('fills its host as a column, so a max-height or a flex track sizes it', () => {
        expect(css).toMatch(/\.duc-scroll-area \{[^}]*display: flex;[^}]*flex-direction: column/);
        expect(css).toMatch(
            /\.duc-scroll-area__viewport \{[^}]*flex: 1 1 auto;[^}]*min-block-size: 0/
        );
        expect(css).not.toContain('max-block-size: inherit');
    });

    it('stops each scrollbar short of its two ends by the inset', () => {
        const inset = 'var(--duc-scroll-area-scrollbar-inset, var(--duc-scrollbar-inset, 4px))';
        const lane = `calc(var(--duc-scroll-area-scrollbar-size, var(--duc-scrollbar-thumb-size, 6px)) + 2 * ${inset})`;
        expect(css).toContain(
            `:where(.duc-scroll-area) > .duc-scroll-area__scrollbar--vertical {\n    inset-block: ${inset} ${inset};\n    inline-size: ${lane};`
        );
        expect(css).toContain(
            `:where(.duc-scroll-area) > .duc-scroll-area__scrollbar--horizontal {\n    inset-inline: ${inset} ${inset};\n    block-size: ${lane};`
        );
        // With both bars, the corner belongs to neither.
        expect(css).toContain(
            `:where(.duc-scroll-area):where(:has(> .duc-scroll-area__scrollbar--horizontal)) > .duc-scroll-area__scrollbar--vertical {\n    inset-block-end: ${lane};`
        );
        expect(css).toContain(
            `:where(.duc-scroll-area):where(:has(> .duc-scroll-area__scrollbar--vertical)) > .duc-scroll-area__scrollbar--horizontal {\n    inset-inline-end: ${lane};`
        );
    });

    it('draws the thumb its size thick, the inset in from its edge, in a lane that takes the pointer', () => {
        expect(css).toMatch(
            /__scrollbar--vertical > \.duc-scroll-area__thumb \{\s*inset-inline: var\(--duc-scroll-area-scrollbar-inset, var\(--duc-scrollbar-inset, 4px\)\);[^}]*min-block-size: var\(--duc-scroll-area-thumb-min-length/
        );
        expect(css).toMatch(
            /__scrollbar--horizontal > \.duc-scroll-area__thumb \{\s*inset-block: var\(--duc-scroll-area-scrollbar-inset, var\(--duc-scrollbar-inset, 4px\)\);[^}]*min-inline-size: var\(--duc-scroll-area-thumb-min-length/
        );
    });

    it('keeps the scrollbars one thickness under a coarse pointer, as native scrollbars are', () => {
        expect(css).not.toContain('pointer: coarse');
        expect(css).not.toContain('touch-scrollbar-size');
    });

    it('shows the scrollbars in scroll mode only while scrolling, dragging or held', () => {
        expect(css).toMatch(
            /\.duc-scroll-area--scroll:not\(\s*\.duc-scroll-area--scrolling,\s*\.duc-scroll-area--dragging,\s*\.duc-scroll-area--holding\s*\)\s*> :is\(\.duc-scroll-area__scrollbar, \.duc-scroll-area__button\)/
        );
    });

    it('thickens the bars with step buttons, and keeps the buttons their room', () => {
        expect(css).toMatch(
            /:where\(\.duc-scroll-area--buttons\) > \.duc-scroll-area__scrollbar--vertical \{\s*inset-block: calc\(var\(--duc-scroll-area-scrollbar-inset[^;]*\+ var\(--duc-scroll-area-button-size[^;]*;\s*inline-size: calc\(var\(--duc-scroll-area-buttons-scrollbar-size/
        );
        expect(css).toMatch(
            /:where\(\.duc-scroll-area--buttons\):where\(:has\(> \.duc-scroll-area__scrollbar--horizontal\)\) > \.duc-scroll-area__button--down \{\s*inset-block-end: calc\(/
        );
        expect(css).toMatch(
            /:where\(\.duc-scroll-area--buttons\):where\(:has\(> \.duc-scroll-area__scrollbar--vertical\)\) > \.duc-scroll-area__button--end \{\s*inset-inline-end: calc\(/
        );
    });

    it('shows hover buttons only on their bar, where there is hover, and hides them in forced colours', () => {
        expect(css).toMatch(
            /hover: hover[\s\S]*\.duc-scroll-area--buttons-hover:not\(\.duc-scroll-area--holding\) > \.duc-scroll-area__button \{\s*opacity: 0/
        );
        expect(css).toContain('.duc-scroll-area__scrollbar--vertical:hover');
        expect(css).toMatch(
            /forced-colors: active[\s\S]*\.duc-scroll-area__scrollbar,\s*\.duc-scroll-area__button,\s*\.duc-scroll-area__shadow \{\s*display: none/
        );
    });

    it('takes the design system’s values for its tokens', () => {
        for (const reference of [
            'var(--duc-scroll-area-scrollbar-size, var(--duc-scrollbar-thumb-size, 6px))',
            'var(--duc-scroll-area-scrollbar-inset, var(--duc-scrollbar-inset, 4px))',
            'var(--duc-scroll-area-thumb-border-radius, var(--durusu-sys-radius-full))',
            'var(--duc-scroll-area-thumb-min-length, 32px)',
            'var(--duc-scroll-area-shadow-size, 16px)',
            'var(--duc-scroll-area-thumb-color, var(--duc-scrollbar-thumb-color, color-mix(in oklch, var(--durusu-sys-on-surface) 18%, transparent)))',
            'var(--duc-scroll-area-hover-thumb-color, var(--duc-scrollbar-active-thumb-color, var(--durusu-sys-on-surface-muted)))',
            'var(--duc-scroll-area-drag-thumb-color, var(--duc-scrollbar-active-thumb-color, var(--durusu-sys-on-surface-muted)))',
            'var(--duc-scroll-area-track-color, transparent)',
            'var(--duc-scroll-area-shadow-color,',
            'var(--duc-focus-ring-color, var(--durusu-sys-primary))',
            'var(--duc-focus-ring-width, 2px)',
            'var(--duc-scroll-area-transition-duration, var(--durusu-sys-duration-150))',
            'var(--duc-scroll-area-transition-easing, var(--durusu-sys-easing-move))',
            'var(--duc-scroll-area-buttons-scrollbar-size, 8px)',
            'var(--duc-scroll-area-button-size, 20px)',
            'var(--duc-scroll-area-button-icon-size, 8px)',
            'var(--duc-scroll-area-button-border-radius, var(--durusu-sys-radius-full))',
            'var(--duc-scroll-area-button-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-scroll-area-hover-button-color, var(--durusu-sys-on-surface))',
            'var(--duc-scroll-area-hover-button-background-color, var(--durusu-sys-outline-subtle))',
            'var(--duc-scroll-area-active-button-background-color, var(--durusu-sys-outline))',
            'var(--duc-scroll-area-disabled-button-color,'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });
});

describe('scroll area overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;

    it('writes a known token as its hook', () => {
        expect(
            themed('.thin { @include durusu.scroll-area-overrides((scrollbar-size: 4px)); }')
        ).toContain('--duc-scroll-area-scrollbar-size: 4px');
    });

    it('fails the build on an unknown token', () => {
        for (const name of ['thumb-width', 'nonsense']) {
            expect(() =>
                themed(`.x { @include durusu.scroll-area-overrides((${name}: 1px)); }`)
            ).toThrow();
        }
    });
});
