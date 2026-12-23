import { roundInsideSrgb } from './format.ts';
import { BLACK, isInSrgb, toSrgbGamut, WHITE, type Oklch } from './space.ts';
import { atTone, cam16HueAndChroma, isPalette, toneOf, type KeyColor } from './tone.ts';

/**
 * A tonal palette: a hue at each tone and one CAM16 chroma, 
 * so a role looks as colourful in dark mode as in light mode. 
 * Above the seed's tone a palette of steps lends the hues of its lighter steps.
 */
export interface TonalPalette {
    /**
     * OKLCH hues by tone, from the seed's up to the lightest step's,
     * as `[tone, hue]` pairs. A single colour has one.
     */
    readonly hues: ReadonlyArray<readonly [number, number]>;
    /**
     * Text unique to the palette's hues and seed, which tells two palettes apart and keys the cache.
     */
    readonly signature: string;
    /**
     * CAM16 chroma, the most any tone of the palette takes. 
     * sRGB may hold less at a light or dark tone.
     */
    readonly chroma: number;
    /** The colour the palette was made from, or `null` for a palette derived from another. */
    readonly seed: Oklch | null;
    /** The seed's own tone, which a palette derived from it shares. */
    readonly seedTone: number;
}

/** How a palette is derived from a seed's own palette. */
export interface PaletteDerivation {
    /** Turn added to the hue, in degrees. */
    readonly hueTurn?: number;
    /** Factor the CAM16 chroma is scaled by. */
    readonly chromaScale?: number;
}

/** The palette step a named or written out palette is seeded from. */
const SEED_STEP = 600;

/** The OKLCH chroma below which a seed counts as grey, so its whole palette stays grey. */
const GREY_SEED_CHROMA = 0.0005;

/**
 * Returns the colour a key colour seeds its palette from: a single colour itself, 
 * or the palette step nearest the seed step.
 */
export function seedOf(keyColor: KeyColor): Oklch {
    if (!isPalette(keyColor)) return keyColor;
    let nearest: number | null = null;
    for (const step of Object.keys(keyColor).map(Number)) {
        if (nearest === null || Math.abs(step - SEED_STEP) < Math.abs(nearest - SEED_STEP))
            nearest = step;
    }
    const seed = nearest === null ? undefined : keyColor[nearest];
    if (!seed) throw new Error('[theme] A palette has no steps.');
    return seed;
}

/** Returns a hue in degrees from 0 up to 360. */
function wrapHue(hue: number): number {
    return ((hue % 360) + 360) % 360;
}

/** Returns the tonal palette a key colour makes, or one derived from it. */
export function tonalPalette(keyColor: KeyColor, derivation: PaletteDerivation = {}): TonalPalette {
    const seed = seedOf(keyColor);
    const grey = seed.c < GREY_SEED_CHROMA;
    const inGamut = toSrgbGamut(seed);
    const turn = derivation.hueTurn ?? 0;
    const steps = isPalette(keyColor)
        ? Object.values(keyColor).filter(color => color.c >= GREY_SEED_CHROMA)
        : [];
    const hues: Array<readonly [number, number]> = grey
        ? [[50, 0]]
        : steps.length > 1
          ? [
                [toneOf(inGamut), wrapHue(seed.h + turn)] as const,
                ...steps
                    .map(color => [toneOf(toSrgbGamut(color)), wrapHue(color.h + turn)] as const)
                    .filter(([tone]) => tone > toneOf(inGamut) + 0.05)
            ].sort((first, second) => first[0] - second[0])
          : [[50, wrapHue(seed.h + turn)]];
    const derived = derivation.hueTurn !== undefined || derivation.chromaScale !== undefined;
    const chroma = grey ? 0 : cam16HueAndChroma(inGamut).chroma * (derivation.chromaScale ?? 1);
    return {
        hues,
        signature: `${hues.map(([tone, hue]) => `${tone.toFixed(2)}:${hue.toFixed(2)}`).join(',')}|${derived ? '' : JSON.stringify(seed)}`,
        chroma,
        seed: derived ? null : seed,
        seedTone: toneOf(inGamut)
    };
}

/**
 * Returns a palette's hue at a tone, read between its two nearest hues along the shorter turn, and held past its ends.
 */
