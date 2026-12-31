import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    input,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { isEscapeDismissal } from '@durusu/base/a11y';
import { getDirection } from '@durusu/base/bidi';
import { SharedResizeObserver } from '@durusu/base/observers';
import { TransitionEndWatcher } from '@durusu/base/motion';
import {
    Alert,
    AlertActions,
    AlertIcon,
    AlertTitle,
    DURUSU_EMBEDDED_ALERT
} from '@durusu/ui/alert';
import { Button } from '@durusu/ui/button';
import { classMap } from '@durusu/ui/common';
import { CircularProgress } from '@durusu/ui/circular-progress';
import { _ToastLayout, _ToastState, _ToastStore } from './toast-store';

/** Distance, in pixels, that dismisses a swipe. */
const SWIPE_DISTANCE = 45;

/** Speed, in pixels per millisecond, that dismisses a shorter swipe. */
const SWIPE_VELOCITY = 0.11;

/** Distance, in pixels, before a press becomes a swipe. */
const SWIPE_SLOP = 6;

/** Listeners of a press, until it ends. */
const SWIPE_EVENTS = ['pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'];

/** A swipe in progress. */
interface Swipe {
    readonly pointer: number;
    readonly startX: number;
    readonly startedAt: number;
    /** Direction it may go: `1` right, `-1` left, `0` either. */
    readonly toward: -1 | 0 | 1;
    moving: boolean;
}

/**
 * A toast in its stack, wrapping an alert.
 * @docs-private
 */
@Component({
    selector: 'durusu-toast',
    imports: [Alert, AlertActions, AlertIcon, AlertTitle, CircularProgress, Button],
    template: `
        @let content = _content();
        <durusu-alert
            #alert
            appearance="outlined"
            [color]="content.color"
            [icon]="content.icon || content.busy"
            [dismissible]="content.dismissible"
            [dismissLabel]="content.dismissLabel"
            (dismissed)="_store.close(toast().id, 'dismiss')"
        >
            @if (content.busy) {
                <!-- Named to avoid a warning; the toast's announcement is what is heard. -->
                <durusu-circular-progress
                    alertIcon
                    size="small"
                    color="current"
                    [aria-label]="content.message"
                />
            }
            @if (content.title) {
                <strong alertTitle>{{ content.title }}</strong>
            }
            {{ content.message }}
            @if (content.action; as action) {
                <div alertActions position="end">
                    <button
                        durusuButton="filled"
                        type="button"
                        size="small"
                        (click)="_store.act(toast().id)"
                    >
                        {{ action.label }}
                    </button>
                </div>
            }
        </durusu-alert>
    `,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    // The toast moves and announces, not its alert.
    providers: [{ provide: DURUSU_EMBEDDED_ALERT, useValue: true }],
    host: {
        role: 'listitem',
        // Reached by the hotkey; Tab goes to its buttons.
        tabindex: '-1',
        '[id]': 'toast().id',
        '[class]': '_hostClasses()',
        '(keydown)': '_onKeydown($event)',
        '(pointerdown)': '_onPointerDown($event)',
        // Angular keeps the element until the leave transition finishes.
        'animate.leave': 'duc-toast--leaving'
    }
})
export class Toast {
    protected readonly _store = inject(_ToastStore);
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _alert = viewChild.required('alert', { read: ElementRef<HTMLElement> });
    private readonly _entrance = new TransitionEndWatcher(inject(DestroyRef));
    private _swipe: Swipe | null = null;

    /** Toast to show. */
    readonly toast = input.required<_ToastState>();

    protected readonly _content = computed(() => this.toast().content());

    // Placing and swipe classes are set directly on the element, outside change detection.
    protected readonly _hostClasses = computed(() => {
        const { busy, color } = this._content();
        return classMap({
            block: 'duc-toast',
            modifiers: [busy && 'busy', color !== 'neutral' && color]
        });
    });

