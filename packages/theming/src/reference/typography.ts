/** Possible font weight names a theme can set. */
export type FontWeightName = 'light' | 'normal' | 'medium' | 'semibold' | 'bold';

/** Possible type scale categories. */
export type TypeCategory = 'display' | 'headline' | 'title' | 'body' | 'label';

/** Every font weight name, in the order the engine emits them. */
export const FONT_WEIGHT_NAMES: readonly FontWeightName[] = [
    'light',
    'normal',
    'medium',
    'semibold',
    'bold'
];

/** The default font stack, which every style of the type scale is set in. */
export const FONT_FAMILY: readonly string[] = ['Figtree', 'sans-serif'];

/** The default numeric weight of each weight name. */
export const FONT_WEIGHTS: Readonly<Record<FontWeightName, number>> = {
    light: 300,
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700
};

/** The space a heading's line box adds to its font size, in rem. */
export const HEADING_LINE_GAP_REM = 0.5;

/**
 * One style of the type scale, where a null line height means the size plus the heading line gap.
 */
interface TypeStyle {
    readonly fontSizeRem: number;
    readonly lineHeightRem: number | null;
    readonly letterSpacing: string;
}

/** The type scale. */
export const TYPE_SCALE: Readonly<Record<string, TypeStyle>> = {
    'display-large': {
        fontSizeRem: 4.5,
        lineHeightRem: null,
        letterSpacing: '-0.02em'
    },
    'display-medium': {
        fontSizeRem: 3.75,
        lineHeightRem: null,
        letterSpacing: '-0.015em'
    },
    'display-small': {
        fontSizeRem: 3,
        lineHeightRem: null,
        letterSpacing: '-0.01em'
    },
    'headline-large': {
        fontSizeRem: 2.25,
        lineHeightRem: null,
        letterSpacing: '-0.01em'
    },
    'headline-medium': {
        fontSizeRem: 1.875,
        lineHeightRem: null,
        letterSpacing: '-0.005em'
    },
    'headline-small': {
        fontSizeRem: 1.5,
        lineHeightRem: null,
        letterSpacing: '0em'
    },
    'title-large': {
        fontSizeRem: 1.25,
        lineHeightRem: null,
        letterSpacing: '0em'
    },
    'title-medium': {
        fontSizeRem: 1.125,
        lineHeightRem: null,
        letterSpacing: '0em'
    },
    'title-small': {
        fontSizeRem: 1,
        lineHeightRem: null,
        letterSpacing: '0em'
    },
    'body-large': {
        fontSizeRem: 1.125,
        lineHeightRem: 1.75,
        letterSpacing: '0.01em'
    },
    'body-medium': {
        fontSizeRem: 1,
        lineHeightRem: 1.5,
        letterSpacing: '0.015em'
    },
    'body-small': {
        fontSizeRem: 0.875,
        lineHeightRem: 1.25,
        letterSpacing: '0.02em'
    },
    'label-large': {
        fontSizeRem: 1.125,
        lineHeightRem: 1.75,
        letterSpacing: '0.005em'
    },
    'label-medium': {
        fontSizeRem: 1,
        lineHeightRem: 1.5,
        letterSpacing: '0.01em'
    },
    'label-small': {
        fontSizeRem: 0.875,
        lineHeightRem: 1.25,
        letterSpacing: '0.015em'
    }
};
