import {
    afterNextRender,
    afterRenderEffect,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    DestroyRef,
    effect,
    ElementRef,
    forwardRef,
    inject,
    input,
    isDevMode,
    model,
    output,
    Signal,
    signal,
    untracked,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { IdGenerator } from '@durusu/base/a11y';
import { sameValue } from '@durusu/base/collections';
import { controlForm } from '@durusu/base/forms';
import { SharedResizeObserver } from '@durusu/base/observers';
import { devWarning, requestFrame, valueOr } from '@durusu/base/utils';
import { classMap, Orientation, Size } from '@durusu/ui/common';
import { connectToField, joinIds } from '@durusu/ui/field';
import { Segment } from './segment';
import { injectSegmentGroupConfig } from './segment-group-config';
import {
    duplicateSegmentValueWarning,
    segmentCountWarning,
    sharedSegmentNameWarning,
    unmatchedSegmentValueWarning,
    unnamedSegmentGroupWarning
} from './segment-group-errors';
import { DURUSU_SEGMENT_GROUP, SegmentChange, SegmentCompareFn } from './segment-group-types';

/** Recommended range for the number of segments in a group. */
const MIN_SEGMENTS = 2;
const MAX_SEGMENTS = 5;

/**
 * Where the indicator sits in the group, in pixels.
 * `x` is the distance from the group's start edge, so it holds in both directions of text.
 */
interface IndicatorBox {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

/**
 * One choice among a few views or modes,
 * drawn as a track with an indicator that slides to the chosen segment.
 * A radio group that always has one segment chosen. Works with forms.
 */
@Component({
    selector: 'durusu-segment-group',
    exportAs: 'durusuSegmentGroup',
    templateUrl: './segment-group.html',
    styleUrl: './segment-group.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        role: 'radiogroup',
        '[class]': '_hostClasses()',
        '[style]': '_hostStyles()',
        '[attr.aria-disabled]': '_disabled() || null',
        '[attr.aria-orientation]': 'orientation()',
        '[attr.aria-labelledby]': '_labelledBy()',
        '[attr.aria-describedby]': '_describedBy()'
    },
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SegmentGroup), multi: true },
        { provide: DURUSU_SEGMENT_GROUP, useExisting: forwardRef(() => SegmentGroup) }
    ]
})
export class SegmentGroup<T = unknown> implements ControlValueAccessor {
    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _config = injectSegmentGroupConfig();
    private readonly _generatedName = inject(IdGenerator).nextId('duc-segment-group');

    /** Value of the group: the chosen segment's value. Two-way: `[(value)]`. */
    readonly value = model<T>(null as T);

    /** Function that returns whether two values are the same choice. Defaults to `===`. */
    readonly compareWith = input(sameValue, { transform: valueOr<SegmentCompareFn>(sameValue) });

    /** Name the segments' radios share, for a form post. Defaults to a generated name. */
    readonly name = input<string | null | undefined>(undefined);

    /** Size of the group. Defaults to the config's. */
    readonly size = input<Size>();

    /** Orientation of the group. */
    readonly orientation = input('horizontal', { transform: valueOr<Orientation>('horizontal') });

    /** Whether the group fills its container, with segments of equal size. */
    readonly fill = input(false, { transform: booleanAttribute });

    /** Whether every segment is disabled. Also set by a disabled form control. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Ids of the elements that label the group. A field's label follows them. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Ids of the elements that describe the group. A field's hints or errors follow them. */
    readonly ariaDescribedby = input<string | undefined>(undefined, { alias: 'aria-describedby' });

    /** Emits when the user chooses a segment. */
    // eslint-disable-next-line @angular-eslint/no-output-native
    readonly change = output<SegmentChange<T>>();

    /** Whether the form disabled the group. */
    private readonly _formDisabled = signal(false);

    /** Form state merged with the inputs. A group always has a value, so it shows no errors. */
    private readonly _form = controlForm({
        showErrors: () => undefined,
        errorState: () => false,
        disabled: this.disabled
    });

    /**
     * Whether the group is disabled by the input or the form.
     * @docs-private
     */
    readonly _disabled = computed(() => this._form.disabled() || this._formDisabled());

    /**
     * Name the segments' radios share: the bound one, else the generated one.
     * @docs-private
     */
    readonly _name = computed(() => this.name() || this._generatedName);

    /** Segments inside, including a nested group's. */
    private readonly _descendants = contentChildren<Segment>(
        forwardRef(() => Segment),
        { descendants: true }
    );

