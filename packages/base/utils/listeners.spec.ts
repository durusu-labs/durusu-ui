import { Listeners } from './listeners';

describe('Listeners', () => {
    let listeners: Listeners<number>;

    beforeEach(() => {
        listeners = new Listeners<number>();
    });

    describe('dispatch', () => {
        it('emits the value to a registered callback', () => {
            const seen: number[] = [];
            listeners.listen(value => seen.push(value));

            listeners.emit(7);

            expect(seen).toEqual([7]);
        });

        it('emits to every callback in registration order', () => {
            const calls: string[] = [];
            listeners.listen(() => calls.push('a'));
            listeners.listen(() => calls.push('b'));
            listeners.listen(() => calls.push('c'));

            listeners.emit(0);

            expect(calls).toEqual(['a', 'b', 'c']);
        });

        it('is a no-op when nothing is listening', () => {
            expect(() => listeners.emit(1)).not.toThrow();
        });

        it('dispatches on every emission, not just the first', () => {
            const seen: number[] = [];
            listeners.listen(value => seen.push(value));

            listeners.emit(1);
            listeners.emit(2);

            expect(seen).toEqual([1, 2]);
        });
    });

    describe('registration', () => {
        it('deduplicates by function identity', () => {
            const calls: number[] = [];
            const callback = (value: number) => calls.push(value);

            listeners.listen(callback);
            listeners.listen(callback);
            listeners.emit(1);

            expect(calls).toEqual([1]);
        });

        it('removes a deduplicated callback on the first stop', () => {
            const calls: number[] = [];
            const callback = (value: number) => calls.push(value);

            const stop = listeners.listen(callback);
            listeners.listen(callback);
            stop();
            listeners.emit(1);

            expect(calls).toEqual([]);
        });

        it('stop removes only its own callback', () => {
            const calls: string[] = [];
            const stopA = listeners.listen(() => calls.push('a'));
            listeners.listen(() => calls.push('b'));

            stopA();
            listeners.emit(0);

            expect(calls).toEqual(['b']);
        });

        it('tolerates a stop being called twice', () => {
            const stop = listeners.listen(() => undefined);

            stop();

            expect(() => stop()).not.toThrow();
            expect(listeners.hasListeners).toBe(false);
        });
    });

    describe('once', () => {
        it('fires for the first emission only', () => {
            const seen: number[] = [];
            listeners.once(value => seen.push(value));

            listeners.emit(1);
            listeners.emit(2);

            expect(seen).toEqual([1]);
        });

        it('leaves nothing registered after it fires', () => {
            listeners.once(() => undefined);

            listeners.emit(1);

            expect(listeners.hasListeners).toBe(false);
        });

        it('can be cancelled before the first emission', () => {
            const seen: number[] = [];
            const stop = listeners.once(value => seen.push(value));

            stop();
            listeners.emit(1);

            expect(seen).toEqual([]);
        });

        // Without the check in `emit` that each callback is still registered, the outer
        // emission would call the wrapper again after the inner one had removed it.
        it('fires exactly once when an earlier callback re-emits', () => {
            const seen: number[] = [];
            let reentered = false;

            listeners.listen(() => {
                if (!reentered) {
                    reentered = true;
                    listeners.emit(2);
                }
            });
            listeners.once(value => seen.push(value));

            listeners.emit(1);

            expect(seen).toEqual([2]);
        });
    });

    describe('mutation during dispatch', () => {
        it('defers a callback added mid-dispatch to the next emission', () => {
            const calls: string[] = [];
            let added = false;

            listeners.listen(() => {
                calls.push('a');

                if (!added) {
                    added = true;
                    listeners.listen(() => calls.push('late'));
                }
            });

            listeners.emit(1);
            expect(calls).toEqual(['a']);

            listeners.emit(2);
            expect(calls).toEqual(['a', 'a', 'late']);
        });

        it('skips a callback removed by an earlier callback', () => {
            const calls: string[] = [];

            listeners.listen(() => {
                calls.push('a');
                stopB();
            });
            const stopB = listeners.listen(() => calls.push('b'));

            listeners.emit(0);

            expect(calls).toEqual(['a']);
        });

        it('skips every remaining callback when an earlier one clears', () => {
            const calls: string[] = [];

            listeners.listen(() => {
                calls.push('a');
                listeners.clear();
            });
            listeners.listen(() => calls.push('b'));

            listeners.emit(0);

            expect(calls).toEqual(['a']);
        });

        it('completes the current dispatch when a callback removes itself', () => {
            const calls: string[] = [];

            const stopA = listeners.listen(() => {
                calls.push('a');
                stopA();
            });
            listeners.listen(() => calls.push('b'));

            listeners.emit(0);
            expect(calls).toEqual(['a', 'b']);

            listeners.emit(0);
            expect(calls).toEqual(['a', 'b', 'b']);
        });
    });

    // These describe what `emit` does now rather than a requirement: callbacks are not
    // isolated from each other. If isolation is added, these are the tests to change.
    describe('a throwing callback', () => {
        it('propagates out of emit', () => {
            listeners.listen(() => {
                throw new Error('boom');
            });

            expect(() => listeners.emit(0)).toThrow();
        });

        it('aborts the callbacks after it', () => {
            const calls: string[] = [];
            listeners.listen(() => calls.push('a'));
            listeners.listen(() => {
                throw new Error('boom');
            });
            listeners.listen(() => calls.push('c'));

            expect(() => listeners.emit(0)).toThrow();
            expect(calls).toEqual(['a']);
        });

        it('stays registered, so the next emission throws again', () => {
            listeners.listen(() => {
                throw new Error('boom');
            });

            expect(() => listeners.emit(0)).toThrow();
            expect(listeners.hasListeners).toBe(true);
            expect(() => listeners.emit(0)).toThrow();
        });
    });

    describe('hasListeners', () => {
        it('is false for an empty registry', () => {
            expect(listeners.hasListeners).toBe(false);
        });

        it('is true once a callback is registered', () => {
            listeners.listen(() => undefined);

            expect(listeners.hasListeners).toBe(true);
        });

        it('returns to false after the last callback is removed', () => {
            const stopA = listeners.listen(() => undefined);
            const stopB = listeners.listen(() => undefined);

            stopA();
            expect(listeners.hasListeners).toBe(true);

            stopB();
            expect(listeners.hasListeners).toBe(false);
        });
    });

    describe('clear', () => {
        it('removes every callback', () => {
            const calls: string[] = [];
            listeners.listen(() => calls.push('a'));
            listeners.listen(() => calls.push('b'));

            listeners.clear();
            listeners.emit(0);

            expect(calls).toEqual([]);
            expect(listeners.hasListeners).toBe(false);
        });

        it('leaves the registry usable', () => {
            listeners.listen(() => undefined);
            listeners.clear();

            const seen: number[] = [];
            listeners.listen(value => seen.push(value));
            listeners.emit(3);

            expect(seen).toEqual([3]);
        });

        it('tolerates a stop from before the clear', () => {
            const stop = listeners.listen(() => undefined);

            listeners.clear();

            expect(() => stop()).not.toThrow();
        });
    });

    describe('subscribe', () => {
        it('dispatches to the subscribed callback', () => {
            const seen: number[] = [];
            listeners.subscribe(value => seen.push(value));

            listeners.emit(5);

            expect(seen).toEqual([5]);
        });

        it('unsubscribe removes the callback', () => {
            const seen: number[] = [];
            const subscription = listeners.subscribe(value => seen.push(value));

            subscription.unsubscribe();
            listeners.emit(5);

            expect(seen).toEqual([]);
            expect(listeners.hasListeners).toBe(false);
        });

        it('shares identity dedupe with listen', () => {
            const calls: number[] = [];
            const callback = (value: number) => calls.push(value);

            listeners.listen(callback);
            listeners.subscribe(callback);
            listeners.emit(1);

            expect(calls).toEqual([1]);
        });
    });
});
