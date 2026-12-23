import {
    DATA_COLORS,
    COLOR_ROLES,
    ROLE_TONES,
    EDGE_OPACITY,
    SURFACE_WASHES,
    type ColorRole,
    type EdgeToken,
    type NeutralMutedToken,
    type NeutralToken
} from '../reference/roles.ts';
import { DURATIONS, EASINGS } from '../reference/motion.ts';
import { DISABLED_OPACITY, ELEVATION_LAYERS, RADIUS, STATE_OPACITY } from '../reference/scales.ts';
import {
    FONT_WEIGHT_NAMES,
    TYPE_SCALE,
    type FontWeightName,
    type TypeCategory
} from '../reference/typography.ts';

/** Prefix of every system token. */
const SYSTEM_PREFIX = 'durusu-sys';

/** Possible names of the four tokens of a colour role. */
type RoleTokenName<Role extends string> =
    Role | `on-${Role}` | `${Role}-container` | `on-${Role}-container`;

/** Possible names of a colour token. */
export type ColorTokenName =
    | RoleTokenName<ColorRole>
    | NeutralToken
    | NeutralMutedToken
    | EdgeToken
    | 'surface-subtle'
    | 'surface-strong'
    | 'scrim'
    | 'shadow-color'
    | `data-${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`;

/** Possible names of a style of the type scale. */
export type TypeStyleName = `${TypeCategory}-${'large' | 'medium' | 'small'}`;

/** Possible names of a typography token. */
export type TypographyTokenName =
    | 'font-family'
    | `font-weight-${FontWeightName}`
    | `${TypeStyleName}-${'font-size' | 'line-height' | 'letter-spacing'}`;

/** Possible names of a radius token: a stop of the scale. */
export type RadiusTokenName = `radius-${keyof typeof RADIUS}`;

/** Possible names of an elevation token. */
export type ElevationTokenName = `elevation-${keyof typeof ELEVATION_LAYERS}`;

/** Possible names of a motion token: a duration or an easing curve. */
export type MotionTokenName =
    `duration-${keyof typeof DURATIONS}` | `easing-${keyof typeof EASINGS}`;

/** Possible names of a state opacity token. */
export type StateTokenName =
    `opacity-${keyof typeof STATE_OPACITY}` | `opacity-disabled-${keyof typeof DISABLED_OPACITY}`;

/** Possible names of a system token, without its `--durusu-sys-` prefix. */
export type SystemTokenName =
    | ColorTokenName
    | TypographyTokenName
    | RadiusTokenName
    | ElevationTokenName
    | MotionTokenName
    | StateTokenName;

/** Possible groups of system tokens. */
export type TokenGroup = 'color' | 'typography' | 'radius' | 'elevation' | 'motion' | 'state';

/** Groups whose tokens no config key changes, emitted only by a complete root theme. */
export const STATIC_GROUPS: readonly TokenGroup[] = ['radius', 'elevation', 'motion', 'state'];

/** Every group, in the order the engine emits them. */
export const TOKEN_GROUPS: readonly TokenGroup[] = ['color', 'typography', ...STATIC_GROUPS];

/** A system token's entry in the catalogue. */
export interface TokenEntry {
    /** Name of the token, without its prefix. */
    readonly name: SystemTokenName;
    /** Group the token belongs to. */
    readonly group: TokenGroup;
    /** What the token is for, in one sentence. */
    readonly description: string;
}

/** Returns the four token names of a colour role in the order the engine emits them. */
export function roleTokenNames(
    role: ColorRole
): readonly [ColorTokenName, ColorTokenName, ColorTokenName, ColorTokenName] {
    return [role, `on-${role}`, `${role}-container`, `on-${role}-container`];
}

/**
 * Replaces each dot in a scale stop with a dash, 
 * because a dot is not valid in a custom property name.
 */
function stopName(stop: string | number): string {
    return String(stop).replace(/\./g, '-');
}

/** Returns a system token's custom property name. */
export function systemProperty(name: string): string {
    return `--${SYSTEM_PREFIX}-${stopName(name)}`;
}

/** Returns a `var()` reference to a system token. */
export function systemReference(name: string): string {
    return `var(${systemProperty(name)})`;
}

