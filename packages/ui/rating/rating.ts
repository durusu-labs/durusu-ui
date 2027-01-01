import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    DestroyRef,
    Directive,
    effect,
    ElementRef,
    forwardRef,
    inject,
    Injector,
    input,
    InputSignal,
    InputSignalWithTransform,
    isDevMode,
    LOCALE_ID,
    model,
    ModelSignal,
    output,
    OutputEmitterRef,
    PLATFORM_ID,
    Signal,
    signal,
    TemplateRef,
    untracked,
    viewChildren,
    ViewEncapsulation
} from '@angular/core';
import { formatNumber, isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { hasModifierKey, IdGenerator, isFocusStranded } from '@durusu/base/a11y';
import { getDirection } from '@durusu/base/bidi';
import { controlForm, ShowErrors } from '@durusu/base/forms';
import { clamp, devWarning, optionalBooleanAttribute, roundTo } from '@durusu/base/utils';
import { connectToField, joinIds } from '@durusu/ui/field';
import { Size, classMap } from '@durusu/ui/common';
import { injectRatingConfig, injectRatingLabels } from './rating-config';
import { exactInputWarning, ratingMaxWarning, unnamedRatingWarning } from './rating-errors';
import {
    RatingPrecision,
    RatingStarContext,
    RatingStarLabel,
    RatingValueText
} from './rating-types';

/** Values a boolean input takes: a binding, or a static attribute's string. */
type BooleanInput = boolean | string | null | undefined;

/** Fill state of a star. */
type StarState = 'full' | 'partial' | 'empty';

/** A star as drawn and read. */
interface StarView {
    readonly index: number;
    /** Filled share, from 0 to 100. */
    readonly fill: number;
    readonly state: StarState;
    /** Whether the star is in the previewed score. */
    readonly previewed: boolean;
    readonly context: RatingStarContext;
}

/** A radio: one star, or one half of a star from its inline start. */
interface RadioView {
    /** Index among the radios, from 0. */
    readonly index: number;
    /** Star it is part of, and its part index in that star, from 0. */
    readonly star: number;
    readonly part: number;
    /** Score it chooses: the end of its part. */
    readonly score: number;
    /** Whether it is its star's first or last part, whose hit area takes half the gap. */
    readonly first: boolean;
    readonly last: boolean;
    /** Whether the value is exactly its score. */
    readonly checked: boolean;
    /** Whether it is the radio Tab reaches. */
    readonly tabbable: boolean;
    readonly label: string;
}

/** Radios per star for each precision. `exact` takes input as whole stars. */
const DIVISIONS: Record<RatingPrecision, number> = { full: 1, half: 2, exact: 1 };

/** Tolerance that absorbs float error (2.3 × 4 is 9.199…) before counting parts. */
const EPSILON = 1e-9;

/** Path of the star in a 24 by 24 box, centred; its round joins come from the stroke. */
const STAR_PATH =
    'M12 2.774 14.878 9.013 21.701 9.822 16.656 14.487 17.995 21.226 12 17.87 6.005 21.226 ' +
    '7.344 14.487 2.299 9.822 9.122 9.013Z';

/** Horizontal extent of the star's shape in its box, which a partial fill is a share of. */
const STAR_START = 2.299;
const STAR_END = 21.701;

/** Modifier keys, which alone don't count as keyboard use. */
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'OS']);

/** Returns a held value: a finite number of 0 or more. */
function toValue(value: unknown): number {
    const number = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(number) ? Math.max(0, number) : 0;
}

/** Returns how much of the star at `index` a value fills, from 0 to 100. */
function starFill(index: number, value: number): number {
    return Math.round(clamp(value - index, 0, 1) * 10000) / 100;
}

/** Marks an `<ng-template>` as the rating's star, given a `RatingStarContext` as `let-star`. */
@Directive({ selector: 'ng-template[ratingStar]' })
export class RatingStar {
    /** @docs-private */
    readonly template = inject<TemplateRef<RatingStarContext>>(TemplateRef);

    /** Types `let-star` in the template. */
    static ngTemplateContextGuard(
        _directive: RatingStar,
        _context: unknown
    ): _context is RatingStarContext {
        return true;
    }
}

