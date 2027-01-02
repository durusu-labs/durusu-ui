import { NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    DestroyRef,
    DOCUMENT,
    ElementRef,
    forwardRef,
    inject,
    input,
    isDevMode,
    LOCALE_ID,
    model,
    numberAttribute,
    signal,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { NG_VALUE_ACCESSOR } from '@angular/forms';
import { IdGenerator } from '@durusu/base/a11y';
import { numberWriter } from '@durusu/base/meter';
import { FitText } from '@durusu/base/observers';
import {
    keyedSliderValue,
    CentredGlyph,
    SliderBase,
    SliderPress,
    WheelStepper
} from '@durusu/base/slider';
import {
    clamp,
    devWarning,
    fractionOf,
    resolveStyle,
    optionalBooleanAttribute,
    roundTo,
    finiteNumberOr
} from '@durusu/base/utils';
import { connectToField, joinIds } from '@durusu/ui/field';
import { Size, classMap, sizeAttribute } from '@durusu/ui/common';
import { injectRadialSliderConfig } from './radial-slider-config';
import { unnamedRadialSliderWarning } from './radial-slider-errors';
import {
    RadialSliderIcon,
    RadialSliderThumb,
    RadialSliderThumbContext,
    RadialSliderThumbIcon,
    RadialSliderTrack,
    RadialSliderTrackContext
} from './radial-slider-slots';
import { RadialSliderDisplayFn, RadialSliderUnitFn } from './radial-slider-types';

/** Format of a value with no `displayWith`. */
const NUMBER_FORMAT = { maximumFractionDigits: 2 };

/** Values a boolean input takes: a binding, or a static attribute's string. */
type BooleanInput = boolean | string | null | undefined;

/** Sweep in degrees when the stylesheet gives none. */
const DEFAULT_SWEEP = 270;

/** Sweep token as the stylesheet writes it, resolved against the dial to read pointer angles. */
const RADIAL_SLIDER_SWEEP = 'var(--duc-radial-slider-sweep, 270)';

/** Distance from the centre, in pixels, within which no angle is read. */
const DEAD_ZONE = 4;

/** Dial's centre and sweep, measured for a press. */
interface DialLayout {
    readonly centerX: number;
    readonly centerY: number;
    readonly sweep: number;
}

/** A press under way: where the thumb is held, its grab offset and its starting value. */
interface RadialSliderDrag {
    readonly offset: number;
    at: number;
    readonly from: number;
}

/** Component that picks a bounded number on a dial. */
@Component({
    selector: 'durusu-radial-slider',
    imports: [CentredGlyph, FitText, NgTemplateOutlet],
    exportAs: 'durusuRadialSlider',
    templateUrl: './radial-slider.html',
    styleUrl: './radial-slider.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        '[style.--_radial-slider-from]': '_fill().from',
        '[style.--_radial-slider-to]': '_fill().to',
        '[style.--_radial-slider-at]': '_fill().at',
        // The dial carries these; on the host they would name it twice.
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null',
        '[attr.aria-describedby]': 'null',
        '[attr.tabindex]': 'null'
    },
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => RadialSlider), multi: true }
    ]
})
export class RadialSlider extends SliderBase<number> {
    protected readonly _selector = 'durusu-radial-slider';
    private readonly _config = injectRadialSliderConfig();
    private readonly _locale = inject(LOCALE_ID);
    private readonly _document = inject(DOCUMENT);
    private readonly _dial = viewChild.required<ElementRef<HTMLElement>>('dial');
    private readonly _thumb = viewChild.required<ElementRef<HTMLElement>>('thumb');

    /** Thumb drawn by the page, in place of the disc. */
    protected readonly _thumbTemplate = contentChild(RadialSliderThumb);

    /** Icon the page draws on the disc. */
    protected readonly _thumbIconTemplate = contentChild(RadialSliderThumbIcon);

