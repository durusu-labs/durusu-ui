import { DestroyRef } from '@angular/core';
import { ManagedTimeout } from './managed-timeout';

/**
 * A clock the suite moves forward by hand.
 * It replaces `setTimeout` itself rather than using a test runner's fake timers,
 * so that the suite runs the same under any runner.
 */
class FakeClock {
    private _now = 0;
    private _nextId = 1;
    private _tasks: { id: number; at: number; fn: () => void }[] = [];
    private readonly _realSetTimeout = globalThis.setTimeout;
    private readonly _realClearTimeout = globalThis.clearTimeout;

    install(): void {
        globalThis.setTimeout = ((fn: () => void, delay?: number) =>
            this._schedule(fn, delay ?? 0)) as unknown as typeof globalThis.setTimeout;

        globalThis.clearTimeout = ((id?: unknown) =>
            this._clear(id)) as unknown as typeof globalThis.clearTimeout;
    }

    uninstall(): void {
        globalThis.setTimeout = this._realSetTimeout;
        globalThis.clearTimeout = this._realClearTimeout;
    }

    /** Advances time, running everything that comes due in scheduled order. */
    tick(ms: number): void {
        const target = this._now + ms;

        for (;;) {
            const due = this._tasks
                .filter(task => task.at <= target)
                .sort((a, b) => a.at - b.at || a.id - b.id)[0];

            if (!due) {
                break;
            }

            this._tasks = this._tasks.filter(task => task !== due);
            this._now = due.at;
            due.fn();
        }

        this._now = target;
    }

    /** Number of timers waiting to run, as the clock sees them. */
    get scheduledCount(): number {
        return this._tasks.length;
    }

    private _schedule(fn: () => void, delay: number): number {
        const id = this._nextId++;
        this._tasks.push({ id, at: this._now + delay, fn });
        return id;
    }

    private _clear(id?: unknown): void {
        this._tasks = this._tasks.filter(task => task.id !== id);
    }
}

/** A stand-in for `DestroyRef` that the suite destroys when it chooses. */
class FakeDestroyRef {
    private readonly _callbacks: (() => void)[] = [];

    onDestroy(callback: () => void): () => void {
        this._callbacks.push(callback);
        return () => {
            const index = this._callbacks.indexOf(callback);

            if (index > -1) {
                this._callbacks.splice(index, 1);
            }
        };
    }

    destroy(): void {
        for (const callback of [...this._callbacks]) {
            callback();
        }
    }

    get registeredCount(): number {
        return this._callbacks.length;
    }

    asDestroyRef(): DestroyRef {
        return this as unknown as DestroyRef;
    }
}

