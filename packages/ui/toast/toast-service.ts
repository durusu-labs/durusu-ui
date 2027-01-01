import {
    ApplicationRef,
    ComponentRef,
    createComponent,
    DestroyRef,
    DOCUMENT,
    EnvironmentInjector,
    inject,
    Injector,
    Service,
    signal,
    untracked
} from '@angular/core';
import { IdGenerator, LiveAnnouncer } from '@durusu/base/a11y';
import { MODELESS_ATTRIBUTE, TopLayer } from '@durusu/base/overlay';
import { Platform } from '@durusu/base/platform';
import { injectToastConfig, injectToastLabels } from './toast-config';
import { ToastRef } from './toast-ref';
import { ToastRegion } from './toast-region';
import { _ToastContent, _ToastState, _ToastStore } from './toast-store';
import {
    ToastCloseReason,
    ToastOptions,
    ToastPosition,
    ToastPromiseMessages,
    ToastUpdate
} from './toast-types';

/** Longest time in milliseconds that a timer runs. A longer one would end at once. */
const MAX_DURATION = 2 ** 31 - 1;

/** Running timer of a toast. */
interface Timer {
    remaining: number;
    startedAt: number;
    handle: ReturnType<typeof setTimeout> | null;
}

/** Service that shows toasts in stacks at the edges of the viewport. */
@Service()
export class ToastService extends _ToastStore {
    private readonly _config = injectToastConfig();
    private readonly _labels = injectToastLabels();
    private readonly _document = inject(DOCUMENT);
    private readonly _isBrowser = inject(Platform).isBrowser;
    private readonly _ids = inject(IdGenerator);
    private readonly _injector = inject(Injector);
    private readonly _announcer = inject(LiveAnnouncer);
    private readonly _toasts = signal<readonly _ToastState[]>([]);
    private readonly _positions = signal<readonly ToastPosition[]>([]);
    private readonly _timers = new Map<string, Timer>();
    private readonly _held = new Set<ToastPosition>();
    /** Toasts whose work has ended, to bring in front of newer ones that would hide them. */
    private readonly _outcomes = new WeakSet<_ToastState>();
    /** Texts not announced yet, and whether one of them interrupts. */
    private _unheard: string[] = [];
    private _urgent = false;
    private _hidden = this._isBrowser && this._document.hidden;
    private _region: ComponentRef<ToastRegion> | null = null;
    /** Removes the region from the top layer. */
    private _releaseRegion: (() => void) | null = null;

    /**
     * Implemented as part of `_ToastStore`.
     * @docs-private
     */
    readonly toasts = this._toasts.asReadonly();

    /**
     * Implemented as part of `_ToastStore`.
     * @docs-private
     */
    readonly positions = this._positions.asReadonly();

    /** Whether toasts show in full rather than as a deck. Defaults to the config's. */
    readonly expanded = signal(this._config.expanded);

    /**
     * Implemented as part of `_ToastStore`.
     * @docs-private
     */
    readonly regionLabel = this._labels.region;

    /**
     * Implemented as part of `_ToastStore`.
     * @docs-private
     */
    readonly hotkey = this._config.hotkey;

    constructor() {
        super();
        if (!this._isBrowser) return;
        // Pauses the timers while the tab is hidden.
        const onVisibility = () => this._setHidden(this._document.hidden);
        this._document.addEventListener('visibilitychange', onVisibility);
        inject(DestroyRef).onDestroy(() => {
            this._document.removeEventListener('visibilitychange', onVisibility);
            for (const timer of this._timers.values()) _stop(timer);
            this._releaseRegion?.();
            const host = this._region?.location.nativeElement as HTMLElement | undefined;
            this._region?.destroy();
            host?.remove();
        });
    }

    /** Shows a toast. Unset options take the config's. */
    show(message: string, options: ToastOptions = {}): ToastRef {
        return untracked(() => this._open(message, options, false));
    }

    /** Shows a toast in `info`. */
    info(message: string, options: ToastOptions = {}): ToastRef {
        return this.show(message, { ...options, color: 'info' });
    }

    /** Shows a toast in `success`. */
    success(message: string, options: ToastOptions = {}): ToastRef {
        return this.show(message, { ...options, color: 'success' });
    }

    /** Shows a toast in `warning`. */
    warning(message: string, options: ToastOptions = {}): ToastRef {
        return this.show(message, { ...options, color: 'warning' });
    }

    /** Shows a toast in `danger`. */
    danger(message: string, options: ToastOptions = {}): ToastRef {
        return this.show(message, { ...options, color: 'danger' });
    }

