import { NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    afterRenderEffect,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    linkedSignal,
    model,
    output,
    signal,
    untracked,
    viewChild,
    viewChildren,
    ViewEncapsulation
} from '@angular/core';
import { InteractivityChecker, observeTabbing } from '@durusu/base/a11y';
import { getDirection } from '@durusu/base/bidi';
import { MotionService } from '@durusu/base/motion';
import { SharedResizeObserver } from '@durusu/base/observers';
import { isHtmlElement } from '@durusu/base/platform';
import {
    clamp,
    devWarning,
    drawnScale,
    durationAttribute,
    nonNegativeNumberAttribute,
    optionalBooleanAttribute,
    optionalIntegerAttribute
} from '@durusu/base/utils';
import { Orientation, classMap, orientationAttribute } from '@durusu/ui/common';
import { injectMarqueeConfig } from './marquee-config';
import { missingContentWarning } from './marquee-errors';
import { MarqueeContent } from './marquee-slots';

/** Most runs of the items a marquee draws, however small they are in it. */
const MAX_RUNS = 100;

/** Space kept before an item that keyboard focus brings into view, in pixels. */
const REVEAL_MARGIN = 16;

/** Furthest point of a loop that an item is brought to: the end itself is the next loop's start. */
const LOOP_END = 0.9999;

/** Length of a loop, in pixels, and its time, in milliseconds. Both are 0 when there is none. */
interface MarqueeLoop {
    readonly distance: number;
    readonly duration: number;
}

/** Transforms `loopCount` to a whole number of loops, 0 for no end. */
function loopCountAttribute(value: number | string | null | undefined): number {
    return Math.max(0, optionalIntegerAttribute(value) ?? 0);
}

/** Transforms `delay` to milliseconds. */
function delayAttribute(value: number | string | null | undefined): number {
    return durationAttribute(value) ?? 0;
}

/** Component that moves a row of items past on a loop, repeating them so the row never empties. */
@Component({
    selector: 'durusu-marquee',
    exportAs: 'durusuMarquee',
    templateUrl: './marquee.html',
    styleUrl: './marquee.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [NgTemplateOutlet],
    host: {
        role: 'group',
        '[class]': '_hostClasses()',
        // Still, the row scrolls instead, which the keyboard must be able to do.
        '[attr.tabindex]': '_scrollable() ? 0 : null',
        '[style.--_marquee-distance]': '_running() ? _distance() + "px" : null',
        '[style.--_marquee-duration]': '_running() ? _duration() + "s" : null',
        '(focusin)': '_onFocusIn($event)',
        '(pointerenter)': '_onPointerEnter($event)',
        '(pointerleave)': '_hovered.set(false)'
    }
})
export class Marquee {
    private readonly _config = injectMarqueeConfig();
    private readonly _motion = inject(MotionService);
    private readonly _checker = inject(InteractivityChecker);
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Axis the items move along. Defaults to the config's. */
    readonly orientation = input<Orientation | undefined, Orientation | null | undefined>(
        undefined,
        { transform: orientationAttribute }
    );

