import { formatColor, formatNumber, oklch, parseColor, roundOklch } from '../color/format.ts';
import { BLACK, compositeOver, oklabDistance, type Oklch } from '../color/space.ts';
import { contrastRatio, type KeyColor, type Palette } from '../color/tone.ts';
import { seedOf } from '../color/tonal.ts';
import {
    neutralTone,
    paletteTone,
    tonalPalette,
    type PaletteDerivation,
    type TonalPalette
} from '../color/tonal.ts';
import { DURATIONS, EASINGS } from '../reference/motion.ts';
import { PALETTES, isPaletteName } from '../reference/palettes.ts';
import {
    DATA_PALETTES,
    DATA_RULES,
    DATA_COLORS,
    COLOR_ROLES,
    DEFAULT_KEY_COLORS,
    COLOR_RULES,
    CONTAINER_CHROMA,
    FEEDBACK_PALETTES,
    FEEDBACK_RULES,
    GROUNDS,
    EDGE_OPACITY,
    NEUTRAL_CHROMA,
    NON_TEXT_CONTRAST_MIN,
    ROLE_PALETTES,
    ROLE_SLOTS,
    ROLE_TONES,
    SCRIM_OPACITY,
    STATUS_ROLES,
    SURFACE_WASHES,
    TERTIARY_STATUS_CLEARANCE,
    TERTIARY_TURNS,
    TEXT_CONTRAST_MIN,
    type ColorRole,
    type ColorRule,
    type ContrastTarget,
    type KeyColorRole,
    type Mode,
    type RoleSlot
} from '../reference/roles.ts';
import {
    DISABLED_OPACITY,
    ELEVATION_DARK_MULTIPLIER,
    ELEVATION_LAYERS,
    RADIUS,
    STATE_OPACITY
} from '../reference/scales.ts';
import {
    FONT_FAMILY,
    FONT_WEIGHTS,
    HEADING_LINE_GAP_REM,
    TYPE_SCALE
} from '../reference/typography.ts';
import type { ColorConfig, FontConfig, KeyColorInput, ThemeConfig } from './config.ts';
import { roleTokenNames, systemProperty, systemReference, type TokenGroup } from './registry.ts';

/** A token's value in one mode, a colour the engine resolved or CSS text. */
type TokenValue = Oklch | string;

/** Token names mapped to their values in one mode, in the order the engine emits them. */
export type TokenMap = Map<string, TokenValue>;

/** Options that change how strictly a theme is checked. */
export interface BuildOptions {
    /** Whether a contrast shortfall fails the build rather than warning. Defaults to `true`. */
    readonly strictContrast?: boolean;
    /** Receives each warning. Defaults to `console.warn`. */
    readonly warn?: (message: string) => void;
}

/**
 * Returns an object without the keys set to `undefined`, 
 * which count as left out and so never hide a default.
 */
function withoutUndefined<T extends object>(map: T): T {
    return Object.fromEntries(Object.entries(map).filter(([, value]) => value !== undefined)) as T;
}

/** Turns a key colour from a config into a palette or a single colour. */
export function resolveKeyColor(input: KeyColorInput, role: string): KeyColor {
    if (typeof input === 'string' && isPaletteName(input.trim().toLowerCase())) {
        return PALETTES[input.trim().toLowerCase() as keyof typeof PALETTES];
    }
    if (typeof input === 'string' || 'l' in input) {
        const color = parseColor(input as string | Oklch);
        if (!color)
            throw new Error(
                `[theme] "${String(input)}", given for "${role}", is neither a palette nor a colour.`
            );
        return color;
    }
    const palette: Record<number, Oklch> = {};
    for (const [step, value] of Object.entries(input)) {
        // A step set to `undefined` is left out, as an object spread leaves it.
        if (value === undefined) continue;
        const color = parseColor(value);
        if (!color)
            throw new Error(`[theme] Step ${step} of the palette for "${role}" is not a colour.`);
        palette[Number(step)] = color;
    }
    return palette as Palette;
}

/**
 * Returns the colour a palette fills a role with in each mode, light then dark, 
 * as the role solves it, which the tertiary's clearance compares.
 */
