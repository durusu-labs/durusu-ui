import { isPlatformBrowser } from '@angular/common';
import {
    computed,
    DestroyRef,
    DOCUMENT,
    inject,
    isSignal,
    PLATFORM_ID,
    Service,
    Signal,
    signal
} from '@angular/core';
import { isFakeMousedownFromScreenReader } from '@durusu/base/a11y';
import { MotionService, MotionState } from '@durusu/base/motion';
import { cancelFrame, ManagedTimeout, requestFrame, StylesRegistry } from '@durusu/base/utils';
import { injectRippleConfig } from './ripple-config';
import { _RippleStylesLoader } from './ripple-styles-loader';

/** Attribute that makes an element a ripple host. Its value is a `RippleMode`, set only when on. */
export const RIPPLE_ATTRIBUTE = 'data-duc-ripple';

/** Class of the element a host's ripple is drawn in, a direct child of the host. */
export const RIPPLE_LAYER_CLASS = 'duc-ripple-layer';

/** Possible values of `RIPPLE_ATTRIBUTE`: where a host's ripple grows from. */
export type RippleMode = 'pointer' | 'center';

/** Options of every document listener the ripple adds. */
const CAPTURE_PASSIVE = { capture: true, passive: true } as const;

/** Document events the ripples listen for while on. */
const PRESS_EVENTS = [
    'pointerdown',
    'pointerup',
    'pointercancel',
    'contextmenu',
    'dragstart',
    'keydown',
    'keyup',
    'focusout'
] as const;

/** Events watched on a pending touch, to tell whether it scrolls. */
const TOUCH_CANCEL_EVENTS = ['pointermove', 'scroll'] as const;

/** Distance in pixels a finger may move before its touch counts as a scroll. */
const TOUCH_SLOP = 10;

/** Fade duration in milliseconds of a ripple that doesn't grow, under reduced motion. */
const REDUCED_DURATION = 100;

/** Class of each press's circle. */
const WAVE_CLASS = 'duc-ripple-wave';

/** Selector of hosts that never ripple: disabled, or inside something disabled or inert. */
const BLOCKED_SELECTOR = '[inert], [aria-disabled="true"]';

/** Selector of a control inside a host. A press on it is the control's, not the host's. */
const INNER_CONTROL_SELECTOR = 'a[href], button, input, select, textarea, [tabindex]';

/** Most ripples one host shows at once. A press past it ends the oldest. */
const MAX_WAVES = 8;

/** Presses already taken by a ripple service, so a second app on the page draws no second ripple. */
const claimedPresses = new WeakSet<Event>();

/** What holds a press down: a pointer, by its ID, or the keyboard. */
type PressHolder = number | 'key';

/** A press's ripple, from its start to the end of its fade. */
interface Press {
    readonly layer: HTMLElement;
    /** Circle of the press, removed once faded. */
    readonly wave: HTMLElement;
    /** Frame request that starts the press's clock, or 0 once it has run. */
    frame: number;
    /** Time of the first frame the circle is drawn in, or `null` before it. */
    start: number | null;
    /** Duration in milliseconds of the growth. */
    readonly enter: number;
    /** Duration in milliseconds of the fade. */
    readonly exit: number;
    /** Timer that fades the ripple once grown, then ends it. */
    readonly timer: ManagedTimeout;
    /** What holds the press down, or `null` once released. */
    holder: PressHolder | null;
}

/** A touch that hasn't rippled yet, since it may turn out to be a scroll. */
interface PendingTouch {
    readonly host: HTMLElement;
    readonly pointerId: number;
    readonly x: number;
    readonly y: number;
}

/** Service that switches the app's ripples on and off, and draws them from one set of listeners. */
@Service()
export class RippleService implements EventListenerObject {
    private readonly _document = inject(DOCUMENT);
    private readonly _isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly _config = injectRippleConfig();
    private readonly _motion = inject(MotionService);
    private readonly _styles = inject(StylesRegistry);

    private readonly _enabled = signal(false);

