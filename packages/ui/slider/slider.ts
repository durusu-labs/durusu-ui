import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    DestroyRef,
    DOCUMENT,
    effect,
    ElementRef,
    forwardRef,
    inject,
    input,
    InputSignal,
    InputSignalWithTransform,
    isDevMode,
    model,
    ModelSignal,
    Signal,
    signal,
    untracked,
    viewChild,
    viewChildren,
    ViewEncapsulation
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NG_VALUE_ACCESSOR } from '@angular/forms';
import { getDirection } from '@durusu/base/bidi';
import { SharedResizeObserver } from '@durusu/base/observers';
import { CentredGlyph, keyedSliderValue, SliderBase, SliderPress } from '@durusu/base/slider';
import {
    clamp,
    devWarning,
    fractionOf,
    snapToStep,
    optionalBooleanAttribute,
    roundTo,
    valueOr,
    finiteNumberOr
} from '@durusu/base/utils';
import { connectToField, joinIds } from '@durusu/ui/field';
import { Color, Orientation, classMap } from '@durusu/ui/common';
import { injectSliderConfig } from './slider-config';
import { marksOffTrackWarning, sliderMinRangeWarning, unnamedSliderWarning } from './slider-errors';
import {
    SliderThumb,
    SliderThumbContext,
    SliderThumbIcon,
    SliderTrack,
    SliderTrackContext
} from './slider-slots';
import { SliderMark, SliderThumbKey, SliderValue, SliderValueFormatter } from './slider-types';
import { normalizeValue, sameValues } from './slider-utils';

/** What a boolean input takes: a binding, or a static attribute's string. */
type BooleanInput = boolean | string | null | undefined;

/** Thumb as drawn and read. */
interface ThumbView {
    readonly key: SliderThumbKey;
    readonly index: number;
    readonly value: number;
    readonly fraction: number;
    /** Bounds of its input. A range's thumbs stop at each other. */
    readonly min: number;
    readonly max: number;
    /** Formatted value, shown on its label. */
    readonly text: string;
    /** Text read for it: a mark's label or the formatted value. */
    readonly valueText: string | null;
    readonly label: string | null;
}

/** Mark as drawn. */
interface MarkView extends SliderMark {
    readonly fraction: number;
}

/** What a press moves: one thumb, a range's fill, or, at a tie, not yet known. */
type Drag =
    | { readonly type: 'thumb'; readonly index: number; readonly offset: number }
    | { readonly type: 'fill'; readonly from: number; readonly values: readonly number[] }
    | { readonly type: 'tie'; readonly at: number };

/** Keys that move a native range input. */
const MOVING_KEYS = new Set([
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'PageUp',
    'PageDown',
    'Home',
    'End'
]);

/** Track's box and direction, measured for a press. */
interface TrackLayout {
    readonly rect: DOMRect;
    readonly rtl: boolean;
}

/** Minimum gap between ticks, in pixels. */
const MIN_TICK_GAP = 4;

/** Maximum ticks drawn before the track is measured. */
const MAX_UNMEASURED_TICKS = 200;

/** Picks a number, or a range, by dragging along a track. */
@Component({
    selector: 'durusu-slider',
    imports: [CentredGlyph, NgTemplateOutlet],
    exportAs: 'durusuSlider',
    templateUrl: './slider.html',
    styleUrl: './slider.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class]': '_hostClasses()',
        '[style.--_slider-start]': '_fill()[0]',
        '[style.--_slider-end]': '_fill()[1]',
        // The thumbs' inputs carry these. A range in a field is a group the label names.
        '[attr.role]': '_groupLabelledBy() ? "group" : null',
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': '_groupLabelledBy()',
        '[attr.aria-describedby]': 'null',
        '[attr.name]': 'null',
        '(pointerdown)': '_onPointerDown($event)',
        '(pointermove)': '_onPointerMove($event)',
        '(pointerup)': '_onPointerUp($event)',
        '(pointercancel)': '_onPointerUp($event)',
        '(lostpointercapture)': '_onPointerUp($event)',
        '(focusout)': '_onFocusOut($event)'
    },
    providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Slider), multi: true }]
})
export class Slider<T extends SliderValue = SliderValue> extends SliderBase<T> {
    protected readonly _selector = 'durusu-slider';
    private readonly _config = injectSliderConfig();
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _document = inject(DOCUMENT);
    private readonly _rail = viewChild.required<ElementRef<HTMLElement>>('rail');
    private readonly _inputs = viewChildren<ElementRef<HTMLInputElement>>('input');
    private readonly _shadows = viewChildren<ElementRef<HTMLElement>>('shadow');
    private readonly _handles = viewChildren<ElementRef<HTMLElement>>('handle');

