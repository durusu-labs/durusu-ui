import {
    afterNextRender,
    computed,
    Directive,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    LOCALE_ID,
    numberAttribute
} from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import {
    devWarning,
    fractionOf,
    optionalBooleanAttribute,
    optionalNumberAttribute
} from '@durusu/base/utils';
import { numberWriter } from './meter-format';
import { injectMeterLabels } from './meter-labels';
import { MeterScale, resolveScale, stateOf } from './meter-scale';
import { MeterDefaults, MeterFormat, MeterState, MeterThreshold } from './meter-types';

/** Transforms an input value to a number, or to a fallback for a value that is not one. */
const numberOr = (fallback: number) => (value: unknown) => numberAttribute(value, fallback);

/**
 * Base of every judging meter: its numbers, its judging, its written value and its accessible name.
 * @docs-private
 */
@Directive({
    host: {
        role: 'meter',
        '[attr.aria-valuenow]': 'scale().value',
        '[attr.aria-valuemin]': 'scale().min',
        '[attr.aria-valuemax]': 'scale().max',
        '[attr.aria-valuetext]': '_valueText()',
        '[attr.aria-label]': 'ariaLabel() || null',
        '[attr.aria-labelledby]': '_labelledBy()'
    }
})
export abstract class MeterBase {
    /** The meter's package defaults. A subclass sets it late, so it is read only in computeds. */
    protected abstract readonly _config: MeterDefaults;

    /** The meter's selector, which starts its warnings. */
    protected abstract readonly _selector: string;

    protected readonly _labels = injectMeterLabels();
    protected readonly _locale = inject(LOCALE_ID);
    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** The value, held between `min` and `max`. */
    readonly value = input(0, { transform: numberOr(0) });

    /** Least value of the range. */
    readonly min = input(0, { transform: numberOr(0) });

    /** Greatest value of the range, raised to `min` when below it. */
    readonly max = input(100, { transform: numberOr(100) });

    /** Where the low region ends. Without `low` or `high` the value is not judged. */
    readonly low = input(undefined, { transform: optionalNumberAttribute });

    /** Where the high region starts. */
    readonly high = input(undefined, { transform: optionalNumberAttribute });

    /** The best value, whose region is good. Defaults to the middle of the range. */
    readonly optimum = input(undefined, { transform: optionalNumberAttribute });

    /** How the value is written. Defaults to the config's format. */
    readonly format = input<MeterFormat | undefined>(undefined);

    /** Text said in place of the written value, such as "3 of 5 stars". */
    readonly valueText = input<string | undefined>(undefined);

    /** Visible name of the meter, which also names it for assistive technology. */
    readonly label = input<string | undefined>(undefined);

    /** Name of the meter for assistive technology when it has no visible `label`. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** ID of the element that names the meter, which wins over `label`. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Whether `low` and `high` are drawn. Defaults to the config's value. */
    readonly showThresholds = input(undefined, { transform: optionalBooleanAttribute });

    /** The meter's numbers made consistent, as the HTML `<meter>` makes them. */
    readonly scale = computed<MeterScale>(() =>
        resolveScale({
            value: this.value(),
            min: this.min(),
            max: this.max(),
            low: this.low(),
            high: this.high(),
            optimum: this.optimum()
        })
    );

    /** How good the value is. */
    readonly state = computed<MeterState>(() => stateOf(this.scale()));

    /** The value's share of the range, from 0 to 1. */
    protected readonly _fraction = computed(() => this._fractionAt(this.scale().value));

    protected readonly _labelId = `${inject(IdGenerator).nextId('duc-meter')}-label`;

    protected readonly _showThresholds = computed(
        () => this.showThresholds() ?? this._config.showThresholds
    );

    /** `low` and `high` where given and inside the range, as one at an end marks nothing. */
    protected readonly _thresholds = computed<MeterThreshold[]>(() => {
        if (!this._showThresholds()) return [];
        const scale = this.scale();
        const thresholds: MeterThreshold[] = [];
        if (this.low() !== undefined) {
            thresholds.push({ name: 'low', at: this._fractionAt(scale.low) });
        }
        if (this.high() !== undefined && scale.high !== scale.low) {
            thresholds.push({ name: 'high', at: this._fractionAt(scale.high) });
        }
        return thresholds.filter(threshold => threshold.at > 0 && threshold.at < 1);
    });

    /** The function that writes the meter's numbers. */
    protected readonly _write = computed(() =>
        numberWriter(this.format() ?? this._config.format, this._locale)
    );

    /** The value alone, as the meter writes it. */
    protected readonly _writtenValue = computed(() => {
        const scale = this.scale();
        return this._write()(scale.value, scale);
    });

    /** The word for the value's region, or `''` when it is not judged. */
    protected readonly _stateWord = computed(() => {
        const state = this.state();
        return state === 'none' ? '' : this._labels[state];
    });

    /** What assistive technology says: the `valueText`, or the value with its region's word. */
    protected readonly _valueText = computed(
        () => this.valueText() || this._labels.valueText(this._writtenValue(), this._stateWord())
    );

    /** ID of the element that names the meter, if any. */
    protected readonly _labelledBy = computed(
        () => this.ariaLabelledby() || (this.label() ? this._labelId : null)
    );

    constructor() {
        if (isDevMode()) this._warnInDevMode();
    }

    /** Gets where a number sits along the meter's range, from 0 to 1. */
    protected _fractionAt(value: number): number {
        const { min, max } = this.scale();
        return fractionOf(value, min, max);
    }

    /** Warns of a range that is upside down and of a meter with no accessible name. */
    private _warnInDevMode(): void {
        effect(() => {
            const min = this.min();
            const max = this.max();
            if (min > max) {
                devWarning(
                    `[${this._selector}] \`max\` (${max}) is below \`min\` (${min}), ` +
                        'so it is raised to `min`.'
                );
            }
        });
        afterNextRender(() => {
            const element = this._element;
            if (!element.hasAttribute('aria-label') && !element.hasAttribute('aria-labelledby')) {
                devWarning(
                    `[${this._selector}] The meter has no accessible name. ` +
                        'Give it a `label`, an `aria-label` or an `aria-labelledby`.'
                );
            }
        });
    }
}
