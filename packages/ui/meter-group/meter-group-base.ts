import {
    afterNextRender,
    afterRenderEffect,
    computed,
    contentChildren,
    Directive,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    linkedSignal,
    LOCALE_ID,
    numberAttribute,
    viewChildren
} from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import { devWarning, optionalBooleanAttribute } from '@durusu/base/utils';
import { MeterFormat, MeterRange, numberWriter } from '@durusu/base/meter';
import { Tooltip } from '@durusu/ui/tooltip';
import { injectMeterGroupLabels, MeterGroupDefaults } from './meter-group-config';
import { MeterGroupLegendPosition } from './meter-group-types';
import { MeterItem } from './meter-item';

/** Number of colours parts take by place. */
export const METER_GROUP_SEGMENT_COLORS = 8;

/** Most parts a group shows before it warns to fold the small ones into "Other". */
const MAX_PARTS = METER_GROUP_SEGMENT_COLORS;

/** Shares smaller than this draw nothing, so float error draws no sliver. */
const EPSILON = 1e-6;

/** Warning for a `max` below `min`. */
function maxBelowMinWarning(selector: string, min: number, max: number): string {
    return `[${selector}] \`max\` (${max}) is below \`min\` (${min}), so it is raised to \`min\`.`;
}

/** Warning for parts that add up to more than the range. */
function overRangeWarning(selector: string, total: number, span: number): string {
    return (
        `[${selector}] The parts add up to ${total}, more than the range (${span}). ` +
        'They are drawn up to `max`.'
    );
}

/** Warning for more parts than a group shows well. */
function tooManyPartsWarning(selector: string, count: number): string {
    return (
        `[${selector}] ${count} parts take a colour, and a group shows ${MAX_PARTS} at most, ` +
        'one in each data colour, before colours repeat. Fold the small parts ' +
        'into one marked `other`.'
    );
}

/** Warning for a group with no accessible name. */
function noAccessibleNameWarning(selector: string): string {
    return (
        `[${selector}] The group has no accessible name. Give it a \`label\`, an ` +
        '`aria-label` or an `aria-labelledby`.'
    );
}

/**
 * Part as a group draws it.
 * @docs-private
 */
export interface MeterGroupPart {
    /** The item it is drawn for. */
    item: MeterItem;
    /** The item's label. */
    label: string;
    /** The value, as the group writes it. */
    text: string;
    /** What its meter says as its value. */
    spoken: string;
    /** The text of its tooltip. */
    tooltip: string;
    /** Its length as drawn, cut off at `max`, in the group's units. */
    now: number;
    /** Where it starts, as a share of the range from 0 to 1. */
    start: number;
    /** Its share of the range as drawn, from 0 to 1. */
    share: number;
    /** Its colour: a place from `1` to `METER_GROUP_SEGMENT_COLORS`, or `other`. */
    color: string;
}

/**
 * Base of the meter groups: their range, parts, total, name, hovered part and warnings.
 * @docs-private
 */
@Directive({
    host: {
        role: 'group',
        '[attr.aria-label]': 'ariaLabel() || null',
        '[attr.aria-labelledby]': '_labelledBy()',
        '[attr.aria-describedby]': '_showValue() ? _valueId : null'
    }
})
export abstract class MeterGroupBase {
    /** The group's package defaults, read only in computeds since a subclass sets it late. */
    protected abstract readonly _config: MeterGroupDefaults;

    /** The group's selector, which starts its warnings. */
    protected abstract readonly _selector: string;

    private readonly _labels = injectMeterGroupLabels();
    private readonly _locale = inject(LOCALE_ID);
    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Least value of the range, where the first part starts. Defaults to `0`. */
    readonly min = input(0, { transform: finiteNumberOr(0) });

    /** Greatest value of the range, raised to `min` when below it. Defaults to `100`. */
    readonly max = input(100, { transform: finiteNumberOr(100) });

    /** How the total and each part are written. Defaults to the config's. */
    readonly format = input<MeterFormat | undefined>(undefined);

    /** Visible name of the group, which also names it for assistive technology. */
    readonly label = input<string | undefined>(undefined);

    /** Name of the group for assistive technology, when it has no visible `label`. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** ID of the element that names the group. It takes over from `label` as the name. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Whether the parts' total is written. Defaults to the config's. */
    readonly showValue = input(undefined, { transform: optionalBooleanAttribute });

    /** Where the legend goes: `'end'`, `'start'` or `'none'`. Defaults to the config's. */
    readonly legend = input<MeterGroupLegendPosition | undefined>(undefined);

    /** The parts, in the order they are drawn. */
    protected readonly _items = contentChildren(MeterItem);

    /** The parts' tooltips, in the order of the parts. */
    private readonly _tooltips = viewChildren(Tooltip);

    /**
     * The part the pointer is over, on its segment or its legend entry. A part taken away under the
     * pointer gets no `mouseleave`, so it is dropped with the part.
     */
    protected readonly _hovered = linkedSignal<readonly MeterItem[], MeterItem | null>({
        source: this._items,
        computation: (items, previous) => items.find(item => item === previous?.value) ?? null
    });