export function roleFills(palette: TonalPalette, role: ColorRole): readonly [Oklch, Oklch] {
    const fill = (mode: Mode): Oklch => {
        const color = solveRole(palette, role, mode).get(role);
        if (!color || typeof color === 'string')
            throw new Error(`[theme] The ${role} role did not solve.`);
        return color;
    };
    return [fill('light'), fill('dark')];
}

/**
 * Returns the tertiaries a primary may derive, in the order they are tried, 
 * each turned another way.
 */
export function tertiaryCandidates(seed: KeyColor): readonly TonalPalette[] {
    const base = ROLE_PALETTES.tertiary;
    return TERTIARY_TURNS.map(turn =>
        tonalPalette(seed, { ...base, hueTurn: turn * base.hueTurn })
    );
}

/**
 * Returns the first tertiary that stays clear of every status colour the theme uses, 
 * or the one that keeps furthest from them.
 */
function chooseTertiary(seed: KeyColor, statuses: readonly TonalPalette[]): TonalPalette {
    const statusFills = statuses.map(status => roleFills(status, 'success'));
    let best: TonalPalette | null = null;
    let bestClearance = -1;
    for (const option of tertiaryCandidates(seed)) {
        const optionFills = roleFills(option, 'tertiary');
        const clearance = Math.min(
            ...statusFills.flatMap(fills =>
                fills.map((fill, index) => oklabDistance(optionFills[index] ?? fill, fill))
            )
        );
        if (clearance >= TERTIARY_STATUS_CLEARANCE) return option;
        if (clearance > bestClearance) {
            best = option;
            bestClearance = clearance;
        }
    }
    return best ?? tonalPalette(seed, ROLE_PALETTES.tertiary);
}

/**
 * Which colour tokens a theme declares: `root` every token, 
 * `derived` the roles the config gives and the ones derived from them, 
 * `named` only the roles the config gives.
 */
type ColorCoverage = 'root' | 'derived' | 'named';

/**
 * Returns a role's tonal palette: from its own colour, 
 * or from primary's for secondary and tertiary where the coverage derives them.
 */
function rolePalette(
    keyColors: Partial<Record<KeyColorRole, KeyColor>>,
    role: ColorRole,
    coverage: ColorCoverage
): TonalPalette | null {
    const own = keyColors[role];
    if (own) return tonalPalette(own);
    const primary = keyColors.primary;
    if (coverage === 'named' || !primary) return null;
    if (role === 'secondary')
        return tonalPalette(primary, ROLE_PALETTES.secondary as PaletteDerivation);
    if (role === 'tertiary') {
        return chooseTertiary(
            primary,
            STATUS_ROLES.map(status =>
                tonalPalette(keyColors[status] ?? PALETTES[FEEDBACK_PALETTES[status]])
            )
        );
    }
    return null;
}

/**
 * Returns the palette the neutrals are toned from, the surface colour's or primary's, 
 * or `null` when the coverage gives neither.
 */
function neutralPalette(
    keyColors: Partial<Record<KeyColorRole, KeyColor>>,
    coverage: ColorCoverage
): TonalPalette | null {
    if (keyColors.surface) return tonalPalette(keyColors.surface);
    return coverage !== 'named' && keyColors.primary ? tonalPalette(keyColors.primary) : null;
}

/**
 * Room the solver leaves above each contrast minimum, 
 * so rounding a colour to print it never takes it below.
 */
const CONTRAST_MARGIN = 0.02;

/** Returns a pure grey at a tone, which has the contrast of any neutral at that tone. */
function neutralGrey(wantedTone: number): Oklch {
    return neutralTone(tonalPalette(BLACK), wantedTone, 0);
}

/** Returns the rule for one slot of a role in one mode, a feedback role's own where it has one. */
function ruleFor(role: ColorRole, slot: RoleSlot, mode: Mode): ColorRule {
    const feedback = (STATUS_ROLES as readonly string[]).includes(role);
    return (feedback ? FEEDBACK_RULES[mode][slot] : undefined) ?? COLOR_RULES[mode][slot];
}

/** The tokens a slot's contrast targets stand for. */
function targetTokens(
    target: ContrastTarget,
    names: Readonly<Record<RoleSlot, string>>
): readonly string[] {
    if (target === 'grounds') return GROUNDS;
    return [names[target]];
}

