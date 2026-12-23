import { describeValue, type ThemeConfig, type TokenOverrides } from './config.ts';
import { systemReference, unknownTokenHint, TOKEN_CATALOG } from './registry.ts';

/** Throws a theme error. */
function throwThemeError(message: string): never {
    throw new Error(`[theme] ${message}`);
}

/**
 * Returns an object's entries after checking it is a plain object whose keys are all allowed. 
 * A key set to `undefined` counts as left out.
 */
function allowedEntries(
    value: unknown,
    allowed: readonly string[] | null,
    subject: string
): Array<[string, unknown]> {
    if (typeof value !== 'object' || value === null || Array.isArray(value))
        throwThemeError(`The ${subject} must be an object, such as \`{ key: value }\`.`);
    const list = Object.entries(value as Record<string, unknown>);
    if (allowed)
        for (const [key] of list)
            if (!allowed.includes(key))
                throwThemeError(
                    `The ${subject} has an unknown key, "${key}". Use one of ${allowed.join(', ')}.`
                );
    return list.filter(([, entry]) => entry !== undefined);
}

/** Throws unless a value is a CSS value: text or a number. */
function requireCssValue(value: unknown, subject: string): string {
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
    return throwThemeError(`${subject} is ${describeValue(value)}, which is not a CSS value.`);
}

/** The elevation levels, as a config names them. */
const ELEVATION_LEVELS = ['1', '2', '3', '4', '5'];

/** A number written as text, such as `2` or `-0.5`, which is no box shadow. */
const BARE_NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)$/;

/**
 * Returns the level an elevation value names, or `null` for a box shadow. 
 * A level always casts a shadow, so `0`, `none` and any other bare number fail.
 */
function referencedLevel(value: unknown, subject: string): string | null {
    const text = typeof value === 'string' ? value.trim() : value;
    const level = typeof text === 'number' ? String(text) : text;
    if (typeof level === 'string' && ELEVATION_LEVELS.includes(level)) return level;
    if (
        typeof text === 'number' ||
        (typeof text === 'string' && (text.toLowerCase() === 'none' || BARE_NUMBER.test(text)))
    )
        throwThemeError(
            `\`${subject}\` is ${describeValue(value)}. Give a level from 1 to 5 or a box shadow: a level always casts a shadow.`
        );
    return null;
}

/** Resolves a theme's `elevation` into the system tokens it declares, checking every level. */
export function elevationTokens(theme: ThemeConfig): Map<string, string> {
    const tokens = new Map<string, string>();
    const named = new Map<string, string>();
    for (const [level, value] of allowedEntries(
        theme.elevation ?? {},
        ELEVATION_LEVELS,
        'elevation'
    )) {
        const other = referencedLevel(value, `elevation.${level}`);
        if (other !== null) named.set(level, other);
        tokens.set(
            `elevation-${level}`,
            other === null
                ? requireCssValue(value, `elevation.${level}`)
                : systemReference(`elevation-${other}`)
        );
    }
    // A level that names itself, straight or through other levels, would have no shadow at all.
    for (const level of named.keys()) {
        let next = named.get(level);
        for (let step = 0; next !== undefined && step < ELEVATION_LEVELS.length; step += 1) {
            if (next === level)
                throwThemeError(
                    `\`elevation.${level}\` comes back to level ${level} itself. Give a level whose own shadow is a box shadow or the engine's.`
                );
            next = named.get(next);
        }
    }
    return tokens;
}

/**
 * Checks system token overrides by name and value, 
 * so a typo fails rather than giving the default look.
 */
export function overrideTokens(overrides: TokenOverrides): Map<string, string> {
    const tokens = new Map<string, string>();
    for (const [name, value] of allowedEntries(overrides, null, 'token overrides')) {
        if (!TOKEN_CATALOG.has(name))
            throwThemeError(`"${name}" is not a system token. ${unknownTokenHint(name)}`);
        tokens.set(name, requireCssValue(value, `Token "${name}"`));
    }
    return tokens;
}
