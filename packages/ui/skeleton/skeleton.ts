import {
    afterNextRender,
    AnimationCallbackEvent,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    isDevMode,
    Service,
    untracked,
    ViewEncapsulation
} from '@angular/core';
import { LiveAnnouncer } from '@durusu/base/a11y';
import { MotionService, resolveTime, TransitionEndWatcher } from '@durusu/base/motion';
import {
    cssLengthAttribute,
    devWarning,
    drawnScale,
    ManagedTimeout,
    oneOfAttribute,
    optionalIntegerAttribute,
    optionalStringAttribute
} from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { injectSkeletonConfig, injectSkeletonLabels } from './skeleton-config';
import {
    heightShapeWarning,
    linesCountWarning,
    linesShapeWarning,
    namedSkeletonWarning,
    negativeLengthWarning,
    strokeWidthShapeWarning
} from './skeleton-errors';
import { SkeletonAnimation, SkeletonShape } from './skeleton-types';

/** Delay before a skeleton shows, as the stylesheet reads it. */
const SHOW_DELAY = 'var(--duc-skeleton-show-delay, 300ms)';

/** Milliseconds of `SHOW_DELAY` where styles can't be read. */
const SHOW_DELAY_FALLBACK = 300;

/** Shapes a skeleton takes. */
const SHAPES: Readonly<Record<SkeletonShape, true>> = {
    text: true,
    rectangle: true,
    circle: true,
    ring: true
};

/** Animations a skeleton takes. */
const ANIMATIONS: Readonly<Record<SkeletonAnimation, true>> = { shimmer: true, none: true };

/** Transforms an input value to a `SkeletonShape`. */
function shapeAttribute(value: SkeletonShape | null | undefined): SkeletonShape | undefined {
    return oneOfAttribute(SHAPES, value, 'shape');
}

/** Transforms an input value to a `SkeletonAnimation`. */
function animationAttribute(
    value: SkeletonAnimation | null | undefined
): SkeletonAnimation | undefined {
    return oneOfAttribute(ANIMATIONS, value, 'animation');
}

/** Returns a transform to a CSS length. Negative lengths warn and are dropped. */
function lengthAttribute(
    input: string
): (value: number | string | null | undefined) => string | undefined {
    return value => {
        const length = cssLengthAttribute(value);
        if (!length?.startsWith('-')) return length;
        devWarning(negativeLengthWarning(input, length));
        return undefined;
    };
}

/** Transforms a number of lines. Below 1 warns and is dropped. */
function linesAttribute(value: number | string | null | undefined): number | undefined {
    const lines = optionalIntegerAttribute(value);
    if (lines === undefined || lines >= 1) return lines;
    devWarning(linesCountWarning(lines));
    return undefined;
}

/** Gets the milliseconds before an element's skeletons show. */
function showDelayOf(host: HTMLElement): number {
    return resolveTime(host, SHOW_DELAY, SHOW_DELAY_FALLBACK);
}

/** Takes an element out of the flow, keeping it exactly where it is drawn. */
function takeOutOfFlow(host: HTMLElement): void {
    const { inlineSize, blockSize } = getComputedStyle(host);
    const drawn = host.getBoundingClientRect();
    // Under a scaled ancestor, a drawn pixel isn't a CSS pixel.
    const scaleX = drawnScale(host, false, drawn);
    const scaleY = drawnScale(host, true, drawn);
    Object.assign(host.style, { position: 'absolute', inlineSize, blockSize, margin: '0' });
    let left = 0;
    let top = 0;
    const place = () => Object.assign(host.style, { left: `${left}px`, top: `${top}px` });
    place();
    // Measured, as `offsetParent` can be a table cell, which doesn't position it. The second pass
    // removes what rounding in the scale leaves.
    for (let pass = 0; pass < 2; pass++) {
        const placed = host.getBoundingClientRect();
        left += (drawn.left - placed.left) / scaleX;
        top += (drawn.top - placed.top) / scaleY;
        place();
    }
}

/** Takes an element out of the flow and fades it out over the arriving content. */
function crossFadeOut(
    host: HTMLElement,
    leavingClass: string,
    since: number,
    animate: boolean,
    watcher: TransitionEndWatcher,
    event: AnimationCallbackEvent
): void {
    if (!animate || !host.offsetParent || performance.now() - since < showDelayOf(host)) {
        event.animationComplete();
        return;
    }
    takeOutOfFlow(host);
    host.classList.add(leavingClass);
    watcher.watch(host, () => event.animationComplete(), { property: 'opacity' });
}

/** Announces the skeleton groups that appear together as one message. */
@Service()
class SkeletonAnnouncements {
    private readonly _injector = inject(Injector);
    private readonly _timer = new ManagedTimeout(inject(DestroyRef));
    /** Groups to announce, each with a getter of its label. */
    private readonly _pending = new Map<Element, () => string>();

    /** Queues a group's label, which is read once the group shows. */
    add(group: HTMLElement, label: () => string): void {
        if (!this._timer.pending) this._timer.schedule(() => this._announce(), showDelayOf(group));
        this._pending.set(group, label);
    }

    /** Drops a group's label. */
    remove(group: Element): void {
        this._pending.delete(group);
        // So that a group arriving later waits its own delay, not what is left of this one.
        if (this._pending.size === 0) this._timer.cancel();
    }

    private _announce(): void {
        // In document order, each label once.
        const groups = [...this._pending.keys()].sort((first, second) =>
            first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
        );
        const labels = [...new Set(groups.map(group => this._pending.get(group)?.()))];
        this._pending.clear();
        // Fetched lazily, as the announcer adds a live region to the page.
        if (labels.length) void this._injector.get(LiveAnnouncer).announce(labels.join(', '));
    }
}

