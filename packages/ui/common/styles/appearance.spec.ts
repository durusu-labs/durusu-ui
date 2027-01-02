// @vitest-environment node
// Holds how the components look to the rules they share: text that reads, disabled frames that step
// back, corners by role. It reads the generated TOKENS.md files and the components' stylesheets.

import { globSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseColor } from '../../../theming/src/color/format';
import { compositeOver, oklchToOklab, type Oklch } from '../../../theming/src/color/space';
import { contrastRatio } from '../../../theming/src/color/tone';
import { PALETTE_NAMES } from '../../../theming/src/reference/palettes';
import { COLOR_ROLES } from '../../../theming/src/reference/roles';
import { resolveTheme } from '../../../theming/src/theme/theme';

const UI_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** WCAG's contrast for text. */
const TEXT = 4.5;

/** Every component token's default, by `<component>/<token>`. */
const TOKENS = globSync('*/TOKENS.md', { cwd: UI_ROOT }).flatMap(file =>
    [...readFileSync(join(UI_ROOT, file), 'utf8').matchAll(/^\| `([a-z0-9-]+)` \| (.+) \|$/gm)].map(
        ([, name = '', value = '']) => ({ at: `${dirname(file)}/${name}`, value })
    )
);

/** Lists the tokens whose name matches and whose value breaks a rule. */
function breaking(name: RegExp, breaks: (value: string, at: string) => boolean): string[] {
    return TOKENS.filter(({ at, value }) => name.test(at) && breaks(value, at)).map(
        ({ at, value }) => `${at}: ${value}`
    );
}

/** Mixes two colours as `color-mix(in oklab, one, other <share>)` does. */
function mix(one: Oklch, other: Oklch, share: number): Oklch {
    const [first, second] = [oklchToOklab(one), oklchToOklab(other)];
    const at = (index: 0 | 1 | 2) => first[index] * (1 - share) + second[index] * share;
    const [l, a, b] = [at(0), at(1), at(2)];
    return { ...one, l, c: Math.hypot(a, b), h: (Math.atan2(b, a) * 180) / Math.PI };
}

/** Returns a theme's colour token in one scheme. */
function colors(primary: (typeof PALETTE_NAMES)[number], dark: boolean) {
    const tokens = new Map(
        resolveTheme({ color: { primary } }).tokens.map(({ name, value }) => [name, value])
    );
    return (name: string): Oklch => {
        const value = tokens.get(name) ?? '';
        const pair = /^light-dark\((.+?\)|\w+), (.+)\)$/.exec(value);
        const color = parseColor(pair?.[dark ? 2 : 1] ?? value);
        if (!color) throw new Error(`${name} is no colour: ${value}`);
        return color;
    };
}

describe('the look the components share', () => {
    it('never draws text in bare primary, which falls short of 4.5:1 on the page', () => {
        // `primary-text-color()` is primary as a text colour.
        expect(breaking(/text-color$/, value => value === '`primary` (system)')).toEqual([]);
    });

    it('keeps role text at 4.5:1 on the page, a panel and its tints, in every palette', () => {
        const share = Number(
            /on-surface\) (\d+)%/.exec(
                readFileSync(join(UI_ROOT, 'common/styles/_color.scss'), 'utf8')
            )?.[1]
        );
        const short: string[] = [];
        for (const palette of PALETTE_NAMES) {
            for (const dark of [false, true]) {
                const color = colors(palette, dark);
                for (const role of COLOR_ROLES) {
                    const base = color(role);
                    const text = dark ? base : mix(base, color('on-surface'), share / 100);
                    const wash = { ...base, alpha: 0.12 };
                    for (const ground of ['background', 'surface']) {
                        for (const on of [color(ground), compositeOver(wash, color(ground))]) {
                            const ratio = contrastRatio(text, on);
                            if (ratio < TEXT)
                                short.push(
                                    `${palette} ${role} ${dark ? 'dark' : 'light'} ${ground}: ${ratio.toFixed(2)}`
                                );
                        }
                    }
                }
            }
        }
        expect(short).toEqual([]);
    });

    it('draws the frame of a disabled control at the container opacity', () => {
        // The edge of a checkbox, a radio or a switch is the control's mark, not its frame.
        const marks = /^(checkbox|radio|switch)\//;
        expect(
            breaking(
                /disabled-border-color$/,
                (value, at) => !marks.test(at) && !value.includes('opacity-disabled-container')
            )
        ).toEqual([]);
    });

    it('keeps the smallest corners for marks and for pieces inset in a control', () => {
        const small = new Set([
            'chat/attachment-media-border-radius',
            'chat/bubble-tail-radius',
            'checkbox/border-radius',
            'command-menu/shortcut-border-radius',
            'progress-bar/fill-border-radius',
            'qr-code/logo-border-radius',
            'sidebar/action-border-radius',
            'slider/tick-border-radius',
            'table/focus-ring-border-radius',
            'table/placeholder-border-radius'
        ]);
        expect(
            breaking(/radius$/, (value, at) => /^`radius-(xs|sm)`/.test(value) && !small.has(at))
        ).toEqual([]);
    });

    it('rounds the rows of a panel to follow its corner', () => {
        // The rows of a list and a sidebar stand free, with no frame round them.
        const free = new Set(['list/row-border-radius', 'sidebar/item-border-radius']);
        expect(
            breaking(
                /(item|row)-border-radius$/,
                (value, at) => !free.has(at) && !value.includes('--duc-panel-inner-radius')
            )
        ).toEqual([]);
    });

    it('keeps the same 4px between a frame and the pieces that move or light up inside it', () => {
        const inset =
            /^(?:(?:menu|menubar|listbox|command-menu)\/padding|datepicker\/times-padding|(?:chips|select|combobox|autocomplete|treeselect|timepicker)\/panel-padding|.+\/track-padding)$/;
        expect(TOKENS.filter(({ at }) => inset.test(at)).length).toBeGreaterThan(8);
        expect(breaking(inset, value => value !== '`4px`')).toEqual([]);
    });

    it('shows headings as they are written, never forced into capitals', () => {
        const found = globSync('*/**/*.scss', { cwd: UI_ROOT }).filter(file =>
            /^\s*text-transform:\s*uppercase/m.test(readFileSync(join(UI_ROOT, file), 'utf8'))
        );
        expect(found).toEqual([]);
    });

    it('gives no side its own physical value, which would not mirror in a right-to-left page', () => {
        const sided =
            /^\s*(?:border-(?:width|color|style)|padding|margin|inset|scroll-padding|scroll-margin):\s*([^;]+);/gm;
        const found = globSync('*/**/*.scss', { cwd: UI_ROOT })
            .filter(file => !/-tokens\.scss$/.test(file))
            .flatMap(file => {
                const source = readFileSync(join(UI_ROOT, file), 'utf8');
                return [...source.matchAll(sided)]
                    .filter(([, value = '']) => {
                        // Brackets hold spaces of their own.
                        let flat = value.trim().replace(/#\{[^}]*\}/g, '#');
                        while (/\([^()]*\)/.test(flat)) flat = flat.replace(/\([^()]*\)/g, '');
                        const sides = flat.split(/\s+/);
                        return sides.length === 4 && sides[1] !== sides[3];
                    })
                    .map(([line]) => `${basename(relative(UI_ROOT, file))}: ${line.trim()}`);
            });
        expect(found).toEqual([]);
    });
});
