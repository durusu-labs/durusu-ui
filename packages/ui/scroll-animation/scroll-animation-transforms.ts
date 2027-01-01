import { devWarning, durationAttribute, oneOfAttribute } from '@durusu/base/utils';
import { offsetWarning } from './scroll-animation-errors';
import {
    ScrollAnimationEffect,
    ScrollAnimationEffectAttribute,
    ScrollAnimationScrub
} from './scroll-animation-types';

/**
 * Transforms an offset in pixels, `px` or `%`. Else unset, with a warning.
 * @docs-private
 */
export function _offsetAttribute(value: number | string | null | undefined): string | undefined {
    if (value == null || value === '') return undefined;
    const text = typeof value === 'number' ? String(value) : value.trim();
    const match = /^(\d*\.?\d+)(px|%)?$/.exec(text);
    if (!match || !Number.isFinite(Number(match[1]))) {
        devWarning(offsetWarning(value));
        return undefined;
    }
    return `${Number(match[1])}${match[2] ?? 'px'}`;
}

/** Effects, keyed by type so none can be missed. */
const EFFECTS: Readonly<Record<ScrollAnimationEffect, true>> = {
    fade: true,
    rise: true,
    'slide-start': true,
    'slide-end': true,
    scale: true
};

/**
 * Transforms an input value to an effect. Else unset, with a warning.
 * @docs-private
 */
export function _effectAttribute(
    value: ScrollAnimationEffectAttribute
): ScrollAnimationEffect | undefined {
    return oneOfAttribute(EFFECTS, value, 'effect');
}

/**
 * Transforms the `scrub` input: `true` or empty ties it to the scroll,
 * a time in ms or as text is its lag, and `false` turns it off. `0` is `true`.
 * @docs-private
 */
export function _scrubAttribute(
    value: ScrollAnimationScrub | string | null | undefined
): ScrollAnimationScrub | undefined {
    if (value == null) return undefined;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
        const text = value.trim().toLowerCase();
        if (text === '' || text === 'true') return true;
        if (text === 'false') return false;
    }
    const lag = durationAttribute(value);
    if (lag === undefined) return undefined;
    return lag > 0 ? lag : true;
}