/** Component that captures or shows a score out of a small number of stars. */
@Component({
    selector: 'durusu-rating',
    exportAs: 'durusuRating',
    imports: [NgTemplateOutlet],
    templateUrl: './rating.html',
    styleUrl: './rating.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class]': '_hostClasses()',
        '[style.--_rating-count]': '_max()',
        '[style.--_parts]': '_divisions()',
        '[attr.role]': "_readonly() ? 'img' : 'radiogroup'",
        '[attr.aria-label]': '_hostLabel()',
        '[attr.aria-labelledby]': '_hostLabelledby()',
        '[attr.aria-describedby]': '_describedBy()',
        '[attr.aria-disabled]': '(!_readonly() && _disabled()) || null',
        '[attr.aria-required]': '(!_readonly() && _form.required()) || null',
        '[attr.aria-invalid]': '(!_readonly() && errorState()) || null',
        '(focusin)': '_onFocusIn($event)',
        '(focusout)': '_onFocusOut($event)',
        '(pointerdown)': '_keyboard.set(false)'
    },
    providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Rating), multi: true }]
})
export class Rating implements ControlValueAccessor {
    private readonly _config = injectRatingConfig();
    private readonly _labels = injectRatingLabels();
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _locale = inject(LOCALE_ID);
    private readonly _items = viewChildren<ElementRef<HTMLElement>>('item');

    /**
     * Prefix of this rating's IDs.
     * @docs-private
     */
    protected readonly _id: string = inject(IdGenerator).nextId('duc-rating');

    /** Score, from 0 (none) to `max`. Two-way: `[(value)]`. */
    readonly value: ModelSignal<number> = model(0);

    /** Emits the score the pointer previews, and `0` when the preview ends. */
    readonly previewChange: OutputEmitterRef<number> = output<number>();

    /** Number of stars, a whole number of at least 1. Defaults to the config's. */
    readonly max: InputSignalWithTransform<number | undefined, unknown> = input<
        number | undefined,
        unknown
    >(undefined, {
        transform: (value: unknown) => {
            if (value == null || value === '') return undefined;
            const number = Number(value);
            const whole = Number.isFinite(number) ? Math.max(1, Math.floor(number)) : undefined;
            if (isDevMode() && whole !== number) {
                devWarning(ratingMaxWarning(value, whole ?? this._config.max));
            }
            return whole;
        }
    });

    /** Input precision: `full` or `half` stars. `exact` is for read-only ratings. */
    readonly precision: InputSignal<RatingPrecision | undefined> = input<
        RatingPrecision | undefined
    >();

    /** Size of the stars. Defaults to the config's. */
    readonly size: InputSignal<Size | undefined> = input<Size | undefined>();

    /** Whether the value shows as a number beside the stars. Defaults to the config's. */
    readonly showValue: InputSignalWithTransform<boolean | undefined, BooleanInput> = input<
        boolean | undefined,
        BooleanInput
    >(undefined, { transform: optionalBooleanAttribute });

    /** Whether the rating is disabled. */
    readonly disabled: InputSignalWithTransform<boolean, unknown> = input(false, {
        transform: booleanAttribute
    });

    /** Whether the rating only shows its value, as an image with fractional stars. */
    readonly readonly: InputSignalWithTransform<boolean, unknown> = input(false, {
        transform: booleanAttribute
    });

    /** Whether choosing the current score again clears it. Defaults to the config's. */
    readonly resettable: InputSignalWithTransform<boolean | undefined, BooleanInput> = input<
        boolean | undefined,
        BooleanInput
    >(undefined, { transform: optionalBooleanAttribute });

    /** When an invalid rating shows its errors. Defaults to the forms config's. */
    readonly showErrors: InputSignal<ShowErrors | undefined> = input<ShowErrors>();

    /** Whether the invalid state shows, whatever the form says. Unset, the form decides. */
    readonly errorStateInput: InputSignalWithTransform<boolean | undefined, BooleanInput> = input<
        boolean | undefined,
        BooleanInput
    >(undefined, {
        // `errorState` is the merged state read back, so the input takes another name.
        // eslint-disable-next-line @angular-eslint/no-input-rename
        alias: 'errorState',
        transform: optionalBooleanAttribute
    });

    /** Accessible name of the rating. Read-only, the value is read after it. */
    readonly ariaLabel: InputSignal<string | undefined> = input<string | undefined>(undefined, {
        alias: 'aria-label'
    });

    /** ID of the element that names the rating. */
    readonly ariaLabelledby: InputSignal<string | undefined> = input<string | undefined>(
        undefined,
        { alias: 'aria-labelledby' }
    );