    constructor() {
        const layout = inject(_ToastLayout);
        const resize = inject(SharedResizeObserver);
        let stopObserving: () => void = () => undefined;

        afterNextRender(() => {
            // The content's own height. The stack sets the toast's box.
            const alert: HTMLElement = this._alert().nativeElement;
            const container = alert.querySelector('.duc-alert__container');
            const content = container instanceof HTMLElement ? container : alert;
            stopObserving = resize.observe(
                content,
                entry => {
                    const size = entry.borderBoxSize[0];
                    layout.measure(this.toast().id, size ? size.blockSize : content.offsetHeight);
                },
                'border-box'
            );
            // Commits the resting state beyond the edge, so the toast arrives from there.
            void this._host.offsetHeight;
            this._host.classList.add('duc-toast--mounted', 'duc-toast--entering');
            this._entrance.watch(
                this._host,
                () => this._host.classList.remove('duc-toast--entering'),
                { property: 'transform' }
            );
        });

        inject(DestroyRef).onDestroy(() => {
            stopObserving();
            this._endSwipe();
            layout.forget(this.toast().id);
        });
    }

    protected _onKeydown(event: KeyboardEvent): void {
        if (!isEscapeDismissal(event) || !this._content().dismissible) return;
        // Stops a dialog beneath from closing too.
        event.preventDefault();
        this._store.close(this.toast().id, 'dismiss');
    }

    protected _onPointerDown(event: PointerEvent): void {
        // Swipes are touch only, and never start on a control.
        const target = event.target instanceof Element ? event.target : null;
        if (
            this._swipe ||
            event.pointerType === 'mouse' ||
            event.button !== 0 ||
            !this._content().dismissible ||
            target?.closest('button, a, input, select, textarea')
        ) {
            return;
        }
        this._swipe = {
            pointer: event.pointerId,
            startX: event.clientX,
            startedAt: event.timeStamp,
            toward: this._toward(),
            moving: false
        };
        // Followed outside change detection, only while pressed.
        for (const type of SWIPE_EVENTS) this._host.addEventListener(type, this._onSwipeEvent);
    }

    /** Direction that a swipe dismisses toward. */
    private _toward(): -1 | 0 | 1 {
        const position = this.toast().position;
        if (position.endsWith('-center')) return 0;
        const towardEnd = getDirection(this._host) === 'rtl' ? -1 : 1;
        return position.endsWith('-end') ? towardEnd : towardEnd === 1 ? -1 : 1;
    }

    private readonly _onSwipeEvent = (event: Event): void => {
        const swipe = this._swipe;
        if (!swipe || !(event instanceof PointerEvent) || event.pointerId !== swipe.pointer) {
            return;
        }
        if (event.type === 'pointermove') this._move(swipe, event);
        else if (event.type === 'pointerup') this._release(swipe, event);
        // Taking the capture makes the touched text lose its own, which bubbles here.
        else if (event.type === 'pointercancel' || event.target === this._host) this._endSwipe();
    };

    /** Distance the pointer travelled, or 0 in the wrong direction. */
    private _distance(swipe: Swipe, event: PointerEvent): number {
        const distance = event.clientX - swipe.startX;
        return swipe.toward === 0 ? distance : swipe.toward * Math.max(0, swipe.toward * distance);
    }

    private _move(swipe: Swipe, event: PointerEvent): void {
        const distance = this._distance(swipe, event);
        if (!swipe.moving) {
            if (Math.abs(distance) < SWIPE_SLOP) return;
            swipe.moving = true;
            this._host.classList.add('duc-toast--swiping');
            this._host.setPointerCapture?.(swipe.pointer);
        }
        this._host.style.setProperty('--_duc-toast-swipe', `${String(distance)}px`);
    }

    private _release(swipe: Swipe, event: PointerEvent): void {
        const distance = this._distance(swipe, event);
        const elapsed = Math.max(1, event.timeStamp - swipe.startedAt);
        const far = Math.abs(distance) >= SWIPE_DISTANCE;
        const fast = Math.abs(distance) / elapsed > SWIPE_VELOCITY;
        if (!swipe.moving || (!far && !fast)) {
            // Not far or fast enough, so it goes back.
            this._endSwipe();
            return;
        }
        this._endSwipe(false);
        // Commits the transition first, so it travels on from where it was released.
        void this._host.offsetWidth;
        this._host.classList.add(
            distance < 0 ? 'duc-toast--swiped-left' : 'duc-toast--swiped-right'
        );
        this._store.close(this.toast().id, 'dismiss');
    }

    /** Stops following the pointer and, unless sent off, puts the toast back. */
    private _endSwipe(reset = true): void {
        if (!this._swipe) return;
        this._swipe = null;
        for (const type of SWIPE_EVENTS) this._host.removeEventListener(type, this._onSwipeEvent);
        this._host.classList.remove('duc-toast--swiping');
        if (reset) this._host.style.setProperty('--_duc-toast-swipe', '0px');
    }
}