    /** Speed of the items, in pixels per second. 0 holds them still. Defaults to the config's. */
    readonly speed = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: nonNegativeNumberAttribute
    });

    /** Whether the items move the other way: towards the end of the line, or downwards. */
    readonly reverse = input(false, { transform: booleanAttribute });

    /** Whether the items are stopped. Bind `[(paused)]` for a pause button. */
    readonly paused = model(false);

    /** Whether the items stop while the pointer is over the marquee. Defaults to the config's. */
    readonly pauseOnHover = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /**
     * Whether the items repeat until they fill the marquee.
     * Off, a run of items is at least as long as the marquee, so it leaves before it comes back.
     * Defaults to the config's.
     */
    readonly autoFill = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Whether the items fade out at the two ends. Defaults to the config's. */
    readonly showFade = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Number of loops after which the items stop. 0, the default, never stops. */
    readonly loopCount = input(0, { transform: loopCountAttribute });

    /** Time before the items start to move, in milliseconds or as a CSS time. */
    readonly delay = input(0, { transform: delayAttribute });

    /** Emits each time the items have gone round once. */
    readonly loopComplete = output<void>();

    /** Emits when the last of `loopCount` loops ends. */
    readonly complete = output<void>();

    protected readonly _content = contentChild(MarqueeContent);
    private readonly _track = viewChild.required<ElementRef<HTMLElement>>('track');
    private readonly _runs = viewChildren<ElementRef<HTMLElement>>('run');

    /** Length of the marquee along its axis, in pixels. */
    private readonly _viewportSize = signal(0);
    /** Length of one run of the items along the axis, in pixels. */
    private readonly _runSize = signal(0);
    /** Space between two runs, in pixels. */
    private readonly _gap = signal(0);

    private readonly _orientation = computed(() => this.orientation() ?? this._config.orientation);
    private readonly _autoFill = computed(() => this.autoFill() ?? this._config.autoFill);
    private readonly _speed = computed(() => this.speed() ?? this._config.speed);

    /** Last speed that moves the items. A speed of 0 stops them where they are, at no pace. */
    private readonly _pace = linkedSignal<number, number>({
        source: this._speed,
        computation: (speed, previous) => speed || (previous?.value ?? 1)
    });

    /** Whether a pointer that can hover is over the marquee. */
    protected readonly _hovered = signal(false);

    /** Whether the items are still for good: motion is reduced or off. */
    private readonly _static = computed(() => !this._motion.animate());

    /** Distance the items travel in one loop, in pixels. 0 until they are measured. */
    protected readonly _distance = computed(() =>
        this._runSize() > 0 ? this._runSize() + this._gap() : 0
    );

    /** Time one loop takes, in seconds. */
    protected readonly _duration = computed(() => this._distance() / this._pace());

    /** Whether the items go round, or are stopped on their way. */
    protected readonly _running = computed(() => !this._static() && this._distance() > 0);

    /** Indexes of the runs drawn: enough to cover the marquee and the run that is leaving it. */
    protected readonly _copies = computed(() => {
        let count = 1;
        if (this._running()) {
            count = this._autoFill()
                ? clamp(Math.ceil(this._viewportSize() / this._distance()) + 1, 2, MAX_RUNS)
                : 2;
        }
        return Array.from({ length: count }, (_, index) => index);
    });

    /** Least length of a run, which is the marquee's when the items do not repeat to fill it. */
    private readonly _minRunSize = computed(() =>
        this._static() || this._autoFill() ? null : `${String(this._viewportSize())}px`
    );
    protected readonly _minInlineSize = computed(() =>
        this._orientation() === 'horizontal' ? this._minRunSize() : null
    );
    protected readonly _minBlockSize = computed(() =>
        this._orientation() === 'vertical' ? this._minRunSize() : null
    );

    /** Whether the still row is longer than the marquee, so it scrolls. */
    protected readonly _scrollable = computed(
        () => this._static() && this._runSize() > this._viewportSize()
    );

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-marquee',
            modifiers: [
                this._orientation(),
                ['running', this._running()],
                ['static', this._static()],
                ['reverse', this.reverse()],
                ['paused', this.paused() || this._speed() === 0],
                ['hovered', this._hovered() && (this.pauseOnHover() ?? this._config.pauseOnHover)],
                ['fade', (this.showFade() ?? this._config.showFade) && !this._static()]
            ]
        })
    );

    constructor() {
        const resize = inject(SharedResizeObserver);
        inject(DestroyRef).onDestroy(resize.observe(this._host, () => this._measure()));

        // The first run is the one measured: the others are its copies.
        effect(onCleanup => {
            const first = this._runs()[0]?.nativeElement;
            if (first) onCleanup(resize.observe(first, () => this._measure(), 'border-box'));
        });

        // A new axis or a new number of runs is measured once drawn.
        afterRenderEffect({
            read: () => {
                this._orientation();
                this._runs();
                this._measure();
            }
        });

        // A loop that takes another time, or has another length, goes on from where the items are.
        let last: MarqueeLoop = { distance: 0, duration: 0 };
        afterRenderEffect({
            read: () => {
                const next = this._running()
                    ? { distance: this._distance(), duration: this._duration() * 1000 }
                    : { distance: 0, duration: 0 };
                untracked(() => this._keepPlace(last, next));
                last = next;
            }
        });

        // Tab reaches each item once, in the first run. The copies stay clickable.
        afterRenderEffect({
            read: onCleanup => {
                const copies = this._runs()
                    .slice(1)
                    .map(run => run.nativeElement);
                const untab = () => {
                    for (const copy of copies) {
                        for (const element of this._checker.tabbables(copy)) element.tabIndex = -1;
                    }
                };
                untab();
                const stops = copies.map(copy => observeTabbing(copy, untab));
                onCleanup(() => {
                    for (const stop of stops) stop();
                });
            }
        });

        if (isDevMode()) {
            afterNextRender(() => {
                if (!this._content()) devWarning(missingContentWarning(), this._host);
            });
        }
    }

    /** Stops the items where they are. */
    pause(): void {
        this.paused.set(true);
    }

    /** Lets the items move again. */
    resume(): void {
        this.paused.set(false);
    }

    /** Starts the items again from the first loop, without the delay. */
    restart(): void {
        // Sought and not played, so that the styles still pause it.
        // To the first loop's start, past the delay:
        // a seek back into the delay would end the animation once more.
        const animation = this._animation();
        if (animation) animation.currentTime = animation.effect?.getComputedTiming().delay ?? 0;
    }

    protected _onPointerEnter(event: PointerEvent): void {
        // Not a finger, which leaves no hover to end: a tap would stop the items for good.
        // Read from the pointer and not from a media query,
        // which a laptop with a touch screen can answer as a phone does.
        this._hovered.set(event.pointerType !== 'touch');
    }

    protected _onLoop(event: AnimationEvent): void {
        // Animations of the items bubble through the track.
        if (event.target === event.currentTarget) this.loopComplete.emit();
    }

    protected _onEnd(event: AnimationEvent): void {
        if (event.target !== event.currentTarget) return;
        this.loopComplete.emit();
        this.complete.emit();
    }

    /** Brings an item that the keyboard focuses into view, as it may be past either end. */
    protected _onFocusIn(event: FocusEvent): void {
        const target = event.target;
        const first = this._runs()[0]?.nativeElement;
        if (!this._running() || !first || !isHtmlElement(target) || !first.contains(target)) return;
        if (!target.matches(':focus-visible')) return;

        const vertical = this._orientation() === 'vertical';
        const viewport = this._host.getBoundingClientRect();
        const item = target.getBoundingClientRect();
        const inView = vertical
            ? item.top >= viewport.top && item.bottom <= viewport.bottom
            : item.left >= viewport.left && item.right <= viewport.right;
        if (inView) return;

        const animation = this._animation();
        const timing = animation?.effect?.getComputedTiming();
        const duration = Number(timing?.duration);
        if (!animation || !timing || !(duration > 0)) return;

        // Where the item is in its run, from the run's start.
        const run = first.getBoundingClientRect();
        let position = item.top - run.top;
        if (!vertical) {
            position =
                getDirection(this._host) === 'rtl' ? run.right - item.right : item.left - run.left;
        }
        position /= drawnScale(this._host, vertical);
        // The run is shifted by this much when the item is just inside the marquee's start.
        const shift = clamp(position - REVEAL_MARGIN, 0, this._distance()) / this._distance();
        const progress = Math.min(this.reverse() ? 1 - shift : shift, LOOP_END);
        animation.currentTime =
            (timing.delay ?? 0) + ((timing.currentIteration ?? 0) + progress) * duration;
    }

    /** Puts the items back where they were, after their loop changed its length or its time. */
    private _keepPlace(from: MarqueeLoop, to: MarqueeLoop): void {
        if (!from.distance || !to.distance) return;
        const animation = this._animation();
        const delay = animation?.effect?.getComputedTiming().delay ?? 0;
        const elapsed = Number(animation?.currentTime) - delay;
        // Still waiting to start, or nothing is playing.
        if (!animation || !(elapsed > 0)) return;
        const loops = Math.floor(elapsed / from.duration);
        const progress = elapsed / from.duration - loops;
        const reverse = this.reverse();
        const shift = (reverse ? 1 - progress : progress) * from.distance;
        // Past the end of a shorter loop, where the items look as they do from its start.
        const shifted = (shift > to.distance ? shift % to.distance : shift) / to.distance;
        const kept = Math.min(reverse ? 1 - shifted : shifted, LOOP_END);
        animation.currentTime = delay + (loops + kept) * to.duration;
    }

    /** Gets the animation that moves the items, where the browser has one running. */
    private _animation(): Animation | undefined {
        const track = this._track().nativeElement;
        return typeof track.getAnimations === 'function' ? track.getAnimations()[0] : undefined;
    }

    /** Reads the lengths that the loop is made from. */
    private _measure(): void {
        const vertical = this._orientation() === 'vertical';
        const first = this._runs()[0]?.nativeElement;
        this._viewportSize.set(vertical ? this._host.clientHeight : this._host.clientWidth);
        if (!first) return this._runSize.set(0);
        // The used size and not the drawn one, which a scaled ancestor changes,
        // nor the rounded `offsetWidth`, which would leave a seam.
        const run = getComputedStyle(first);
        this._runSize.set(Number.parseFloat(vertical ? run.height : run.width) || 0);
        const style = getComputedStyle(this._track().nativeElement);
        this._gap.set(Number.parseFloat(vertical ? style.rowGap : style.columnGap) || 0);
    }
}