    /** Shows a loading toast until the work settles, then its outcome. Returns the work. */
    promise<T>(
        work: Promise<T>,
        messages: ToastPromiseMessages<T>,
        options: ToastOptions = {}
    ): Promise<T> {
        const ref = untracked(() => this._open(messages.loading, options, true));
        work.then(
            value => ref.update({ message: _message(messages.success, value), color: 'success' }),
            (error: unknown) =>
                ref.update({ message: _message(messages.error, error), color: 'danger' })
        ).catch((error: unknown) => {
            // The function that writes the message failed, so there is no outcome to show.
            ref.dismiss();
            throw error;
        });
        return work;
    }

    /** Closes every toast, or those at one position. */
    clear(position?: ToastPosition): void {
        for (const toast of untracked(this._toasts)) {
            if (!position || toast.position === position) toast.ref.dismiss();
        }
    }

    /**
     * Implemented as part of `_ToastStore`.
     * @docs-private
     */
    hold(position: ToastPosition, held: boolean): void {
        if (held === this._held.has(position)) return;
        if (held) this._held.add(position);
        else this._held.delete(position);
        for (const toast of this._toasts()) {
            if (toast.position === position) this._schedule(toast);
        }
        // Does what was deferred while the stack was read.
        if (!held) this._arrange(position);
    }

    /**
     * Implemented as part of `_ToastStore`.
     * @docs-private
     */
    close(id: string, reason: ToastCloseReason): void {
        const toast = this._find(id);
        if (!toast) return;
        // Moves focus out of the toast first.
        this._region?.instance._release(id);
        this._clearTimer(id);
        this._toasts.update(toasts => toasts.filter(candidate => candidate !== toast));
        if (!this._toasts().some(candidate => candidate.position === toast.position)) {
            this._region?.instance._vacate(toast.position);
        }
        toast.ref._closed(reason);
    }

    /**
     * Implemented as part of `_ToastStore`.
     * @docs-private
     */
    act(id: string): void {
        const toast = this._find(id);
        const action = toast?.content().action;
        if (!action) return;
        // Closes first, so that what the handler opens returns focus to where it was before the toast.
        if (action.dismissOnClick !== false) this.close(id, 'action');
        action.handler?.();
    }

    private _find(id: string): _ToastState | undefined {
        return this._toasts().find(toast => toast.id === id);
    }

    private _open(message: string, options: ToastOptions, busy: boolean): ToastRef {
        const id = this._ids.nextId('duc-toast');
        const ref = new ToastRef(
            id,
            // An effect that shows, updates or closes a toast must not depend on the toasts.
            reason => untracked(() => this.close(id, reason)),
            update => untracked(() => this._update(id, update))
        );
        // Nothing to announce on the server.
        if (!this._isBrowser) return ref;

        const config = this._config;
        const color = options.color ?? config.color;
        const content: _ToastContent = {
            message,
            title: options.title ?? '',
            color,
            icon: options.icon ?? config.icon,
            dismissible: options.dismissible ?? config.dismissible,
            dismissLabel: options.dismissLabel ?? this._labels.dismiss,
            action: options.action,
            duration: options.duration,
            live: options.live ?? 'auto',
            busy
        };
        const position = options.position ?? config.position;
        this._ensureRegion();
        if (!this._positions().includes(position)) {
            this._positions.update(positions => [...positions, position]);
        }
        const toast: _ToastState = { id, ref, position, content: signal(content) };
        this._toasts.update(toasts => [...toasts, toast]);
        this._announce(content);
        this._restart(toast);
        this._arrange(position);
        return ref;
    }

    private _update(id: string, update: ToastUpdate): void {
        const toast = this._find(id);
        if (!toast) return;
        const current = toast.content();
        const action = 'action' in update ? update.action : current.action;
        const color = update.color ?? current.color;
        const next: _ToastContent = {
            message: update.message ?? current.message,
            title: update.title ?? current.title,
            color,
            icon: update.icon ?? current.icon,
            dismissible: update.dismissible ?? current.dismissible,
            dismissLabel: update.dismissLabel ?? current.dismissLabel,
            action,
            duration: update.duration ?? current.duration,
            live: update.live ?? current.live,
            // The update settles the work.
            busy: false
        };
        this._region?.instance._retain(id, next);
        toast.content.set(next);
        this._announce(next);
        this._restart(toast);
        if (!current.busy) return;
        this._outcomes.add(toast);
        this._arrange(toast.position);
    }

