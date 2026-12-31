// @vitest-environment jsdom
//
// jsdom has no layout, paint or animations. `animate` is faked to record calls and finish on
// demand, paint is simulated, and boxes are stubbed where layout matters.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enterAlert, leaveAlert } from './alert-motion';

// jsdom doesn't resolve `var()`, so the motion helpers read the inline custom properties.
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

interface Call {
    target: Element;
    keyframes: Keyframe[];
    options: KeyframeAnimationOptions;
    animation: Animation;
    finish: () => void;
}

let calls: Call[] = [];
/** Log of style reads and started animations, in order. */
let log: string[] = [];
/** Real `getComputedStyle`, wrapped by the logging spy. */
const realStyle = window.getComputedStyle.bind(window);

function fakeAnimate(
    this: Element,
    keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: number | KeyframeAnimationOptions
): Animation {
    let finish = (): void => undefined;
    let fail: (reason: unknown) => void = () => undefined;
    const finished = new Promise<unknown>((resolve, reject) => {
        finish = () => resolve(undefined);
        fail = reject;
    });
    finished.catch(() => undefined);
    const animation = { finished, cancel: vi.fn(() => fail(Error('cancelled'))) };
    log.push('animate');
    calls.push({
        target: this,
        keyframes: keyframes as Keyframe[],
        options: options as KeyframeAnimationOptions,
        animation: animation as unknown as Animation,
        finish
    });
    return animation as unknown as Animation;
}

function alert(enter = '300ms', exit = '250ms', parent: HTMLElement = document.body): HTMLElement {
    const element = document.createElement('div');
    element.style.setProperty('--duc-alert-enter-duration', enter);
    element.style.setProperty('--duc-alert-move-easing', 'cubic-bezier(0.2, 0, 0, 1)');
    element.style.setProperty('--duc-alert-enter-easing', 'ease-out');
    element.style.setProperty('--duc-alert-exit-duration', exit);
    element.style.setProperty('--duc-alert-exit-easing', 'linear');
    element.style.height = '48px';
    parent.append(element);
    return element;
}

/** Box at a position on the page. */
function box(element: Element, place: () => { left: number; top: number }): void {
    element.getBoundingClientRect = () => {
        const { left, top } = place();
        return {
            left,
            top,
            right: left + 100,
            bottom: top + 48,
            width: 100,
            height: 48
        } as DOMRect;
    };
}

function container(style: string): HTMLElement {
    const element = document.createElement('div');
    element.setAttribute('style', style);
    document.body.append(element);
    return element;
}

/** Container is 160px tall with the alert laid out in it, 100px without. */
function tallerWith(element: HTMLElement, parent: HTMLElement): void {
    vi.mocked(window.getComputedStyle).mockImplementation(target => {
        const style = realStyle(target);
        if (target !== parent) return style;
        const blockSize = element.style.display === 'none' ? '100px' : '160px';
        return new Proxy(style, {
            get: (css, name) => (name === 'blockSize' ? blockSize : Reflect.get(css, name))
        });
    });
}

const on = (target: Element) => calls.filter(call => call.target === target);

/** Lets queued entries start. */
async function flush(): Promise<void> {
    for (let tick = 0; tick < 4; tick++) await Promise.resolve();
}

async function finishAll(): Promise<void> {
    for (const call of calls) call.finish();
    await flush();
}

/** Paint entries: none, a blank first paint, or a contentful one. */
function painted(paint: 'none' | 'blank' | 'content'): void {
    const entries = {
        none: [],
        blank: ['first-paint'],
        content: ['first-paint', 'first-contentful-paint']
    }[paint];
    vi.spyOn(performance, 'getEntriesByType').mockImplementation(type =>
        type === 'paint' ? entries.map(name => ({ name }) as PerformanceEntry) : []
    );
}

function hidden(value: boolean): void {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
}

beforeEach(() => {
    HTMLElement.prototype.animate = fakeAnimate;
    painted('content');
    hidden(false);
    vi.spyOn(window, 'getComputedStyle').mockImplementation(element => {
        log.push('read');
        return realStyle(element);
    });
});

afterEach(() => {
    calls = [];
    log = [];
    vi.restoreAllMocks();
    Reflect.deleteProperty(HTMLElement.prototype, 'animate');
    document.body.replaceChildren();
});