/**
 * Returns one slot of a role at the tone its rule prefers or, 
 * where that falls short of a contrast target, at the nearest tone that meets it, 
 * searched toward black and toward white.
 */
function solveSlot(
    palette: TonalPalette,
    rule: ColorRule,
    role: ColorRole,
    targets: ReadonlyArray<readonly [Oklch, number]>
): Oklch {
    const chroma = Math.min(
        palette.chroma,
        rule.chroma === 'palette'
            ? palette.chroma
            : rule.chroma === 'container'
              ? CONTAINER_CHROMA[role]
              : rule.chroma
    );
    const preferred = rule.tone === 'seed' ? palette.seedTone : rule.tone;
    const colorAt = (wantedTone: number): Oklch =>
        paletteTone(palette, wantedTone, chroma, rule.hueTone);
    const meetsContrast = (color: Oklch): boolean =>
        targets.every(([target, minimum]) => contrastRatio(color, target) >= minimum);
    const first = colorAt(preferred);
    if (meetsContrast(first)) return first;
    // Try darker and lighter, and keep whichever holds nearest the preferred tone.
    let best: Oklch = first;
    let bestMove = Infinity;
    for (const limit of [0, 100]) {
        if (!meetsContrast(colorAt(limit))) continue;
        let near = preferred;
        let far = limit;
        for (let step = 0; step < 14; step += 1) {
            const middle = (near + far) / 2;
            if (meetsContrast(colorAt(middle))) far = middle;
            else near = middle;
        }
        if (Math.abs(far - preferred) < bestMove) {
            best = colorAt(far);
            bestMove = Math.abs(far - preferred);
        }
    }
    return best;
}

/** Returns a colour with a different alpha, rounded as the engine prints it. */
function withAlpha(color: Oklch, alpha: number): Oklch {
    return roundOklch({ ...color, alpha });
}

/**
 * Opacity of the shadow colour in each mode, 
 * since the shadow scale is written at dark mode strength.
 */
const SHADOW_ALPHA: Readonly<Record<Mode, number>> = {
    light: 1 / ELEVATION_DARK_MULTIPLIER,
    dark: 1
};

/** Checks one pairing's contrast, failing or warning on a shortfall. */
function checkContrast(
    foreground: Oklch,
    background: Oklch,
    context: string,
    minimum: number,
    options: BuildOptions
): void {
    const ratio = contrastRatio(foreground, background);
    if (ratio >= minimum) return;
    const message =
        `[theme] ${context} has a contrast of ${formatNumber(Math.round(ratio * 100) / 100)}:1, below the ${minimum}:1 minimum. ` +
        'Pick another key colour, or pass `strictContrast: false` to see every shortfall.';
    if (options.strictContrast === false) (options.warn ?? console.warn)(message);
    else throw new Error(message);
}

/**
 * Returns every pairing whose contrast a theme must keep, as foreground, background and minimum.
 */
function contrastPairings(): ReadonlyArray<readonly [string, string, number]> {
    const pairings: Array<readonly [string, string, number]> = [];
    for (const role of COLOR_ROLES) {
        const [base, on, container, onContainer] = roleTokenNames(role);
        pairings.push([on, base, TEXT_CONTRAST_MIN], [onContainer, container, TEXT_CONTRAST_MIN]);
        for (const ground of GROUNDS) pairings.push([base, ground, NON_TEXT_CONTRAST_MIN]);
    }
    for (const ground of GROUNDS) {
        pairings.push(
            ['on-surface', ground, TEXT_CONTRAST_MIN],
            ['on-surface-muted', ground, TEXT_CONTRAST_MIN],
            ['outline', ground, NON_TEXT_CONTRAST_MIN]
        );
    }
    pairings.push(['on-surface-inverse', 'surface-inverse', TEXT_CONTRAST_MIN]);
    for (let index = 1; index <= DATA_COLORS; index += 1)
        for (const ground of GROUNDS)
            pairings.push([`data-${index}`, ground, NON_TEXT_CONTRAST_MIN]);
    return pairings;
}

/** Every pairing whose contrast a theme must keep. */
export const CONTRAST_PAIRINGS = contrastPairings();

/**
 * Solves every slot of a role from its palette in one mode. 
 * The grounds it must read on are greys at their tones, so a role solves the same in any theme or scope.
 */