    /** Thumb drawn by the page, in place of the disc. */
    protected readonly _thumbTemplate = contentChild(SliderThumb);

    /** Icon the page draws on the disc. */
    protected readonly _thumbIconTemplate = contentChild(SliderThumbIcon);

    /** Value of the slider: a number, or a range's start and end. Defaults to `min`. */
    // Typed as bound, so `[(value)]` takes a `signal(40)` or a `signal<SliderRange>(…)`.
    readonly value: ModelSignal<T> = model<T>(undefined as unknown as T);

    /** Whether the slider has two thumbs, a start and an end. */
    readonly range: InputSignalWithTransform<boolean, unknown> = input(false, {
        transform: booleanAttribute
    });

    /** Minimum gap between a range's start and end, rounded up to a whole step. */
    readonly minRange: InputSignalWithTransform<number, unknown> = input(0, {
        transform: finiteNumberOr(0)
    });

    /** Whether dragging a range's fill moves both thumbs. */
    readonly draggableRange: InputSignalWithTransform<boolean, unknown> = input(false, {
        transform: booleanAttribute
    });

    /** Orientation of the slider. Defaults to the config's. */
    readonly orientation: InputSignal<Orientation | undefined> = input<Orientation | undefined>();

    /** Whether a thumb shows its value while active. Defaults to the config's. */
    readonly showValue: InputSignalWithTransform<boolean | undefined, BooleanInput> = input<
        boolean | undefined,
        BooleanInput
    >(undefined, { transform: optionalBooleanAttribute });

    /** Whether a tick marks every step. Defaults to the config's. */
    readonly showTicks: InputSignalWithTransform<boolean | undefined, BooleanInput> = input<
        boolean | undefined,
        BooleanInput
    >(undefined, { transform: optionalBooleanAttribute });

    /** Stops on the track, optionally labelled. */
    readonly marks: InputSignalWithTransform<
        readonly SliderMark[],
        readonly SliderMark[] | null | undefined
    > = input([], { transform: valueOr<readonly SliderMark[]>([]) });

    /** Formats the value for its label and for assistive technology. */
    readonly displayWith: InputSignal<SliderValueFormatter | undefined> = input<
        SliderValueFormatter | undefined
    >();

    /** Colour role of the fill, the thumb and the halo. Defaults to the config's. */
    readonly color: InputSignal<Color | undefined> = input<Color | undefined>();

    /** Name of a range's start thumb. */
    readonly startLabel: InputSignal<string | undefined> = input<string | undefined>();

    /** Name of a range's end thumb. */
    readonly endLabel: InputSignal<string | undefined> = input<string | undefined>();

    /** Name of the inputs in a native form. A range's get `-start` and `-end`. */
    readonly name: InputSignal<string | undefined> = input<string | undefined>();

    /** Field around the slider, which names it, describes it and shows its errors. */
    private readonly _field = connectToField({
        id: computed(() => null),
        labelable: false,
        disabled: this._disabled,
        required: computed(() => false),
        errorState: this.errorState,
        errors: this._form.binding.errors,
        focus: () => {
            this.focus();
        }
    });

    /** IDs that name a single thumb: its own, then the field's label. */
    protected readonly _labelledBy = computed(() =>
        joinIds(this.ariaLabelledby(), this._field?.labelId())
    );

    /** ID that names a range's group of thumbs. */
    protected readonly _groupLabelledBy = computed(() =>
        this.range() ? (this._field?.labelId() ?? null) : null
    );

    /** IDs that describe every thumb: its own, then the field's. */
    protected readonly _describedBy = computed(() =>
        joinIds(this.ariaDescribedby(), this._field?.describedBy())
    );

    protected readonly _vertical = computed(
        () => (this.orientation() ?? this._config.orientation) === 'vertical'
    );

    protected readonly _showValue = computed(() => this.showValue() ?? this._config.showValue);
    protected readonly _showTicks = computed(() => this.showTicks() ?? this._config.showTicks);

