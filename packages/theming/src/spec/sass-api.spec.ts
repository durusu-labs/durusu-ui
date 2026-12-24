import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as sass from 'sass';
import { describe, expect, it } from 'vitest';
import { CLASS_PREFIX, TYPE_HIERARCHY, TYPOGRAPHY_SCOPE, utilityClasses } from '../emit/classes.ts';
import { LAYER_ORDER, LAYERS } from '../emit/css.ts';
import { TOKEN_CATALOG } from '../theme/registry.ts';

/** The engine's folder, `theming/`. */
const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** The package root, whose `_index.scss` is the `@durusu/theming` Sass entry point. */
const packageRoot = engineRoot;

/**
 * Resolves `@durusu/theming` and its subpaths to the package's folders, as the package exports do.
 */
const packageImporter: sass.FileImporter<'sync'> = {
    findFileUrl(url) {
        if (url !== '@durusu/theming' && !url.startsWith('@durusu/theming/')) return null;
        return new URL(
            pathToFileURL(path.join(packageRoot, url.slice('@durusu/theming'.length))).href
        );
    }
};

/** Compiles Sass against the package's entry points. */
function compile(
    source: string,
    functions: Record<string, sass.CustomFunction<'sync'>> = {}
): string {
    return sass.compileString(source, {
        importers: [packageImporter],
        functions,
        logger: sass.Logger.silent
    }).css;
}

/**
 * Returns a stylesheet's rules as `selector { declarations }` lines, without layers or whitespace,
 * to compare two outputs.
 */