    /** Whether ripples are on. */
    readonly enabled: Signal<boolean> = this._enabled.asReadonly();

    /** Whether the document listeners are added. */
    private _listening = false;

    /** Every ripple on the page until it has faded. */
    private readonly _presses = new Set<Press>();

    /** Touch waiting to ripple, if any. */
    private _pending: PendingTouch | null = null;

    /** Timer that starts the pending touch's ripple. */
    private readonly _touchWait = new ManagedTimeout();

    constructor() {
        // Stops with the app, so a second app on the page starts afresh.
        inject(DestroyRef).onDestroy(() => this._stopListening());
        this.setEnabled(this._config.enabled);
    }

    /** Turns the app's ripples on or off at runtime. */
    setEnabled(enabled: boolean): void {
        this._enabled.set(enabled);
        if (!enabled) {
            this._stopListening();
            return;
        }

        // Styles load on the server too, so hosts lay out the same across hydration.
        this._styles.register(_RippleStylesLoader);
        if (this._isBrowser && !this._listening) {
            this._listening = true;
            for (const type of PRESS_EVENTS) {
                this._document.addEventListener(type, this, CAPTURE_PASSIVE);
            }
            this._document.defaultView?.addEventListener('blur', this);
        }
    }

    /**
     * Handles the document's events.
     * @docs-private
     */
    handleEvent(event: Event): void {
        switch (event.type) {
            case 'pointerdown':
                this._onPointerDown(event as PointerEvent);
                break;
            case 'pointermove':
                this._onPointerMove(event as PointerEvent);
                break;
            case 'scroll':
                this._cancelPending();
                break;
            case 'pointerup':
            case 'pointercancel':
                this._onPointerUp(event as PointerEvent);
                break;
            case 'keydown':
                this._onKeyDown(event as KeyboardEvent);
                break;
            case 'keyup':
                // Only Space holds a press. Releasing another key, such as Shift, keeps it held.
                if ((event as KeyboardEvent).key === ' ') this._releaseHolder('key');
                break;
            case 'focusout':
                this._releaseHolder('key');
                break;
            // The release of a press that opens a menu, starts a drag or ends in another window
            // never reaches the page.
            case 'contextmenu':
            case 'dragstart':
            case 'blur':
                this._cancelPending();
                for (const press of this._presses) this._release(press);
                break;
        }
    }

    private _onPointerDown(event: PointerEvent): void {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (isFakeMousedownFromScreenReader(event) || !this._claim(event)) return;
        const host = this._hostOf(event);
        if (!host || !this._canRipple(host)) return;

        if (event.pointerType !== 'touch' || this._config.touchDelay <= 0) {
            this._start(host, event.pointerId, event.clientX, event.clientY);
            return;
        }

        // A touch waits before it ripples, since one that moves first is a scroll.
        this._cancelPending();
        const pending: PendingTouch = {
            host,
            pointerId: event.pointerId,
            x: event.clientX,
            y: event.clientY
        };
        this._pending = pending;
        for (const type of TOUCH_CANCEL_EVENTS) {
            this._document.addEventListener(type, this, CAPTURE_PASSIVE);
        }
        this._touchWait.schedule(() => {
            this._cancelPending();
            this._start(pending.host, pending.pointerId, pending.x, pending.y);
        }, this._config.touchDelay);
    }

    private _onPointerMove(event: PointerEvent): void {
        const pending = this._pending;
        if (!pending || event.pointerId !== pending.pointerId) return;
        if (Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > TOUCH_SLOP) {
            this._cancelPending();
        }
    }

    private _onPointerUp(event: PointerEvent): void {
        const pending = this._pending;
        if (pending && pending.pointerId === event.pointerId) {
            this._cancelPending();
            // A tap shorter than the wait still ripples.
            // A cancelled touch, taken by the browser for a scroll or zoom, doesn't.
            if (event.type === 'pointercancel') return;
            this._start(pending.host, pending.pointerId, pending.x, pending.y);
        }
        this._releaseHolder(event.pointerId);
    }

