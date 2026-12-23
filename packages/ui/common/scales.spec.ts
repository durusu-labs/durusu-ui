import { MOTION_STATE_ATTRIBUTE } from '@durusu/base/motion';
import { compileTheme } from '@durusu/theming';
import { Color, Radius } from './scales';

// Every colour and radius stop, keyed by the types so a word added there must be added here.
const COLORS = Object.keys({
    primary: 0,
    secondary: 0,
    tertiary: 0,
    success: 0,
    warning: 0,
    danger: 0,
    info: 0
} satisfies Record<Color, 0>);
const RADII = Object.keys({
    none: 0,
    xs: 0,
    sm: 0,
    md: 0,
    lg: 0,
    xl: 0,
    '2xl': 0,
    '3xl': 0,
    '4xl': 0,
    full: 0
} satisfies Record<Radius, 0>);

// The scales name system tokens the theme emits, so they must stay in step with the engine.
describe('scales and the theme', () => {
    const css = compileTheme({});

    it('names a colour token for every colour role', () => {
        for (const role of COLORS) {
            expect(css).toContain(`--durusu-sys-${role}:`);
            expect(css).toContain(`--durusu-sys-on-${role}:`);
        }
    });

    it('names a radius token for every stop of the radius scale, and none for 0', () => {
        for (const radius of RADII) {
            if (radius === 'none') expect(css).not.toContain('--durusu-sys-radius-none:');
            else expect(css).toContain(`--durusu-sys-radius-${radius}:`);
        }
    });

    it('reads the motion state from the attribute the motion service writes', () => {
        expect(css).toContain(`[${MOTION_STATE_ATTRIBUTE}='reduced']`);
        expect(css).toContain(`[${MOTION_STATE_ATTRIBUTE}='disabled']`);
    });
});
