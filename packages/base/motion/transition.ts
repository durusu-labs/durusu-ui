import { DestroyRef } from '@angular/core';
import { ManagedTimeout, resolveStyle } from '@durusu/base/utils';

/** Possible phases of an element that opens and closes with a transition. */
export type TransitionPhase = 'closed' | 'opening' | 'open' | 'closing';

/** A transition read from an element's computed style. */
export interface TransitionSample {
    /**
     * Property whose transition ends last, or `null` when it cannot be told, 
     * as for a transition on `all`.
     */
    readonly property: string | null;

    /** Time in milliseconds until the last transition ends, its delay included. */
    readonly duration: number | null;
}

/**
 * Time in milliseconds a fallback timer waits past a sampled transition, 
 * in case its `transitionend` never comes, as in a hidden tab.
 */
export const TRANSITION_END_GRACE = 100;

/**
 * Converts a CSS time such as 0.2s or 150ms to milliseconds, 
 * or gives the fallback for anything else.
 */
export function parseCssTime(value: string | null | undefined, fallback = 0): number {
    const trimmed = (value ?? '').trim();
    const parsed = parseFloat(trimmed);
    if (!Number.isFinite(parsed)) return fallback;
    // CSS units are case insensitive, and a custom property keeps the case it was written in.
    return trimmed.toLowerCase().endsWith('ms') ? parsed : parsed * 1000;
}

/**
 * Works a CSS time out against an element, in milliseconds, or gives the fallback: 
 * a token such as `var(--duc-alert-enter-duration, var(--durusu-sys-duration-200))`, 
 * which a script reads where the stylesheet would, without a private property to copy it into.
 */
export function resolveTime(
    element: HTMLElement | SVGElement,
    value: string,
    fallback = 0
): number {
    // `transition-delay` takes any time and starts nothing by itself.
    return parseCssTime(resolveStyle(element, 'transition-delay', value), fallback);
}

/**
 * Works a CSS easing out against an element, such as a token's `var()`, or gives the fallback.
 * The result is a keyword or a function that the Web Animations API takes.
 */
export function resolveEasing(
    element: HTMLElement | SVGElement,
    value: string,
    fallback = 'ease'
): string {
    const resolved = resolveStyle(element, 'transition-timing-function', value);
    return resolved && !resolved.includes('var(') ? resolved : fallback;
}

/** Reads the transition that ends last on an element. */
export function sampleTransition(element: Element | null | undefined): TransitionSample {
    if (!element) return { property: null, duration: 0 };
    const view = element.ownerDocument.defaultView;
    if (!view || typeof view.getComputedStyle !== 'function') {
        return { property: null, duration: null };
    }

    const style = view.getComputedStyle(element);
    const properties = (style.transitionProperty || '').split(',').map(name => name.trim());
    const durations = (style.transitionDuration || '0s').split(',').map(time => parseCssTime(time));
    const delays = (style.transitionDelay || '0s').split(',').map(time => parseCssTime(time));

    let duration = 0;
    let property: string | null = null;
    for (let index = 0; index < properties.length; index++) {
        // CSS repeats a shorter list of durations or delays, hence the modulo.
        const end =
            (durations[index % durations.length] ?? 0) + (delays[index % delays.length] ?? 0);
        if (end > duration) {
            duration = end;
            property = properties[index] || null;
        }
    }
    if (property === 'all' || property === 'none') property = null;
    return { property, duration: Math.max(0, duration) };
}

/**
 * Time in milliseconds a `TransitionEndWatcher` waits when the transition cannot be sampled, 
 * as when rendering on the server.
 */
export const TRANSITION_END_FALLBACK = 400;

/** Object that can be used to configure `TransitionEndWatcher.watch()`. */
export interface TransitionEndOptions {
    /** Property whose `transitionend` ends the wait. */
    property?: string | undefined;

    /** The element's transition, sampled earlier, such as before a class change. */
    sample?: TransitionSample | undefined;

    /** Time in milliseconds after which the wait ends when the transition cannot be sampled. */
    fallback?: number | undefined;

    /** Least time in milliseconds the wait lasts before its fallback fires. */
    minimum?: number | undefined;

    /**
     * Whether the fallback is timed again from the transition that starts during the wait. 
     * For a sample taken before a state change, whose own transition may be 
     * shorter than the one that runs.
     */
    followRun?: boolean | undefined;
}

/** Calls back once when an element's transition ends. */
export class TransitionEndWatcher {
    private readonly _fallback = new ManagedTimeout();
    /** Called when the running wait ends, or `null` when none is running. */
    private _done: (() => void) | null = null;
    /** Removes the `transitionend` listener of the running wait. */
    private _stopListening: (() => void) | null = null;

    /** Creates a watcher with no wait running. */
    constructor(destroyRef?: DestroyRef) {
        destroyRef?.onDestroy(() => this.cancel());
    }

    /** Whether a wait is running. */
    get pending(): boolean {
        return this._done !== null;
    }

    /** Waits for an element's transition to end, and calls `done` once. */
    watch(
        element: Element | null | undefined,
        done: () => void,
        options: TransitionEndOptions = {}
    ): boolean {
        this.cancel();
        const sample = options.sample ?? sampleTransition(element);
        if (!element || sample.duration === 0) {
            done();
            return false;
        }

        const property = options.property ?? sample.property;
        const onTransitionEnd = (event: Event) => {
            if (event.target !== element) return;
            if (property && (event as TransitionEvent).propertyName !== property) return;
            this._finish();
        };
        // The transition that runs has the new state's duration, which the fallback must outlast.
        const onTransitionRun = (event: Event) => {
            if (event.target !== element) return;
            if (property && (event as TransitionEvent).propertyName !== property) return;
            const running = sampleTransition(element);
            if (!running.duration) return;
            this._fallback.schedule(() => this._finish(), resolveWait(running, options));
        };
        this._done = done;
        element.addEventListener('transitionend', onTransitionEnd);
        if (options.followRun) element.addEventListener('transitionrun', onTransitionRun);
        this._stopListening = () => {
            element.removeEventListener('transitionend', onTransitionEnd);
            if (options.followRun) element.removeEventListener('transitionrun', onTransitionRun);
        };
        this._fallback.schedule(() => this._finish(), resolveWait(sample, options));
        return true;
    }

    /** Stops the running wait without calling back. Does nothing when none is running. */
    cancel(): void {
        this._fallback.cancel();
        this._stopListening?.();
        this._stopListening = null;
        this._done = null;
    }

    /** Ends the running wait and calls back. */
    private _finish(): void {
        const done = this._done;
        // We cancel before calling back, so that the callback can start another wait.
        this.cancel();
        done?.();
    }
}

/** Gets the time after which a wait's fallback fires, which is the sampled time plus some grace. */
function resolveWait(sample: TransitionSample, options: TransitionEndOptions): number {
    if (sample.duration === null) return options.fallback ?? TRANSITION_END_FALLBACK;
    return Math.max(sample.duration + TRANSITION_END_GRACE, options.minimum ?? 0);
}