/** Describes the tokens of a colour role. */
function roleTokenEntries(role: ColorRole): TokenEntry[] {
    const [base, on, container, onContainer] = roleTokenNames(role);
    return [
        {
            name: base,
            group: 'color',
            description: `The ${role} colour, for fills, text and edges that carry the ${role} role.`
        },
        { name: on, group: 'color', description: `Text and icons on the ${role} colour.` },
        {
            name: container,
            group: 'color',
            description: `A quieter ${role} fill, for chips, selected rows and tonal controls.`
        },
        {
            name: onContainer,
            group: 'color',
            description: `Text and icons on the ${role} container.`
        }
    ];
}

/** Descriptions of the neutral colour tokens. */
const NEUTRAL_DESCRIPTIONS: Readonly<
    Record<
        | NeutralToken
        | NeutralMutedToken
        | EdgeToken
        | 'surface-subtle'
        | 'surface-strong'
        | 'scrim'
        | 'shadow-color',
        string
    >
> = {
    background: 'The page behind every surface.',
    surface: 'Fields, panels, cards and every other surface, flat or raised. A shadow lifts it.',
    'surface-overlay':
        'Menus, popovers, toasts, drawers and dialogs: the surface in light mode, a lighter tint in dark mode, where a shadow barely shows.',
    'on-surface': 'Text and icons on any surface.',
    'surface-inverse': 'A surface in the opposite mode, for tooltips and toasts.',
    'on-surface-inverse': 'Text and icons on the inverse surface.',
    'on-surface-muted': 'Secondary text, hints and placeholder text.',
    outline:
        'Edges of controls that must stand out, such as an input or an outlined button: translucent `on-surface` at 3:1 on every ground.',
    'outline-subtle':
        'Hairlines and dividers that only group content: a faint translucent `on-surface`.',
    'surface-subtle':
        'A translucent wash for hovered rows and quiet fills, the same over any ground.',
    'surface-strong': 'A stronger translucent wash for pressed rows and tracks.',
    scrim: 'The dimming layer behind modal surfaces.',
    'shadow-color': 'The colour every shadow is cast in.'
};

/**
 * Returns the colour tokens the neutral key gives, the surfaces, the text on them, the edges and the washes.
 */
export function neutralTokenNames(): string[] {
    return Object.keys(NEUTRAL_DESCRIPTIONS);
}

/** What each state layer opacity is for. */
const STATE_DESCRIPTIONS: Readonly<Record<keyof typeof STATE_OPACITY, string>> = {
    hover: 'Opacity of the hover and focus state layer, and of a selected row or day.',
    press: 'Opacity of the press state layer, and of a current item or selected text.',
    drag: 'Opacity of the drag state layer.'
};

/** Returns the catalogue of every system token, in the order the engine emits them. */
export function tokenCatalog(): readonly TokenEntry[] {
    const entries: TokenEntry[] = [];
    for (const role of COLOR_ROLES) entries.push(...roleTokenEntries(role));
    const neutralNames = [
        ...(Object.keys(ROLE_TONES.light.neutral) as NeutralToken[]),
        ...(Object.keys(ROLE_TONES.light.neutralMuted) as NeutralMutedToken[]),
        ...(Object.keys(EDGE_OPACITY.light) as EdgeToken[]),
        ...(Object.keys(SURFACE_WASHES.light) as Array<'surface-subtle' | 'surface-strong'>),
        'scrim' as const,
        'shadow-color' as const
    ];
    for (const name of neutralNames)
        entries.push({ name, group: 'color', description: NEUTRAL_DESCRIPTIONS[name] });
    for (let index = 1; index <= DATA_COLORS; index += 1) {
        entries.push({
            name: `data-${index}` as ColorTokenName,
            group: 'color',
            description:
                index === 1
                    ? "The first data colour, for a chart or meter with one part: primary in light mode, and primary's hue in dark mode."
                    : `Data colour ${index}, for part ${index} of a chart or a meter group, at 3:1 on every ground.`
        });
    }

    entries.push({
        name: 'font-family',
        group: 'typography',
        description: 'The font stack every style of the type scale is set in.'
    });
    for (const weight of FONT_WEIGHT_NAMES) {
        entries.push({
            name: `font-weight-${weight}`,
            group: 'typography',
            description: `The ${weight} font weight.`
        });
    }
    for (const style of Object.keys(TYPE_SCALE) as TypeStyleName[]) {
        entries.push(
            {
                name: `${style}-font-size`,
                group: 'typography',
                description: `Font size of the ${style} style.`
            },
            {
                name: `${style}-line-height`,
                group: 'typography',
                description: `Line height of the ${style} style.`
            },
            {
                name: `${style}-letter-spacing`,
                group: 'typography',
                description: `Letter spacing of the ${style} style.`
            }
        );
    }
    for (const stop of Object.keys(RADIUS) as Array<keyof typeof RADIUS>) {
        entries.push({
            name: `radius-${stop}`,
            group: 'radius',
            description: `Corner radius ${stop}.`
        });
    }
    for (const level of Object.keys(ELEVATION_LAYERS)) {
        entries.push({
            name: `elevation-${level}` as ElevationTokenName,
            group: 'elevation',
            description: `The shadow of elevation level ${level}.`
        });
    }
    for (const duration of Object.keys(DURATIONS)) {
        entries.push({
            name: `duration-${duration}` as MotionTokenName,
            group: 'motion',
            description: `A duration of ${duration}ms at full motion, capped under reduced motion.`
        });
    }
    for (const easing of Object.keys(EASINGS) as Array<keyof typeof EASINGS>) {
        entries.push({
            name: `easing-${easing}`,
            group: 'motion',
            description: `The ${easing} easing curve.`
        });
    }
    for (const state of Object.keys(STATE_OPACITY) as Array<keyof typeof STATE_OPACITY>) {
        entries.push({
            name: `opacity-${state}`,
            group: 'state',
            description: STATE_DESCRIPTIONS[state]
        });
    }
    entries.push(
        {
            name: 'opacity-disabled-container',
            group: 'state',
            description: "Opacity of a disabled control's container: its fill, track or edge."
        },
        {
            name: 'opacity-disabled-content',
            group: 'state',
            description: "Opacity of a disabled control's content: its text and icons."
        }
    );
    return entries;
}

