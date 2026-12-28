import { TemplateRef } from '@angular/core';
import { oneOfAttribute } from '@durusu/base/utils';

/** Possible appearances of a badge. */
export type BadgeAppearance = 'tonal' | 'filled';

/** Possible corners for a `durusuBadge`. `start` and `end` follow the text direction. */
export type BadgePosition = 'top start' | 'top end' | 'bottom start' | 'bottom end';

/** Appearances a badge takes. */
const APPEARANCES: Readonly<Record<BadgeAppearance, true>> = { tonal: true, filled: true };

/** Corners a badge takes. */
const POSITIONS: Readonly<Record<BadgePosition, true>> = {
    'top start': true,
    'top end': true,
    'bottom start': true,
    'bottom end': true
};

/**
 * Transforms an input value to a `BadgeAppearance`.
 * @docs-private
 */
export function appearanceAttribute(
    value: BadgeAppearance | null | undefined
): BadgeAppearance | undefined {
    return oneOfAttribute(APPEARANCES, value, 'appearance');
}

/**
 * Transforms an input value to a `BadgePosition`.
 * @docs-private
 */
export function positionAttribute(
    value: BadgePosition | null | undefined
): BadgePosition | undefined {
    return oneOfAttribute(POSITIONS, value, 'position');
}

/**
 * Content of a `durusuBadge`: a count (hidden at zero), text, a dot (empty string or `true`), or
 * a template. `false`, `null` and `undefined` hide it.
 */
export type BadgeContent = number | string | boolean | TemplateRef<unknown> | null | undefined;