    /** IDs of the elements that describe the rating. */
    readonly ariaDescribedby: InputSignal<string | undefined> = input<string | undefined>(
        undefined,
        { alias: 'aria-describedby' }
    );

    /** Function that names each radio by its score. Defaults to the labels' `star`. */
    readonly starLabel: InputSignal<RatingStarLabel | undefined> = input<
        RatingStarLabel | undefined
    >();

    /** Function that words a read-only rating's value. Defaults to the labels' `value`. */
    readonly valueText: InputSignal<RatingValueText | undefined> = input<
        RatingValueText | undefined
    >();

    /** Projected `<ng-template ratingStar>`, drawn in place of the built-in star. */
    private readonly _customStar = contentChild(RatingStar);

    private readonly _formDisabled = signal(false);

    /**
     * Form control state merged with the inputs.
     * @docs-private
     */
    protected readonly _form = controlForm({
        showErrors: this.showErrors,
        errorState: this.errorStateInput,
        disabled: this.disabled,
        readonly: this.readonly
    });

    /** Whether it shows as invalid: `errorState`, else the form's, by `showErrors`. */
    readonly errorState: Signal<boolean> = this._form.errorState;

    /** @docs-private */
    readonly _disabled: Signal<boolean> = computed(
        () => this._form.disabled() || this._formDisabled()
    );

    /** @docs-private */
    readonly _readonly: Signal<boolean> = this._form.readonly;

    /** Field around the rating, if any. The rating names itself with the field's label. */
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

    /** Own names, then the field's label. */
    protected readonly _labelledBy = computed(() =>
        joinIds(this.ariaLabelledby(), this._field?.labelId())
    );

    /** Own descriptions, then the field's hints or errors. */
    protected readonly _describedBy = computed(() =>
        joinIds(this.ariaDescribedby(), this._field?.describedBy())
    );

    private readonly _interactive = computed(() => !this._disabled() && !this._readonly());

    /** @docs-private */
    readonly _max: Signal<number> = computed(() => this.max() ?? this._config.max);

    private readonly _resettable = computed(() => this.resettable() ?? this._config.resettable);

    protected readonly _showValue = computed(() => this.showValue() ?? this._config.showValue);

    /** Value as drawn, within range. */
    private readonly _value = computed(() => clamp(toValue(this.value()), 0, this._max()));

    /** Score under the pointer, 0 when none. */
    private readonly _hovered = signal(0);

    /** Whether a score is previewed. The current one counts, so halves don't flicker. */
    protected readonly _previewing = computed(() => this._hovered() > 0);

    /** Radios per star, by precision. */
    private readonly _divisions = computed(
        () => DIVISIONS[this.precision() ?? this._config.precision]
    );

    /** Focused star, and whether by keyboard, which shows the ring. */
    protected readonly _focused = signal<number | null>(null);
    protected readonly _keyboard = signal(false);

    protected readonly _template = computed(() => this._customStar()?.template ?? null);

    protected readonly _stars: Signal<StarView[]> = computed(() => {
        const previewing = this._previewing();
        const shown = previewing ? this._hovered() : this._value();
        return Array.from({ length: this._max() }, (_, index): StarView => {
            const fill = starFill(index, shown);
            const context = { fill, index, previewed: previewing && fill > 0 } as RatingStarContext;
            context.$implicit = context;
            return {
                index,
                fill,
                state: fill === 100 ? 'full' : fill === 0 ? 'empty' : 'partial',
                previewed: context.previewed,
                context
            };
        });
    });

    protected readonly _radios: Signal<RadioView[]> = computed(() => {
        const max = this._max();
        const parts = this._divisions();
        const value = this._value();
        const label = this.starLabel() ?? this._labels.star;
        // Tab reaches the checked radio, else the part the value is in, else the first.
        const scaled = value * parts;
        const whole = Math.abs(scaled - Math.round(scaled)) < EPSILON;
        const tabStop =
            whole && scaled > 0.5 ? Math.round(scaled) - 1 : Math.max(0, Math.ceil(scaled) - 1);
        return Array.from({ length: max * parts }, (_, index): RadioView => {
            const score = (index + 1) / parts;
            const part = index % parts;
            return {
                index,
                star: Math.floor(index / parts),
                part,
                score,
                first: part === 0,
                last: part === parts - 1,
                checked: Math.abs(value - score) < EPSILON,
                tabbable: index === tabStop,
                label: label(score, max)
            };
        });
    });