    /** Minimum gap between a range's thumbs, on the step grid. */
    private readonly _minGap = computed(() => {
        const step = this._step();
        const span = Math.max(0, this.max() - this.min());
        const gap = Math.max(0, Math.ceil(this.minRange() / step - 1e-9) * step);
        // No wider than the track's whole steps, so both thumbs always fit.
        return Math.min(gap, Math.floor(span / step + 1e-9) * step);
    });

    /**
     * Value as held: snapped, in bounds and ordered.
     * @docs-private
     */
    readonly _values: Signal<number[]> = computed(
        () =>
            normalizeValue(
                this.value(),
                this.range(),
                this.min(),
                this.max(),
                this._step(),
                this._minGap()
            ),
        { equal: sameValues }
    );

    protected readonly _thumbs: Signal<ThumbView[]> = computed(() => {
        const values = this._values();
        const [min, max, gap] = [this.min(), this.max(), this._minGap()];
        const format = this.displayWith();
        const marks = this.marks();
        const range = values.length === 2;
        return values.map((value, index): ThumbView => {
            const key: SliderThumbKey = range ? (index === 0 ? 'start' : 'end') : 'single';
            const text = (format ?? String)(value);
            const markLabel = marks.find(mark => mark.value === value)?.label;
            return {
                key,
                index,
                value,
                fraction: fractionOf(value, min, max),
                min: key === 'end' ? (values[0] ?? min) + gap : min,
                max: key === 'start' ? (values[1] ?? max) - gap : max,
                text,
                valueText: markLabel ?? (format ? text : null),
                label:
                    key === 'start'
                        ? (this.startLabel() ?? null)
                        : key === 'end'
                          ? (this.endLabel() ?? null)
                          : (this.ariaLabel() ?? null)
            };
        });
    });

    /** What each thumb's template is given. */
    protected readonly _thumbContexts: Signal<SliderThumbContext[]> = computed(() => {
        const pressed = this._pressed();
        return this._thumbs().map(thumb => ({
            $implicit: thumb.value,
            key: thumb.key,
            pressed: pressed === thumb.index
        }));
    });

    /** Marks within the track. */
    protected readonly _marks: Signal<MarkView[]> = computed(() => {
        const [min, max] = [this.min(), this.max()];
        return this.marks()
            .filter(mark => mark.value >= min && mark.value <= max)
            .map(mark => ({ ...mark, fraction: fractionOf(mark.value, min, max) }));
    });

    /** Marks with labels, laid out under the track. */
    protected readonly _labelledMarks = computed(() => this._marks().filter(mark => !!mark.label));

    /** Fractions of the track at every step, for ticks. None when they would crowd. */
    protected readonly _ticks: Signal<number[]> = computed(() => {
        if (!this._showTicks()) return [];
        const [min, max, step] = [this.min(), this.max(), this._step()];
        if (!(max > min) || !(step > 0)) return [];
        const count = Math.floor((max - min) / step + 1e-9) + 1;
        const length = this._railLength();
        const tooMany =
            length > 0
                ? length / Math.max(1, count - 1) < MIN_TICK_GAP
                : count > MAX_UNMEASURED_TICKS;
        if (tooMany) return [];
        return Array.from({ length: count }, (_, index) =>
            fractionOf(snapToStep(min + index * step, min, max, step), min, max)
        );
    });

    /** Ends of the fill, as fractions of the track. */
    protected readonly _fill: Signal<readonly [number, number]> = computed(() => {
        const thumbs = this._thumbs();
        const [first, last] = [thumbs[0]?.fraction ?? 0, thumbs.slice(-1)[0]?.fraction ?? 0];
        if (thumbs.length === 2) return [first, last];
        const origin = this.origin();
        if (origin === undefined) return [0, first];
        const from = fractionOf(origin, this.min(), this.max());
        return [Math.min(from, first), Math.max(from, first)];
    });

    /** Track drawn by the page, in place of the track and its fill. */
    protected readonly _trackTemplate = contentChild(SliderTrack);

    /** What the track's template is given. */
    protected readonly _trackContext = computed<SliderTrackContext>(() => ({
        $implicit: {
            start: roundTo(this._fill()[0] * 100, 2),
            end: roundTo(this._fill()[1] * 100, 2),
            vertical: this._vertical(),
            disabled: this._disabled(),
            invalid: this.errorState()
        }
    }));

    /**
     * Index of the thumb being pressed.
     * @docs-private
     */
    readonly _pressed = signal<number | null>(null);

