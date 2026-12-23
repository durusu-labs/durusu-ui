import { oklchToSrgb, oklchToXyz, toSrgbGamut, type Channels, type Oklch } from './space.ts';

/** A palette, mapping tonal steps from 50 to 950 to colours. */
export type Palette = Readonly<Record<number, Oklch>>;

/** A key colour, as a palette or a single colour. */
export type KeyColor = Palette | Oklch;

/** Whether a key colour is a palette rather than a single colour. */
export function isPalette(keyColor: KeyColor): keyColor is Palette {
    return !('l' in keyColor && 'c' in keyColor && 'h' in keyColor);
}

/**
 * Returns a colour's tone, its CIE L* lightness from 0 to 100. 
 * It comes from luminance, as WCAG contrast does, so two tones contrast alike whatever their hues.
 */
export function toneOf(color: Oklch): number {
    const luminance = oklchToXyz(color)[1];
    if (luminance <= 0.008856) return luminance * 903.2963;
    return 116 * Math.cbrt(luminance) - 16;
}

// CAM16 hue under the standard viewing conditions, 
// which follows perceived hue more closely than OKLCH hue.
const CAM_WHITE: Channels = [95.047, 100, 108.883];
const CAT16_MATRIX: readonly Channels[] = [
    [0.401288, 0.650173, -0.051461],
    [-0.250268, 1.204414, 0.045854],
    [-0.002079, 0.048952, 0.953127]
];
const dotProduct = (row: Channels, vector: Channels): number =>
    row[0] * vector[0] + row[1] * vector[1] + row[2] * vector[2];
const CAM_ADAPTING_LUMINANCE = (200 / Math.PI) * 100 * (66 / 116) ** 3 * 0.01;
const CAM_ADAPTATION_DEGREE = Math.min(
    1,
    Math.max(0, 1 - (1 / 3.6) * Math.exp((-CAM_ADAPTING_LUMINANCE - 42) / 92))
);
const CAM_LUMINANCE_FACTOR = 1 / (5 * CAM_ADAPTING_LUMINANCE + 1);
const CAM_LUMINANCE_ADAPTATION =
    CAM_LUMINANCE_FACTOR ** 4 * CAM_ADAPTING_LUMINANCE +
    0.1 * (1 - CAM_LUMINANCE_FACTOR ** 4) ** 2 * Math.cbrt(5 * CAM_ADAPTING_LUMINANCE);
const CAM_CHANNEL_ADAPTATION = CAT16_MATRIX.map(
    row => CAM_ADAPTATION_DEGREE * (100 / dotProduct(row, CAM_WHITE)) + 1 - CAM_ADAPTATION_DEGREE
);
// The rest of the viewing conditions: a grey world of L* 50 under average surround.
const CAM_BACKGROUND_RATIO = (((50 + 16) / 116) ** 3 * 100) / CAM_WHITE[1];
const CAM_LIGHTNESS_EXPONENT = 1.48 + Math.sqrt(CAM_BACKGROUND_RATIO);
const CAM_BACKGROUND_INDUCTION = 0.725 / CAM_BACKGROUND_RATIO ** 0.2;
const CAM_CHROMATIC_BACKGROUND_INDUCTION = CAM_BACKGROUND_INDUCTION;
const CAM_SURROUND_IMPACT = 0.69;
const CAM_CHROMATIC_INDUCTION = 1;
const CAM_WHITE_RESPONSE = ((): number => {
    const adapted = CAT16_MATRIX.map((row, index) => {
        const value = (CAM_CHANNEL_ADAPTATION[index] ?? 1) * dotProduct(row, CAM_WHITE);
        const compressed = ((CAM_LUMINANCE_ADAPTATION * value) / 100) ** 0.42;
        return (400 * compressed) / (compressed + 27.13);
    });
    const [red = 0, green = 0, blue = 0] = adapted;
    return (2 * red + green + 0.05 * blue) * CAM_BACKGROUND_INDUCTION;
})();

/** Returns a colour's CAM16 hue, from 0 to 360 degrees, and its CAM16 chroma. */
export function cam16HueAndChroma(color: Oklch): { readonly hue: number; readonly chroma: number } {
    const xyz = oklchToXyz(color).map(channel => channel * 100) as unknown as Channels;
    const responses = CAT16_MATRIX.map((row, index) => {
        const adapted = (CAM_CHANNEL_ADAPTATION[index] ?? 1) * dotProduct(row, xyz);
        const compressed = ((CAM_LUMINANCE_ADAPTATION * Math.abs(adapted)) / 100) ** 0.42;
        const response = (400 * compressed) / (compressed + 27.13);
        return adapted < 0 ? -response : response;
    });
    const [red = 0, green = 0, blue = 0] = responses;
    const greenRed = (11 * red - 12 * green + blue) / 11;
    const blueYellow = (red + green - 2 * blue) / 9;
    const hue = ((Math.atan2(blueYellow, greenRed) * 180) / Math.PI + 360) % 360;
    const achromatic = (40 * red + 20 * green + blue) / 20;
    const eccentricity =
        0.25 * (Math.cos(((hue < 20.14 ? hue + 360 : hue) * Math.PI) / 180 + 2) + 3.8);
    const chromaBase =
        ((50000 / 13) *
            CAM_CHROMATIC_INDUCTION *
            CAM_CHROMATIC_BACKGROUND_INDUCTION *
            eccentricity *
            Math.hypot(greenRed, blueYellow)) /
        ((20 * red + 20 * green + 21 * blue) / 20 + 0.305);
    const lightness =
        100 *
        ((achromatic * CAM_BACKGROUND_INDUCTION) / CAM_WHITE_RESPONSE) **
            (CAM_SURROUND_IMPACT * CAM_LIGHTNESS_EXPONENT);
    const chroma =
        chromaBase ** 0.9 *
        Math.sqrt(lightness / 100) *
        (1.64 - 0.29 ** CAM_BACKGROUND_RATIO) ** 0.73;
    return { hue, chroma };
}

/**
 * Returns a colour at a tone, stepping its lightness until the colour, mapped into sRGB,
 * lands on the tone.
 */
export function atTone(color: Oklch, wantedTone: number): Oklch {
    let lightness = wantedTone;
    for (let step = 0; step < 10; step += 1) {
        const miss = wantedTone - toneOf(toSrgbGamut({ ...color, l: lightness / 100 }));
        lightness = Math.min(100, Math.max(0, lightness + miss));
    }
    return { ...color, l: lightness / 100 };
}

/** Returns the WCAG 2 relative luminance of a colour after mapping it into sRGB. */
function relativeLuminance(color: Oklch): number {
    const rgb = oklchToSrgb(toSrgbGamut(color));
    const weights: Channels = [0.2126, 0.7152, 0.0722];
    let luminance = 0;
    rgb.forEach((raw, index) => {
        const value = Math.min(1, Math.max(0, raw));
        const linear = value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        luminance += (weights[index] ?? 0) * linear;
    });
    return luminance;
}

/** Returns the WCAG 2 contrast ratio between two colours, from 1 to 21. */
export function contrastRatio(foreground: Oklch, background: Oklch): number {
    const first = relativeLuminance(foreground);
    const second = relativeLuminance(background);
    return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}