function rules(css: string): string[] {
    return [...css.replace(/@layer[^{;]*;/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .map(
            ([, selector = '', body = '']) =>
                `${selector.trim().replace(/\s+/g, ' ')} { ${body.trim().replace(/\s+/g, ' ')} }`
        )
        .filter(rule => !rule.startsWith('@layer'));
}

/** Every `--durusu-sys-*` name a stylesheet reads. */
function systemReads(css: string): string[] {
    return [...css.matchAll(/var\(--durusu-sys-([a-z0-9-]+)\)/g)].map(([, name = '']) => name);
}

describe('Sass API bundle', () => {
    // Every public name of both Sass entry points, so a lost forward or a renamed mixin fails here
    // and not in an app.
    it('loads every name of the app entry point, `@use "@durusu/theming" as durusu`', () => {
        const css = compile(`
      @use 'sass:meta';
      @use '@durusu/theming' as durusu;
      @include durusu.theme((color: (primary: durusu.$orange), theme-mode: system, font: (family: 'Inter, sans-serif')));
      html { @include durusu.theme-overrides((radius-md: 0.5rem)); }
      .brand { @include durusu.theme((color: (primary: durusu.$violet))); }
      @include durusu.utility-classes;
      @include durusu.type-hierarchy;
      @include durusu.type-hierarchy('.prose');
      .reads { color: durusu.token(primary); transition: opacity durusu.token(duration-150) durusu.token(easing-enter); --palettes: #{meta.type-of(durusu.$cyan)}; }
    `);
        expect(css).toContain('--durusu-sys-primary:');
        expect(css).toContain('.brand {');
        expect(css).toContain(`.${CLASS_PREFIX}-bg-primary`);
        expect(css).toContain(`${TYPOGRAPHY_SCOPE} h1`);
        expect(css).toContain('.prose h1');
        expect(css).toContain('color: var(--durusu-sys-primary)');
    });

    it('loads every name of the component entry point', () => {
        const css = compile(`
      @use 'sass:meta';
      @use '@durusu/theming/component';
      $system: component.system-tokens();
      $tokens: (base: (gap: component.system-token($system, radius-sm, radius)), color: (text-color: component.token(on-surface)));
      @function _colors($system) { @return (text-color: component.system-token($system, primary, color)); }
      @include component.layer {
        .duc-demo {
          gap: component.slot(gap, $tokens, demo);
          color: component.slot(text-color, $tokens, demo);
          background: component.color-with-opacity(component.token(primary), 0.12);
          border-color: component.state-layer(--durusu-sys-on-surface, 0.08, white);
          transition: color component.system-token($system, duration-150, motion) component.token(easing-move);
        }
        @include component.color-variants(demo, meta.get-function(_colors));
      }
      .themed { @include component.validated-overrides((gap: 4px), $tokens, demo, $scope-in-component: false); }
    `);
        expect(css).toContain('gap: var(--duc-demo-gap, var(--durusu-sys-radius-sm))');
        expect(css).toContain('.duc-demo.duc-demo--tertiary');
        expect(css).toContain('--duc-demo-gap: 4px');
        expect(css).toContain(`@layer ${LAYERS.components}`);
    });

    it('serves the app API from `@durusu/theming` and the component API from `@durusu/theming/component` only', () => {
        const exports = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'))
            .exports as Record<string, unknown>;
        expect(exports['.']).toMatchObject({ sass: './_index.scss' });
        expect(exports['./component']).toEqual({ sass: './_component.scss' });
        // Every file an export names is in the package.
        for (const target of Object.values(exports)) {
            for (const file of typeof target === 'string'
                ? [target]
                : Object.values(target as object)) {
                if (String(file).includes('*')) continue;
                expect(fs.existsSync(path.join(packageRoot, String(file))), String(file)).toBe(
                    true
                );
            }
        }
    });
});

describe('component slots', () => {
    const tokens =
        '(base: (gap: 4px, radius: null), color: (text-color: var(--durusu-sys-on-surface)))';

    it('falls back to the default, and to nothing for a token declared without one', () => {
        const css = compile(
            `@use '@durusu/theming/component'; .a { gap: component.slot(gap, ${tokens}, demo); border-radius: component.slot(radius, ${tokens}, demo); color: component.slot(text-color, ${tokens}, demo); }`
        );
        expect(css).toContain('gap: var(--duc-demo-gap, 4px)');
        expect(css).toContain('border-radius: var(--duc-demo-radius)');
        expect(css).toContain('color: var(--duc-demo-text-color, var(--durusu-sys-on-surface))');
    });

    it('fails the build on a token the component does not declare, naming the one it was likely meant to be', () => {
        expect(() =>
            compile(
                `@use '@durusu/theming/component'; .a { gap: component.slot(gpa, ${tokens}, demo); }`
            )
        ).toThrow(
            /gpa\\?" is not one of the component's tokens\. Did you mean one of these: gap\?/
        );
        expect(() =>
            compile(
                `@use '@durusu/theming/component'; .a { gap: component.slot(zzzzzzzz, ${tokens}, demo); }`
            )
        ).toThrow(/The tokens are gap, radius, text-color/);
    });

    it('tells the token reference tool which tokens a stylesheet reads, and nothing else', () => {
        const read: string[] = [];
        const trace: sass.CustomFunction<'sync'> = ([component, token]) => {
            read.push(`${component?.toString()}:${token?.toString()}`);
            return sass.sassNull;
        };
        const source = `@use '@durusu/theming/component'; .a { gap: component.slot(gap, ${tokens}, demo); color: component.slot(text-color, ${tokens}, demo); }`;
        const traced = compile(source, { 'durusu-trace-slot($component, $token)': trace });
        expect(read).toEqual(['demo:gap', 'demo:text-color']);
        expect(traced).toBe(compile(source));
        expect(traced).not.toContain('trace');
    });
});

describe('component helpers', () => {
    const use = "@use '@durusu/theming/component';";

    it('lay a state layer at a fraction, a percentage or a token, and fail on any other opacity', () => {
        const css = compile(
            `${use} .a { a: component.state-layer(red, 0.08); b: component.state-layer(red, 8%, blue); c: component.state-layer(--ink, --opacity); d: component.color-with-opacity(component.token(primary), component.token(opacity-hover)); }`
        );
        expect(css).toContain('a: color-mix(in oklab, red 8%, transparent)');
        expect(css).toContain('b: color-mix(in oklab, red 8%, blue)');
        expect(css).toContain(
            'c: color-mix(in oklab, var(--ink) calc(var(--opacity) * 100%), transparent)'
        );
        expect(css).toContain(
            'd: color-mix(in oklch, var(--durusu-sys-primary) calc(var(--durusu-sys-opacity-hover) * 100%), transparent)'
        );
        for (const wrong of ['2', '-0.1', '150%', '-5%', '5px', 'null']) {
            for (const helper of ['state-layer', 'color-with-opacity']) {
                expect(
                    () => compile(`${use} .a { a: component.${helper}(red, ${wrong}); }`),
                    `${helper}(${wrong})`
                ).toThrow(/An opacity of .* (is out of range|is not one)/);
            }
        }
    });

    it('state the layer order at the root of the stylesheet, even from inside a rule', () => {
        const css = compile(`${use} .host { @include component.layer { .a { b: c; } } }`);
        expect(css.trim().startsWith(LAYER_ORDER)).toBe(true);
        expect(css).not.toMatch(/\{\s*@layer[^{]*;/);
        expect(css).toContain(`@layer ${LAYERS.components}`);
        expect(css).toContain('.host .a');
    });

    it('name every token of a component that has none like the one asked for, whatever its tokens are', () => {
        expect(() => compile(`${use} .a { b: component.slot(gap, (), demo); }`)).toThrow(
            /gap\\?" is not one of the component's tokens\. No token has a similar name/
        );
    });
});

describe('utility classes and type hierarchy', () => {
    const css = fs.readFileSync(path.join(engineRoot, 'css/classes.css'), 'utf8');

    it('ships the same rules as plain CSS and as Sass mixins', () => {
        const fromSass = compile(
            `@use '@durusu/theming' as durusu; @include durusu.type-hierarchy; @include durusu.utility-classes;`
        );
        expect(rules(fromSass)).toEqual(rules(css));
    });

    it('reads only system tokens that exist, and holds no colour or size of its own', () => {
        const reads = systemReads(css);
        expect(reads.length).toBeGreaterThan(150);
        for (const name of reads) expect(TOKEN_CATALOG.has(name), name).toBe(true);
        for (const utility of utilityClasses()) {
            for (const [property, value] of utility.declarations) {
                if (property === 'border-width' || property === 'border-style') continue;
                expect(value, `${utility.name} ${property}`).toMatch(
                    /^var\(--durusu-sys-[a-z0-9-]+\)$/
                );
            }
        }
    });

    it('names each class as the Tailwind adapter names its utility, with the durusu- prefix', () => {
        const names = new Set(utilityClasses().map(utility => utility.name));
        for (const expected of [
            'bg-primary',
            'text-on-surface',
            'border-outline-subtle',
            'text-body-medium',
            'font-semibold',
            'rounded-lg',
            'rounded-full',
            'elevation-3'
        ]) {
            expect(names.has(expected), expected).toBe(true);
        }
        for (const entry of TOKEN_CATALOG.values())
            if (entry.group === 'color')
                expect(names.has(`bg-${entry.name}`), entry.name).toBe(true);
    });

    it('puts utilities above the components and the hierarchy below them, so a component keeps its own text', () => {
        const order = LAYER_ORDER.replace(/^@layer |;$/g, '').split(', ');
        expect(order.indexOf(LAYERS.utilities)).toBeGreaterThan(order.indexOf(LAYERS.components));
        expect(order.indexOf(LAYERS.themes)).toBeLessThan(order.indexOf(LAYERS.components));
        expect(css.startsWith(`/*`) ? css.split('\n')[1] : css.split('\n')[0]).toBe(LAYER_ORDER);
        const hierarchyBlock = css.slice(
            css.indexOf(`@layer ${LAYERS.themes} {`),
            css.indexOf(`@layer ${LAYERS.utilities} {`)
        );
        for (const level of TYPE_HIERARCHY)
            for (const element of level.elements)
                expect(hierarchyBlock).toContain(`${TYPOGRAPHY_SCOPE} ${element}`);
        expect(hierarchyBlock).not.toContain(`.${CLASS_PREFIX}-bg-`);
    });

    it('gives display type to no native element, since display is for marketing', () => {
        expect(TYPE_HIERARCHY.some(level => level.style.startsWith('display'))).toBe(false);
    });
});

describe('Sass theme()', () => {
    it('states the layer order before it declares any layer', () => {
        const css = compile(
            `@use '@durusu/theming' as durusu; @include durusu.theme((color: (primary: durusu.$orange)));`
        );
        expect(css.trimStart().startsWith(LAYER_ORDER)).toBe(true);
    });
});
