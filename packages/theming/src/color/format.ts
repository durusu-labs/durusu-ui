import { roundTo, srgbToOklch, isInSrgb, WHITE, type Oklch } from './space.ts';

/** A colour a config may give, as CSS text or as OKLCH channels. */
export type ColorInput = string | Oklch;

/** Builds an OKLCH colour from a lightness in percent, a chroma and a hue in degrees. */
export function oklch(lightnessPercent: number, chroma: number, hue: number, alpha = 1): Oklch {
    return { l: lightnessPercent / 100, c: chroma, h: hue, alpha };
}

/** A CSS number, with an optional sign, fraction, exponent and unit. */
const CSS_NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?(%|deg)?$/;

/**
 * Reads a number that may carry a percent sign, scaling a percentage by the given factor,
 * or `NaN` for text that is no number.
 */
function readNumber(text: string, percentScale: number): number {
    const trimmed = text.trim();
    if (trimmed === 'none') return 0;
    if (!CSS_NUMBER.test(trimmed)) return Number.NaN;
    if (trimmed.endsWith('%')) return (parseFloat(trimmed) / 100) * percentScale;
    return parseFloat(trimmed);
}

/**
 * Splits the inside of a colour function into its channels and alpha, 
 * in the space syntax with `/` or the legacy comma syntax with a fourth value.
 */
function readFunctionChannels(argumentsText: string): { channels: string[]; alpha: string | null } {
    const [main = '', alpha = null, ...rest] = argumentsText.split('/');
    if (rest.length > 0) return { channels: [], alpha: null };
    const channels = main.includes(',')
        ? main.split(',').map(channel => channel.trim())
        : main.trim().split(/\s+/);
    if (alpha === null && main.includes(',') && channels.length === 4)
        return { channels: channels.slice(0, 3), alpha: channels[3] ?? null };
    return { channels, alpha: alpha === null ? null : alpha.trim() };
}

/** Converts HSL, with saturation and lightness from 0 to 1, to sRGB channels. */
function hslToSrgb(hue: number, saturation: number, lightness: number): [number, number, number] {
    const turn = (((hue % 360) + 360) % 360) / 30;
    const amount = saturation * Math.min(lightness, 1 - lightness);
    const channel = (offset: number): number => {
        const position = (offset + turn) % 12;
        return lightness - amount * Math.max(-1, Math.min(position - 3, 9 - position, 1));
    };
    return [channel(0), channel(8), channel(4)];
}

/**
 * Returns a colour whose channels are all numbers, with lightness, 
 * chroma and alpha clamped into their range as CSS does, or `null`.
 */
function clampChannels(color: Oklch): Oklch | null {
    if (![color.l, color.c, color.h, color.alpha].every(Number.isFinite)) return null;
    return {
        l: Math.min(1, Math.max(0, color.l)),
        c: Math.max(0, color.c),
        h: color.h,
        alpha: Math.min(1, Math.max(0, color.alpha))
    };
}

/** Parses a hex colour, with or without alpha, into OKLCH. */
function parseHex(text: string): Oklch | null {
    const match = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(text);
    if (!match) return null;
    let digits = match[1] ?? '';
    if (digits.length <= 4) digits = [...digits].map(digit => digit + digit).join('');
    const byte = (index: number): number =>
        parseInt(digits.slice(index * 2, index * 2 + 2), 16) / 255;
    const alpha = digits.length === 8 ? byte(3) : 1;
    return srgbToOklch([byte(0), byte(1), byte(2)], alpha);
}

/**
 * Parses a colour a config gives into OKLCH: hex, `rgb()`, `hsl()`, `oklch()` or `oklab()`,
 * in the modern or the comma syntax. Returns `null` for anything else.
 */
