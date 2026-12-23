import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
    MockResizeObserver,
    installResizeObserverMock,
    observersWatching,
    resize,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { ResizeCallback, SharedResizeObserver } from './shared-resize-observer';

function element(): HTMLElement {
    return document.createElement('div');
}

describe('SharedResizeObserver', () => {
    let service: SharedResizeObserver;

    beforeEach(() => {
        installResizeObserverMock();
        service = TestBed.inject(SharedResizeObserver);
    });

    afterEach(uninstallResizeObserverMock);

    describe('sharing', () => {
        it('uses one observer for every element and callback', () => {
            service.observe(element(), () => undefined);
            service.observe(element(), () => undefined);
            service.observe(element(), () => undefined);

            expect(MockResizeObserver.instances).toHaveLength(1);
        });

        it('uses one observer per box option', () => {
            const target = element();

            service.observe(target, () => undefined);
            service.observe(target, () => undefined, 'border-box');

            expect(MockResizeObserver.instances).toHaveLength(2);
            expect(MockResizeObserver.instances[1]?.observed.get(target)).toEqual({
                box: 'border-box'
            });
        });

        it('observes an element once however many callbacks it has', () => {
            const target = element();
            const observe = vi.spyOn(MockResizeObserver.prototype, 'observe');

            service.observe(target, () => undefined);
            service.observe(target, () => undefined);

            expect(observe).toHaveBeenCalledTimes(1);
            observe.mockRestore();
        });
    });

    describe('delivery', () => {
        it('hands each callback the entry for its own element', () => {
            const a = element();
            const b = element();
            const seen: Element[] = [];
            service.observe(a, entry => seen.push(entry.target));
            service.observe(b, entry => seen.push(entry.target));

            resize(b);

            expect(seen).toEqual([b]);
        });

        it('calls every callback on the element', () => {
            const target = element();
            const seen: string[] = [];
            service.observe(target, () => seen.push('one'));
            service.observe(target, () => seen.push('two'));

            resize(target);

            expect(seen).toEqual(['one', 'two']);
        });

        it('defers a callback added mid-dispatch to the next batch', () => {
            const target = element();
            const seen: string[] = [];
            service.observe(target, () => {
                seen.push('first');
                service.observe(target, () => seen.push('late'));
            });

            resize(target);
            expect(seen).toEqual(['first']);

            resize(target);
            expect(seen).toContain('late');
        });

        it('skips a callback removed mid-dispatch by an earlier one', () => {
            const target = element();
            const seen: string[] = [];
            let stopSecond: () => void = () => undefined;
            service.observe(target, () => {
                seen.push('first');
                stopSecond();
            });
            stopSecond = service.observe(target, () => seen.push('second'));

            resize(target);

            expect(seen).toEqual(['first']);
        });

        // The observer is shared by the whole application, so one faulty callback must not stop
        // the rest.
        it('keeps delivering after a callback throws, and reports the error', () => {
            const reported: unknown[] = [];
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({
                providers: [
                    {
                        provide: ErrorHandler,
                        useValue: { handleError: (e: unknown) => reported.push(e) }
                    }
                ]
            });
            installResizeObserverMock();
            service = TestBed.inject(SharedResizeObserver);
            const a = element();
            const b = element();
            const seen: string[] = [];
            const failure = new Error('bad consumer');
            service.observe(a, () => {
                throw failure;
            });
            service.observe(a, () => seen.push('a'));
            service.observe(b, () => seen.push('b'));

            expect(() => resize(a, b)).not.toThrow();

            expect(seen).toEqual(['a', 'b']);
            expect(reported).toEqual([failure]);
        });

        it('ignores an entry for an element no longer observed', () => {
            const target = element();
            const seen: string[] = [];
            // Another element keeps the observer connected, so the entry reaches the service
            // rather than stopping at a disconnected observer.
            service.observe(element(), () => undefined);
            const stop = service.observe(target, () => seen.push('late'));
            const observer = MockResizeObserver.instances[0];
            // This is an entry the browser had already queued before the element was unobserved.
            stop();
            observer?.observed.set(target, undefined);

            resize(target);

            expect(seen).toEqual([]);
        });
    });

    describe('stopping', () => {
        it('stops only its own callback', () => {
            const target = element();
            const seen: string[] = [];
            const stopOne = service.observe(target, () => seen.push('one'));
            service.observe(target, () => seen.push('two'));

            stopOne();
            resize(target);

            expect(seen).toEqual(['two']);
            expect(observersWatching(target)).toBe(1);
        });

        it('unobserves an element once its last callback stops', () => {
            const kept = element();
            const dropped = element();
            service.observe(kept, () => undefined);
            const stop = service.observe(dropped, () => undefined);

            stop();

            expect(observersWatching(dropped)).toBe(0);
            expect(observersWatching(kept)).toBe(1);
        });

        it('disconnects the observer once nothing is left, and starts fresh after', () => {
            const target = element();
            const stop = service.observe(target, () => undefined);

            stop();
            expect(MockResizeObserver.instances[0]?.disconnected).toBe(true);

            service.observe(target, () => undefined);
            expect(MockResizeObserver.instances).toHaveLength(2);
            expect(observersWatching(target)).toBe(1);
        });

        it('tolerates being called twice', () => {
            const target = element();
            const stop = service.observe(target, () => undefined);
            service.observe(target, () => undefined);

            stop();

            expect(() => stop()).not.toThrow();
            expect(observersWatching(target)).toBe(1);
        });

        // Callbacks are kept by function identity, as `Listeners` keeps them, so the same function
        // registered twice for one element is one registration.
        it('treats the same callback on one element as one registration', () => {
            const target = element();
            const seen: string[] = [];
            const callback: ResizeCallback = () => seen.push('once');
            const stop = service.observe(target, callback);
            service.observe(target, callback);

            resize(target);
            expect(seen).toEqual(['once']);

            stop();
            expect(observersWatching(target)).toBe(0);
        });
    });

    describe('teardown', () => {
        it('disconnects every observer on destroy', () => {
            service.observe(element(), () => undefined);
            service.observe(element(), () => undefined, 'border-box');

            service.destroy();

            expect(MockResizeObserver.instances.every(observer => observer.disconnected)).toBe(
                true
            );
        });

        it('disconnects when its injector is destroyed', () => {
            service.observe(element(), () => undefined);

            TestBed.resetTestingModule();

            expect(MockResizeObserver.instances[0]?.disconnected).toBe(true);
        });

        it('accepts a stop that arrives after destroy', () => {
            const stop = service.observe(element(), () => undefined);
            service.destroy();

            expect(() => stop()).not.toThrow();
        });

        // An element observed before destroy must be observed afresh, not taken as already watched
        // by a disconnected observer.
        it('re-observes an element it watched before destroy', () => {
            const target = element();
            const seen: string[] = [];
            service.observe(target, () => seen.push('before'));
            service.destroy();

            service.observe(target, () => seen.push('after'));
            resize(target);

            expect(seen).toEqual(['after']);
        });

        it('can observe again after destroy', () => {
            service.destroy();
            const target = element();
            const seen: string[] = [];

            service.observe(target, () => seen.push('again'));
            resize(target);

            expect(seen).toEqual(['again']);
        });
    });

    describe('without ResizeObserver', () => {
        beforeEach(uninstallResizeObserverMock);

        it('returns a stop that does nothing', () => {
            const stop = service.observe(element(), () => undefined);

            expect(() => stop()).not.toThrow();
        });
    });
});