    /** Whether the pointer moved since the press, turning transitions off. */
    protected readonly _dragging = signal(false);

    /** Whether the fill is being dragged. */
    protected readonly _fillPressed = signal(false);

    protected readonly _hovered = signal<number | null>(null);
    protected readonly _focused = signal<number | null>(null);

    /** Index of the range's thumb last used, drawn over the other. */
    protected readonly _raised = signal(1);

    private readonly _railLength = signal(0);
    private readonly _knobSize = signal(0);
    private readonly _haloSize = signal(0);

    protected readonly _hostClasses = computed(() => {
        const color = this.color() ?? this._config.color;
        const single = this._values().length === 1;
        return classMap({
            block: 'duc-slider',
            modifiers: [
                this._vertical() ? 'vertical' : 'horizontal',
                color,
                ['range', !single],
                ['from-edge', single && this.origin() === undefined],
                ['ticks', this._ticks().length > 0],
                ['marked', this._labelledMarks().length > 0],
                ['show-value', this._showValue()],
                ['custom-thumb', !!this._thumbTemplate()],
                ['dragging', this._dragging()],
                ['fill-pressed', this._fillPressed()],
                ['draggable-range', this.draggableRange() && !single],
                ['disabled', this._disabled()],
                ['readonly', this._readonly()],
                ['invalid', this.errorState()]
            ]
        });
    });

    /** Whether a range's two thumbs overlap. */
    private readonly _overlap = computed(() => {
        const thumbs = this._thumbs();
        if (thumbs.length < 2) return false;
        const knob = this._knobSize();
        const gap = Math.abs(thumbs[1].fraction - thumbs[0].fraction) * this._railLength();
        return knob > 0 && gap < knob;
    });

    protected _thumbClasses(thumb: ThumbView): Record<string, boolean> {
        const index = thumb.index;
        const active = !this._disabled() && !this._readonly();
        return classMap({
            block: 'duc-slider',
            element: 'thumb',
            modifiers: [
                thumb.key,
                ['pressed', active && this._pressed() === index],
                ['hovered', active && this._hovered() === index],
                ['focus-visible', this._focused() === index && !this._pointerFocus()],
                ['raised', this._raised() === index],
                ['overlap', this._overlap()]
            ]
        });
    }

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    writeValue(value: unknown): void {
        this.value.set(value as T);
    }

    /** Focuses a thumb: the first, or a range's `'end'`. */
    focus(thumb: 'start' | 'end' = 'start', options?: FocusOptions): void {
        const index = thumb === 'end' ? this._inputs().length - 1 : 0;
        this._inputs()[index]?.nativeElement.focus(options);
    }

    constructor() {
        super();
        const destroyRef = inject(DestroyRef);
        const resizes = inject(SharedResizeObserver);
        // Measured on layout and resize, for the press's reach and the ticks' spacing.
        afterNextRender(() => {
            const measure = () => this._measure();
            measure();
            destroyRef.onDestroy(resizes.observe(this._rail().nativeElement, measure));
            const shadow = this._shadows()[0]?.nativeElement;
            if (shadow) destroyRef.onDestroy(resizes.observe(shadow, measure));
        });
        if (isDevMode()) {
            effect(() => {
                const [min, max, minRange, marks] = [
                    this.min(),
                    this.max(),
                    this.minRange(),
                    this.marks()
                ];
                untracked(() => {
                    if (max > min && minRange > max - min) {
                        devWarning(sliderMinRangeWarning(minRange, max - min), this._host);
                    }
                    const off = marks
                        .filter(mark => mark.value < min || mark.value > max)
                        .map(mark => mark.value);
                    if (off.length) devWarning(marksOffTrackWarning(off, min, max), this._host);
                });
            });
            afterNextRender(() => {
                const range = this.range();
                const named = range
                    ? !!this.startLabel() && !!this.endLabel()
                    : !!this.ariaLabel() || !!this._labelledBy();
                if (!named) devWarning(unnamedSliderWarning(range), this._host);
            });
        }
    }

    private _measure(): void {
        const rail = this._rail().nativeElement;
        this._railLength.set(this._vertical() ? rail.offsetHeight : rail.offsetWidth);
        this._knobSize.set(this._shadows()[0]?.nativeElement.offsetWidth ?? 0);
        this._haloSize.set(this._handles()[0]?.nativeElement.offsetWidth ?? 0);
    }

