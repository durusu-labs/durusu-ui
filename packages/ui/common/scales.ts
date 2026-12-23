/** Possible colour roles of a component: the brand roles and the status roles. */
export type Color =
    'primary' | 'secondary' | 'tertiary' | 'success' | 'warning' | 'danger' | 'info';

/**
 * Possible colours of a component that also comes in grey: a colour role, or `neutral`,
 * which takes the surface tokens rather than a role.
 */
export type ColorWithNeutral = Color | 'neutral';

/** Possible layout orientations of a component. */
export type Orientation = 'horizontal' | 'vertical';

/**
 * Possible corner radii: `none`, which is 0, or a stop of the radius scale, each a
 * `--durusu-sys-radius-*` token.
 */
export type Radius = 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | 'full';

/** Possible sizes of a component. */
export type Size = 'small' | 'medium' | 'large';

/** Possible positions of an icon beside a label. */
export type IconPosition = 'start' | 'end';