    /**
     * Segments of this group, in page order.
     * @docs-private
     */
    readonly _segments: Signal<readonly Segment[]> = computed(() =>
        this._descendants().filter(segment => segment.group === this)
    );

    /** Segment whose value is the group's, if any. */
    private readonly _matched = computed(() => {
        const value = this.value();
        const compare = this.compareWith();
        return this._segments().find(segment => compare(segment.value(), value));
    });

    /**
     * Segment shown as chosen: the one whose value is the group's,
     * else the first that can be chosen, so that the indicator always has a place.
     * @docs-private
     */
    readonly _chosen: Signal<Segment | undefined> = computed(
        () => this._matched() ?? this._segments().find(segment => !segment.disabled())
    );

    /** Field around the group, which labels and describes it. */
    private readonly _field = connectToField({
        id: computed(() => null),
        labelable: false,
        disabled: this._disabled,
        required: computed(() => false),
        errorState: this._form.errorState,
        errors: this._form.binding.errors,
        focus: () => {
            this._chosen()?.focus();
        }
    });

    /** Ids of the labels, then the field's label. */
    protected readonly _labelledBy = computed(() =>
        joinIds(this.ariaLabelledby(), this._field?.labelId())
    );

    /** Ids of the descriptions, then the field's hints. */
    protected readonly _describedBy = computed(() =>
        joinIds(this.ariaDescribedby(), this._field?.describedBy())
    );

    /** Where the indicator sits, once the chosen segment has been measured. */
    private readonly _indicator = signal<IndicatorBox | undefined>(undefined);

    /** Segment the indicator was last placed under. */
    private _placedUnder: Segment | undefined;

    /** Whether the indicator may slide: off until it has been placed once. */
    private readonly _animated = signal(false);

