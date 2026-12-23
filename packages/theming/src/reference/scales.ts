/** The corner radius scale, written with units so that `min()` and `calc()` can read every stop. */
export const RADIUS = {
    xs: '0.125rem',
    sm: '0.25rem',
    md: '0.375rem',
    lg: '0.5rem',
    xl: '0.75rem',
    '2xl': '1rem',
    '3xl': '1.5rem',
    '4xl': '2rem',
    full: 'calc(infinity * 1px)'
} as const;

/**
 * An elevation's shadow layer as its x offset, y offset, blur, spread and strength in percent in light mode.
 */
type ShadowLayer = readonly [string, string, string, string, number];

/**
 * Shadow layers of each elevation level. 
 * Each has a tight contact shadow and a wide, faint one.
 */
export const ELEVATION_LAYERS: Readonly<Record<1 | 2 | 3 | 4 | 5, readonly ShadowLayer[]>> = {
    1: [
        ['0', '1px', '2px', '0', 3],
        ['0', '4px', '14px', '-2px', 7]
    ],
    2: [
        ['0', '1px', '2px', '0', 4],
        ['0', '6px', '16px', '-6px', 10]
    ],
    3: [
        ['0', '2px', '6px', '0', 4],
        ['0', '12px', '32px', '-8px', 12]
    ],
    4: [
        ['0', '4px', '10px', '0', 4],
        ['0', '16px', '48px', '-12px', 18]
    ],
    5: [
        ['0', '6px', '16px', '0', 6],
        ['0', '24px', '64px', '-16px', 24]
    ]
};

/** Factor by which every shadow layer is stronger in dark mode. */
export const ELEVATION_DARK_MULTIPLIER = 1.5;

/** Opacity of the layer each interaction state lays over a control. */
export const STATE_OPACITY = {
    hover: 0.08,
    press: 0.12,
    drag: 0.16
} as const;

/** Opacity of a disabled control's container and of its content. */
export const DISABLED_OPACITY = { container: 0.12, content: 0.38 } as const;
