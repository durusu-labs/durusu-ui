import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    parseCssTime,
    resolveEasing,
    resolveTime,
    sampleTransition,
    TRANSITION_END_FALLBACK,
    TransitionEndWatcher
} from './transition';

afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
});

/** An element with an inline transition. */
function transitioned(property: string, duration: string, delay = '0s'): HTMLElement {
    const element = document.body.appendChild(document.createElement('div'));
    element.style.transitionProperty = property;
    element.style.transitionDuration = duration;
    element.style.transitionDelay = delay;
    return element;
}

describe('parseCssTime', () => {
    it('reads seconds and milliseconds, and nothing else', () => {
        expect(parseCssTime('0.2s')).toBe(200);
        expect(parseCssTime(' 150ms ')).toBe(150);
        expect(parseCssTime('soon')).toBe(0);
    });

    it('gives the fallback for a value that is not a time', () => {
        expect(parseCssTime('', 300)).toBe(300);
        expect(parseCssTime('var(--missing)', 300)).toBe(300);
        expect(parseCssTime('0ms', 300)).toBe(0);
    });
});

describe('resolveTime', () => {
    it('reads a time through the element, and puts its own inline value back', () => {
        const element = document.body.appendChild(document.createElement('div'));
        element.style.setProperty('transition-delay', '1s');
        expect(resolveTime(element, '.25s')).toBe(250);
        expect(element.style.getPropertyValue('transition-delay')).toBe('1s');
        element.remove();
    });

    it('gives the fallback for what it cannot work out', () => {
        const element = document.body.appendChild(document.createElement('div'));
        expect(resolveTime(element, 'not-a-time', 400)).toBe(400);
        expect(element.style.getPropertyValue('transition-delay')).toBe('');
        element.remove();
    });
});

describe('resolveEasing', () => {
    it('reads an easing through the element', () => {
        const element = document.body.appendChild(document.createElement('div'));
        expect(resolveEasing(element, 'cubic-bezier(0.2, 0, 0, 1)')).toBe(
            'cubic-bezier(0.2, 0, 0, 1)'
        );
        expect(element.style.getPropertyValue('transition-timing-function')).toBe('');
        element.remove();
    });
});

describe('sampleTransition', () => {
    it('finds the transition that ends last, its delay included', () => {
        const element = transitioned('opacity, transform', '200ms, 100ms', '0s, 150ms');
        expect(sampleTransition(element)).toEqual({ property: 'transform', duration: 250 });
    });

    it('repeats a shorter list of durations, as CSS does', () => {
        const element = transitioned('opacity, transform', '300ms');
        expect(sampleTransition(element)).toEqual({ property: 'opacity', duration: 300 });
    });

    it('names no property for a transition on all', () => {
        expect(sampleTransition(transitioned('all', '200ms'))).toEqual({
            property: null,
            duration: 200
        });
    });

    it('has nothing to wait for without an element', () => {
        expect(sampleTransition(null)).toEqual({ property: null, duration: 0 });
    });
});

/** Fires a bubbling `transitionend`. jsdom has no `TransitionEvent`, so a plain event stands in. */
function endTransition(target: Element, propertyName: string): void {
    const event = new Event('transitionend', { bubbles: true });
    Object.defineProperty(event, 'propertyName', { value: propertyName });
    target.dispatchEvent(event);
}

describe('TransitionEndWatcher', () => {
    it('calls back at once when nothing animates', () => {
        const done = vi.fn();

        expect(new TransitionEndWatcher().watch(transitioned('opacity', '0s'), done)).toBe(false);
        expect(new TransitionEndWatcher().watch(null, done)).toBe(false);
        expect(done).toHaveBeenCalledTimes(2);
    });

    it("calls back once, on the element's own transition of the property that ends last", () => {
        const element = transitioned('opacity, transform', '100ms, 200ms');
        const watcher = new TransitionEndWatcher();
        const done = vi.fn();

        expect(watcher.watch(element, done)).toBe(true);
        expect(watcher.pending).toBe(true);
        endTransition(element, 'opacity');
        endTransition(element.appendChild(document.createElement('span')), 'transform');
        expect(done).not.toHaveBeenCalled();

        endTransition(element, 'transform');
        endTransition(element, 'transform');
        expect(done).toHaveBeenCalledTimes(1);
        expect(watcher.pending).toBe(false);
    });

    it('waits for the property it is given', () => {
        const element = transitioned('opacity, transform', '100ms, 200ms');
        const done = vi.fn();
        new TransitionEndWatcher().watch(element, done, { property: 'opacity' });

        endTransition(element, 'opacity');

        expect(done).toHaveBeenCalledTimes(1);
    });

    it('falls back after the sampled time and some grace, or the least time given', () => {
        vi.useFakeTimers();
        const element = transitioned('opacity', '200ms', '50ms');
        const done = vi.fn();
        const watcher = new TransitionEndWatcher();

        watcher.watch(element, done);
        vi.advanceTimersByTime(349);
        expect(done).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(done).toHaveBeenCalledTimes(1);

        watcher.watch(element, done, { minimum: 500 });
        vi.advanceTimersByTime(499);
        expect(done).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(1);
        expect(done).toHaveBeenCalledTimes(2);
    });

    it('times the fallback again from a transition that starts during the wait', () => {
        vi.useFakeTimers();
        const element = transitioned('opacity', '200ms');
        const done = vi.fn();
        new TransitionEndWatcher().watch(element, done, { followRun: true });

        // The state changes, and its longer transition starts.
        element.style.transitionDuration = '600ms';
        const run = new Event('transitionrun', { bubbles: true });
        Object.defineProperty(run, 'propertyName', { value: 'opacity' });
        element.dispatchEvent(run);

        vi.advanceTimersByTime(699);
        expect(done).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(done).toHaveBeenCalledTimes(1);
    });

    it('waits the fallback time when the transition cannot be sampled', () => {
        vi.useFakeTimers();
        const element = document.body.appendChild(document.createElement('div'));
        const done = vi.fn();

        new TransitionEndWatcher().watch(element, done, {
            sample: { property: null, duration: null }
        });
        vi.advanceTimersByTime(TRANSITION_END_FALLBACK - 1);
        expect(done).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(done).toHaveBeenCalledTimes(1);
    });

    it('drops a cancelled wait, and the one a new wait replaces', () => {
        vi.useFakeTimers();
        const element = transitioned('opacity', '200ms');
        const first = vi.fn();
        const second = vi.fn();
        const watcher = new TransitionEndWatcher();

        watcher.watch(element, first);
        watcher.watch(element, second);
        watcher.cancel();
        endTransition(element, 'opacity');
        vi.advanceTimersByTime(1000);

        expect(first).not.toHaveBeenCalled();
        expect(second).not.toHaveBeenCalled();
        expect(watcher.pending).toBe(false);
    });
});