describe('alert motion', () => {
    it('reads its durations in milliseconds or seconds', async () => {
        const element = alert('0.3s', '250ms');
        enterAlert(element);
        await flush();
        expect(calls[0]?.options.duration).toBe(300);
    });

    it('takes no motion from a missing or negative duration', async () => {
        enterAlert(alert(''));
        enterAlert(alert('-1s'));
        await flush();
        expect(calls).toEqual([]);
    });

    describe('entering', () => {
        it('opens the room, then fades in over the rest', async () => {
            const element = alert();
            enterAlert(element);
            await flush();
            const [room, fade] = calls;
            expect(room?.keyframes[0]).toMatchObject({
                blockSize: '0px',
                marginBlockStart: '0px'
            });
            expect(room?.options).toMatchObject({
                duration: 300,
                easing: 'cubic-bezier(0.2, 0, 0, 1)'
            });
            expect(fade?.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
            // The fade uses the enter curve and the space uses the move curve.
            expect(fade?.options.easing).toBe('ease-out');
            expect(fade?.options.delay).toBeGreaterThan(0);
            expect((fade?.options.delay ?? 0) + Number(fade?.options.duration)).toBe(300);
            expect(element.classList).toContain('duc-alert--moving');
        });

        it('measures every alert entering together before moving any', async () => {
            const elements = [alert(), alert(), alert()];
            for (const element of elements) enterAlert(element);
            expect(calls).toEqual([]);
            await flush();
            expect(calls.length).toBe(6);
            expect(log.indexOf('animate')).toBeGreaterThan(log.lastIndexOf('read'));
        });

        it('takes its place among others in a grid, which glide aside as it fades in', async () => {
            const grid = container('display: grid; row-gap: 12px');
            const element = alert('300ms', '250ms', grid);
            const neighbour = grid.appendChild(document.createElement('p'));
            // The neighbour moves from its own cell to the next one.
            box(neighbour, () => ({ left: element.style.display === 'none' ? 0 : 200, top: 0 }));
            enterAlert(element);
            await flush();
            expect(on(element).map(call => call.keyframes)).toEqual([
                [{ opacity: 0 }, { opacity: 1 }]
            ]);
            expect(on(neighbour)[0]?.keyframes).toEqual([
                { translate: '-200px 0px' },
                { translate: '0px 0px' }
            ]);
            expect(element.style.display).toBe('');
            // Fixed height, so a clipped grid item isn't squeezed while the container glides.
            expect(element.classList).not.toContain('duc-alert--moving');
        });

        it('grows its container by its margin, clipping the space not yet reached', async () => {
            const grid = container('display: grid; margin-block-end: 8px');
            const element = alert('300ms', '250ms', grid);
            tallerWith(element, grid);
            enterAlert(element);
            await flush();
            // A grid held shorter than its content would squeeze its rows.
            expect(on(grid)[0]?.keyframes).toEqual([
                {
                    marginBlockEnd: 'calc(8px - 60px)',
                    clipPath: 'inset(-100vmax -100vmax 60px -100vmax)'
                },
                { marginBlockEnd: '8px', clipPath: 'inset(-100vmax -100vmax 0px -100vmax)' }
            ]);
        });

        it('lets its content overflow again once it has entered', async () => {
            const element = alert();
            enterAlert(element);
            await flush();
            await finishAll();
            expect(element.classList).not.toContain('duc-alert--moving');
        });

        it('appears without motion before the page has painted its content', async () => {
            for (const paint of ['none', 'blank'] as const) {
                painted(paint);
                enterAlert(alert());
                await flush();
                expect(calls).toEqual([]);
            }
        });

        it('skips motion when its duration is 0, as disabled motion sets it', async () => {
            enterAlert(alert('0ms'));
            await flush();
            expect(calls).toEqual([]);
        });

        it('does not start for an alert already gone', async () => {
            const element = alert();
            enterAlert(element);
            leaveAlert(element, vi.fn());
            await flush();
            // Only the two leave animations.
            expect(calls.length).toBe(2);
            expect(calls[0]?.keyframes.slice(-1)[0]).toEqual({ opacity: 0 });
        });
    });

    describe('leaving', () => {
        it('fades out first, then closes the room, settling, and then completes', async () => {
            const element = alert();
            const done = vi.fn();
            leaveAlert(element, done);
            const [fade, room] = calls;
            expect(fade?.keyframes.slice(-1)[0]).toEqual({ opacity: 0 });
            expect(fade?.options).toMatchObject({ easing: 'linear' });
            expect(fade?.options.delay ?? 0).toBe(0);
            expect(room?.keyframes.slice(-1)[0]).toMatchObject({
                blockSize: '0px',
                marginBlockEnd: '0px'
            });
            // Space settles on the move curve rather than stopping short.
            expect(room?.options.easing).toBe('cubic-bezier(0.2, 0, 0, 1)');
            expect(room?.options.delay).toBeGreaterThan(0);
            expect(Number(room?.options.delay) + Number(room?.options.duration)).toBe(250);
            expect(done).not.toHaveBeenCalled();
            await finishAll();
            expect(done).toHaveBeenCalledOnce();
        });

        it('fades in its place in a flex column, then leaves it as the others glide up', async () => {
            const column = container('display: flex; flex-direction: column; row-gap: 12px');
            const element = alert('300ms', '250ms', column);
            const below = column.appendChild(document.createElement('p'));
            box(below, () => ({ left: 0, top: element.style.display === 'none' ? 0 : 60 }));
            leaveAlert(element, vi.fn());
            // Without a height animation the gap would stay until the element is removed.
            expect(on(element).length).toBe(1);
            await finishAll();
            expect(on(below)[0]?.keyframes).toEqual([
                { translate: '0px 60px' },
                { translate: '0px 0px' }
            ]);
        });

        it('fades in its cell in a grid, then leaves it as the others glide in', async () => {
            const grid = container('display: grid; row-gap: 12px');
            const element = alert('300ms', '250ms', grid);
            const neighbour = grid.appendChild(document.createElement('p'));
            box(neighbour, () => ({ left: element.style.display === 'none' ? 0 : 200, top: 0 }));
            const done = vi.fn();
            leaveAlert(element, done);
            expect(on(element).map(call => call.keyframes.slice(-1)[0])).toEqual([{ opacity: 0 }]);
            expect(on(neighbour)).toEqual([]);
            await finishAll();
            expect(element.style.display).toBe('none');
            expect(on(neighbour)[0]?.keyframes).toEqual([
                { translate: '200px 0px' },
                { translate: '0px 0px' }
            ]);
            expect(on(neighbour)[0]?.options.easing).toBe('cubic-bezier(0.2, 0, 0, 1)');
            expect(done).toHaveBeenCalledOnce();
        });

        it('glides the height of its container, with the content packed at the start', async () => {
            const grid = container('display: grid; align-content: center');
            const element = alert('300ms', '250ms', grid);
            tallerWith(element, grid);
            leaveAlert(element, vi.fn());
            on(element)[0]?.finish();
            await flush();
            const [height] = on(grid);
            expect(height?.keyframes).toEqual([{ blockSize: '160px' }, { blockSize: '100px' }]);
            // A grid taller than its rows would spread them apart while closing.
            expect(grid.style.alignContent).toBe('start');
            height?.finish();
            await flush();
            expect(grid.style.alignContent).toBe('center');
        });

        it('takes over from an entry in flight', async () => {
            const element = alert();
            enterAlert(element);
            await flush();
            const entry = calls.map(call => call.animation);
            const done = vi.fn();
            leaveAlert(element, done);
            for (const animation of entry) expect(animation.cancel).toHaveBeenCalled();
            await finishAll();
            expect(done).toHaveBeenCalledOnce();
        });

        it('keeps the end of an animation inside it from ending the leave early', async () => {
            const element = alert();
            const child = element.appendChild(document.createElement('span'));
            const heard = vi.fn();
            element.addEventListener('animationend', heard);
            leaveAlert(element, () => undefined);
            child.dispatchEvent(new Event('animationend', { bubbles: true }));
            expect(heard).not.toHaveBeenCalled();
            await finishAll();
            child.dispatchEvent(new Event('animationend', { bubbles: true }));
            expect(heard).toHaveBeenCalledOnce();
        });

        it('completes at once with a duration of 0, as disabled motion sets it', () => {
            const done = vi.fn();
            leaveAlert(alert('300ms', '0s'), done);
            expect(calls).toEqual([]);
            expect(done).toHaveBeenCalledOnce();
        });

        it('completes at once while the page is hidden', () => {
            hidden(true);
            const done = vi.fn();
            leaveAlert(alert(), done);
            expect(calls).toEqual([]);
            expect(done).toHaveBeenCalledOnce();
        });

        it('completes at once where elements cannot animate', () => {
            const element = alert();
            Object.defineProperty(element, 'animate', { value: undefined });
            const done = vi.fn();
            leaveAlert(element, done);
            expect(done).toHaveBeenCalledOnce();
        });
    });
});