    private _onKeyDown(event: KeyboardEvent): void {
        if (event.repeat || event.isComposing) return;
        if (event.key !== 'Enter' && event.key !== ' ') return;
        // A key presses the focused host itself, not one that contains the focused element.
        const target = event.composedPath()[0];
        if (!(target instanceof HTMLElement) || !target.hasAttribute(RIPPLE_ATTRIBUTE)) return;
        if (!this._claim(event)) return;
        this._start(target, 'key');
        // Enter acts on keydown, so its ripple fades once grown; Space acts on keyup, so it holds.
        if (event.key === 'Enter') this._releaseHolder('key');
    }

    /** Takes a press for this service. Returns whether no other service had taken it. */
    private _claim(event: Event): boolean {
        if (claimedPresses.has(event)) return false;
        claimedPresses.add(event);
        return true;
    }

    /**
     * Returns the nearest host a press landed in, across shadow roots,
     * or `null` when the press landed on a control inside that host.
     */
    private _hostOf(event: Event): HTMLElement | null {
        for (const node of event.composedPath()) {
            if (!(node instanceof HTMLElement)) continue;
            if (node.hasAttribute(RIPPLE_ATTRIBUTE)) return node;
            if (node.matches(INNER_CONTROL_SELECTOR)) return null;
        }
        return null;
    }

    /** Whether a host may ripple now: on the page, marked, not disabled and not inert. */
    private _canRipple(host: HTMLElement): boolean {
        return (
            host.isConnected &&
            host.hasAttribute(RIPPLE_ATTRIBUTE) &&
            !host.matches(':disabled') &&
            !host.closest(BLOCKED_SELECTOR)
        );
    }

    /** Returns the host's layer, adding it on the first press. */
    private _layerOf(host: HTMLElement): HTMLElement {
        for (const child of Array.from(host.children)) {
            if (child.classList.contains(RIPPLE_LAYER_CLASS)) return child as HTMLElement;
        }
        const layer = this._document.createElement('span');
        layer.className = RIPPLE_LAYER_CLASS;
        layer.setAttribute('aria-hidden', 'true');
        // Added last, where it changes the place of none of the host's own nodes.
        host.appendChild(layer);
        return layer;
    }

    /** Starts a host's ripple. Without a position, as for a key, it grows from the middle. */
    private _start(host: HTMLElement, holder: PressHolder, x?: number, y?: number): void {
        // The host may have been disabled or removed during a touch's wait, so check again.
        if (!this._listening || !this._canRipple(host)) return;

        // Reads layout before writing. As the first capture listener, the read is normally free;
        // only a first press, which adds the layer, lays the page out.
        const layer = this._layerOf(host);
        const rect = layer.getBoundingClientRect();
        // A host that isn't drawn, such as one that is hidden, has nowhere to ripple.
        if (!rect.width || !rect.height) return;
        const centered = x === undefined || host.getAttribute(RIPPLE_ATTRIBUTE) === 'center';
        const originX = centered ? rect.width / 2 : x - rect.left;
        const originY = centered ? rect.height / 2 : (y ?? 0) - rect.top;
        // To the farthest corner, so the circle covers the host.
        const radius = Math.hypot(
            Math.max(originX, rect.width - originX),
            Math.max(originY, rect.height - originY)
        );
        const { enter, exit, motion } = this._durations();

        // Only one ripple stays while held; earlier ones fade once grown.
        let waves = 0;
        let oldest: Press | undefined;
        for (const press of this._presses) {
            if (press.layer !== layer) continue;
            waves++;
            oldest ??= press;
            if (press.holder !== null) this._release(press);
        }
        if (oldest && waves >= MAX_WAVES) this._end(oldest);

        // A new element per press, so the animation needs no forced layout.
        // Placed as a share of the layer, so a scaled or zoomed host ripples where it was pressed.
        const wave = this._document.createElement('span');
        wave.className = WAVE_CLASS;
        const style = wave.style;
        style.left = `${((originX - radius) / rect.width) * 100}%`;
        style.top = `${((originY - radius) / rect.height) * 100}%`;
        style.width = `${((radius * 2) / rect.width) * 100}%`;
        style.setProperty('--_ripple-enter', `${enter}ms`);
        style.setProperty('--_ripple-exit', `${exit}ms`);
        if (motion === 'reduced') wave.dataset['motion'] = 'reduced';
        layer.appendChild(wave);

        const press: Press = {
            layer,
            wave,
            frame: 0,
            start: null,
            enter,
            exit,
            timer: new ManagedTimeout(),
            holder
        };
        this._presses.add(press);
        // The growth is timed from the frame that first draws it.
        // A page kept busy by the press's own handlers draws it late,
        // and would otherwise fade a circle that had yet to spread.
        press.frame = requestFrame(this._document.defaultView, () => {
            press.frame = 0;
            press.start = performance.now();
            if (press.holder === null) this._fadeOnceGrown(press, press.start);
        });
    }