describe('ManagedTimeout', () => {
    let clock: FakeClock;

    beforeEach(() => {
        clock = new FakeClock();
        clock.install();
    });

    afterEach(() => {
        clock.uninstall();
    });

    describe('schedule', () => {
        it('runs the callback once the delay elapses', () => {
            const timeout = new ManagedTimeout();
            const calls: string[] = [];

            timeout.schedule(() => calls.push('run'), 100);
            expect(calls).toEqual([]);

            clock.tick(100);
            expect(calls).toEqual(['run']);
        });

        it('does not run the callback early', () => {
            const timeout = new ManagedTimeout();
            const calls: string[] = [];

            timeout.schedule(() => calls.push('run'), 100);
            clock.tick(99);

            expect(calls).toEqual([]);
        });

        it('defaults to a zero delay', () => {
            const timeout = new ManagedTimeout();
            const calls: string[] = [];

            timeout.schedule(() => calls.push('run'));
            clock.tick(0);

            expect(calls).toEqual(['run']);
        });

        it('runs the callback only once', () => {
            const timeout = new ManagedTimeout();
            const calls: string[] = [];

            timeout.schedule(() => calls.push('run'), 10);
            clock.tick(1000);

            expect(calls).toEqual(['run']);
        });
    });

    describe('rescheduling', () => {
        it('cancels the pending run', () => {
            const timeout = new ManagedTimeout();
            const calls: string[] = [];

            timeout.schedule(() => calls.push('first'), 100);
            timeout.schedule(() => calls.push('second'), 100);
            clock.tick(100);

            expect(calls).toEqual(['second']);
        });

        it('restarts the delay from the reschedule', () => {
            const timeout = new ManagedTimeout();
            const calls: string[] = [];

            timeout.schedule(() => calls.push('first'), 100);
            clock.tick(50);
            timeout.schedule(() => calls.push('second'), 100);

            clock.tick(50);
            expect(calls).toEqual([]);

            clock.tick(50);
            expect(calls).toEqual(['second']);
        });

        it('leaves no orphaned timer behind', () => {
            const timeout = new ManagedTimeout();

            timeout.schedule(() => undefined, 100);
            timeout.schedule(() => undefined, 100);

            expect(clock.scheduledCount).toBe(1);
        });

        // This pins the order in `schedule`, which clears `_id` before the callback runs.
        // Clearing it afterwards would throw away a callback scheduled from inside it.
        it('survives a reschedule made from inside the callback', () => {
            const timeout = new ManagedTimeout();
            const calls: string[] = [];
            let rescheduled = false;

            timeout.schedule(function run() {
                calls.push('run');

                if (!rescheduled) {
                    rescheduled = true;
                    timeout.schedule(run, 100);
                }
            }, 100);

            clock.tick(100);
            expect(calls).toEqual(['run']);
            expect(timeout.pending).toBe(true);

            clock.tick(100);
            expect(calls).toEqual(['run', 'run']);
            expect(timeout.pending).toBe(false);
        });
    });

    describe('cancel', () => {
        it('prevents a pending callback from running', () => {
            const timeout = new ManagedTimeout();
            const calls: string[] = [];

            timeout.schedule(() => calls.push('run'), 100);
            timeout.cancel();
            clock.tick(1000);

            expect(calls).toEqual([]);
        });

        it('clears the underlying timer', () => {
            const timeout = new ManagedTimeout();

            timeout.schedule(() => undefined, 100);
            timeout.cancel();

            expect(clock.scheduledCount).toBe(0);
        });

        it('is a no-op when nothing is pending', () => {
            const timeout = new ManagedTimeout();

            expect(() => timeout.cancel()).not.toThrow();
            expect(timeout.pending).toBe(false);
        });

        it('tolerates being called twice', () => {
            const timeout = new ManagedTimeout();

            timeout.schedule(() => undefined, 100);
            timeout.cancel();

            expect(() => timeout.cancel()).not.toThrow();
        });

        it('leaves the instance reusable', () => {
            const timeout = new ManagedTimeout();
            const calls: string[] = [];

            timeout.schedule(() => calls.push('first'), 100);
            timeout.cancel();
            timeout.schedule(() => calls.push('second'), 100);
            clock.tick(100);

            expect(calls).toEqual(['second']);
        });
    });

    describe('pending', () => {
        it('is false before anything is scheduled', () => {
            expect(new ManagedTimeout().pending).toBe(false);
        });

        it('is true while a run is outstanding', () => {
            const timeout = new ManagedTimeout();

            timeout.schedule(() => undefined, 100);

            expect(timeout.pending).toBe(true);
        });

        it('is false once the callback has run', () => {
            const timeout = new ManagedTimeout();

            timeout.schedule(() => undefined, 100);
            clock.tick(100);

            expect(timeout.pending).toBe(false);
        });

        it('is already false inside the callback', () => {
            const timeout = new ManagedTimeout();
            const seen: boolean[] = [];

            timeout.schedule(() => seen.push(timeout.pending), 100);
            clock.tick(100);

            expect(seen).toEqual([false]);
        });

        it('is false after cancel', () => {
            const timeout = new ManagedTimeout();

            timeout.schedule(() => undefined, 100);
            timeout.cancel();

            expect(timeout.pending).toBe(false);
        });
    });

    describe('destroyRef', () => {
        it('cancels a pending run on destroy', () => {
            const destroyRef = new FakeDestroyRef();
            const timeout = new ManagedTimeout(destroyRef.asDestroyRef());
            const calls: string[] = [];

            timeout.schedule(() => calls.push('run'), 100);
            destroyRef.destroy();
            clock.tick(1000);

            expect(calls).toEqual([]);
            expect(timeout.pending).toBe(false);
        });

        it('is harmless when nothing is pending', () => {
            const destroyRef = new FakeDestroyRef();
            new ManagedTimeout(destroyRef.asDestroyRef());

            expect(() => destroyRef.destroy()).not.toThrow();
        });

        it('registers exactly one destroy callback', () => {
            const destroyRef = new FakeDestroyRef();
            new ManagedTimeout(destroyRef.asDestroyRef());

            expect(destroyRef.registeredCount).toBe(1);
        });

        it('keeps instances independent', () => {
            const destroyRef = new FakeDestroyRef();
            const owned = new ManagedTimeout(destroyRef.asDestroyRef());
            const unowned = new ManagedTimeout();
            const calls: string[] = [];

            owned.schedule(() => calls.push('owned'), 100);
            unowned.schedule(() => calls.push('unowned'), 100);
            destroyRef.destroy();
            clock.tick(100);

            expect(calls).toEqual(['unowned']);
        });

        // These two describe what happens now rather than a requirement. Nothing stops a
        // callback scheduled after destruction, so it runs with nothing left to cancel it.
        // If scheduling is refused after destruction, these are the tests to change.
        it('still schedules after destruction', () => {
            const destroyRef = new FakeDestroyRef();
            const timeout = new ManagedTimeout(destroyRef.asDestroyRef());
            const calls: string[] = [];

            destroyRef.destroy();
            timeout.schedule(() => calls.push('run'), 100);
            clock.tick(100);

            expect(calls).toEqual(['run']);
        });

        it('reports that post-destruction run as pending', () => {
            const destroyRef = new FakeDestroyRef();
            const timeout = new ManagedTimeout(destroyRef.asDestroyRef());

            destroyRef.destroy();
            timeout.schedule(() => undefined, 100);

            expect(timeout.pending).toBe(true);
        });
    });

    describe('independence', () => {
        it('does not let one instance cancel another', () => {
            const first = new ManagedTimeout();
            const second = new ManagedTimeout();
            const calls: string[] = [];

            first.schedule(() => calls.push('first'), 100);
            second.schedule(() => calls.push('second'), 100);
            first.cancel();
            clock.tick(100);

            expect(calls).toEqual(['second']);
        });
    });
});