    /** Value of the radial slider, shown on the nearest step. Changes at every drag or key step. */
    readonly value = model<number>(0);

    /** Icon the page draws in the middle of the dial, in place of the value. */
    protected readonly _iconTemplate = contentChild(RadialSliderIcon);

    /** Function that returns the value's text. Defaults to the number, in the app's locale. */
    readonly displayWith = input<RadialSliderDisplayFn | null>(null);

    /** Unit written and said after the value, or a function that returns it from the value. */
    readonly unit = input<string | RadialSliderUnitFn | null>(null);

    /** Text spoken in place of the value and its unit, such as "Fan speed high". */
    readonly valueText = input<string | undefined>(undefined);

    /** Visible label under the dial, which also names it. */
    readonly label = input<string | undefined>(undefined);

    /** Size of the dial. Defaults to the config's. */
    readonly size = input<Size | undefined, Size | null | undefined>(undefined, {
        transform: sizeAttribute
    });

    /** Whether the wheel turns the focused radial slider. Defaults to the config's. */
    readonly wheel = input<boolean | undefined, BooleanInput>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Tab index of the dial. */
    readonly tabIndex = input(0, { transform: finiteNumberOr(0) });

    /** Field around the radial slider, if any. The dial names itself with the field's label. */
    private readonly _field = connectToField({
        id: computed(() => null),
        labelable: false,
        disabled: this._disabled,
        required: this._form.required,
        errorState: this.errorState,
        errors: this._form.binding.errors,
        focus: () => {
            this.focus();
        }
    });

    /** Own descriptions, then the field's hints or errors. */
    protected readonly _describedBy = computed(() =>
        joinIds(this.ariaDescribedby(), this._field?.describedBy())
    );

    /** What the thumb's template is given. */
    protected readonly _thumbContext = computed<RadialSliderThumbContext>(() => ({
        $implicit: this._value(),
        pressed: this._pressed()
    }));

    /** Whether the thumb is pressed. */
    protected readonly _pressed = signal(false);

    /** Drag under way; the thumb and arc follow the pointer with no transition. */
    protected readonly _dragging = signal(false);

    protected readonly _labelId = `${inject(IdGenerator).nextId('duc-radial-slider')}-label`;

    protected readonly _min = computed(() => this.min());
    protected readonly _max = computed(() => Math.max(this.min(), this.max()));
    private readonly _range = computed(() => ({ min: this._min(), max: this._max() }));

    /** Value on a step, within the range. */
    protected readonly _value = computed(() =>
        this._snap(numberAttribute(this.value(), this._min()))
    );

    private readonly _writeNumber = numberWriter(NUMBER_FORMAT, this._locale);

    /** Writes a value, with `displayWith` if it is set. */
    private readonly _write = computed(
        (): RadialSliderDisplayFn =>
            this.displayWith() ?? (value => this._writeNumber(value, this._range()))
    );

    /** Gets the unit of a value. */
    private readonly _unitOf = computed((): RadialSliderUnitFn => {
        const unit = this.unit();
        return typeof unit === 'function' ? unit : () => unit ?? '';
    });
    protected readonly _writtenValue = computed(() => this._write()(this._value()));
    protected readonly _ariaValueText = computed(() => {
        const unit = this._unitOf()(this._value());
        const written = this._writtenValue();
        return this.valueText() || (unit ? `${written} ${unit}` : written);
    });
    /** The value's line, then those of the range's ends, which hold its width. */
    protected readonly _lines = computed(() => {
        const range = this._range();
        const write = this._write();
        const unitOf = this._unitOf();
        return [this._value(), range.min, range.max].map(value => ({
            value: write(value),
            unit: unitOf(value)
        }));
    });
    protected readonly _labelledBy = computed(
        () =>
            joinIds(this.ariaLabelledby(), this._field?.labelId()) ||
            (this.label() ? this._labelId : null)
    );

