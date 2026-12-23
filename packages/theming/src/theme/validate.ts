import { parseColor } from '../color/format.ts';
import { PALETTES, TONAL_STEPS, isPaletteName } from '../reference/palettes.ts';
import { DATA_COLORS, KEY_COLOR_ROLES } from '../reference/roles.ts';
import { FONT_WEIGHT_NAMES } from '../reference/typography.ts';
import { describeValue, type ThemeConfig } from './config.ts';

/** Keys a theme config may have. */
const THEME_CONFIG_KEYS = ['themeMode', 'color', 'font', 'elevation'];

/** Possible theme modes of a config. */
const THEME_MODES = ['system', 'light', 'dark'];

/** Throws when an object has a key outside the allowed ones. */
function checkKeys(
    value: unknown,
    allowed: readonly string[],
    subject: string
): Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new Error(`[theme] The ${subject} must be an object, such as \`{ key: value }\`.`);
    }
    for (const key of Object.keys(value)) {
        if (!allowed.includes(key))
            throw new Error(
                `[theme] The ${subject} has an unknown key, "${key}". Use one of ${allowed.join(', ')}.`
            );
    }
    return value as Record<string, unknown>;
}

/**
 * Returns an object's entries without the keys set to `undefined`, which count as left out,
 * as an object spread leaves them.
 */
function definedEntries(map: Record<string, unknown>): Array<[string, unknown]> {
    return Object.entries(map).filter(([, value]) => value !== undefined);
}

/**
 * Throws when a colour is translucent, because the engine can only promise the contrast of opaque colours.
 */
function checkOpaque(text: unknown, context: string): void {
    const color = parseColor(text as string);
    if (!color)
        throw new Error(
            typeof text === 'object' && text !== null
                ? `[theme] The colour for ${context}, ${describeValue(text)}, is not a colour. Channels written in code are numbers: \`l\` and \`alpha\` from 0 to 1, \`c\` from 0 and \`h\` in degrees.`
                : `[theme] The colour for ${context}, "${String(text)}", is not a colour. Give hex, \`rgb()\`, \`oklch()\` or \`oklab()\`.`
        );
    if (color.alpha < 1) {
        throw new Error(
            `[theme] The colour for ${context} is translucent. Give an opaque colour, because the engine can only promise the contrast of opaque colours.`
        );
    }
}

/** Throws on a key colour that is not a palette name, a palette or an opaque colour. */
function checkKeyColor(role: string, value: unknown): void {
    if (typeof value === 'string') {
        if (isPaletteName(value.trim().toLowerCase())) return;
        if (parseColor(value) === null) {
            throw new Error(
                `[theme] "${value}", given for "${role}", is neither a palette nor a colour. Use a colour or one of ${Object.keys(PALETTES).join(', ')}.`
            );
        }
        checkOpaque(value, `role "${role}"`);
        return;
    }
    if (
        typeof value === 'object' &&
        value !== null &&
        'l' in value &&
        'c' in value &&
        'h' in value
    ) {
        checkOpaque(value, `role "${role}"`);
        return;
    }
    const palette = definedEntries(
        checkKeys(value, TONAL_STEPS.map(String), `palette for "${role}"`)
    );
    if (palette.length === 0) {
        throw new Error(
            `[theme] The palette for "${role}" is empty. Give at least one step, such as \`{ 500: '#7c3aed' }\`.`
        );
    }
    for (const [step, color] of palette) checkOpaque(color, `${role} tone ${step}`);
}

/** Throws on a data colour list that is not 1 to 8 key colours. */
function checkDataColors(value: unknown): void {
    if (!Array.isArray(value) || value.length === 0 || value.length > DATA_COLORS) {
        throw new Error(
            `[theme] \`color.data\` is a list of 1 to ${DATA_COLORS} key colours for the series, from \`data-1\` on, such as \`['violet', 'amber']\`.`
        );
    }
    value.forEach((series: unknown, index) => checkKeyColor(`data-${index + 1}`, series));
}

/**
 * Throws on anything in a theme config the engine would not understand, 
 * so a typo never gives the default theme.
 */
export function validateThemeConfig(config: ThemeConfig): void {
    const map = checkKeys(config, THEME_CONFIG_KEYS, 'theme config');
    if (map['themeMode'] !== undefined && !THEME_MODES.includes(String(map['themeMode']))) {
        throw new Error(
            `[theme] "${String(map['themeMode'])}" is not a theme mode. Use one of ${THEME_MODES.join(', ')}.`
        );
    }
    if (map['color'] !== undefined) {
        const color = checkKeys(map['color'], [...KEY_COLOR_ROLES, 'data'], 'colour config');
        for (const [role, value] of definedEntries(color)) {
            if (role === 'data') checkDataColors(value);
            else checkKeyColor(role, value);
        }
    }
    if (map['font'] !== undefined) {
        const font = checkKeys(map['font'], ['family', 'weight'], 'font config');
        const family = font['family'];
        const names: unknown[] = Array.isArray(family) ? family : [family];
        if (
            family !== undefined &&
            (names.length === 0 ||
                !names.every(name => typeof name === 'string' && name.trim() !== ''))
        ) {
            throw new Error(
                `[theme] \`font.family\` is one font stack: a name or a list of names, such as \`['Inter', 'sans-serif']\`.`
            );
        }
        const weights =
            font['weight'] === undefined
                ? {}
                : checkKeys(font['weight'], FONT_WEIGHT_NAMES, 'font.weight');
        for (const [name, weight] of definedEntries(weights)) {
            if (typeof weight !== 'number' || !(weight >= 1 && weight <= 1000)) {
                throw new Error(
                    `[theme] Font weight "${name}" is ${describeValue(weight)}. Give a number from 1 to 1000, such as \`600\`.`
                );
            }
        }
    }
}
