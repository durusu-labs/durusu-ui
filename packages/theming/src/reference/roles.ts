import type { PaletteDerivation } from '../color/tonal.ts';
import { DEFAULT_PALETTE, type PaletteName } from './palettes.ts';

/** The colour modes a theme is built in. */
export type Mode = 'light' | 'dark';

/** Colour roles that carry a brand. */
const BRAND_ROLES = ['primary', 'secondary', 'tertiary'] as const;

/** Colour roles that carry a status. */
export const STATUS_ROLES = ['success', 'warning', 'danger', 'info'] as const;

/** Every colour role a component can take as its colour, brand roles first. */
export const COLOR_ROLES = [...BRAND_ROLES, ...STATUS_ROLES] as const;

/** Possible colour roles a component can take. */
export type ColorRole = (typeof COLOR_ROLES)[number];

/** Every key a theme's colour config may set: the colour roles and the surface. */
export const KEY_COLOR_ROLES = [...COLOR_ROLES, 'surface'] as const;

/** Possible keys of a theme's colour config. */
export type KeyColorRole = (typeof KEY_COLOR_ROLES)[number];

/**
 * The palette each feedback role takes unless a config gives another, 
 * chosen for the meaning its hue carries.
 */
export const FEEDBACK_PALETTES = {
    success: 'emerald',
    warning: 'amber',
    danger: 'red',
    info: 'blue'
} as const satisfies Record<(typeof STATUS_ROLES)[number], PaletteName>;

/** Key colours a complete theme takes when its config names none, by palette name. */
export const DEFAULT_KEY_COLORS = { primary: DEFAULT_PALETTE, ...FEEDBACK_PALETTES } as const;

/** The slots of a colour role. */
export const ROLE_SLOTS = ['on', 'role', 'container', 'on-container'] as const;

/**
 * Possible slots of a colour role, in the order they are solved: 
 * each slot's contrast targets come before it.
 */
export type RoleSlot = (typeof ROLE_SLOTS)[number];

/** What a slot must stay readable against: another slot of its role, or every ground. */
export type ContrastTarget = 'on' | 'container' | 'grounds';

/** How one slot of a colour role is made in one mode. */
export interface ColorRule {
    /** The tone it prefers, as CIE L*, or `seed` for the tone of the colour the theme gave. */
    readonly tone: number | 'seed';
    /**
     * Its CAM16 chroma: the role palette's own, the role's container chroma, or a number.
     * None of them goes above the palette's.
     */
    readonly chroma: 'palette' | 'container' | number;
    /**
     * The contrast it must keep. Where the tone it prefers falls short, 
     * the tone moves away from the targets until it holds.
     */
    readonly contrast?: ReadonlyArray<readonly [ContrastTarget, number]>;
    /**
     * The tone whose hue it takes, where that is not its own: 
     * a dark container takes the hue of the light one, so a container is one tint in both modes.
     */
    readonly hueTone?: number;
}

/**
 * How every colour role is made, slot by slot, in each mode. 
 * The docs, the checks and the Sass all come from this table. 
 * Contrast picks the final tone, so no palette can fail.
 */
export const COLOR_RULES: Readonly<Record<Mode, Readonly<Record<RoleSlot, ColorRule>>>> = {
    light: {
        on: { tone: 100, chroma: 0 },
        role: {
            tone: 'seed',
            chroma: 'palette',
            contrast: [
                ['on', 4.5],
                ['grounds', 3]
            ]
        },
        container: { tone: 90, chroma: 'container' },
        'on-container': { tone: 10, chroma: 'palette', contrast: [['container', 4.5]] }
    },
    dark: {
        on: { tone: 20, chroma: 'palette' },
        role: {
            tone: 80,
            chroma: 'palette',
            contrast: [
                ['on', 4.5],
                ['grounds', 3]
            ]
        },
        container: { tone: 30, chroma: 'container', hueTone: 90 },
        'on-container': { tone: 90, chroma: 'palette', contrast: [['container', 4.5]] }
    }
};

/**
 * Where a feedback role's slots differ from the table: a quiet tint as the container, 
 * the status colour itself as its text, and tone 70 for the role in dark mode.
 */
export const FEEDBACK_RULES: Readonly<Record<Mode, Partial<Record<RoleSlot, ColorRule>>>> = {
    light: {
        container: { tone: 96, chroma: 'container' },
        'on-container': { tone: 40, chroma: 'palette', contrast: [['container', 4.5]] }
    },
    dark: {
        role: {
            tone: 70,
            chroma: 'palette',
            contrast: [
                ['on', 4.5],
                ['grounds', 3]
            ]
        },
        container: { tone: 18, chroma: 'container', hueTone: 96 },
        'on-container': { tone: 80, chroma: 48, contrast: [['container', 4.5]] }
    }
};

/**
 * The CAM16 chroma each role's container takes, the same in both modes.
 *
 * A palette that peaks lower, such as a grey, keeps its own, and sRGB may hold less at a light tone.
 */
export const CONTAINER_CHROMA: Readonly<Record<ColorRole, number>> = {
    primary: 36,
    secondary: 16,
    tertiary: 24,
    success: 16,
    warning: 16,
    danger: 16,
    info: 16
};

