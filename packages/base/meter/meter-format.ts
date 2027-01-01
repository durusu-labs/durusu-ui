import { devWarning, fractionOf } from '@durusu/base/utils';
import { MeterFormat, MeterRange } from './meter-types';

/** Writes a meter's numbers. */
export type MeterNumberWriter = (value: number, range: MeterRange) => string;

/**
 * Creates the function that writes a meter's numbers in a locale.
 * A percent format writes the value's share of the range, and options
 * `Intl.NumberFormat` refuses write plain numbers.
 */
export function numberWriter(format: MeterFormat, locale: string): MeterNumberWriter {
    if (typeof format === 'function') return format;
    let numberFormat: Intl.NumberFormat;
    try {
        numberFormat = new Intl.NumberFormat(locale, format);
    } catch (error) {
        devWarning(
            '[durusu-meter] `Intl.NumberFormat` refuses the `format` or locale, so plain numbers ' +
                'are used.',
            error
        );
        numberFormat = plainNumbers(locale);
    }
    if (numberFormat.resolvedOptions().style === 'percent') {
        return (value, range) => numberFormat.format(fractionOf(value, range.min, range.max));
    }
    return value => numberFormat.format(value);
}

/** Gets a format for plain numbers in a locale, or in the default locale when it is no tag. */
function plainNumbers(locale: string): Intl.NumberFormat {
    const options = { maximumFractionDigits: 1 };
    try {
        return new Intl.NumberFormat(locale, options);
    } catch {
        return new Intl.NumberFormat(undefined, options);
    }
}