export function solveRole(palette: TonalPalette, role: ColorRole, mode: Mode): TokenMap {
    const tones = ROLE_TONES[mode];
    const [base, on, container, onContainer] = roleTokenNames(role);
    const names: Record<RoleSlot, string> = {
        role: base,
        on,
        container,
        'on-container': onContainer
    };
    const tokens: TokenMap = new Map();
    for (const slot of ROLE_SLOTS) {
        const rule = ruleFor(role, slot, mode);
        const targets: Array<readonly [Oklch, number]> = [];
        for (const [target, minimum] of rule.contrast ?? []) {
            for (const name of targetTokens(target, names)) {
                const neutralAt = (tones.neutral as Readonly<Record<string, number>>)[name];
                const value = neutralAt === undefined ? tokens.get(name) : neutralGrey(neutralAt);
                if (value && typeof value !== 'string')
                    targets.push([value, minimum + CONTRAST_MARGIN]);
            }
        }
        tokens.set(names[slot], solveSlot(palette, rule, role, targets));
    }
    return tokens;
}

/** Returns the turn between two hues, in degrees from 0 to 180. */
function hueTurn(first: number, second: number): number {
    const turn = Math.abs(first - second) % 360;
    return turn > 180 ? 360 - turn : turn;
}

/**
 * Returns the place in the engine's data colour order, from 0, of the palette nearest a colour's hue, which primary takes.
 */
export function dataPaletteIndex(keyColor: KeyColor): number {
    const hue = seedOf(keyColor).h;
    let slot = 0;
    DATA_PALETTES.forEach((name, index) => {
        const nearest = DATA_PALETTES[slot] ?? name;
        if (hueTurn(seedOf(PALETTES[name]).h, hue) < hueTurn(seedOf(PALETTES[nearest]).h, hue))
            slot = index;
    });
    return slot;
}

/**
 * Returns the key colours of the data colours: the ones a theme gives, 
 * then the engine's order from primary's place. 
 * Each colour given takes the place of the palette nearest its hue.
 */
function dataKeyColors(primary: KeyColor | null, given: readonly KeyColor[]): KeyColor[] {
    if (!primary) return given.slice(0, DATA_COLORS);
    const order: Array<KeyColor | null> = DATA_PALETTES.map(name => PALETTES[name]);
    const slot = dataPaletteIndex(primary);
    order[slot] = primary;
    for (const key of given) order[dataPaletteIndex(key)] = null;
    const rest = [...order.slice(slot), ...order.slice(0, slot)].filter(
        (key): key is KeyColor => key !== null
    );
    return [...given, ...rest].slice(0, DATA_COLORS);
}

/**
 * Whether two key colours are the same colour or palette, whether or not they are the same object.
 */
function sameKeyColor(first: KeyColor, second: KeyColor): boolean {
    return first === second || tonalPalette(first).signature === tonalPalette(second).signature;
}

/** Solves a data colour from its palette in one mode, at 3:1 on every ground. */
export function solveData(palette: TonalPalette, mode: Mode): Oklch {
    const rule = DATA_RULES[mode];
    const targets = GROUNDS.map(
        ground =>
            [
                neutralGrey(
                    (ROLE_TONES[mode].neutral as Readonly<Record<string, number>>)[ground] ?? 0
                ),
                NON_TEXT_CONTRAST_MIN + CONTRAST_MARGIN
            ] as const
    );
    return solveSlot(palette, rule, 'primary', targets);
}

/**
 * Builds the colour tokens of a colour config in one mode, 
 * as far as its coverage reaches, after checking their contrast.
 */
