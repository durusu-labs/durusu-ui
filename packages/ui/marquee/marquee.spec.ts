import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { provideMotionConfig } from '@durusu/base/motion';
import {
    installResizeObserverMock,
    required,
    resize,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { Orientation } from '@durusu/ui/common';
import { Marquee } from './marquee';
import { provideMarqueeConfig } from './marquee-config';
import { MarqueeModule } from './marquee-module';
import { MarqueeContent } from './marquee-slots';

/** Sizes the page pretends to have, as jsdom lays nothing out. */
const layout = { viewport: 300, run: 100 };

/** Places the page pretends some elements are at, for the specs that need more than a size. */
const places = new Map<Element, DOMRect>();

let warn: ReturnType<typeof vi.spyOn>;
const clientWidth = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth');
const clientHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight');

/** Length of an element along either axis: the marquee's, or a run's with its least length. */
function fakeLength(element: Element): number {
    if (element.classList.contains('duc-marquee')) return layout.viewport;
    if (!element.classList.contains('duc-marquee__content')) return 0;
    const style = (element as HTMLElement).style;
    const least = Number.parseFloat(style.minInlineSize || style.minBlockSize) || 0;
    return Math.max(layout.run, least);
}

beforeEach(() => {
    layout.viewport = 300;
    layout.run = 100;
    installResizeObserverMock();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const length = {
        configurable: true,
        get(this: Element) {
            return fakeLength(this);
        }
    };
    Object.defineProperty(Element.prototype, 'clientWidth', length);
    Object.defineProperty(Element.prototype, 'clientHeight', length);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element
    ) {
        const size = fakeLength(this);
        return places.get(this) ?? new DOMRect(0, 0, size, size);
    });
    const styleOf = getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
        const style = styleOf(element, pseudo);
        if (!element.classList.contains('duc-marquee__content')) return style;
        const size = `${String(fakeLength(element))}px`;
        return new Proxy(style, {
            get: (target, name) =>
                name === 'width' || name === 'height' ? size : Reflect.get(target, name, target)
        });
    });
});

afterEach(() => {
    places.clear();
    vi.restoreAllMocks();
    uninstallResizeObserverMock();
    if (clientWidth) Object.defineProperty(Element.prototype, 'clientWidth', clientWidth);
    if (clientHeight) Object.defineProperty(Element.prototype, 'clientHeight', clientHeight);
});

/** Messages of the warnings raised. */
const warnings = () => warn.mock.calls.map((call: unknown[]) => String(call[0]));

async function render<T>(component: Type<T>) {
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    const settle = async () => {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };
    await settle();
    const root = fixture.nativeElement as HTMLElement;
    const marquee = () => required(root.querySelector<HTMLElement>('durusu-marquee'), 'marquee');
    const track = () =>
        required(marquee().querySelector<HTMLElement>('.duc-marquee__track'), 'track');
    const runs = () => [...marquee().querySelectorAll<HTMLElement>('.duc-marquee__content')];
    const set = async (update: (host: T) => void) => {
        update(fixture.componentInstance);
        await settle();
    };
    /** Gives the page new sizes, and tells the marquee as a real resize would. */
    const sized = async (sizes: Partial<typeof layout>) => {
        Object.assign(layout, sizes);
        resize(marquee(), ...runs().slice(0, 1));
        await settle();
    };
    return { fixture, root, marquee, track, runs, set, sized, settle };
}

const classes = (element: Element) => [...element.classList].sort();
const distance = (element: HTMLElement) => element.style.getPropertyValue('--_marquee-distance');
const duration = (element: HTMLElement) => element.style.getPropertyValue('--_marquee-duration');