    /** Sets the value from a drag or a key, and tells the form. */
    private _setValues(values: number[]): boolean {
        const next = normalizeValue(
            values.length === 2 ? [values[0], values[1]] : values[0],
            this.range(),
            this.min(),
            this.max(),
            this._step(),
            this._minGap()
        );
        if (sameValues(next, this._values())) return false;
        const value = (next.length === 2 ? [next[0] ?? 0, next[1] ?? 0] : (next[0] ?? 0)) as T;
        this.value.set(value);
        this._onChange(value);
        return true;
    }

    /** Moves one thumb to a value, within its bounds. */
    private _setThumb(index: number, value: number): boolean {
        const thumb = this._thumbs()[index];
        if (!thumb) return false;
        const values = [...this._values()];
        values[index] = clamp(value, thumb.min, thumb.max);
        return this._setValues(values);
    }

    private _commit(): void {
        const values = this._values();
        this.valueCommit.emit(
            (values.length === 2 ? [values[0] ?? 0, values[1] ?? 0] : (values[0] ?? 0)) as T
        );
    }

    protected _onInput(index: number, event: Event): void {
        const input = event.target as HTMLInputElement;
        if (!this._readonly()) this._setThumb(index, input.valueAsNumber);
        // Kept to the held value when read-only or snapped differently.
        input.value = String(this._values()[index]);
    }

    protected _onNativeChange(): void {
        if (this._pressed() === null) this._commit();
    }

    protected _onKeydown(index: number, event: KeyboardEvent): void {
        this._noteKey(event);
        if (!MOVING_KEYS.has(event.key)) return;
        if (this._readonly()) {
            event.preventDefault();
            return;
        }
        if (event.key !== 'PageUp' && event.key !== 'PageDown') return;
        // Ten steps, where the native input moves a tenth of the range.
        const value = this._values()[index] ?? this.min();
        const next = keyedSliderValue(event, value, this.min(), this.max(), this._step());
        if (next === null) return;
        event.preventDefault();
        if (this._setThumb(index, next)) this._commit();
    }

    protected _onFocus(index: number): void {
        this._focused.set(index);
        this._raised.set(index);
    }

    protected _onBlur(event: FocusEvent): void {
        this._focused.set(null);
        // A press on the other thumb keeps the press's focus, so no ring comes on.
        if (this._host.contains(event.relatedTarget as Node | null)) return;
        // Leaving the window keeps a press's focus, so no ring comes on upon return.
        if (this._document.hasFocus()) this._pointerFocus.set(false);
    }

    protected _onFocusOut(event: FocusEvent): void {
        if (!this._host.contains(event.relatedTarget as Node | null)) this._onTouched();
    }

    protected _onThumbEnter(index: number, event: PointerEvent): void {
        // A mouse or a pen hovers; a finger shows its press.
        if (event.pointerType !== 'touch') this._hovered.set(index);
    }

    protected _onThumbLeave(index: number): void {
        if (this._hovered() === index) this._hovered.set(null);
    }

    /** Press under way, measured against the track's box. */
    protected readonly _press = new SliderPress<TrackLayout>(() => ({
        rect: this._rail().nativeElement.getBoundingClientRect(),
        rtl: getDirection(this._host) === 'rtl'
    }));
    private _drag: Drag | null = null;
    private _valuesBeforeDrag: number[] = [];

    protected _onPointerDown(event: PointerEvent): void {
        if (event.button !== 0 || this._press.active || this._disabled()) return;
        const inputs = this._inputs();
        if (this._readonly()) {
            // Read-only: focused, so it is read, but not moved.
            inputs[0]?.nativeElement.focus({ preventScroll: true });
            this._pointerFocus.set(true);
            return;
        }
        if (!this._press.start(event)) return;
        const at = this._fractionAt(event);
        const value = this._valueAt(at);
        const drag = this._dragFor(at, value);
        // Prevents text selection and native drag.
        event.preventDefault();
        this._valuesBeforeDrag = [...this._values()];
        this._drag = drag;
        this._pointerFocus.set(true);
        inputs[drag.type === 'thumb' ? drag.index : 0]?.nativeElement.focus({
            preventScroll: true
        });
        if (drag.type === 'thumb') {
            this._pressed.set(drag.index);
            this._raised.set(drag.index);
            // Pressed off the thumb: it moves there, animated.
            if (drag.offset === 0) this._setThumb(drag.index, value);
        } else if (drag.type === 'fill') {
            this._fillPressed.set(true);
        }
    }