export function parseColor(input: ColorInput): Oklch | null {
    if (typeof input !== 'string') {
        if (typeof input !== 'object' || input === null) return null;
        // Channels written in code must already be numbers in range, 
        // since nothing in them says how to read them otherwise.
        const alpha = input.alpha ?? 1;
        if (
            ![input.l, input.c, input.h, alpha].every(
                value => typeof value === 'number' && Number.isFinite(value)
            ) ||
            input.c < 0 ||
            input.l < 0 ||
            input.l > 1 ||
            alpha < 0 ||
            alpha > 1
        )
            return null;
        return { l: input.l, c: input.c, h: input.h, alpha: input.alpha ?? 1 };
    }
    const text = input.trim().toLowerCase();
    if (text === 'white') return WHITE;
    if (text === 'black') return { l: 0, c: 0, h: 0, alpha: 1 };
    if (text.startsWith('#')) return parseHex(text);

    const match = /^(rgba?|hsla?|oklch|oklab)\((.*)\)$/.exec(text);
    if (!match) return null;
    const { channels, alpha } = readFunctionChannels(match[2] ?? '');
    if (channels.length !== 3) return null;
    const alphaValue = alpha === null ? 1 : readNumber(alpha, 1);
    const [first = '', second = '', third = ''] = channels;

    if (match[1] === 'oklch') {
        return clampChannels({
            l: readNumber(first, 1),
            c: readNumber(second, 0.4),
            h: readNumber(third.replace(/deg$/, ''), 1),
            alpha: alphaValue
        });
    }
    if (match[1] === 'oklab') {
        const lightness = readNumber(first, 1);
        const greenRed = readNumber(second, 0.4);
        const blueYellow = readNumber(third, 0.4);
        let hue = (Math.atan2(blueYellow, greenRed) * 180) / Math.PI;
        if (hue < 0) hue += 360;
        return clampChannels({
            l: lightness,
            c: Math.hypot(greenRed, blueYellow),
            h: hue,
            alpha: alphaValue
        });
    }
    if (match[1]?.startsWith('hsl')) {
        const [hue, saturation, lightness] = [
            readNumber(first.replace(/deg$/, ''), 1),
            readNumber(second, 1),
            readNumber(third, 1)
        ];
        if (![hue, saturation, lightness, alphaValue].every(Number.isFinite)) return null;
        // Saturation and lightness are percentages; a bare number is read as a percentage,
        // as CSS's modern syntax allows.
        const fraction = (value: number, text: string): number =>
            Math.min(1, Math.max(0, text.trim().endsWith('%') ? value : value / 100));
        return clampChannels(
            srgbToOklch(
                hslToSrgb(hue, fraction(saturation, second), fraction(lightness, third)),
                alphaValue
            )
        );
    }
    const channel = (text: string): number =>
        text.trim().endsWith('%') ? readNumber(text, 1) : readNumber(text, 1) / 255;
    const rgb = [channel(first), channel(second), channel(third)];
    if (![...rgb, alphaValue].every(Number.isFinite)) return null;
    return clampChannels(
        srgbToOklch(
            rgb.map(value => Math.min(1, Math.max(0, value))) as [number, number, number],
            alphaValue
        )
    );
}

/** Formats a number without trailing zeros. */
export function formatNumber(value: number): string {
    if (Object.is(value, -0)) return '0';
    return String(Number(value.toFixed(10)));
}

/**
 * Rounds a colour to the precision the engine prints, two places of lightness percent,
 * three of chroma and two of hue.
 */
export function roundOklch(color: Oklch): Oklch {
    return {
        l: roundTo(color.l * 100, 2) / 100,
        c: roundTo(color.c, 3),
        h: color.c === 0 && color.h === 0 ? 0 : roundTo(((color.h % 360) + 360) % 360, 2),
        alpha: roundTo(color.alpha, 4)
    };
}

/**
 * Returns a colour rounded as the engine prints it, 
 * taking chroma off until it stays inside sRGB.
 */
export function roundInsideSrgb(color: Oklch): Oklch {
    let printed = roundOklch(color);
    while (!isInSrgb(printed) && printed.c > 0) {
        printed = { ...printed, c: roundTo(printed.c - 0.001, 3) };
    }
    return printed;
}

/** Formats a colour as CSS, white by name and every other colour as `oklch()`. */
export function formatColor(color: Oklch): string {
    if (color.l >= 1 && color.c === 0 && color.alpha === 1) return 'white';
    const lightness = `${formatNumber(roundTo(color.l * 100, 2))}%`;
    const channels = `${lightness} ${formatNumber(color.c)} ${formatNumber(color.h)}`;
    return color.alpha < 1
        ? `oklch(${channels} / ${formatNumber(color.alpha)})`
        : `oklch(${channels})`;
}