    private readonly _indicatorElement = viewChild.required<ElementRef<HTMLElement>>('indicator');

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-segment-group',
            modifiers: [
                this.size() ?? this._config.size,
                this.orientation(),
                this.fill() && 'fill',
                this._disabled() && 'disabled',
                this._indicator() !== undefined && 'measured',
                this._animated() && 'animated'
            ]
        })
    );

    /** The indicator's place, which the stylesheet reads. */
    protected readonly _hostStyles = computed(() => {
        const box = this._indicator();
        if (!box) return null;
        return indicatorStyles(box);
    });

    private _onChange: (value: T) => void = () => undefined;
    private _onTouched: () => void = () => undefined;

    constructor() {
        // Places the indicator under the chosen segment after each render that could move it.
        afterRenderEffect({
            read: () => {
                this._chosen();
                this._segments();
                this.size();
                this.orientation();
                this.fill();
                this._measure();
            }
        });

        // A resize moves the segments with no render of ours: of the group, or of a segment
        // whose label changed. The indicator follows at once; sliding there would lag the layout.
        const resizes = inject(SharedResizeObserver);
        const follow = () => {
            this._measure(true);
        };
        inject(DestroyRef).onDestroy(resizes.observe(this._host, follow));
        effect(onCleanup => {
            const stops = this._segments().map(segment => resizes.observe(segment._host, follow));
            onCleanup(() => {
                for (const stop of stops) stop();
            });
        });

        // Slides only once placed, so the indicator never glides in from the corner.
        effect(() => {
            if (this._indicator() === undefined || this._animated()) return;
            requestFrame(this._host.ownerDocument.defaultView, () => {
                this._animated.set(true);
            });
        });

        if (isDevMode()) {
            // After render, so bound names and segments are in place.
            afterNextRender(() => {
                const host = this._host;
                if (!host.getAttribute('aria-label') && !this._labelledBy()) {
                    devWarning(unnamedSegmentGroupWarning(), host);
                }
                const count = this._segments().length;
                if (count < MIN_SEGMENTS || count > MAX_SEGMENTS) {
                    devWarning(segmentCountWarning(count), host);
                }
                // The browser keeps one selection per name and form, whatever groups it spans.
                const own = host.querySelector('input');
                const sharesName = Array.from(
                    (own?.form ?? host.ownerDocument).querySelectorAll('input[type="radio"]')
                ).some(
                    other =>
                        other instanceof HTMLInputElement &&
                        other.name === this._name() &&
                        other.form === own?.form &&
                        !host.contains(other)
                );
                if (sharesName) devWarning(sharedSegmentNameWarning(this._name()), host);
            });
            // After render, so segments written in a loop have their bound values.
            afterRenderEffect(() => {
                const compare = this.compareWith();
                const values = this._segments().map(segment => segment.value());
                const repeated = values.some(
                    (value, index) => values.findIndex(earlier => compare(earlier, value)) !== index
                );
                if (repeated) devWarning(duplicateSegmentValueWarning(), this._host);
            });
            afterRenderEffect(() => {
                if (this._segments().length > 0 && !this._matched()) {
                    devWarning(unmatchedSegmentValueWarning(), this._host);
                }
            });
        }
    }

    writeValue(value: T): void {
        this.value.set(value);
    }

    registerOnChange(callback: (value: T) => void): void {
        this._onChange = callback;
    }

    registerOnTouched(callback: () => void): void {
        this._onTouched = callback;
    }

    setDisabledState(isDisabled: boolean): void {
        this._formDisabled.set(isDisabled);
    }

    /**
     * Takes the value of the segment the user chose.
     * @docs-private
     */
    _choose(segment: Segment): void {
        // A segment shown as chosen for want of a match is not yet the value, so it can be taken.
        if (!segment._disabled() && !this.compareWith()(segment.value(), this.value())) {
            const value = segment.value() as T;
            this.value.set(value);
            this._onChange(value);
            this.change.emit({ source: segment, value });
        }
        // After the listeners, which may have set the value back.
        for (const each of this._segments()) each._syncInput();
    }

    /**
     * Marks the group touched once focus leaves a segment.
     * @docs-private
     */
    _markTouched(): void {
        this._onTouched();
    }

    /**
     * Reads the chosen segment's box inside the group, to a fraction of a pixel. Keeps the last
     * box where nothing is laid out, and drops it when no segment is chosen.
     * The indicator slides to another segment, and follows the same one at once.
     * @param resized Whether the layout moved, so that the indicator takes any box at once.
     */
    private _measure(resized = false): void {
        const segment = this._chosen();
        const chosen = segment?._host;
        if (!chosen) {
            this._indicator.set(undefined);
            return;
        }
        const host = this._host;
        if (chosen.offsetWidth === 0 || chosen.offsetHeight === 0 || host.offsetWidth === 0) return;
        const outer = host.getBoundingClientRect();
        const inner = chosen.getBoundingClientRect();
        // A transform on an ancestor, such as a dialog opening, scales the rectangles.
        // The computed size keeps the fraction that `offsetWidth` rounds away.
        const style = host.ownerDocument.defaultView?.getComputedStyle(host);
        const scaleX = outer.width / (parseFloat(style?.width ?? '') || host.offsetWidth) || 1;
        const scaleY = outer.height / (parseFloat(style?.height ?? '') || host.offsetHeight) || 1;
        const rtl = style?.direction === 'rtl';
        const endBorder = host.offsetWidth - host.clientWidth - host.clientLeft;
        const next: IndicatorBox = {
            x: rtl
                ? rounded((outer.right - inner.right) / scaleX - endBorder)
                : rounded((inner.left - outer.left) / scaleX - host.clientLeft),
            y: rounded((inner.top - outer.top) / scaleY - host.clientTop),
            width: rounded(inner.width / scaleX),
            height: rounded(inner.height / scaleY)
        };
        const moved = segment !== this._placedUnder;
        this._placedUnder = segment;
        const last = untracked(this._indicator);
        const same =
            last?.x === next.x &&
            last.y === next.y &&
            last.width === next.width &&
            last.height === next.height;
        if (same) return;
        this._indicator.set(next);
        if (last && (resized || !moved)) this._snap(next);
    }

    /** Writes the box now, before the next paint, with the slide off for this one move. */
    private _snap(box: IndicatorBox): void {
        const indicator = this._indicatorElement().nativeElement;
        indicator.style.transition = 'none';
        for (const [name, value] of Object.entries(indicatorStyles(box))) {
            this._host.style.setProperty(name, value);
        }
        // Reading the layout applies the move while the slide is off.
        void indicator.offsetWidth;
        indicator.style.transition = '';
    }
}

/** Custom properties the stylesheet reads the indicator's place from. */
function indicatorStyles(box: IndicatorBox): Record<string, string> {
    return {
        '--_duc-segment-group-indicator-x': `${String(box.x)}px`,
        '--_duc-segment-group-indicator-y': `${String(box.y)}px`,
        '--_duc-segment-group-indicator-width': `${String(box.width)}px`,
        '--_duc-segment-group-indicator-height': `${String(box.height)}px`
    };
}

/** Rounds to a hundredth of a pixel, so a measure that only jitters changes nothing. */
function rounded(value: number): number {
    return Math.round(value * 100) / 100;
}