    /** Ends of the fill as shares of the range: the origin, or `min`, and the value. */
    protected readonly _fill = computed(() => {
        const range = this._range();
        const at = fractionOf(this._value(), range.min, range.max);
        const origin = this.origin();
        const from = origin === undefined ? 0 : fractionOf(origin, range.min, range.max);
        return { from: Math.min(from, at), to: Math.max(from, at), at };
    });

    /** Track drawn by the page, in place of the track and its fill. */
    protected readonly _trackTemplate = contentChild(RadialSliderTrack);

    /** What the track's template is given. */
    protected readonly _trackContext = computed<RadialSliderTrackContext>(() => ({
        $implicit: {
            start: roundTo(this._fill().from * 100, 2),
            end: roundTo(this._fill().to * 100, 2),
            disabled: this._disabled(),
            invalid: this.errorState()
        }
    }));

    protected readonly _hostClasses = computed(() => {
        const size = this.size() ?? this._config.size;
        const fill = this._fill();
        return classMap({
            block: 'duc-radial-slider',
            modifiers: [
                size,
                ['disabled', this._disabled()],
                ['readonly', this._readonly()],
                ['invalid', this.errorState()],
                ['pressed', this._pressed()],
                ['dragging', this._dragging()],
                ['pointer-focus', this._pointerFocus()],
                ['custom-thumb', !!this._thumbTemplate()],
                ['with-icon', !!this._iconTemplate()],
                // Parts with no length, so their round ends draw no dot.
                ['empty', fill.to <= fill.from],
                ['from-start', fill.from <= 0],
                ['to-end', fill.to >= 1]
            ]
        });
    });

    /** Press under way, measured against the dial's centre. */
    protected readonly _press = new SliderPress<DialLayout>(() => {
        const rect = this._dial().nativeElement.getBoundingClientRect();
        return {
            centerX: rect.left + rect.width / 2,
            centerY: rect.top + rect.height / 2,
            sweep: this._sweep()
        };
    });
    private _drag: RadialSliderDrag | null = null;
    private readonly _wheel = new WheelStepper();

    constructor() {
        super();
        const destroyRef = inject(DestroyRef);
        afterNextRender(() => {
            // Not passive: a focused radial slider takes the wheel from the page.
            const dial = this._dial().nativeElement;
            const onWheel = (event: WheelEvent) => this._onWheel(event);
            dial.addEventListener('wheel', onWheel, { passive: false });
            destroyRef.onDestroy(() => dial.removeEventListener('wheel', onWheel));
        });
        if (isDevMode()) {
            afterNextRender(() => {
                if (!this.label() && !this.ariaLabel() && !this._labelledBy()) {
                    devWarning(unnamedRadialSliderWarning());
                }
            });
        }
    }

    /** Focuses the dial. */
    focus(options?: FocusOptions): void {
        this._dial().nativeElement.focus(options);
    }

    /** @docs-private */
    writeValue(value: unknown): void {
        this.value.set(numberAttribute(value, this._min()));
    }

    protected _onKeydown(event: KeyboardEvent): void {
        this._noteKey(event);
        const next = keyedSliderValue(event, this._value(), this._min(), this._max(), this._step());
        if (next === null) return;
        event.preventDefault();
        if (this._interactive()) this._setValue(next, true);
    }

    protected _onBlur(): void {
        // Leaving and returning to the window refocuses the dial as focus-visible,
        // so a press's focus is kept through it.
        const dial = this._dial().nativeElement;
        const windowBlur = this._document.activeElement === dial || !this._document.hasFocus();
        if (!windowBlur) this._pointerFocus.set(false);
        this._onTouched();
    }

