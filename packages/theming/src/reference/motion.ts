/** Durations by their length at full motion, whose names stay when reduced motion shortens them. */
export const DURATIONS = {
    80: '80ms',
    150: '150ms',
    200: '200ms',
    250: '250ms',
    400: '400ms',
    500: '500ms',
    600: '600ms',
    800: '800ms',
    1000: '1000ms'
} as const;

/** The longest any duration runs under reduced motion. */
export const REDUCED_MOTION_CAP = '80ms';

/** Easing curves, each named for what it is for. */
export const EASINGS = {
    linear: 'linear',
    move: 'cubic-bezier(0.2, 0, 0, 1)',
    enter: 'cubic-bezier(0, 0, 0, 1)',
    exit: 'cubic-bezier(0.3, 0, 1, 1)',
    'enter-emphasized': 'cubic-bezier(0.05, 0.7, 0.1, 1)',
    overshoot: 'cubic-bezier(0.34, 1.56, 0.64, 1)'
} as const;

/** The attribute the motion service sets on the root to `reduced` or `disabled`. */
export const MOTION_ATTRIBUTE = 'data-durusu-motion';
