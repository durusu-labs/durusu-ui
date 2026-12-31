import { resolveEasing, resolveTime } from '@durusu/base/motion';

/** Alert animations in progress, so a leave can take over from an entry. */
const running = new WeakMap<HTMLElement, Animation[]>();

/** Neighbours and containers animating to their new layout positions. */
const gliding = new WeakMap<HTMLElement, Animation>();

/** Containers held at a fixed height while animating, with their original `align-content`. */
const packed = new WeakMap<HTMLElement, string>();

/** Alerts entering in the current turn, which are measured and animated together. */
const queued = new Set<HTMLElement>();

/** Clips the content while the alert's height animates. */
const MOVING_CLASS = 'duc-alert--moving';

/** Fraction of an entry taken by the fade, at its end. */
const FADE_IN_SHARE = 0.6;

/** Fraction of a leave taken by the fade, at its start. */
const FADE_OUT_SHARE = 0.5;

/** Point in a leave at which the alert's space starts to close. */
const CLOSE_AT = 0.35;

/** Motion tokens, resolved like the stylesheet: the override, then the system token. */
export const ALERT_MOTION_TOKENS = {
    enterDuration: 'var(--duc-alert-enter-duration, var(--durusu-sys-duration-200))',
    exitDuration: 'var(--duc-alert-exit-duration, var(--durusu-sys-duration-150))',
    moveEasing: 'var(--duc-alert-move-easing, var(--durusu-sys-easing-move))',
    enterEasing: 'var(--duc-alert-enter-easing, var(--durusu-sys-easing-enter))',
    exitEasing: 'var(--duc-alert-exit-easing, var(--durusu-sys-easing-exit))'
} as const;

/** Animation timing read from the alert's tokens. */
interface Timing {
    readonly duration: number;
    /** Timing of the alert's fade. */
    readonly easing: string;
    /** Timing of the alert's space and its neighbours moving. */
    readonly settle: string;
}

/** Space the alert occupies: its height and margins. */
type Room = {
    readonly blockSize: string;
    readonly marginBlockStart: string;
    readonly marginBlockEnd: string;
};

function timing(element: HTMLElement, direction: 'enter' | 'exit'): Timing {
    const enter = direction === 'enter';
    return {
        duration: Math.max(
            0,
            resolveTime(
                element,
                enter ? ALERT_MOTION_TOKENS.enterDuration : ALERT_MOTION_TOKENS.exitDuration
            )
        ),
        easing: resolveEasing(
            element,
            enter ? ALERT_MOTION_TOKENS.enterEasing : ALERT_MOTION_TOKENS.exitEasing
        ),
        settle: resolveEasing(element, ALERT_MOTION_TOKENS.moveEasing)
    };
}

function room(style: CSSStyleDeclaration): Room {
    return {
        blockSize: style.blockSize,
        marginBlockStart: style.marginBlockStart,
        marginBlockEnd: style.marginBlockEnd
    };
}

/** Whether motion would be visible: the page has painted and the element can animate. */
function seen(element: HTMLElement): boolean {
    if (typeof element.animate !== 'function' || document.hidden) return false;
    // Alerts present before the first contentful paint are part of the page load, not news.
    const paints = performance.getEntriesByType?.('paint');
    return !paints || paints.some(paint => paint.name === 'first-contentful-paint');
}

/** How the alert gives up its place in the layout. */
const CLOSED: Room = { blockSize: '0px', marginBlockStart: '0px', marginBlockEnd: '0px' };

/**
 * Parent that lays the alert out in a grid or flex box, where neighbours glide instead of the
 * alert's height collapsing.
 */
function gridOrFlex(element: HTMLElement): HTMLElement | null {
    const parent = element.parentElement;
    return parent && /(^|-)(grid|flex)$/.test(getComputedStyle(parent).display) ? parent : null;
}

/** Parent's other children that take up space. */
function neighboursOf(element: HTMLElement, parent: HTMLElement): HTMLElement[] {
    return Array.from(parent.children).filter((child): child is HTMLElement => {
        if (child === element || !(child instanceof HTMLElement)) return false;
        const style = getComputedStyle(child);
        return (
            style.display !== 'none' && style.position !== 'absolute' && style.position !== 'fixed'
        );
    });
}