/** Loading container for a block of skeletons, with one announced label. */
@Component({
    selector: 'durusu-skeleton-group',
    exportAs: 'durusuSkeletonGroup',
    template: '<span class="duc-skeleton-group__label">{{ _label() }}</span><ng-content />',
    styleUrl: './skeleton.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'duc-skeleton-group',
        'aria-busy': 'true',
        '(animate.leave)': '_onLeave($event)'
    }
})
export class SkeletonGroup {
    private readonly _labels = injectSkeletonLabels();
    private readonly _animation = inject(MotionService);
    private readonly _announcements = inject(SkeletonAnnouncements);
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _watcher = new TransitionEndWatcher(inject(DestroyRef));
    /** Time of creation, which the show delay counts from. */
    private readonly _since = performance.now();

    /** What is loading, such as "Loading profile". Defaults to the labels'. */
    readonly label = input<string | undefined, string | null | undefined>(undefined, {
        transform: optionalStringAttribute
    });

    /** Animation of the skeletons in the group. Defaults to the config's. */
    readonly animation = input<SkeletonAnimation | undefined, SkeletonAnimation | null | undefined>(
        undefined,
        { transform: animationAttribute }
    );

    /** Resolved label. */
    protected readonly _label = computed(() => this.label() ?? this._labels.loading);

    constructor() {
        // Announced, as text already in a new live region is not reliably read.
        afterNextRender(() => this._announcements.add(this._host, this._label));
        inject(DestroyRef).onDestroy(() => this._announcements.remove(this._host));
    }

    protected _onLeave(event: AnimationCallbackEvent): void {
        this._announcements.remove(this._host);
        crossFadeOut(
            this._host,
            'duc-skeleton-group--leaving',
            this._since,
            this._animation.animate(),
            this._watcher,
            event
        );
    }
}

/** Placeholder in the shape of content that is loading. */
@Component({
    selector: 'durusu-skeleton',
    exportAs: 'durusuSkeleton',
    template: `
        @for (line of _lines(); track line) {
            <span class="duc-skeleton__line"></span>
        }
    `,
    styleUrl: './skeleton.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        'aria-hidden': 'true',
        '[class]': '_hostClasses()',
        '[style.inline-size]': 'width() ?? null',
        // The minimum is for a skeleton that nothing sizes.
        '[style.min-inline-size]': 'width() === undefined ? null : "0"',
        '[style.block-size]': '_shape() === "rectangle" ? (height() ?? null) : null',
        // The input overrides the token on the ring itself.
        '[style.--duc-skeleton-ring-stroke-width]':
            '_shape() === "ring" ? (strokeWidth() ?? null) : null',
        '(animate.leave)': '_onLeave($event)'
    }
})
export class Skeleton {
    private readonly _config = injectSkeletonConfig();
    private readonly _group = inject(SkeletonGroup, { optional: true });
    private readonly _animation = inject(MotionService);
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _watcher = new TransitionEndWatcher(inject(DestroyRef));
    /** Time of creation, which the show delay counts from. */
    private readonly _since = performance.now();

    /** Shape of the skeleton. Defaults to the config's. */
    readonly shape = input<SkeletonShape | undefined, SkeletonShape | null | undefined>(undefined, {
        transform: shapeAttribute
    });

    /** Animation of the skeleton. Defaults to its group's, then the config's. */
    readonly animation = input<SkeletonAnimation | undefined, SkeletonAnimation | null | undefined>(
        undefined,
        { transform: animationAttribute }
    );

    /** Width of the skeleton, in pixels or as a CSS length. */
    readonly width = input<string | undefined, number | string | null | undefined>(undefined, {
        transform: lengthAttribute('width')
    });

    /** Height of a rectangle, in pixels or as a CSS length. */
    readonly height = input<string | undefined, number | string | null | undefined>(undefined, {
        transform: lengthAttribute('height')
    });

    /** Width of a ring's band, in pixels or as a CSS length, as an SVG ring's `stroke-width`. */
    readonly strokeWidth = input<string | undefined, number | string | null | undefined>(
        undefined,
        { transform: lengthAttribute('strokeWidth') }
    );

    /** Number of lines of a text skeleton. Defaults to 1. */
    readonly lines = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: linesAttribute
    });

    protected readonly _shape = computed(() => this.shape() ?? this._config.shape);

    /** Indexes of a text skeleton's lines. */
    protected readonly _lines = computed(() =>
        this._shape() === 'text'
            ? Array.from({ length: this.lines() ?? 1 }, (_, index) => index)
            : []
    );

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-skeleton',
            modifiers: [
                this._shape(),
                `animation-${this.animation() ?? this._group?.animation() ?? this._config.animation}`
            ]
        })
    );

    constructor() {
        if (isDevMode()) {
            effect(() => {
                const shape = this._shape();
                const lines = this.lines();
                const height = this.height();
                const strokeWidth = this.strokeWidth();
                untracked(() => {
                    if (this._host.hasAttribute('aria-label')) {
                        devWarning(namedSkeletonWarning(), this._host);
                    }
                    if (lines !== undefined && shape !== 'text') {
                        devWarning(linesShapeWarning(), this._host);
                    }
                    if (height !== undefined && shape !== 'rectangle') {
                        devWarning(heightShapeWarning(shape), this._host);
                    }
                    if (strokeWidth !== undefined && shape !== 'ring') {
                        devWarning(strokeWidthShapeWarning(), this._host);
                    }
                });
            });
        }
    }

    protected _onLeave(event: AnimationCallbackEvent): void {
        // A group fades out as one.
        if (this._group) {
            event.animationComplete();
            return;
        }
        crossFadeOut(
            this._host,
            'duc-skeleton--leaving',
            this._since,
            this._animation.animate(),
            this._watcher,
            event
        );
    }
}