/** The catalogue of every system token, by name. */
export const TOKEN_CATALOG: ReadonlyMap<string, TokenEntry> = new Map(
    tokenCatalog().map(entry => [entry.name, entry])
);

/** Returns the names of the system tokens a value refers to with `var()`. */
export function referencedTokens(value: string): string[] {
    const prefix = `var(--${SYSTEM_PREFIX}-`;
    const names: string[] = [];
    let index = value.indexOf(prefix);
    while (index !== -1) {
        const rest = value.slice(index + prefix.length);
        const end = rest.search(/[,) ]/);
        names.push(end === -1 ? rest : rest.slice(0, end));
        index = value.indexOf(prefix, index + prefix.length);
    }
    return names;
}

/** Returns the Levenshtein distance between two strings. */
function editDistance(from: string, to: string): number {
    let previous = Array.from({ length: to.length + 1 }, (_, index) => index);
    for (let fromIndex = 1; fromIndex <= from.length; fromIndex += 1) {
        const current = [fromIndex];
        for (let toIndex = 1; toIndex <= to.length; toIndex += 1) {
            const cost = from[fromIndex - 1] === to[toIndex - 1] ? 0 : 1;
            current.push(
                Math.min(
                    (previous[toIndex] ?? 0) + 1,
                    (current[toIndex - 1] ?? 0) + 1,
                    (previous[toIndex - 1] ?? 0) + cost
                )
            );
        }
        previous = current;
    }
    return previous[to.length] ?? 0;
}

/**
 * Returns up to five token names an unknown name was likely meant to be, nearest spelling first.
 */
function similarTokenNames(unknownName: string): string[] {
    const names = [...TOKEN_CATALOG.keys()];
    const maxDistance = Math.max(2, Math.floor(unknownName.length / 3));
    const bySpelling = names
        .map(name => ({ name, distance: editDistance(unknownName, name) }))
        .filter(({ distance }) => distance > 0 && distance <= maxDistance)
        .sort((first, second) => first.distance - second.distance)
        .slice(0, 5)
        .map(({ name }) => name);
    if (bySpelling.length > 0) return bySpelling;
    const segments = unknownName.split('-');
    const first = segments[0] ?? '';
    const last = segments[segments.length - 1] ?? '';
    return names
        .filter(name => name.split('-').some(segment => segment === first || segment === last))
        .slice(0, 5);
}

/** Returns the sentence an unknown token message ends with. */
export function unknownTokenHint(name: string): string {
    const similar = similarTokenNames(name);
    if (similar.length > 0) return `Did you mean one of these: ${similar.join(', ')}?`;
    return `No token has a similar name. There are ${TOKEN_CATALOG.size} tokens, listed in TOKENS.md.`;
}