    private _announce(content: _ToastContent): void {
        const live =
            content.live === 'auto'
                ? content.color === 'danger'
                    ? 'assertive'
                    : 'polite'
                : content.live;
        if (live === 'off') return;
        // The announcer speaks one text at a time, and a newer one takes its place.
        // So the toasts it has not reached yet are said together.
        this._unheard.push(content.title.trim(), content.message);
        this._urgent ||= live === 'assertive';
        void this._announcer
            .announce(_sentences(this._unheard), this._urgent ? 'assertive' : 'polite')
            .then(() => {
                this._unheard = [];
                this._urgent = false;
            });
    }

    /** Restarts a toast's timer. */
    private _restart(toast: _ToastState): void {
        this._clearTimer(toast.id);
        const { busy, action, duration: given } = toast.content();
        // Longer by default with an action to reach.
        const duration =
            given ?? (action ? this._config.durationWithAction : this._config.duration);
        // Not a time, as `NaN` and `Infinity` are, it stays as with `0`.
        if (busy || !(duration > 0 && duration <= MAX_DURATION)) return;
        this._timers.set(toast.id, { remaining: duration, startedAt: 0, handle: null });
        this._schedule(toast);
    }

    private _clearTimer(id: string): void {
        const timer = this._timers.get(id);
        if (timer) _stop(timer);
        this._timers.delete(id);
    }

    /** Runs a toast's timer while it is unread and the page is visible, else pauses it. */
    private _schedule(toast: _ToastState): void {
        const timer = this._timers.get(toast.id);
        if (!timer) return;
        const paused = this._hidden || this._held.has(toast.position);
        if (paused) {
            if (timer.handle !== null) {
                timer.remaining -= Date.now() - timer.startedAt;
                _stop(timer);
            }
        } else if (timer.handle === null) {
            timer.startedAt = Date.now();
            timer.handle = setTimeout(() => this.close(toast.id, 'timeout'), timer.remaining);
        }
    }

    private _setHidden(hidden: boolean): void {
        this._hidden = hidden;
        for (const toast of this._toasts()) this._schedule(toast);
    }

    /**
     * Brings outcomes to the front, then removes the oldest toasts past the maximum,
     * unless the stack is being read. One with no timer stays: it waits to be dismissed, or for its work.
     */
    private _arrange(position: ToastPosition): void {
        if (this._held.has(position)) return;
        const isOutcome = (toast: _ToastState) =>
            toast.position === position && this._outcomes.has(toast);
        const outcomes = this._toasts().filter(isOutcome);
        if (outcomes.length) {
            this._toasts.update(toasts => [
                ...toasts.filter(toast => !isOutcome(toast)),
                ...outcomes
            ]);
            for (const toast of outcomes) this._outcomes.delete(toast);
        }
        const max = this._config.maxVisible;
        if (max <= 0) return;
        const here = this._toasts().filter(toast => toast.position === position);
        const passing = here.slice(0, -1).filter(toast => this._timers.has(toast.id));
        for (const toast of passing.slice(0, Math.max(0, here.length - max))) {
            this.close(toast.id, 'overflow');
        }
    }

    /** Creates the region, modeless and kept in the top layer. */
    private _ensureRegion(): void {
        if (this._region) return;
        const host = this._document.createElement('section');
        host.setAttribute(MODELESS_ATTRIBUTE, '');
        this._document.body.appendChild(host);
        this._region = createComponent(ToastRegion, {
            hostElement: host,
            environmentInjector: this._injector.get(EnvironmentInjector),
            elementInjector: Injector.create({
                providers: [{ provide: _ToastStore, useValue: this }]
            })
        });
        this._injector.get(ApplicationRef).attachView(this._region.hostView);
        this._releaseRegion = this._injector.get(TopLayer).keepOnTop(host);
    }
}

/** Stops a timer, keeping its remaining time. */
function _stop(timer: Timer): void {
    if (timer.handle !== null) clearTimeout(timer.handle);
    timer.handle = null;
}

/** Joins texts into one, each ended as a sentence before the next. */
function _sentences(texts: readonly string[]): string {
    return texts
        .filter(text => text)
        .map((text, index, all) =>
            index === all.length - 1 || /[\p{Sentence_Terminal}:…]$/u.test(text) ? text : `${text}.`
        )
        .join(' ');
}

/** Resolves a message, or a function of the work's value or failure. */
function _message<T>(message: string | ((value: T) => string), value: T): string {
    return typeof message === 'function' ? message(value) : message;
}