export function buildColorTokens(
    colorConfig: ColorConfig,
    mode: Mode,
    coverage: ColorCoverage,
    options: BuildOptions = {}
): TokenMap {
    const complete = coverage === 'root';
    const { data, ...named } = colorConfig;
    const roles = withoutUndefined(named);
    const merged = complete ? { ...DEFAULT_KEY_COLORS, ...roles } : roles;
    const keyColors: Partial<Record<KeyColorRole, KeyColor>> = {};
    for (const [role, value] of Object.entries(merged)) {
        if (value !== undefined)
            keyColors[role as KeyColorRole] = resolveKeyColor(value as KeyColorInput, role);
    }
    const tones = ROLE_TONES[mode];
    const tokens: TokenMap = new Map();

    // The neutrals come first, because every role is solved against the grounds.
    const neutral = neutralPalette(keyColors, coverage);
    if (neutral) {
        for (const [name, wantedTone] of Object.entries(tones.neutral))
            tokens.set(name, neutralTone(neutral, wantedTone, NEUTRAL_CHROMA.neutral));
        for (const [name, wantedTone] of Object.entries(tones.neutralMuted))
            tokens.set(name, neutralTone(neutral, wantedTone, NEUTRAL_CHROMA.neutralMuted));
    }

    for (const role of COLOR_ROLES) {
        const palette = rolePalette(keyColors, role, coverage);
        if (palette)
            for (const [name, value] of solveRole(palette, role, mode)) tokens.set(name, value);
    }
    // A scope that names no primary declares only the data colours it gives.
    const dataColors = dataKeyColors(
        coverage === 'named' ? null : (keyColors.primary ?? null),
        (data ?? []).map((value, index) => resolveKeyColor(value, `data-${index + 1}`))
    );
    dataColors.forEach((key, index) => {
        // Primary's own place is the primary colour itself. 
        // A data colour written as the same colour as primary is primary too, as it is in Sass.
        const primaryColor =
            keyColors.primary && sameKeyColor(key, keyColors.primary)
                ? tokens.get('primary')
                : undefined;
        tokens.set(`data-${index + 1}`, primaryColor ?? solveData(tonalPalette(key), mode));
    });

    const onSurface = tokens.get('on-surface');
    if (tokens.has('surface') && onSurface && typeof onSurface !== 'string') {
        for (const [name, opacity] of Object.entries(SURFACE_WASHES[mode]))
            tokens.set(name, withAlpha(onSurface, opacity));
        tokens.set('scrim', withAlpha(BLACK, SCRIM_OPACITY[mode]));
        tokens.set('shadow-color', withAlpha(BLACK, SHADOW_ALPHA[mode]));
        for (const [name, opacity] of Object.entries(EDGE_OPACITY[mode]))
            tokens.set(name, withAlpha(onSurface, opacity));
    }

    for (const [foreground, background, minimum] of CONTRAST_PAIRINGS) {
        const front = tokens.get(foreground);
        const back = tokens.get(background);
        if (front && back && typeof front !== 'string' && typeof back !== 'string') {
            // A translucent edge is checked as it looks over the ground.
            checkContrast(
                front.alpha < 1 ? compositeOver(front, back) : front,
                back,
                `"${foreground}" on "${background}" (${mode})`,
                minimum,
                options
            );
        }
    }
    // A wash is translucent, so the text on it is checked as it looks over each ground it can sit on.
    for (const wash of Object.keys(SURFACE_WASHES[mode])) {
        const layer = tokens.get(wash);
        for (const ground of GROUNDS) {
            const back = tokens.get(ground);
            if (!layer || !back || typeof layer === 'string' || typeof back === 'string') continue;
            const washed = compositeOver(layer, back);
            for (const text of ['on-surface', 'on-surface-muted']) {
                const front = tokens.get(text);
                if (front && typeof front !== 'string') {
                    checkContrast(
                        front,
                        washed,
                        `"${text}" on "${wash}" over "${ground}" (${mode})`,
                        TEXT_CONTRAST_MIN,
                        options
                    );
                }
            }
        }
    }
    return tokens;
}

/** A font name CSS reads without quotes: one word, such as `Inter` or `sans-serif`. */
const BARE_FONT_NAME = /^-?[a-z_][\w-]*$/i;

/**
 * Serializes a font family or stack, quoting each name that is not one plain word. 
 * A name already in quotes, and a stack written as one string with commas, are taken as they are.
 */
