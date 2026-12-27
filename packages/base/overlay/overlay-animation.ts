import { signal, Signal } from '@angular/core';
import {
    sampleTransition,
    TRANSITION_END_FALLBACK,
    TransitionEndWatcher,
    TransitionEndOptions,
    TransitionPhase,
    TransitionSample
} from '@durusu/base/motion';
import { devWarning } from '@durusu/base/utils';

declare const ngDevMode: boolean | undefined;

/** Returns the warning for a `reset()` while a cycle is running. */
function resetDuringCycleWarning(): string {
    return (
        '[durusu-overlay-animation-controller] `reset()` was called while the overlay was ' +
        'opening, open or closing, which drops the callbacks of that cycle. Call `forceClose()` ' +
        'first.'
    );
}

/** Object that can be used to configure an `OverlayAnimationController`. */
export interface OverlayAnimationConfig {
    /** Finds the animated element. It is called at each phase change. */
    host: () => HTMLElement | null;

    /** Whether the controller runs in a browser. */
    isBrowser?: boolean | undefined;

    /** Whether animations are disabled, which makes phases resolve at once. Read at each phase. */
    animationsDisabled: () => boolean;

    /** Property whose `transitionend` ends a phase. */
    transitionProperty?: string | undefined;

    /**
     * Time in milliseconds after which the entry counts as finished when no `transitionend` arrives
     * and the transition cannot be sampled.
     */
    enterFallbackDuration?: number | undefined;

    /** As `enterFallbackDuration`, for the exit. Defaults to `400`. */
    exitFallbackDuration?: number | undefined;

    /** Called once a cycle when the phase becomes `opening`, which is where focus is captured. */
    onEnter?: (() => void) | undefined;

    /**
     * Called once a cycle when the phase becomes `open`, after the entry finished or was skipped.
     */
    onOpened?: (() => void) | undefined;

    /** Called once a cycle when the phase reaches `closed`, which is where teardown happens. */
    onClosed?: (() => void) | undefined;
}

/**
 * Drives an overlay through its phases, `closed`, `opening`, `open` and `closing`, as a
 * `TransitionPhase` describes them.
 */
export class OverlayAnimationController {
    private readonly _isBrowser: boolean;

    private readonly _state = signal<TransitionPhase>('closed');

    private readonly _enterWatcher = new TransitionEndWatcher();
    private readonly _exitWatcher = new TransitionEndWatcher();
    /** Whether a cycle has started and not yet finished, `onClosed` still to come. */
    private _armed = false;
    /** Whether `onOpened` has run in this cycle. */
    private _openedNotified = false;
    /** Whether `onEnter` has run in this cycle. */
    private _enterNotified = false;
    private _destroyed = false;

    /** The current phase, to bind the element's classes and ARIA state to. */
    readonly state: Signal<TransitionPhase> = this._state.asReadonly();

    constructor(private readonly _config: OverlayAnimationConfig) {
        this._isBrowser = _config.isBrowser ?? typeof document !== 'undefined';
    }

    /** Starts the entry. */
    enter(): void {
        if (this._destroyed || this._state() !== 'closed') return;
        if (!this._armed) this._arm();
        this._enterWatcher.cancel();

        if (!this._isBrowser || this._config.animationsDisabled()) {
            this._setOpening();
            // `onEnter` may have closed the cycle already, and a closed cycle is not opened.
            if (this._state() === 'opening') this._setOpen();
            return;
        }

        // A flip in the same task as the first paint is folded into that paint,
        // and no transition runs.
        const host = this._config.host();
        if (host) void host.offsetWidth;

        // Sampled before the flip, from the resting state.
        const sample = sampleTransition(host);
        this._setOpening();
        // `onEnter` may have closed the cycle already, and then no entry is awaited.
        if (this._state() !== 'opening') return;
        this._enterWatcher.watch(
            host,
            () => this._setOpen(),
            this._watchOptions(sample, this._config.enterFallbackDuration)
        );
    }

    /** Starts the exit, or finishes the cycle at once when nothing animates. */
    startClose(): void {
        const phase = this._state();
        if (phase === 'closing' || !this._armed) return;
        this._enterWatcher.cancel();

        // A cycle that has not entered yet has nothing to animate out.
        if (phase === 'closed' || !this._isBrowser || this._config.animationsDisabled()) {
            this._finalizeClosed();
            return;
        }
        const host = this._config.host();
        const sample = sampleTransition(host);
        if (sample.duration === 0) {
            this._finalizeClosed();
            return;
        }

        this._state.set('closing');
        this._exitWatcher.watch(
            host,
            () => this._finalizeClosed(),
            this._watchOptions(sample, this._config.exitFallbackDuration)
        );
    }

    /**
     * Stops an exit that is running and goes back to `open`, without calling `onClosed`.
     * An entry the exit cut short is announced now, since nothing else will finish it.
     */
    cancelClose(): void {
        if (this._state() !== 'closing') return;
        this._exitWatcher.cancel();
        this._state.set('open');
        this._notifyOpened();
    }

    /** Starts a new cycle, in the `closed` style its content attaches in. */
    reset(): void {
        if (this._destroyed) return;
        if (typeof ngDevMode === 'undefined' || ngDevMode) {
            if (this._state() !== 'closed') devWarning(resetDuringCycleWarning());
        }
        this._enterWatcher.cancel();
        this._exitWatcher.cancel();
        this._arm();
    }

    /** Finishes the cycle at once, calling `onClosed` if it has not run. */
    forceClose(): void {
        this._finalizeClosed();
    }

    /** Finishes the cycle, as `forceClose()` does, and leaves the controller unusable. */
    destroy(): void {
        this.forceClose();
        this._destroyed = true;
    }

    /** Clears the notifications of the last cycle, and starts one in the `closed` phase. */
    private _arm(): void {
        this._armed = true;
        this._openedNotified = false;
        this._enterNotified = false;
        this._state.set('closed');
    }

    private _setOpening(): void {
        this._state.set('opening');
        if (!this._enterNotified) {
            this._enterNotified = true;
            this._config.onEnter?.();
        }
    }

    private _setOpen(): void {
        if (this._state() !== 'opening') return;
        this._state.set('open');
        this._notifyOpened();
    }

    /** Calls `onOpened`, once a cycle. */
    private _notifyOpened(): void {
        if (this._openedNotified) return;
        this._openedNotified = true;
        this._config.onOpened?.();
    }

    private _finalizeClosed(): void {
        this._enterWatcher.cancel();
        this._exitWatcher.cancel();
        if (!this._armed) return;
        this._armed = false;
        this._state.set('closed');
        this._config.onClosed?.();
    }

    /**
     * Gets what a phase's wait watches, with the configured time as both the least wait and the
     * fallback.
     */
    private _watchOptions(
        sample: TransitionSample,
        configured: number | undefined
    ): TransitionEndOptions {
        return {
            sample,
            property: this._config.transitionProperty ?? sample.property ?? 'opacity',
            minimum: configured,
            // The sample is from before the phase's classes land.
            followRun: true,
            fallback: configured ?? TRANSITION_END_FALLBACK
        };
    }
}