/**
 * How the secondary and tertiary palettes follow primary's when a theme gives no colour for them,
 * as a hue turn and a chroma factor.
 */
export const ROLE_PALETTES = {
    secondary: { chromaScale: 0.35 },
    tertiary: { hueTurn: 60, chromaScale: 0.7 }
} as const satisfies Record<string, PaletteDerivation>;

/** The tones every role takes in one mode, as CIE L* from 0 to 100. */
interface ModeTones {
    readonly neutral: Readonly<Record<NeutralToken, number>>;
    readonly neutralMuted: Readonly<Record<NeutralMutedToken, number>>;
}

/** Possible tokens toned from the neutral key colour. */
export type NeutralToken =
    | 'background'
    | 'surface'
    | 'surface-overlay'
    | 'on-surface'
    | 'surface-inverse'
    | 'on-surface-inverse';

/** Possible tokens toned from the muted neutral key colour. */
export type NeutralMutedToken = 'on-surface-muted';

/** Edges, drawn in translucent `on-surface` so that they read alike on any ground. */
export type EdgeToken = 'outline' | 'outline-subtle';

/**
 * The tone each neutral takes in each mode, as CIE L*.
 *
 * Contrast between two neutrals follows from their tones alone, whatever the hue.
 */
export const ROLE_TONES: Readonly<Record<Mode, ModeTones>> = {
    light: {
        neutral: {
            background: 98,
            surface: 100,
            // An overlay is the surface in light mode, where its shadow lifts it.
            'surface-overlay': 100,
            'on-surface': 10,
            'surface-inverse': 20,
            'on-surface-inverse': 95
        },
        neutralMuted: { 'on-surface-muted': 30 }
    },
    dark: {
        neutral: {
            background: 4,
            surface: 8,
            // In dark mode a shadow barely shows, so an overlay is a lighter tint of the surface.
            'surface-overlay': 14,
            'on-surface': 90,
            'surface-inverse': 90,
            'on-surface-inverse': 20
        },
        neutralMuted: { 'on-surface-muted': 80 }
    }
};

/**
 * The most OKLCH chroma the neutrals take, toned from the surface colour or, 
 * when a theme gives none, from primary's seed.
 */
export const NEUTRAL_CHROMA = {
    neutral: 0.01,
    neutralMuted: 0.02
} as const;

/**
 * How many data colours a theme has, for the series of a chart or a meter group: `data-1` to
 * `data-8`.
 */
export const DATA_COLORS = 8;

/**
 * The palettes the data colours take, in order, when a theme names none. 
 * The order keeps neighbours furthest apart, also for colour-blind readers, 
 * and starts at the palette nearest primary.
 */
export const DATA_PALETTES = [
    'blue',
    'pink',
    'lime',
    'emerald',
    'violet',
    'orange',
    'cyan',
    'yellow'
] as const satisfies readonly PaletteName[];

/**
 * How a data colour is made in each mode: at its seed's tone in light mode and at tone 70 in dark mode, 
 * moving only as far as it must to keep 3:1 on every ground.
 */
export const DATA_RULES: Readonly<Record<Mode, ColorRule>> = {
    light: { tone: 'seed', chroma: 'palette', contrast: [['grounds', 3]] },
    dark: { tone: 70, chroma: 'palette', contrast: [['grounds', 3]] }
};

/**
 * Turns a derived tertiary may take, as multiples of its hue shift, in the order they are tried.
 */
export const TERTIARY_TURNS = [1, -1, 1.5, -1.5, 2, -2] as const;

/** How far a derived tertiary must stay from every status colour, in OKLab distance. */
export const TERTIARY_STATUS_CLEARANCE = 0.05;

/** Opacity of the two neutral washes in each mode. */
export const SURFACE_WASHES: Readonly<
    Record<Mode, Readonly<Record<'surface-subtle' | 'surface-strong', number>>>
> = {
    light: { 'surface-subtle': 0.05, 'surface-strong': 0.12 },
    dark: { 'surface-subtle': 0.06, 'surface-strong': 0.14 }
};

/**
 * The opacity of `on-surface` each edge takes in each mode. 
 * `outline` edges controls at 3:1 against every ground, and `outline-subtle` groups content, such as dividers.
 */
export const EDGE_OPACITY: Readonly<Record<Mode, Readonly<Record<EdgeToken, number>>>> = {
    light: { outline: 0.5, 'outline-subtle': 0.1 },
    dark: { outline: 0.4, 'outline-subtle': 0.1 }
};

/** Opacity of the black scrim behind modal surfaces in each mode. */
export const SCRIM_OPACITY: Readonly<Record<Mode, number>> = { light: 0.45, dark: 0.6 };

/** Minimum contrast ratio for text, as WCAG 2 level AA requires. */
export const TEXT_CONTRAST_MIN = 4.5;

/** Minimum contrast ratio for edges and anything else in a control that is not text. */
export const NON_TEXT_CONTRAST_MIN = 3;

/**
 * The grounds content sits on: the page, the surface, which is also every raised surface,
 * and the overlay surface.
 */
export const GROUNDS = ['background', 'surface', 'surface-overlay'] as const;