function formatFontFamily(family: string | readonly string[]): string {
    const names = typeof family === 'string' ? [family] : family;
    return names
        .map(member => member.trim())
        .map(member =>
            BARE_FONT_NAME.test(member) || /^["']/.test(member) || member.includes(',')
                ? member
                : `"${member.replace(/["\\]/g, '\\$&')}"`
        )
        .join(', ');
}

/** Formats a rem length. */
function formatRem(value: number): string {
    return `${formatNumber(value)}rem`;
}

/**
 * Builds the typography tokens, every one for a complete theme and only the named keys for a
 * partial one.
 */
export function buildTypographyTokens(config: FontConfig, complete: boolean): TokenMap {
    const tokens: TokenMap = new Map();
    const family = config.family ?? (complete ? FONT_FAMILY : undefined);
    const given = withoutUndefined(config.weight ?? {});
    const weights = complete ? { ...FONT_WEIGHTS, ...given } : given;
    if (family) tokens.set('font-family', formatFontFamily(family));
    for (const [name, weight] of Object.entries(weights))
        if (weight !== undefined) tokens.set(`font-weight-${name}`, String(weight));
    if (!complete) return tokens;

    for (const [style, scale] of Object.entries(TYPE_SCALE)) {
        tokens.set(`${style}-font-size`, formatRem(scale.fontSizeRem));
        tokens.set(
            `${style}-line-height`,
            formatRem(scale.lineHeightRem ?? scale.fontSizeRem + HEADING_LINE_GAP_REM)
        );
        tokens.set(`${style}-letter-spacing`, scale.letterSpacing);
    }
    return tokens;
}

/** The custom property that caps every duration, set only on the root. */
export const DURATION_CAP_PROPERTY = systemProperty('duration-cap');

/** Builds the fixed tokens: radius, elevation, motion and state. */
export function buildStaticTokens(): ReadonlyMap<string, [TokenGroup, string]> {
    const tokens = new Map<string, [TokenGroup, string]>();
    for (const [name, radius] of Object.entries(RADIUS))
        tokens.set(`radius-${name}`, ['radius', radius]);
    for (const [level, layers] of Object.entries(ELEVATION_LAYERS)) {
        const value =
            layers.length === 0
                ? 'none'
                : layers
                      .map(
                          ([x, y, blur, spread, strength]) =>
                              `${x} ${y} ${blur} ${spread} color-mix(in oklch, ${systemReference('shadow-color')} ${formatNumber(strength * ELEVATION_DARK_MULTIPLIER)}%, transparent)`
                      )
                      .join(', ');
        tokens.set(`elevation-${level}`, ['elevation', value]);
    }
    // Each duration is capped by one property on the root, so reduced motion shortens them all.
    for (const [name, duration] of Object.entries(DURATIONS))
        tokens.set(`duration-${name}`, [
            'motion',
            `min(${duration}, var(${DURATION_CAP_PROPERTY}, ${duration}))`
        ]);
    for (const [name, easing] of Object.entries(EASINGS))
        tokens.set(`easing-${name}`, ['motion', easing]);
    for (const [name, opacity] of Object.entries(STATE_OPACITY))
        tokens.set(`opacity-${name}`, ['state', String(opacity)]);
    for (const [name, opacity] of Object.entries(DISABLED_OPACITY))
        tokens.set(`opacity-disabled-${name}`, ['state', String(opacity)]);
    return tokens;
}

/** The tokens no config key changes. */
export const STATIC_TOKENS = buildStaticTokens();

/** A theme's tokens in one mode, split by group. */
export interface ModeTokens {
    readonly color: TokenMap;
    readonly typography: TokenMap;
    readonly static: TokenMap;
}

/**
 * Builds a config's tokens in one mode: every token on the root, only what a scope names elsewhere.
 */
export function buildModeTokens(
    config: ThemeConfig,
    mode: Mode,
    root: boolean,
    options: BuildOptions = {}
): ModeTokens {
    const emitsColor = root || config.color !== undefined;
    const emitsTypography = root || config.font !== undefined;
    const coverage: ColorCoverage = root ? 'root' : 'derived';
    const color = emitsColor
        ? buildColorTokens(config.color ?? {}, mode, coverage, options)
        : new Map();
    const typography = emitsTypography ? buildTypographyTokens(config.font ?? {}, root) : new Map();
    const staticTokens: TokenMap = new Map();
    if (root) for (const [name, [, value]] of STATIC_TOKENS) staticTokens.set(name, value);
    return { color, typography, static: staticTokens };
}

/** Formats a token value as CSS. */
export function formatTokenValue(value: TokenValue): string {
    return typeof value === 'string' ? value : formatColor(value);
}

/** Builds a single colour in OKLCH, for configs that write colours in code. */
export { oklch };
