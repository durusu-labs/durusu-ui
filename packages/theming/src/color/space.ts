/**
 * A colour in OKLCH, with lightness from 0 to 1, chroma from 0, hue in degrees and alpha from 0 to 1.
 */
export interface Oklch {
    readonly l: number;
    readonly c: number;
    readonly h: number;
    readonly alpha: number;
}

/** Three colour channels, in the space the function that takes them names. */
export type Channels = readonly [number, number, number];

/** The precision the engine compares numbers at: values closer than this are equal. */
const FUZZY_EPSILON = 1e-11;

// The OKLab conversion matrices of CSS Color 4, the ones browsers use, 
// so every tone lands on the same digits as the browser's own conversion.
const LMS_TO_OKLAB: readonly Channels[] = [
    [0.210454268309314, 0.7936177747023054, -0.0040720430116193],
    [1.9779985324311684, -2.42859224204858, 0.450593709617411],
    [0.0259040424655478, 0.7827717124575296, -0.8086757549230774]
];
const OKLAB_TO_LMS: readonly Channels[] = [
    [1.0000000000000002, 0.3963377773761749, 0.2158037573099136],
    [0.9999999999999998, -0.10556134581565854, -0.06385417282581334],
    [0.9999999999999999, -0.0894841775298118, -1.2914855480194094]
];
const LINEAR_SRGB_TO_LMS: readonly Channels[] = [
    [0.412221469470763, 0.5363325372617348, 0.0514459932675022],
    [0.2119034958178252, 0.6806995506452342, 0.1073969535369405],
    [0.08830245919005641, 0.2817188391361215, 0.6299787016738221]
];
const LMS_TO_LINEAR_SRGB: readonly Channels[] = [
    [4.076741636075958, -3.307711539258062, 0.23096990318210417],
    [-1.268437973285032, 2.609757349287689, -0.3413193760026571],
    [-0.00419607613867551, -0.7034186179359363, 1.707614694074612]
];
const LMS_TO_XYZ: readonly Channels[] = [
    [1.2268798758459243, -0.5578149944602171, 0.2813910456659646],
    [-0.04057574521480084, 1.1122868032803173, -0.07171105806551635],
    [-0.07637293667466007, -0.42149333240224324, 1.5869240198367818]
];

/** Multiplies a three by three matrix with a vector. */
function multiply(matrix: readonly Channels[], vector: Channels): Channels {
    const row = (index: number): number => {
        const weights = matrix[index] as Channels;
        return weights[0] * vector[0] + weights[1] * vector[1] + weights[2] * vector[2];
    };
    return [row(0), row(1), row(2)];
}

/** Whether two numbers are equal at the engine's precision. */
function fuzzyEquals(first: number, second: number): boolean {
    return Math.abs(first - second) <= FUZZY_EPSILON;
}

/** Rounds a number to the nearest whole number with halves away from zero. */
function roundHalfAway(value: number): number {
    return Math.sign(value) * Math.round(Math.abs(value));
}

/** Rounds a number to a number of decimal places. */
export function roundTo(value: number, places: number): number {
    const scale = 10 ** places;
    return roundHalfAway(value * scale) / scale;
}

/** Converts an OKLCH colour to OKLab channels. */
export function oklchToOklab(color: Oklch): Channels {
    const radians = (color.h * Math.PI) / 180;
    return [color.l, color.c * Math.cos(radians), color.c * Math.sin(radians)];
}

/** Converts OKLab channels to an OKLCH colour, keeping a grey's hue at zero. */
function oklabToOklch(lab: Channels, alpha = 1): Oklch {
    const chroma = Math.sqrt(lab[1] * lab[1] + lab[2] * lab[2]);
    let hue = (Math.atan2(lab[2], lab[1]) * 180) / Math.PI;
    if (hue < 0) hue += 360;
    if (chroma < 1e-9) hue = 0;
    return { l: lab[0], c: chroma, h: hue, alpha };
}

/** Converts OKLab channels to XYZ D65, with white at a luminance of 1. */
function oklabToXyz(lab: Channels): Channels {
    const lms = multiply(OKLAB_TO_LMS, lab);
    return multiply(LMS_TO_XYZ, [lms[0] ** 3, lms[1] ** 3, lms[2] ** 3]);
}

/** Converts gamma encoded sRGB channels to linear light. */
function srgbToLinear(rgb: Channels): Channels {
    const channel = (value: number): number => {
        const magnitude = Math.abs(value);
        if (magnitude <= 0.04045) return value / 12.92;
        return Math.sign(value) * ((magnitude + 0.055) / 1.055) ** 2.4;
    };
    return [channel(rgb[0]), channel(rgb[1]), channel(rgb[2])];
}

/** Converts linear light sRGB channels to gamma encoded ones. */
function linearToSrgb(rgb: Channels): Channels {
    const channel = (value: number): number => {
        const magnitude = Math.abs(value);
        if (magnitude <= 0.0031308) return value * 12.92;
        return Math.sign(value) * (1.055 * magnitude ** (1 / 2.4) - 0.055);
    };
    return [channel(rgb[0]), channel(rgb[1]), channel(rgb[2])];
}