    /** The range, with a `max` below `min` raised to it. */
    readonly range = computed<MeterRange>(() => {
        const min = this.min();
        return { min, max: Math.max(min, this.max()) };
    });

    /** The parts' total, negatives counting as none. */
    readonly total = computed(() =>
        withoutFloatError(
            this._items().reduce((sum, item) => sum + Math.max(0, finiteOr0(item.value())), 0)
        )
    );

    protected readonly _labelId = `${inject(IdGenerator).nextId('duc-meter-group')}-label`;
    protected readonly _valueId = `${this._labelId}-value`;
    protected readonly _showValue = computed(() => this.showValue() ?? this._config.showValue);
    protected readonly _legend = computed(() => this.legend() ?? this._config.legend);

    /** Writes a length, counted from 0 whatever `min` is; a percentage is a share of the range. */
    private readonly _writeLength = computed(() => {
        const write = numberWriter(this.format() ?? this._config.format, this._locale);
        const { min, max } = this.range();
        const lengths: MeterRange = { min: 0, max: max - min };
        return (length: number) => write(length, lengths);
    });

    /** The parts as they are drawn, laid end to end and cut off at `max`. */
    protected readonly _parts = computed<MeterGroupPart[]>(() => {
        const span = this.range().max - this.range().min;
        const write = this._writeLength();
        let used = 0;
        let start = 0;
        let accent = 0;
        return this._items().map(item => {
            const value = Math.max(0, finiteOr0(item.value()));
            const now = withoutFloatError(Math.min(value, Math.max(0, span - used)));
            used += now;
            const share = span > 0 && now / span > EPSILON ? round(now / span) : 0;
            const text = write(value);
            const label = item.label();
            const color = item.other()
                ? 'other'
                : String((accent++ % METER_GROUP_SEGMENT_COLORS) + 1);
            const part: MeterGroupPart = {
                item,
                label,
                text,
                spoken: item.valueText() || text,
                tooltip: this._labels.tooltipText(label, text),
                now,
                start,
                share,
                color
            };
            start = round(start + share);
            return part;
        });
    });

    /** Share of the range that no part takes, from 0 to 1. */
    protected readonly _rest = computed(() => {
        const taken = this._parts().reduce((sum, part) => sum + part.share, 0);
        return taken < 1 - EPSILON ? round(1 - taken) : 0;
    });

    /** The parts' total, as the group writes it. */
    protected readonly _totalText = computed(() => this._writeLength()(this.total()));

    /** ID of the element that names the group, if any. */
    protected readonly _labelledBy = computed(
        () => this.ariaLabelledby() || (this.label() ? this._labelId : null)
    );

    constructor() {
        if (isDevMode()) this._warnInDevMode();
    }

    /** Marks a part as hovered, or clears it. */
    protected _hoverPart(item: MeterItem | null): void {
        this._hovered.set(item);
    }

    /** Marks a part as hovered and shows its tooltip, or clears both. */
    protected _hoverWithTooltip(index: number, item: MeterItem | null): void {
        this._hovered.set(item);
        const tooltip = this._tooltips()[index];
        if (!tooltip) return;
        if (item) tooltip.show();
        else tooltip.hide();
    }

    /** Warns of an inverted range, parts past `max`, repeated colours and a missing name. */
    private _warnInDevMode(): void {
        effect(() => {
            if (this.min() > this.max()) {
                devWarning(maxBelowMinWarning(this._selector, this.min(), this.max()));
            }
        });
        // After render, so the parts' inputs are all in place.
        let over = false;
        afterRenderEffect(() => {
            const span = this.range().max - this.range().min;
            const now = this.total() > span * (1 + EPSILON);
            if (now && !over) devWarning(overRangeWarning(this._selector, this.total(), span));
            over = now;
        });
        let warnedColors = false;
        afterRenderEffect(() => {
            const accents = this._items().filter(item => !item.other()).length;
            if (accents > MAX_PARTS && !warnedColors) {
                devWarning(tooManyPartsWarning(this._selector, accents));
                warnedColors = true;
            }
        });
        afterNextRender(() => {
            const named =
                this._element.hasAttribute('aria-label') ||
                this._element.hasAttribute('aria-labelledby');
            if (!named) devWarning(noAccessibleNameWarning(this._selector));
        });
    }
}

/** Transforms an input value to a finite number, or to a fallback for a value that is not one. */
function finiteNumberOr(fallback: number): (value: unknown) => number {
    return value => {
        const number = numberAttribute(value, fallback);
        return Number.isFinite(number) ? number : fallback;
    };
}

/** Drops the last digits of a sum, where float error sits, so that 0.1 + 0.2 gives 0.3. */
function withoutFloatError(value: number): number {
    return Number(value.toPrecision(15));
}

/** Returns a number, or 0 when it isn't finite. */
function finiteOr0(value: number): number {
    return Number.isFinite(value) ? value : 0;
}

/** Rounds a share, so float error doesn't reach the markup. */
function round(share: number): number {
    return Math.round(share * 1e6) / 1e6;
}
