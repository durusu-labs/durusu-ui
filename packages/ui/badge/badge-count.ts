import { inject, LOCALE_ID, Pipe, PipeTransform } from '@angular/core';

/** Options for `formatBadgeCount()` and the `badgeCount` pipe. */
export interface BadgeCountOptions {
    /** Largest count shown in full. Larger counts read `max+`. Defaults to `99`. */
    max?: number | undefined;

    /** Locale used to format the count. Defaults to the browser's. */
    locale?: string | readonly string[] | undefined;

    /** Whether to use compact notation, e.g. `1.2K`. */
    compact?: boolean | undefined;
}

/** Default largest count shown in full. */
const DEFAULT_MAX = 99;

/** Cached number formatters, keyed by locale and notation. */
const formatters = new Map<string, Intl.NumberFormat>();

/** Gets the cached formatter for a locale and notation. */
function formatterFor(
    locale: string | readonly string[] | undefined,
    compact: boolean
): Intl.NumberFormat {
    const locales = locale === undefined ? undefined : [locale].flat();
    const key = `${locales?.join(',') ?? ''}|${compact ? 'compact' : 'standard'}`;
    let format = formatters.get(key);
    if (!format) {
        format = new Intl.NumberFormat(locales, {
            notation: compact ? 'compact' : 'standard',
            maximumFractionDigits: compact ? 1 : 0
        });
        formatters.set(key, format);
    }
    return format;
}

/**
 * Formats a count for a badge, capped at `max` as `max+`. A count is of whole things, so a fraction
 * is dropped.
 */
export function formatBadgeCount(count: number, options: BadgeCountOptions = {}): string {
    const { max = DEFAULT_MAX, locale, compact = false } = options;
    const format = formatterFor(locale, compact);
    const whole = Math.trunc(count);
    return whole > max ? `${format.format(max)}+` : format.format(whole);
}

/** Pipe that formats a count for a badge, like `formatBadgeCount()`, in the app's locale. */
@Pipe({ name: 'badgeCount' })
export class BadgeCountPipe implements PipeTransform {
    private readonly _locale = inject(LOCALE_ID);

    transform(count: number | null | undefined, options?: BadgeCountOptions): string {
        if (count == null || Number.isNaN(count)) return '';
        return formatBadgeCount(count, { ...options, locale: options?.locale ?? this._locale });
    }
}