export function hueAt(palette: TonalPalette, wantedTone: number): number {
    const { hues } = palette;
    const first = hues[0];
    const last = hues[hues.length - 1];
    if (!first || !last) return 0;
    if (wantedTone <= first[0]) return first[1];
    if (wantedTone >= last[0]) return last[1];
    for (let index = 1; index < hues.length; index += 1) {
        const upper = hues[index];
        const lower = hues[index - 1];
        if (!upper || !lower || wantedTone > upper[0]) continue;
        const share = (wantedTone - lower[0]) / (upper[0] - lower[0] || 1);
        const turn = ((upper[1] - lower[1] + 540) % 360) - 180;
        return wrapHue(lower[1] + turn * share);
    }
    return last[1];
}

/** The most OKLCH chroma the search tries, beyond any sRGB colour. */
const OKLCH_CHROMA_CEILING = 0.4;

/**
 * Returns the OKLCH chroma that gives a colour a CAM16 chroma at a tone, 
 * or the most sRGB holds there.
 */
function chromaFor(color: Oklch, wantedTone: number, camChroma: number): number {
    // A grey already measures a little CAM16 chroma, 
    // so a palette no more colourful than that stays grey.
    if (
        camChroma <= 0 ||
        cam16HueAndChroma(toSrgbGamut(atTone({ ...color, c: 0 }, wantedTone))).chroma >= camChroma
    )
        return 0;
    let low = 0;
    let high = OKLCH_CHROMA_CEILING;
    for (let step = 0; step < 22; step += 1) {
        const middle = (low + high) / 2;
        const toned = atTone({ ...color, c: middle }, wantedTone);
        if (isInSrgb(toned) && cam16HueAndChroma(toned).chroma < camChroma) low = middle;
        else high = middle;
    }
    return low;
}

/** Cache of palette tones, keyed by palette, chroma, tone and hue tone. */
const paletteCache = new Map<string, Oklch>();

/**
 * The most tones the cache holds. An app that builds a brand from every colour a picker
 * passes through starts again past it rather than growing without end.
 */
const PALETTE_CACHE_LIMIT = 50_000;

/**
 * Returns a palette's colour at a tone, inside sRGB and rounded as the engine prints it.
 * The hue is read at `hueTone`, and the seed comes back unchanged at its own tone.
 */
export function paletteTone(
    palette: TonalPalette,
    wantedTone: number,
    chroma = palette.chroma,
    hueTone = wantedTone
): Oklch {
    if (wantedTone >= 100) return WHITE;
    if (wantedTone <= 0) return BLACK;
    const cacheKey = `${palette.signature}|${chroma}|${wantedTone}|${hueTone}`;
    const cached = paletteCache.get(cacheKey);
    if (cached) return cached;

    let result: Oklch;
    const seed = palette.seed;
    // A seed inside sRGB comes back as it is. One outside goes through the search like any tone,
    // which keeps its hue where gamut mapping would turn it.
    if (
        seed &&
        isInSrgb(seed) &&
        chroma >= palette.chroma &&
        Math.abs(palette.seedTone - wantedTone) < 0.05 &&
        Math.abs(hueTone - wantedTone) < 0.05
    ) {
        result = roundInsideSrgb(seed);
    } else {
        const color: Oklch = { l: wantedTone / 100, c: 0, h: hueAt(palette, hueTone), alpha: 1 };
        result = roundInsideSrgb(
            toSrgbGamut(atTone({ ...color, c: chromaFor(color, wantedTone, chroma) }, wantedTone))
        );
    }
    if (paletteCache.size >= PALETTE_CACHE_LIMIT) paletteCache.clear();
    paletteCache.set(cacheKey, result);
    return result;
}

/**
 * Returns a neutral at a tone: the palette's hue there, 
 * with at most `chromaMax` of OKLCH chroma and never more than the seed has.
 */
export function neutralTone(palette: TonalPalette, wantedTone: number, chromaMax: number): Oklch {
    if (wantedTone >= 100) return WHITE;
    if (wantedTone <= 0) return BLACK;
    const chroma = Math.min(
        chromaMax,
        palette.seed?.c ?? chromaMax,
        palette.chroma > 0 ? chromaMax : 0
    );
    return roundInsideSrgb(
        toSrgbGamut(
            atTone(
                { l: wantedTone / 100, c: chroma, h: hueAt(palette, wantedTone), alpha: 1 },
                wantedTone
            )
        )
    );
}