    protected _onPointerDown(event: PointerEvent): void {
        if (!this._interactive() || !this._press.start(event)) return;
        // No text selection, and no focus from the press itself.
        event.preventDefault();
        this._pointerFocus.set(true);
        this._dial().nativeElement.focus({ preventScroll: true });
        const value = this._value();
        const at = fractionOf(value, this._range().min, this._range().max);
        const pressed = this._fractionAt(event);
        // Grabbed on the thumb, it keeps its offset; off it, it animates to the pointer.
        const offset = pressed !== null && this._onThumb(event) ? pressed - at : 0;
        this._drag = { offset, at, from: value };
        this._pressed.set(true);
        if (pressed !== null && offset === 0) this._moveTo(pressed);
    }

    protected _onPointerMove(event: PointerEvent): void {
        const drag = this._drag;
        if (!drag || !this._press.owns(event)) return;
        this._press.move();
        this._dragging.set(true);
        const pointed = this._fractionAt(event);
        if (pointed === null) return;
        this._moveTo(clamp(pointed - drag.offset, 0, 1));
    }

    protected _onPointerUp(event: PointerEvent): void {
        if (this._press.owns(event)) this._cancelPress();
    }

    protected _cancelPress(): void {
        const drag = this._drag;
        if (!drag) return;
        this._press.end();
        this._drag = null;
        this._pressed.set(false);
        this._dragging.set(false);
        if (this._value() !== drag.from) this.valueCommit.emit(this._value());
    }

    /** Moves a press to a share of the range. Across the gap, the thumb holds the nearer end. */
    private _moveTo(at: number): void {
        const drag = this._drag;
        if (!drag) return;
        const next = Math.abs(at - drag.at) > 0.5 ? (drag.at < 0.5 ? 0 : 1) : at;
        drag.at = next;
        const range = this._range();
        this._setValue(range.min + next * (range.max - range.min), false);
    }

    /** Returns the share of the range at the pointer's angle, or `null` at the centre. */
    private _fractionAt(event: PointerEvent): number | null {
        const { centerX, centerY, sweep } = this._press.measured();
        const deltaX = event.clientX - centerX;
        const deltaY = event.clientY - centerY;
        if (Math.hypot(deltaX, deltaY) < DEAD_ZONE) return null;
        // Degrees clockwise from three o'clock, as screen y runs down.
        const angle = (Math.atan2(deltaY, deltaX) * 180) / Math.PI;
        const start = 90 + (360 - sweep) / 2;
        const along = (((angle - start) % 360) + 360) % 360;
        if (along <= sweep) return along / sweep;
        return along < sweep + (360 - sweep) / 2 ? 1 : 0;
    }

    /** Whether a press landed on the thumb. */
    private _onThumb(event: PointerEvent): boolean {
        const rect = this._thumb().nativeElement.getBoundingClientRect();
        const radius = rect.width / 2;
        const deltaX = event.clientX - (rect.left + radius);
        const deltaY = event.clientY - (rect.top + rect.height / 2);
        return radius > 0 && Math.hypot(deltaX, deltaY) <= radius;
    }

    /** Sweep the stylesheet draws, in degrees from 90 to 360. */
    private _sweep(): number {
        const sweep = parseFloat(
            resolveStyle(this._dial().nativeElement, 'flex-grow', RADIAL_SLIDER_SWEEP)
        );
        return Number.isFinite(sweep) ? clamp(sweep, 90, 360) : DEFAULT_SWEEP;
    }

    private _onWheel(event: WheelEvent): void {
        if (!(this.wheel() ?? this._config.wheel) || !this._interactive()) return;
        if (this._document.activeElement !== this._dial().nativeElement) return;
        // Kept from the page even while a trackpad's small moves add up to a step.
        event.preventDefault();
        const steps = this._wheel.steps(event);
        if (steps) this._setValue(this._value() + steps * this._step(), true);
    }

    /** Snaps a value, and notifies the form and listeners when it moved. */
    private _setValue(raw: number, commit: boolean): void {
        const next = this._snap(raw);
        if (next === this._value()) return;
        this.value.set(next);
        this._onChange(next);
        if (commit) this.valueCommit.emit(next);
    }
}