    /** Value as a number: "4.2". */
    protected readonly _valueNumber = computed(() =>
        // Follows the preview, so it says which half a click chooses.
        formatNumber(this._hovered() || this._value(), this._locale, '1.0-2')
    );

    /** Value in words for a read-only rating: "4.2 out of 5". */
    protected readonly _valueWords = computed(() =>
        // An average is read to the hundredth the stars show, not to its last decimal.
        (this.valueText() ?? this._labels.value)(roundTo(this._value(), 2), this._max())
    );

    protected readonly _hostLabel = computed(() => {
        if (!this._readonly()) return this._labelledBy() ? null : (this.ariaLabel() ?? null);
        if (this._labelledBy()) return null;
        const label = this.ariaLabel();
        return label ? `${label}: ${this._valueWords()}` : this._valueWords();
    });

    protected readonly _hostLabelledby = computed(() => {
        const labelledby = this._labelledBy();
        if (!labelledby) return null;
        // An image reads its value after its label.
        return this._readonly() ? `${labelledby} ${this._id}-value` : labelledby;
    });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-rating',
            modifiers: [
                this.size() ?? this._config.size,
                ['custom-star', !!this._template()],
                ['previewing', this._previewing()],
                ['focus-visible', this._focused() !== null && this._keyboard()],
                ['disabled', this._disabled()],
                ['readonly', this._readonly()],
                ['invalid', this.errorState()]
            ]
        })
    );

    /**
     * ID of a partial star's gradient.
     * @docs-private
     */
    protected _gradient(star: StarView): string {
        return `${this._id}-star-${String(star.index)}`;
    }

    protected readonly _starPath = STAR_PATH;
    protected readonly _starStart = STAR_START;
    protected readonly _starEnd = STAR_END;

    private _onChange: (value: number) => void = () => undefined;
    private _onTouched: () => void = () => undefined;

    /** @docs-private */
    writeValue(value: unknown): void {
        this.value.set(toValue(value));
    }

    /** @docs-private */
    registerOnChange(callback: (value: number) => void): void {
        this._onChange = callback;
    }

    /** @docs-private */
    registerOnTouched(callback: () => void): void {
        this._onTouched = callback;
    }

    /** @docs-private */
    setDisabledState(disabled: boolean): void {
        this._formDisabled.set(disabled);
    }

    /** Focuses the radio Tab reaches. */
    focus(options?: FocusOptions): void {
        const index = this._radios().find(radio => radio.tabbable)?.index ?? 0;
        this._items()[index]?.nativeElement.focus(options);
    }

    constructor() {
        const destroyRef = inject(DestroyRef);
        const injector = inject(Injector);

        // Native listeners, so zoneless apps don't run change detection on every pointer move.
        // Pointer events tell a finger from a mouse, which matters since a tap has no hover.
        const browser = isPlatformBrowser(inject(PLATFORM_ID));
        afterNextRender(() => {
            if (!browser) return;
            const listeners = new AbortController();
            destroyRef.onDestroy(() => listeners.abort());
            const options = { signal: listeners.signal };
            this._host.addEventListener(
                'pointermove',
                event => this._onPointerMove(event),
                options
            );
            this._host.addEventListener('pointerleave', () => this._onPointerLeave(), options);
        });

        // A value over `max` is brought into range and reported, so the form never holds an
        // unshowable score.
        effect(() => {
            const max = this._max();
            const value = this.value();
            if (toValue(value) <= max) return;
            untracked(() => {
                this.value.set(max);
                this._onChange(max);
            });
        });

        effect(() => {
            if (!this._interactive()) untracked(() => this._clearPreview());
        });

        // A smaller `max` or a coarser precision can take the focused radio away.
        effect(() => {
            this._radios();
            if (untracked(this._focused) === null) return;
            afterNextRender(
                () => {
                    if (isFocusStranded(this._host.ownerDocument)) this.focus();
                },
                { injector }
            );
        });

        if (isDevMode()) {
            effect(() => {
                const exact = (this.precision() ?? this._config.precision) === 'exact';
                if (exact && !this._readonly()) {
                    untracked(() => devWarning(exactInputWarning(), this._host));
                }
            });
            afterNextRender(() => {
                const named = !!this.ariaLabel() || !!this._labelledBy();
                if (!named && !this._readonly()) devWarning(unnamedRatingWarning(), this._host);
            });
        }
    }

    /** Score a click chose and the value it left, so the resting pointer doesn't repaint it. */
    private _justChosen: { score: number; value: number } | null = null;

    private _onPointerMove(event: PointerEvent): void {
        // A finger can't hover; the click decides.
        if (!this._interactive() || event.pointerType === 'touch') return;
        const item =
            event.target instanceof Element ? event.target.closest('.duc-rating__item') : null;
        const index = Number(item?.getAttribute('data-index'));
        if (!item || !Number.isInteger(index)) return;
        const score = this._scoreOf(index);
        const chosen = this._justChosen;
        if (chosen?.score === score && chosen.value === this._value()) return;
        this._justChosen = null;
        if (score === this._hovered()) return;
        this._hovered.set(score);
        this.previewChange.emit(score);
    }

    private _onPointerLeave(): void {
        this._justChosen = null;
        this._clearPreview();
    }

    protected _onRadioClick(index: number): void {
        if (!this._interactive()) return;
        const score = this._scoreOf(index);
        this._choose(score);
        this._justChosen = { score, value: this._value() };
        this._clearPreview();
    }

    private _clearPreview(): void {
        if (this._hovered() === 0) return;
        this._hovered.set(0);
        this.previewChange.emit(0);
    }

    protected _onKeydown(event: KeyboardEvent): void {
        // With Control, Alt or Meta held, the key is the browser's or the page's.
        if (hasModifierKey(event, 'ctrlKey', 'altKey', 'metaKey')) return;
        if (!MODIFIER_KEYS.has(event.key)) this._keyboard.set(true);
        const index = this._indexOf(event.target);
        if (index === null || !this._interactive()) return;

        if (event.key === ' ') {
            event.preventDefault();
            // Held down, it would choose and clear in turn.
            if (!event.repeat) this._choose(this._scoreOf(index));
            this._clearPreview();
            return;
        }
        if ((event.key === 'Backspace' || event.key === 'Delete') && this._resettable()) {
            event.preventDefault();
            this._set(0);
            this._clearPreview();
            return;
        }

        // Counted in parts, so half precision steps by halves.
        const parts = this._divisions();
        const scaled = this._value() * parts;
        const last = this._max() * parts;
        const rtl = getDirection(this._host) === 'rtl';
        const next = Math.min(last, Math.floor(scaled + EPSILON) + 1);
        const previous = Math.max(1, Math.ceil(scaled - EPSILON) - 1);
        const counts: Record<string, number> = {
            ArrowDown: next,
            ArrowUp: previous,
            ArrowRight: rtl ? previous : next,
            ArrowLeft: rtl ? next : previous,
            PageUp: Math.min(last, Math.floor(scaled + EPSILON) + parts),
            PageDown: Math.max(1, Math.ceil(scaled - EPSILON) - parts),
            Home: 1,
            End: last
        };
        const count = counts[event.key];
        if (count === undefined) return;
        event.preventDefault();
        this._set(count / parts);
        // The stars show the score the keys chose, not the one under a resting pointer.
        this._clearPreview();
        this._items()[count - 1]?.nativeElement.focus();
    }

    protected _onFocusIn(event: FocusEvent): void {
        const index = this._indexOf(event.target);
        // The ring goes round the radio's star.
        this._focused.set(index === null ? null : Math.floor(index / this._divisions()));
        if (
            index !== null &&
            event.target instanceof Element &&
            event.target.matches(':focus-visible')
        ) {
            this._keyboard.set(true);
        }
    }

    /** Marks touched when focus leaves the stars, as a native input on blur. */
    protected _onFocusOut(event: FocusEvent): void {
        this._focused.set(null);
        if (event.relatedTarget instanceof Node && this._host.contains(event.relatedTarget)) return;
        this._clearPreview();
        this._onTouched();
    }

    private _indexOf(target: EventTarget | null): number | null {
        if (!(target instanceof Element) || !target.classList.contains('duc-rating__item')) {
            return null;
        }
        const index = Number(target.getAttribute('data-index'));
        return Number.isInteger(index) ? index : null;
    }

    /** Returns a radio's score, the end of its part, free of float error. */
    private _scoreOf(index: number): number {
        return (index + 1) / this._divisions();
    }

    /** Chooses a star's score, or clears it when allowed and already chosen. */
    private _choose(score: number): void {
        this._set(this._resettable() && score === this._value() ? 0 : score);
    }

    private _set(value: number): void {
        const next = clamp(value, 0, this._max());
        if (next === this._value() && next === this.value()) return;
        this.value.set(next);
        this._onChange(next);
    }
}