    protected _onPointerMove(event: PointerEvent): void {
        if (!this._press.owns(event) || !this._drag) return;
        this._press.move();
        this._dragging.set(true);
        const at = this._fractionAt(event);
        const drag = this._drag;
        if (drag.type === 'tie') {
            const value = this._valueAt(at);
            if (value === drag.at) return;
            const index = value < drag.at ? 0 : 1;
            this._drag = { type: 'thumb', index, offset: 0 };
            this._pressed.set(index);
            this._raised.set(index);
            this._inputs()[index]?.nativeElement.focus({ preventScroll: true });
            this._setThumb(index, value);
        } else if (drag.type === 'thumb') {
            this._setThumb(drag.index, this._valueAt(at - drag.offset));
        } else {
            const [min, max, step] = [this.min(), this.max(), this._step()];
            const [start = min, end = max] = drag.values;
            // Moved by whole steps, and stopped at the track's ends, the span kept.
            const delta = Math.round(((at - drag.from) * (max - min)) / step) * step;
            const shift = clamp(delta, min - start, max - end);
            this._setValues([start + shift, end + shift]);
        }
    }

    /** Ends a press: released, cancelled, or capture lost. */
    protected _onPointerUp(event: PointerEvent): void {
        if (this._press.owns(event)) this._cancelPress();
    }

    protected _cancelPress(): void {
        if (!this._press.active) return;
        const changed = !sameValues(this._valuesBeforeDrag, this._values());
        this._press.end();
        this._drag = null;
        this._pressed.set(null);
        this._dragging.set(false);
        this._fillPressed.set(false);
        if (changed) this._commit();
    }

    /** What a press moves: the thumb under it, the fill, or the nearer thumb. */
    private _dragFor(at: number, value: number): Drag {
        const thumbs = this._thumbs();
        const length = this._railLengthNow();
        const knob = this._knobSize() || 20;
        const reach = Math.max(knob, this._haloSize());
        const near = (thumb: ThumbView) => Math.abs(at - thumb.fraction) * length <= reach / 2;
        const onKnob = (thumb: ThumbView) => Math.abs(at - thumb.fraction) * length <= knob / 2;
        const [first, last] = [thumbs[0], thumbs.slice(-1)[0]];
        if (thumbs.length === 2 && first && last) {
            if (first.value === last.value && (onKnob(first) || value === first.value)) {
                return { type: 'tie', at: first.value };
            }
            // Within both halos, the nearer; at a tie of distance, the end, drawn on top.
            const grabbed = [last, first]
                .filter(near)
                .sort(
                    (one, other) => Math.abs(at - one.fraction) - Math.abs(at - other.fraction)
                )[0];
            if (grabbed) {
                return { type: 'thumb', index: grabbed.index, offset: at - grabbed.fraction };
            }
            if (this.draggableRange() && at > first.fraction && at < last.fraction) {
                return { type: 'fill', from: at, values: this._values() };
            }
            // At or past a thumb, that one; between, the nearer.
            if (value <= first.value) return { type: 'thumb', index: 0, offset: 0 };
            if (value >= last.value) return { type: 'thumb', index: 1, offset: 0 };
            const index = Math.abs(value - first.value) <= Math.abs(value - last.value) ? 0 : 1;
            return { type: 'thumb', index, offset: 0 };
        }
        if (first && near(first)) return { type: 'thumb', index: 0, offset: at - first.fraction };
        return { type: 'thumb', index: 0, offset: 0 };
    }

    private _railLengthNow(): number {
        if (!this._press.active) return this._railLength();
        const rect = this._press.measured().rect;
        return this._vertical() ? rect.height : rect.width;
    }

    /** Position of the pointer along the track, from 0 to 1. */
    private _fractionAt(event: PointerEvent): number {
        const { rect, rtl } = this._press.measured();
        let along = this._vertical()
            ? (rect.bottom - event.clientY) / (rect.height || 1)
            : (event.clientX - rect.left) / (rect.width || 1);
        if (rtl && !this._vertical()) along = 1 - along;
        return clamp(along, 0, 1);
    }

    /** Value at a fraction of the track, on the step grid. */
    private _valueAt(fraction: number): number {
        const [min, max] = [this.min(), this.max()];
        return snapToStep(min + fraction * (max - min), min, max, this._step());
    }
}