/** Converts an OKLCH colour to XYZ D65. */
export function oklchToXyz(color: Oklch): Channels {
    return oklabToXyz(oklchToOklab(color));
}

/** Converts an OKLCH colour to gamma encoded sRGB channels, which may fall outside 0 to 1. */
export function oklchToSrgb(color: Oklch): Channels {
    const lms = multiply(OKLAB_TO_LMS, oklchToOklab(color));
    return linearToSrgb(multiply(LMS_TO_LINEAR_SRGB, [lms[0] ** 3, lms[1] ** 3, lms[2] ** 3]));
}

/** Converts gamma encoded sRGB channels to an OKLCH colour. */
export function srgbToOklch(rgb: Channels, alpha = 1): Oklch {
    const lms = multiply(LINEAR_SRGB_TO_LMS, srgbToLinear(rgb));
    return oklabToOklch(
        multiply(LMS_TO_OKLAB, [Math.cbrt(lms[0]), Math.cbrt(lms[1]), Math.cbrt(lms[2])]),
        alpha
    );
}

/** Whether gamma encoded sRGB channels lie inside the gamut. */
function channelsInGamut(rgb: Channels): boolean {
    return rgb.every(channel => channel >= -FUZZY_EPSILON && channel <= 1 + FUZZY_EPSILON);
}

/** Whether a colour lies inside the sRGB gamut. */
export function isInSrgb(color: Oklch): boolean {
    return channelsInGamut(oklchToSrgb(color));
}

/** Returns the distance between two colours in OKLab, where about 0.02 is just noticeable. */
export function oklabDistance(first: Oklch, second: Oklch): number {
    const from = oklchToOklab(first);
    const to = oklchToOklab(second);
    return Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]);
}

/** The just noticeable difference the gamut mapping stops at. */
const GAMUT_NOTICEABLE_DIFFERENCE = 0.02;
/** The chroma precision the gamut mapping searches to. */
const GAMUT_CHROMA_PRECISION = 0.0001;

/** Clips sRGB channels into the gamut, returning the colour they make. */
function clipToSrgb(rgb: Channels, alpha: number): Oklch {
    const clamp = (value: number): number => Math.min(1, Math.max(0, value));
    return srgbToOklch([clamp(rgb[0]), clamp(rgb[1]), clamp(rgb[2])], alpha);
}

/**
 * Maps a colour into the sRGB gamut as CSS Color 4 does: 
 * chroma drops at a constant lightness and hue until clipping would move the colour less
 * than a noticeable difference.
 */
export function toSrgbGamut(color: Oklch): Oklch {
    // Each candidate's sRGB channels are worked out once, for the gamut test and the clip alike.
    const rgb = oklchToSrgb(color);
    // A colour inside the gamut still makes the round trip through sRGB, 
    // so every colour the engine emits is rounded the same way.
    if (channelsInGamut(rgb)) return srgbToOklch(rgb, color.alpha);
    if (color.l >= 1 || fuzzyEquals(color.l, 1)) return { l: 1, c: 0, h: 0, alpha: color.alpha };
    if (color.l <= 0 || fuzzyEquals(color.l, 0)) return { l: 0, c: 0, h: 0, alpha: color.alpha };

    let clipped = clipToSrgb(rgb, color.alpha);
    if (oklabDistance(clipped, color) < GAMUT_NOTICEABLE_DIFFERENCE) return clipped;

    let lowChroma = 0;
    let highChroma = color.c;
    let lowIsInGamut = true;
    while (highChroma - lowChroma > GAMUT_CHROMA_PRECISION) {
        const chroma = (lowChroma + highChroma) / 2;
        const current: Oklch = { ...color, c: chroma };
        const currentRgb = oklchToSrgb(current);
        if (lowIsInGamut && channelsInGamut(currentRgb)) {
            lowChroma = chroma;
            continue;
        }
        clipped = clipToSrgb(currentRgb, color.alpha);
        const difference = oklabDistance(clipped, current);
        if (difference < GAMUT_NOTICEABLE_DIFFERENCE) {
            if (GAMUT_NOTICEABLE_DIFFERENCE - difference < GAMUT_CHROMA_PRECISION) return clipped;
            lowIsInGamut = false;
            lowChroma = chroma;
        } else {
            highChroma = chroma;
        }
    }
    return clipped;
}

/**
 * Mixes two opaque colours in gamma encoded sRGB, as a translucent layer composites over a ground.
 */
export function compositeOver(layer: Oklch, ground: Oklch): Oklch {
    const top = oklchToSrgb(layer);
    const bottom = oklchToSrgb(ground);
    const share = layer.alpha;
    const mix = (index: 0 | 1 | 2): number => top[index] * share + bottom[index] * (1 - share);
    return srgbToOklch([mix(0), mix(1), mix(2)]);
}

/** Pure white, which the engine prints by name. */
export const WHITE: Oklch = { l: 1, c: 0, h: 0, alpha: 1 };
/** Pure black. */
export const BLACK: Oklch = { l: 0, c: 0, h: 0, alpha: 1 };