    /** Releases every press held by a pointer, or by the keyboard. */
    private _releaseHolder(holder: PressHolder): void {
        for (const press of this._presses) {
            if (press.holder === holder) this._release(press);
        }
    }

    /** Releases a press. Its ripple fades once grown, so a quick tap is seen whole. */
    private _release(press: Press): void {
        if (press.holder === null) return;
        press.holder = null;
        if (press.start !== null) this._fadeOnceGrown(press, press.start);
    }

    /** Fades a released ripple when its growth, begun at `start`, ends. Then removes it. */
    private _fadeOnceGrown(press: Press, start: number): void {
        const untilGrown = Math.max(0, press.enter - (performance.now() - start));
        press.timer.schedule(() => {
            press.wave.dataset['phase'] = 'exit';
            press.timer.schedule(() => this._end(press), press.exit);
        }, untilGrown);
    }

    /** Removes a ripple, faded or not. */
    private _end(press: Press): void {
        cancelFrame(this._document.defaultView, press.frame);
        press.timer.cancel();
        press.wave.remove();
        this._presses.delete(press);
    }

    /** Returns grow and fade durations for the page's motion setting. */
    private _durations(): { enter: number; exit: number; motion: MotionState } {
        const motion = this._motion.state();
        if (motion === 'disabled') return { enter: 0, exit: 0, motion };
        if (motion === 'reduced') {
            return { enter: REDUCED_DURATION, exit: REDUCED_DURATION, motion };
        }
        return { enter: this._config.enterDuration, exit: this._config.exitDuration, motion };
    }

    /** Forgets the pending touch and stops watching it. */
    private _cancelPending(): void {
        if (!this._pending) return;
        this._pending = null;
        this._touchWait.cancel();
        for (const type of TOUCH_CANCEL_EVENTS) {
            this._document.removeEventListener(type, this, CAPTURE_PASSIVE);
        }
    }

    /** Removes the document listeners and ends every ripple at once. */
    private _stopListening(): void {
        if (!this._listening) return;
        this._listening = false;
        for (const type of PRESS_EVENTS) {
            this._document.removeEventListener(type, this, CAPTURE_PASSIVE);
        }
        this._document.defaultView?.removeEventListener('blur', this);
        this._cancelPending();
        for (const press of this._presses) this._end(press);
    }
}

/** Options of `injectRippleMode()`. */
export interface RippleModeOptions {
    /** Whether the ripple grows from the host's middle rather than the press. */
    centered?: boolean | Signal<boolean>;
    /** Whether this host has no ripple, even while ripples are on. */
    disabled?: Signal<boolean>;
}

/** Returns the value a host binds to `RIPPLE_ATTRIBUTE`: its mode while on, else `null`. */
export function injectRippleMode(options: RippleModeOptions = {}): Signal<RippleMode | null> {
    const ripples = inject(RippleService);
    const { centered = false, disabled } = options;
    return computed(() => {
        if (!ripples.enabled() || disabled?.()) return null;
        const center = isSignal(centered) ? centered() : centered;
        return center ? 'center' : 'pointer';
    });
}
