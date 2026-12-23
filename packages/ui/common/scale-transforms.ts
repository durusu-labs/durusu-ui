import { oneOfAttribute } from '@durusu/base/utils';
import { Color, ColorWithNeutral, Orientation, Size } from './scales';

/** A scale's words, keyed by its type so the compiler flags any word missing here. */
type ScaleWords<T extends string> = Readonly<Record<T, true>>;

/** Input value types every transform accepts as unset. */
type Unset = null | undefined;

/** The colours, for `colorAttribute`. */
const COLORS: ScaleWords<Color> = {
    primary: true,
    secondary: true,
    tertiary: true,
    success: true,
    warning: true,
    danger: true,
    info: true
};

/** The colours and `neutral`, for `colorWithNeutralAttribute`. */
const COLORS_WITH_NEUTRAL: ScaleWords<ColorWithNeutral> = { ...COLORS, neutral: true };

/** The sizes, for `sizeAttribute`. */
const SIZES: ScaleWords<Size> = { small: true, medium: true, large: true };

/** The orientations, for `orientationAttribute`. */
const ORIENTATIONS: ScaleWords<Orientation> = { horizontal: true, vertical: true };

/** Transforms an input value to a `Color`. */
export function colorAttribute(value: Color | Unset): Color | undefined {
    return oneOfAttribute(COLORS, value, 'color');
}

/** Transforms an input value to a `ColorWithNeutral`. */
export function colorWithNeutralAttribute(
    value: ColorWithNeutral | Unset
): ColorWithNeutral | undefined {
    return oneOfAttribute(COLORS_WITH_NEUTRAL, value, 'color');
}

/** Transforms an input value to a `Size`. */
export function sizeAttribute(value: Size | Unset): Size | undefined {
    return oneOfAttribute(SIZES, value, 'size');
}

/** Transforms an input value to an `Orientation`. */
export function orientationAttribute(value: Orientation | Unset): Orientation | undefined {
    return oneOfAttribute(ORIENTATIONS, value, 'orientation');
}