@Component({
    imports: [Marquee, MarqueeContent],
    template: `
        <durusu-marquee
            aria-label="Customers"
            [orientation]="orientation()"
            [speed]="speed()"
            [reverse]="reverse()"
            [pauseOnHover]="pauseOnHover()"
            [autoFill]="autoFill()"
            [showFade]="showFade()"
            [loopCount]="loopCount()"
            [delay]="delay()"
            [(paused)]="paused"
            (loopComplete)="loops.set(loops() + 1)"
            (complete)="completed.set(completed() + 1)"
        >
            <ng-template marqueeContent>
                @for (name of names(); track name) {
                    <button type="button" (click)="pressed.set(name)">{{ name }}</button>
                }
            </ng-template>
        </durusu-marquee>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Host {
    readonly orientation = signal<Orientation | undefined>(undefined);
    readonly speed = signal<number | string | undefined>(undefined);
    readonly reverse = signal(false);
    readonly pauseOnHover = signal<boolean | undefined>(undefined);
    readonly autoFill = signal<boolean | undefined>(undefined);
    readonly showFade = signal<boolean | undefined>(undefined);
    readonly loopCount = signal<number | string>(0);
    readonly delay = signal<number | string>(0);
    readonly paused = signal(false);
    readonly names = signal(['Kahawa', 'Tembea']);
    readonly loops = signal(0);
    readonly completed = signal(0);
    readonly pressed = signal('');
}

describe('a marquee', () => {
    it('is a group that moves along the line, fades and stops under the pointer', async () => {
        const { marquee } = await render(Host);
        expect(marquee().getAttribute('role')).toBe('group');
        expect(marquee().getAttribute('aria-label')).toBe('Customers');
        expect(marquee().hasAttribute('tabindex')).toBe(false);
        expect(classes(marquee())).toEqual([
            'duc-marquee',
            'duc-marquee--fade',
            'duc-marquee--horizontal',
            'duc-marquee--running'
        ]);
    });

    // 300 wide with runs of 100: three cover it, and a fourth the one that is leaving.
    it('repeats its items until they cover it, and once more', async () => {
        const { runs, sized } = await render(Host);
        expect(runs().length).toBe(4);
        for (const run of runs()) expect(run.querySelectorAll('button').length).toBe(2);
        await sized({ viewport: 950 });
        expect(runs().length).toBe(11);
        await sized({ viewport: 80 });
        expect(runs().length).toBe(2);
    });

    it('draws no more than a hundred runs, however small the items', async () => {
        const { runs, sized } = await render(Host);
        await sized({ viewport: 5000, run: 1 });
        expect(runs().length).toBe(100);
    });

    it('reads each item once: the copies are hidden from assistive technology', async () => {
        const { runs } = await render(Host);
        expect(runs().map(run => run.getAttribute('aria-hidden'))).toEqual([
            null,
            'true',
            'true',
            'true'
        ]);
    });

    it('lets Tab reach each item once, and keeps the copies’ buttons working', async () => {
        const { runs, fixture, set, settle } = await render(Host);
        const tabIndexes = () =>
            runs().map(run => [...run.querySelectorAll('button')].map(button => button.tabIndex));
        expect(tabIndexes()).toEqual([
            [0, 0],
            [-1, -1],
            [-1, -1],
            [-1, -1]
        ]);
        required(runs()[2]?.querySelector('button'), 'a copy’s button').click();
        expect(fixture.componentInstance.pressed()).toBe('Kahawa');

        // An item that arrives later is taken out of the copies' tab order too.
        await set(host => host.names.set(['Kahawa', 'Tembea', 'Soma']));
        await new Promise(resolve => setTimeout(resolve));
        await settle();
        expect(tabIndexes()[0]).toEqual([0, 0, 0]);
        expect(tabIndexes()[3]).toEqual([-1, -1, -1]);
    });

    it('takes a copy’s item out of the tab order when it becomes a tab stop later', async () => {
        const { runs } = await render(Host);
        const link = document.createElement('a');
        required(runs()[1], 'copy').append(link);
        await new Promise(resolve => setTimeout(resolve));
        link.href = '#later';
        await new Promise(resolve => setTimeout(resolve));
        expect(link.tabIndex).toBe(-1);
    });

    it('moves by one run a loop, at 50 pixels a second', async () => {
        const { marquee, sized } = await render(Host);
        expect(distance(marquee())).toBe('100px');
        expect(duration(marquee())).toBe('2s');
        await sized({ run: 240.5 });
        expect(distance(marquee())).toBe('240.5px');
        expect(duration(marquee())).toBe('4.81s');
    });

    it('takes a speed, and stops where it is at a speed of 0', async () => {
        const { marquee, runs, set } = await render(Host);
        await set(host => host.speed.set('200'));
        expect(duration(marquee())).toBe('0.5s');
        await set(host => host.speed.set(0));
        expect(marquee().classList).toContain('duc-marquee--paused');
        expect(duration(marquee())).toBe('0.5s');
        expect(runs().length).toBe(4);
        await set(host => host.speed.set(100));
        expect(marquee().classList).not.toContain('duc-marquee--paused');
        expect(duration(marquee())).toBe('1s');
    });

    it('writes its axis, its way and its pauses as classes', async () => {
        const { marquee, set } = await render(Host);
        await set(host => {
            host.orientation.set('vertical');
            host.reverse.set(true);
            host.paused.set(true);
            host.pauseOnHover.set(false);
            host.showFade.set(false);
        });
        expect(classes(marquee())).toEqual([
            'duc-marquee',
            'duc-marquee--paused',
            'duc-marquee--reverse',
            'duc-marquee--running',
            'duc-marquee--vertical'
        ]);
    });

    const pointer = (element: HTMLElement, type: string, pointerType: string) => {
        const event = new Event(type);
        Object.defineProperty(event, 'pointerType', { value: pointerType });
        element.dispatchEvent(event);
    };

    it('stops under a mouse or a pen, and moves again when it leaves', async () => {
        const { marquee, settle } = await render(Host);
        for (const pointerType of ['mouse', 'pen']) {
            pointer(marquee(), 'pointerenter', pointerType);
            await settle();
            expect(marquee().classList, pointerType).toContain('duc-marquee--hovered');
            pointer(marquee(), 'pointerleave', pointerType);
            await settle();
            expect(marquee().classList, pointerType).not.toContain('duc-marquee--hovered');
        }
    });

    // A finger leaves no hover to end, so a tap would stop the items for good.
    it('does not stop under a finger', async () => {
        const { marquee, settle } = await render(Host);
        pointer(marquee(), 'pointerenter', 'touch');
        await settle();
        expect(marquee().classList).not.toContain('duc-marquee--hovered');
    });

    it('does not stop under the pointer while pauseOnHover is off', async () => {
        const { marquee, set, settle } = await render(Host);
        pointer(marquee(), 'pointerenter', 'mouse');
        await settle();
        await set(host => host.pauseOnHover.set(false));
        expect(marquee().classList).not.toContain('duc-marquee--hovered');
        await set(host => host.pauseOnHover.set(true));
        expect(marquee().classList).toContain('duc-marquee--hovered');
    });

    it('pauses and resumes from code, and tells a two-way binding', async () => {
        const { marquee, fixture, settle } = await render(Host);
        const instance = fixture.debugElement.children[0]?.componentInstance as Marquee;
        instance.pause();
        await settle();
        expect(fixture.componentInstance.paused()).toBe(true);
        expect(marquee().classList).toContain('duc-marquee--paused');
        instance.resume();
        await settle();
        expect(fixture.componentInstance.paused()).toBe(false);
        expect(marquee().classList).not.toContain('duc-marquee--paused');
    });

    // A run as long as the marquee leaves on one side before it comes back on the other.
    it('does not repeat to fill with autoFill off: two runs, each as long as it', async () => {
        const { marquee, runs, set } = await render(Host);
        await set(host => host.autoFill.set(false));
        expect(runs().length).toBe(2);
        expect(runs().map(run => run.style.minInlineSize)).toEqual(['300px', '300px']);
        expect(distance(marquee())).toBe('300px');
        await set(host => host.orientation.set('vertical'));
        expect(runs().map(run => run.style.minBlockSize)).toEqual(['300px', '300px']);
        expect(runs()[0]?.style.minInlineSize).toBe('');
    });

    it('loops for ever, or a number of times after a delay', async () => {
        const { track, set } = await render(Host);
        expect(track().style.animationIterationCount).toBe('infinite');
        expect(track().style.animationDelay).toBe('0ms');
        await set(host => {
            host.loopCount.set('3');
            host.delay.set('0.5s');
        });
        expect(track().style.animationIterationCount).toBe('3');
        expect(track().style.animationDelay).toBe('500ms');
    });

    it('emits each loop, and the last, but not an item’s own animation', async () => {
        const { track, runs, fixture } = await render(Host);
        const host = fixture.componentInstance;
        required(runs()[0]?.querySelector('button'), 'item').dispatchEvent(
            new Event('animationiteration', { bubbles: true })
        );
        required(runs()[0]?.querySelector('button'), 'item').dispatchEvent(
            new Event('animationend', { bubbles: true })
        );
        expect([host.loops(), host.completed()]).toEqual([0, 0]);
        track().dispatchEvent(new Event('animationiteration'));
        expect([host.loops(), host.completed()]).toEqual([1, 0]);
        track().dispatchEvent(new Event('animationend'));
        expect([host.loops(), host.completed()]).toEqual([2, 1]);
    });

    it('measures again when its items change size', async () => {
        const { marquee, runs, sized } = await render(Host);
        await sized({ run: 400 });
        expect(runs().length).toBe(2);
        expect(distance(marquee())).toBe('400px');
    });

    it('shows nothing moving until its items have a size', async () => {
        layout.run = 0;
        const { marquee, runs, sized } = await render(Host);
        expect(runs().length).toBe(1);
        expect(marquee().classList).not.toContain('duc-marquee--running');
        await sized({ run: 100 });
        expect(marquee().classList).toContain('duc-marquee--running');
    });
});

describe('a marquee restarting and bringing a focused item into view', () => {
    /** Animation the browser would run on the track. */
    function fakeAnimation(track: HTMLElement, timing: Partial<ComputedEffectTiming>) {
        const animation = {
            currentTime: 9999 as number | null,
            effect: { getComputedTiming: () => ({ delay: 0, currentIteration: 0, ...timing }) }
        };
        track.getAnimations = () => [animation as unknown as Animation];
        return animation;
    }

    /** Focuses an item by the keyboard, at a place on the page. */
    function focusAt(item: HTMLElement, left: number, run: HTMLElement, runLeft: number): void {
        vi.spyOn(item, 'matches').mockReturnValue(true);
        places.set(item, new DOMRect(left, 0, 40, 20));
        places.set(run, new DOMRect(runLeft, 0, 1000, 20));
        item.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    }

    it('restarts at the first loop, past the delay', async () => {
        const { track, fixture } = await render(Host);
        const animation = fakeAnimation(track(), { delay: 500, duration: 2000 });
        (fixture.debugElement.children[0]?.componentInstance as Marquee).restart();
        expect(animation.currentTime).toBe(500);
    });

    // The run is 1000 long and has moved 700: an item 560 into it is 140 past the start.
    it('moves the loop so that an item past the start is just inside it', async () => {
        const { track, runs, sized } = await render(Host);
        await sized({ run: 1000 });
        const animation = fakeAnimation(track(), { duration: 20000, currentIteration: 3 });
        const first = required(runs()[0], 'first run');
        focusAt(required(first.querySelector('button'), 'item'), -140, first, -700);
        // Shifted by 560 less a margin of 16, of 1000: 54.4% of the fourth loop.
        expect(animation.currentTime).toBeCloseTo(3 * 20000 + 0.544 * 20000);
    });

    it('counts the loop backwards when reversed', async () => {
        const { track, runs, sized, set } = await render(Host);
        await sized({ run: 1000 });
        await set(host => host.reverse.set(true));
        const animation = fakeAnimation(track(), { duration: 20000, delay: 100 });
        const first = required(runs()[0], 'first run');
        focusAt(required(first.querySelector('button'), 'item'), -140, first, -700);
        expect(animation.currentTime).toBeCloseTo(100 + (1 - 0.544) * 20000);
    });

    // The items are 40 of 100 pixels into the third loop.
    it('goes on from where the items are when the speed or the items change', async () => {
        const { track, sized, set } = await render(Host);
        const animation = fakeAnimation(track(), { delay: 500, duration: 2000 });
        animation.currentTime = 500 + 2.4 * 2000;
        await set(host => host.speed.set(100));
        expect(animation.currentTime).toBeCloseTo(500 + 2.4 * 1000);
        await sized({ run: 160 });
        expect(animation.currentTime).toBeCloseTo(500 + 2.25 * 1600);
        // Shorter than the shift: 40 past a loop of 30 is 10 into the next, which looks the same.
        await sized({ run: 30 });
        expect(animation.currentTime).toBeCloseTo(500 + (2 + 10 / 30) * 300);
    });

    it('keeps the place of a reversed loop, and one that waits to start', async () => {
        const { track, sized, set } = await render(Host);
        await set(host => host.reverse.set(true));
        const animation = fakeAnimation(track(), { delay: 500, duration: 2000 });
        // Shifted by 70 of 100.
        animation.currentTime = 500 + 1.3 * 2000;
        await sized({ run: 140 });
        expect(animation.currentTime).toBeCloseTo(500 + 1.5 * 2800);
        animation.currentTime = 200;
        await set(host => host.speed.set(100));
        expect(animation.currentTime).toBe(200);
    });

    it('leaves the loop alone for an item in view, a copy’s item, and a pointer’s focus', async () => {
        const { track, runs, sized } = await render(Host);
        await sized({ run: 1000 });
        const animation = fakeAnimation(track(), { duration: 20000 });
        const first = required(runs()[0], 'first run');
        const item = required(first.querySelector('button'), 'item');
        focusAt(item, 120, first, -700);
        expect(animation.currentTime).toBe(9999);

        places.clear();
        const copy = required(runs()[1], 'copy');
        focusAt(required(copy.querySelector('button'), 'item'), -140, copy, -700);
        expect(animation.currentTime).toBe(9999);

        places.set(item, new DOMRect(-140, 0, 40, 20));
        vi.spyOn(item, 'matches').mockReturnValue(false);
        item.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        expect(animation.currentTime).toBe(9999);
    });
});

describe('a marquee under reduced motion', () => {
    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideMotionConfig({ animationsDisabled: true })]
        });
    });

    it('is still: one run of the items, no fade, nothing to loop', async () => {
        const { marquee, runs, track } = await render(Host);
        expect(runs().length).toBe(1);
        expect(runs()[0]?.hasAttribute('aria-hidden')).toBe(false);
        expect(classes(marquee())).toEqual([
            'duc-marquee',
            'duc-marquee--horizontal',
            'duc-marquee--static'
        ]);
        expect(distance(marquee())).toBe('');
        expect(track().style.animationIterationCount).toBe('');
    });

    it('can be scrolled by the keyboard when its items are longer than it', async () => {
        const { marquee, sized } = await render(Host);
        expect(marquee().hasAttribute('tabindex')).toBe(false);
        await sized({ run: 800 });
        expect(marquee().getAttribute('tabindex')).toBe('0');
    });

    it('keeps a run as short as its items with autoFill off', async () => {
        const { runs, set } = await render(Host);
        await set(host => host.autoFill.set(false));
        expect(runs()[0]?.style.minInlineSize).toBe('');
    });
});

describe('marquee config', () => {
    it('sets the defaults, which an input overrides', async () => {
        TestBed.configureTestingModule({
            providers: [
                provideMarqueeConfig({
                    orientation: 'vertical',
                    speed: 25,
                    pauseOnHover: false,
                    autoFill: false,
                    showFade: false
                })
            ]
        });
        const { marquee, runs, set } = await render(Host);
        expect(classes(marquee())).toEqual([
            'duc-marquee',
            'duc-marquee--running',
            'duc-marquee--vertical'
        ]);
        expect(runs().length).toBe(2);
        expect(duration(marquee())).toBe('12s');
        await set(host => {
            host.orientation.set('horizontal');
            host.speed.set(100);
            host.pauseOnHover.set(true);
            host.autoFill.set(true);
            host.showFade.set(true);
        });
        expect(classes(marquee())).toEqual([
            'duc-marquee',
            'duc-marquee--fade',
            'duc-marquee--horizontal',
            'duc-marquee--running'
        ]);
        expect(runs().length).toBe(4);
        expect(duration(marquee())).toBe('1s');
    });
});

describe('misuse', () => {
    it('warns about a marquee with no content template, and shows nothing', async () => {
        @Component({
            imports: [Marquee],
            template: `<durusu-marquee><span>Kahawa</span></durusu-marquee>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class NoTemplate {}
        const { runs, marquee } = await render(NoTemplate);
        expect(runs().length).toBe(0);
        expect(marquee().classList).not.toContain('duc-marquee--running');
        expect(
            warnings().some((message: string) => message.includes('<ng-template marqueeContent>'))
        ).toBe(true);
    });

    it('does not warn about one that has it', async () => {
        await render(Host);
        expect(warnings()).toEqual([]);
    });

    it('drops a speed, a loop count or a delay it cannot read', async () => {
        const { marquee, track, set } = await render(Host);
        await set(host => {
            host.speed.set('fast');
            host.loopCount.set(-2);
            host.delay.set('soon');
        });
        expect(duration(marquee())).toBe('2s');
        expect(track().style.animationIterationCount).toBe('infinite');
        expect(track().style.animationDelay).toBe('0ms');
    });
});