/** Applies a layout change and animates the neighbours and container from their old positions. */
function glide(
    element: HTMLElement,
    parent: HTMLElement,
    change: () => void,
    duration: number,
    easing: string
): void {
    const neighbours = neighboursOf(element, parent);
    const boxes = neighbours.map(neighbour => neighbour.getBoundingClientRect());
    const tall = getComputedStyle(parent).blockSize;
    for (const target of [...neighbours, parent]) {
        gliding.get(target)?.cancel();
        gliding.delete(target);
    }
    change();
    const moves = neighbours.map((neighbour, index) => {
        const was = boxes[index];
        const now = neighbour.getBoundingClientRect();
        return {
            neighbour,
            offsetX: was ? was.left - now.left : 0,
            offsetY: was ? was.top - now.top : 0
        };
    });
    const nowTall = getComputedStyle(parent).blockSize;
    const start = (target: HTMLElement, keyframes: Keyframe[]) => {
        const animation = target.animate(keyframes, { duration, easing });
        gliding.set(target, animation);
        animation.finished.then(
            () => gliding.get(target) === animation && gliding.delete(target),
            () => undefined
        );
        return animation;
    };
    for (const { neighbour, offsetX, offsetY } of moves) {
        if (Math.abs(offsetX) < 0.5 && Math.abs(offsetY) < 0.5) continue;
        // Use `translate` so the neighbour's own `transform` is kept.
        start(neighbour, [{ translate: `${offsetX}px ${offsetY}px` }, { translate: '0px 0px' }]);
    }
    const from = parseFloat(tall);
    const to = parseFloat(nowTall);
    if (!(from > 0 && to > 0) || from === to) return;
    if (to > from) {
        // A container shorter than its content would squeeze its children, so it takes the new
        // height at once while its margin and a clip animate.
        const grow = to - from;
        const margin = getComputedStyle(parent).marginBlockEnd;
        start(parent, [
            {
                marginBlockEnd: `calc(${margin} - ${grow}px)`,
                clipPath: `inset(-100vmax -100vmax ${grow}px -100vmax)`
            },
            { marginBlockEnd: margin, clipPath: 'inset(-100vmax -100vmax 0px -100vmax)' }
        ]);
    } else {
        // A container taller than its content would spread its rows, so pack them at the start.
        if (!packed.has(parent)) packed.set(parent, parent.style.alignContent);
        parent.style.alignContent = 'start';
        const animation = start(parent, [{ blockSize: tall }, { blockSize: nowTall }]);
        const unpack = () => {
            // A later animation that took over restores it when it ends.
            if (gliding.has(parent) && gliding.get(parent) !== animation) return;
            parent.style.alignContent = packed.get(parent) ?? '';
            packed.delete(parent);
        };
        animation.finished.then(unpack, unpack);
    }
}

/** Whether an `animationend` came from the alert itself rather than its content. */
function ownAnimationEnd(this: HTMLElement, event: Event): void {
    if (event.target !== this) event.stopPropagation();
}

/** Waits for the alert's own animation to end, clipping it while its height animates. */
function track(
    element: HTMLElement,
    animations: Animation[],
    done: () => void,
    clip: boolean
): void {
    running.set(element, animations);
    element.classList.toggle(MOVING_CLASS, clip);
    Promise.all(animations.map(animation => animation.finished)).then(
        () => {
            running.delete(element);
            element.classList.remove(MOVING_CLASS);
            for (const animation of animations) animation.cancel();
            done();
        },
        // Cancelled, so whatever took over finishes it.
        () => undefined
    );
}

function fadeIn(element: HTMLElement, duration: number, easing: string): Animation {
    const fade = duration * FADE_IN_SHARE;
    return element.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: fade,
        delay: duration - fade,
        easing,
        fill: 'backwards'
    });
}

/** Starts all queued entries, measuring them all before animating any to avoid layout thrashing. */
function startQueued(): void {
    const entering = [...queued].map(element => {
        const style = getComputedStyle(element);
        return {
            element,
            open: room(style),
            parent: gridOrFlex(element),
            ...timing(element, 'enter')
        };
    });
    queued.clear();
    for (const { element, open, parent, duration, easing, settle } of entering) {
        if (!duration || parent) continue;
        track(
            element,
            [
                element.animate([CLOSED, open], { duration, easing: settle }),
                fadeIn(element, duration, easing)
            ],
            () => undefined,
            true
        );
    }
    for (const { element, parent, duration, easing, settle } of entering) {
        if (!duration || !parent) continue;
        const display = element.style.display;
        element.style.display = 'none';
        glide(element, parent, () => (element.style.display = display), duration, settle);
        track(element, [fadeIn(element, duration, easing)], () => undefined, false);
    }
}

/** Opens the alert's space, then fades it in. */
export function enterAlert(element: HTMLElement): void {
    if (!seen(element)) return;
    if (!queued.size) queueMicrotask(startQueued);
    queued.add(element);
}

/** Fades the alert out, then closes its space or lets its grid or flex neighbours glide. */
export function leaveAlert(element: HTMLElement, done: () => void): void {
    queued.delete(element);
    if (!seen(element)) {
        done();
        return;
    }
    const style = getComputedStyle(element);
    const { duration, easing, settle } = timing(element, 'exit');
    const from = room(style);
    const opacity = style.opacity;
    for (const animation of running.get(element) ?? []) animation.cancel();
    running.delete(element);
    if (!duration) {
        done();
        return;
    }
    const parent = gridOrFlex(element);
    // Angular ends a leave on any `animationend` that reaches the element.
    element.addEventListener('animationend', ownAnimationEnd, true);
    const finish = () => {
        element.removeEventListener('animationend', ownAnimationEnd, true);
        done();
    };
    const fade = element.animate([{ opacity }, { opacity: 0 }], {
        duration: duration * FADE_OUT_SHARE,
        easing,
        fill: 'forwards'
    });

    if (!parent) {
        track(
            element,
            [
                fade,
                element.animate([from, CLOSED], {
                    duration: duration * (1 - CLOSE_AT),
                    delay: duration * CLOSE_AT,
                    easing: settle,
                    fill: 'both'
                })
            ],
            finish,
            true
        );
        return;
    }
    // Taken out of the layout first so neighbours are measured at their final positions.
    track(
        element,
        [fade],
        () => {
            glide(element, parent, () => (element.style.display = 'none'), duration, settle);
            finish();
        },
        false
    );
}