describe('MarqueeModule', () => {
    it('brings the marquee and its content template', async () => {
        @Component({
            imports: [MarqueeModule],
            template: `
                <durusu-marquee>
                    <ng-template marqueeContent><span>Kahawa</span></ng-template>
                </durusu-marquee>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class ModuleHost {}
        const { runs } = await render(ModuleHost);
        expect(runs().length).toBe(4);
        expect(runs()[0]?.textContent).toBe('Kahawa');
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the marquee stylesheet', () => {
    const sassWarnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./marquee.scss'), {
            ...options,
            logger: { warn: message => sassWarnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(sassWarnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('styles every class the TypeScript writes', () => {
        const hooks = [
            'duc-marquee',
            'duc-marquee--horizontal',
            'duc-marquee--vertical',
            'duc-marquee--running',
            'duc-marquee--static',
            'duc-marquee--reverse',
            'duc-marquee--paused',
            'duc-marquee--hovered',
            'duc-marquee--fade',
            'duc-marquee__track',
            'duc-marquee__content'
        ];
        // The hook itself, not a longer one it begins.
        for (const hook of hooks) expect(css, hook).toMatch(new RegExp(`\\.${hook}[\\s,{:.)]`));
    });

    it('reads the distance and the duration that the component measures', () => {
        expect(css).toMatch(/animation: duc-marquee-horizontal var\(--_marquee-duration\) linear/);
        for (const name of ['horizontal', 'horizontal-rtl', 'vertical']) {
            expect(css, name).toMatch(
                new RegExp(`@keyframes duc-marquee-${name} \\{[^}]*--_marquee-distance`)
            );
        }
    });

    // Towards the line's start, which is the right in right-to-left text.
    it('moves the other way in right-to-left text', () => {
        expect(css).toMatch(
            /:where\(:dir\(rtl\)\) \{\s*animation-name: duc-marquee-horizontal-rtl/
        );
    });

    it('stops while the keyboard is on an item, and under a pointer that hovers', () => {
        expect(css).toMatch(
            /\.duc-marquee--hovered > \.duc-marquee__track,\s*\.duc-marquee:has\(:focus-visible\) > \.duc-marquee__track \{\s*animation-play-state: paused/
        );
    });

    // A laptop with a touch screen can answer `hover: none`, though its mouse hovers.
    it('does not leave the hover pause to a media query', () => {
        expect(css).not.toMatch(/@media \((any-)?hover/);
    });

    // A scroller would be scrolled by focus, which would break the loop.
    it('clips along its axis without becoming a scroller, and scrolls only when still', () => {
        expect(css).toMatch(/\.duc-marquee--horizontal \{\s*overflow-x: clip/);
        expect(css).toMatch(/\.duc-marquee--vertical \{[^}]*overflow-y: clip/);
        expect(css).toMatch(/\.duc-marquee--static\.duc-marquee--horizontal \{\s*overflow-x: auto/);
        expect(css).toMatch(/\.duc-marquee--static\.duc-marquee--vertical \{\s*overflow-y: auto/);
    });

    it('fades with a mask that an item’s focus ring is not cut by', () => {
        expect(css).toMatch(/mask-image: linear-gradient\(to right, transparent/);
        expect(css).toMatch(/mask-image: linear-gradient\(to bottom, transparent/);
        expect(css).toContain('mask-clip: no-clip');
        expect(css).toMatch(/\.duc-marquee--fade:has\(:focus-visible\) \{\s*mask-image: none/);
    });

    it('is still on paper', () => {
        expect(css.match(/animation: duc-marquee/g)).toHaveLength(1);
        expect(css).toMatch(
            /@media not print \{\s*\.duc-marquee--running > \.duc-marquee__track \{[^}]*animation: duc-marquee/
        );
    });
});

describe('marquee overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;

    it('writes a known token as its hook', () => {
        const css = themed(
            `.s { @include durusu.marquee-overrides((gap: 2rem, fade-size: 0px, vertical-height: 10rem)); }`
        );
        expect(css).toContain('--duc-marquee-gap: 2rem');
        expect(css).toContain('--duc-marquee-fade-size: 0px');
        expect(css).toContain('--duc-marquee-vertical-height: 10rem');
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of ['spacing', 'speed', 'duration', 'fade-color']) {
            expect(
                () => themed(`@include durusu.marquee-overrides((${unknown}: 0));`),
                unknown
            ).toThrow(/is not one of the component's tokens/);
        }
    });
});
