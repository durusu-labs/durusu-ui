// @vitest-environment jsdom

import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { required } from '@durusu/base/testing';
import { Size } from '@durusu/ui/common';
import {
    Card,
    CardActions,
    CardAvatar,
    CardContent,
    CardFooter,
    CardHeader,
    CardImage,
    CardSubtitle,
    CardTitle
} from './card';
import { provideCardConfig } from './card-config';
import { nestedRaisedCardWarning } from './card-errors';
import { CardActionsAlign, CardAppearance } from './card-types';
import { CardModule } from './card-module';

// Keyed by type, so a new value has to be added here too.
const CARD_APPEARANCES = Object.keys({
    raised: 0,
    outlined: 0,
    filled: 0
} satisfies Record<CardAppearance, 0>) as CardAppearance[];
const CARD_ACTIONS_ALIGNS = Object.keys({
    start: 0,
    center: 0,
    end: 0,
    stretch: 0
} satisfies Record<CardActionsAlign, 0>) as CardActionsAlign[];

// Keyed by type, so a new size has to be added here too.
const SIZES = Object.keys({ small: 0, medium: 0, large: 0 } satisfies Record<Size, 0>) as Size[];

afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
});

const PARTS = [
    Card,
    CardActions,
    CardAvatar,
    CardContent,
    CardFooter,
    CardHeader,
    CardImage,
    CardSubtitle,
    CardTitle
];

const root = (fixture: ComponentFixture<unknown>) => fixture.nativeElement as HTMLElement;
const find = (fixture: ComponentFixture<unknown>, selector: string) =>
    required(root(fixture).querySelector<HTMLElement>(selector), selector);
const classes = (element: Element) => [...element.classList].sort();
const tags = (element: Element) => [...element.children].map(child => child.tagName.toLowerCase());

function render<T>(type: new () => T): ComponentFixture<T> {
    const fixture = TestBed.createComponent(type);
    fixture.detectChanges();
    TestBed.tick();
    return fixture;
}

@Component({
    imports: PARTS,
    template: `
        <durusu-card [appearance]="appearance()">
            <header cardHeader>
                <span class="tail">tail</span>
                <p cardSubtitle>Sub</p>
                <h3 cardTitle>Title</h3>
                <img cardAvatar alt="" />
            </header>
            <img cardImage [size]="imageSize()" alt="" />
            <p cardContent>Body</p>
            <div cardActions [align]="align()"><button type="button">Go</button></div>
            <p cardFooter>Foot</p>
        </durusu-card>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Full {
    readonly appearance = signal<CardAppearance | undefined>(undefined);
    readonly imageSize = signal<Size>('medium');
    readonly align = signal<CardActionsAlign>('start');
}

describe('the card', () => {
    it('is an element of its own, raised by default, with no role and out of the Tab order', () => {
        const card = find(render(Full), 'durusu-card');
        expect(classes(card)).toEqual(['duc-card', 'duc-card--raised']);
        expect(card.getAttribute('role')).toBeNull();
        expect(card.hasAttribute('tabindex')).toBe(false);
    });

    it('is any element that carries the attribute, so the page keeps its semantics', () => {
        @Component({
            imports: [Card],
            template: `<ul>
                    <li durusuCard>One</li>
                </ul>
                <article durusuCard>Two</article>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Hosts {}
        const fixture = render(Hosts);
        expect(classes(find(fixture, 'li'))).toEqual(['duc-card', 'duc-card--raised']);
        expect(classes(find(fixture, 'article'))).toEqual(['duc-card', 'duc-card--raised']);
    });

    it('takes its appearance from the attribute’s value', () => {
        @Component({
            imports: [Card],
            template: `<section durusuCard="outlined">a</section>
                <section durusuCard="filled">b</section>
                <section durusuCard="">c</section>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Valued {}
        const sections = [...root(render(Valued)).querySelectorAll('section')];
        expect(sections.map(section => section.className)).toEqual([
            'duc-card duc-card--outlined',
            'duc-card duc-card--filled',
            'duc-card duc-card--raised'
        ]);
    });

    it('takes its appearance by input, which wins over the attribute', () => {
        const fixture = render(Full);
        for (const appearance of CARD_APPEARANCES) {
            fixture.componentInstance.appearance.set(appearance);
            fixture.detectChanges();
            expect(classes(find(fixture, 'durusu-card'))).toEqual([
                'duc-card',
                `duc-card--${appearance}`
            ]);
        }

        @Component({
            imports: [Card],
            template: `<article durusuCard="filled" appearance="outlined">x</article>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Both {}
        expect(find(render(Both), 'article').className).toBe('duc-card duc-card--outlined');
    });

    it('writes the appearance as its only modifier', () => {
        expect(classes(find(render(Full), 'durusu-card'))).toEqual([
            'duc-card',
            'duc-card--raised'
        ]);
    });

    it('keeps your own classes beside its own', () => {
        @Component({
            imports: [Card],
            template: `<durusu-card class="mine">x</durusu-card>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Classed {}
        expect(classes(find(render(Classed), 'durusu-card'))).toEqual([
            'duc-card',
            'duc-card--raised',
            'mine'
        ]);
    });

    it('wraps in a link without a class on it', () => {
        @Component({
            imports: [Card],
            template: `<a href="/x"><durusu-card>Two</durusu-card></a>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Linked {}
        const fixture = render(Linked);
        expect(find(fixture, 'a').classList.length).toBe(0);
        expect(classes(find(fixture, 'a > durusu-card'))).toEqual(['duc-card', 'duc-card--raised']);
    });
});

describe('nesting', () => {
    @Component({
        imports: [Card],
        template: `<durusu-card>
            <durusu-card [appearance]="inner()">Inner</durusu-card>
        </durusu-card>`,
        changeDetection: ChangeDetectionStrategy.OnPush
    })
    class Nested {
        readonly inner = signal<CardAppearance>('filled');
    }

    it('says nothing of a filled or outlined card in a raised one', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const fixture = render(Nested);
        fixture.componentInstance.inner.set('outlined');
        fixture.detectChanges();
        TestBed.tick();
        expect(warn).not.toHaveBeenCalled();
    });

    it('warns once of a raised card in a raised card', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const fixture = render(Nested);
        fixture.componentInstance.inner.set('raised');
        fixture.detectChanges();
        TestBed.tick();
        fixture.componentInstance.inner.set('filled');
        fixture.detectChanges();
        TestBed.tick();
        fixture.componentInstance.inner.set('raised');
        fixture.detectChanges();
        TestBed.tick();
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledWith(nestedRaisedCardWarning(), expect.any(HTMLElement));
    });
});

describe('config', () => {
    @Component({
        imports: [Card],
        template: `<durusu-card>Default</durusu-card>
            <durusu-card appearance="filled">Own</durusu-card>`,
        changeDetection: ChangeDetectionStrategy.OnPush,
        providers: [provideCardConfig({ appearance: 'outlined' })]
    })
    class Configured {}

    it('sets the appearance; what a card sets wins', () => {
        const [plain, own] = [...root(render(Configured)).querySelectorAll('durusu-card')];
        expect(classes(required(plain, 'plain'))).toEqual(['duc-card', 'duc-card--outlined']);
        expect(classes(required(own, 'own'))).toEqual(['duc-card', 'duc-card--filled']);
    });
});

describe('the header', () => {
    it('puts the avatar first, then the title and subtitle in your order, then the rest', () => {
        const header = find(render(Full), 'header');
        expect(header.classList).toContain('duc-card__header');
        expect(tags(header)).toEqual(['img', 'div', 'span']);
        const [avatar, text, tail] = [...header.children];
        expect(avatar?.className).toBe('duc-card__avatar');
        expect(text?.className).toBe('duc-card__header-text');
        expect([...(text?.children ?? [])].map(child => child.className)).toEqual([
            'duc-card__subtitle',
            'duc-card__title'
        ]);
        expect(tail?.className).toBe('tail');
    });

    it('takes an avatar component first too', () => {
        @Component({
            // Placeholder avatar. The slot matches the element's name.
            // eslint-disable-next-line durusu/selector-matches-class
            selector: 'durusu-avatar',
            template: 'A',
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class FakeAvatar {}

        @Component({
            imports: [CardHeader, CardTitle, FakeAvatar],
            template: `<header cardHeader>
                <h3 cardTitle>T</h3>
                <durusu-avatar />
            </header>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class WithAvatar {}
        expect(tags(find(render(WithAvatar), 'header'))).toEqual(['durusu-avatar', 'div']);
    });

    it('puts a thumbnail at the end, beside the title, as in a media card', () => {
        @Component({
            imports: [CardHeader, CardTitle, CardImage],
            template: `<header cardHeader>
                <img cardImage size="small" alt="" />
                <h3 cardTitle>T</h3>
            </header>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class WithThumbnail {}
        expect(tags(find(render(WithThumbnail), 'header'))).toEqual(['div', 'img']);
    });
});

describe('missing and unknown values', () => {
    it('drops an unknown word with a warning, and takes null as unset', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const fixture = render(Full);
        const host = fixture.componentInstance;
        host.appearance.set('elevated' as CardAppearance);
        host.imageSize.set('huge' as Size);
        host.align.set('middle' as CardActionsAlign);
        fixture.detectChanges();
        const drawn = () => [
            classes(find(fixture, 'durusu-card')),
            classes(find(fixture, '[cardImage]')),
            classes(find(fixture, '[cardActions]'))
        ];
        const defaults = [
            ['duc-card', 'duc-card--raised'],
            ['duc-card__image', 'duc-card__image--medium'],
            ['duc-card__actions', 'duc-card__actions--align-start']
        ];
        expect(drawn()).toEqual(defaults);
        expect(warn).toHaveBeenCalledTimes(3);
        host.appearance.set(null as never);
        host.imageSize.set(null as never);
        host.align.set(null as never);
        fixture.detectChanges();
        expect(drawn()).toEqual(defaults);
        expect(warn).toHaveBeenCalledTimes(3);
    });
});

describe('the parts', () => {
    it('size an image, medium by default', () => {
        const fixture = render(Full);
        const image = find(fixture, 'durusu-card > img');
        expect(classes(image)).toEqual(['duc-card__image', 'duc-card__image--medium']);
        for (const size of SIZES) {
            fixture.componentInstance.imageSize.set(size);
            fixture.detectChanges();
            expect(classes(image)).toEqual(['duc-card__image', `duc-card__image--${size}`]);
        }
    });

    it('mark content, footer, subtitle and title, on the elements you choose', () => {
        const fixture = render(Full);
        expect(find(fixture, 'p[cardContent]').className).toBe('duc-card__content');
        expect(find(fixture, 'p[cardFooter]').className).toBe('duc-card__footer');
        expect(find(fixture, 'h3').className).toBe('duc-card__title');
        expect(find(fixture, 'p[cardSubtitle]').className).toBe('duc-card__subtitle');
    });

    it('align the actions by input, from the start by default', () => {
        const fixture = render(Full);
        const actions = find(fixture, '.duc-card__actions');
        expect(classes(actions)).toEqual(['duc-card__actions', 'duc-card__actions--align-start']);
        for (const align of CARD_ACTIONS_ALIGNS) {
            fixture.componentInstance.align.set(align);
            fixture.detectChanges();
            expect(classes(actions)).toEqual([
                'duc-card__actions',
                `duc-card__actions--align-${align}`
            ]);
        }
    });

    it('take a static alignment', () => {
        @Component({
            imports: [CardActions],
            template: `<div cardActions>a</div>
                <div cardActions align="end">b</div>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Static {}
        expect(
            [...root(render(Static)).querySelectorAll('div')].map(element => element.className)
        ).toEqual([
            'duc-card__actions duc-card__actions--align-start',
            'duc-card__actions duc-card__actions--align-end'
        ]);
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./card.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('styles every class the TypeScript writes', () => {
        const hooks = [
            'duc-card',
            ...CARD_APPEARANCES.map(appearance => `duc-card--${appearance}`),
            ...SIZES.map(size => `duc-card__image--${size}`),
            ...CARD_ACTIONS_ALIGNS.filter(align => align !== 'start').map(
                align => `duc-card__actions--align-${align}`
            ),
            ...[
                'header',
                'header-text',
                'avatar',
                'title',
                'subtitle',
                'content',
                'footer',
                'actions',
                'image'
            ].map(part => `duc-card__${part}`)
        ];
        for (const hook of hooks) expect(css, hook).toContain(`.${hook}`);
    });

    it('draws the spec’s corners, padding, gaps and type', () => {
        expect(css).toContain('var(--duc-card-border-radius, var(--durusu-sys-radius-xl))');
        expect(css).toContain('var(--duc-card-gap, 8px)');
        expect(css).toContain('var(--duc-card-actions-margin, 16px)');
        expect(css).toContain(
            'var(--duc-card-title-font, var(--durusu-sys-font-weight-semibold) var(--durusu-sys-title-medium-font-size)/var(--durusu-sys-title-medium-line-height) var(--durusu-sys-font-family))'
        );
        expect(css).toContain(
            'var(--duc-card-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))'
        );
        expect(css).toContain('var(--duc-card-text-color, var(--durusu-sys-on-surface-muted))');
        expect(css).toContain('var(--duc-card-title-text-color, var(--durusu-sys-on-surface))');
    });

    it('is padded 24px', () => {
        expect(css).toMatch(/\.duc-card \{[^}]*padding: var\(--duc-card-padding, 24px\);/);
    });

    it('draws each appearance from the system roles', () => {
        expect(css).toMatch(
            /\.duc-card:where\(\.duc-card--raised\) \{\s*background-color: color-mix\(in oklab, [^;]*0%, var\(--duc-card-raised-background-color, var\(--durusu-sys-surface\)\)\)/
        );
        expect(css).toMatch(
            /\.duc-card--raised \{\s*border-color: var\(--duc-card-raised-border-color, var\(--durusu-sys-outline-subtle\)\);\s*box-shadow: var\(--duc-card-raised-elevation-shadow, var\(--durusu-sys-elevation-1\)\);\s*\}/
        );
        expect(css).toMatch(
            /:hover > \.duc-card:where\(\.duc-card--raised\) \{\s*box-shadow: var\(--duc-card-raised-hover-elevation-shadow, var\(--durusu-sys-elevation-2\)\);/
        );
        expect(css).toMatch(
            /\.duc-card--outlined \{\s*border-color: var\(--duc-card-outlined-border-color, light-dark\(color-mix\(in oklch, var\(--durusu-sys-on-surface\) 7%, transparent\)/
        );
        expect(css).toContain(
            'var(--duc-card-outlined-background-color, var(--durusu-sys-surface))'
        );
        expect(css).toMatch(
            /\.duc-card:where\(\.duc-card--filled\) \{\s*background-color: color-mix\(in oklab, [^;]*0%, var\(--duc-card-filled-background-color, var\(--durusu-sys-surface-subtle\)\)\)/
        );
    });

    it('gives the link around a card its hover, press and a primary focus ring on the card', () => {
        expect(css).toContain(
            ':where(a[href], button:not(:disabled)):hover > .duc-card {\n    background-color: color-mix(in oklab, var(--duc-card-state-layer-color, var(--durusu-sys-on-surface)) calc(var(--durusu-sys-opacity-hover) * 100%), transparent);'
        );
        expect(css).toContain('calc(var(--durusu-sys-opacity-press) * 100%)');
        expect(css).toContain(
            'outline: var(--duc-focus-ring-width, 2px) solid var(--duc-focus-ring-color, var(--durusu-sys-primary))'
        );
    });

    it('clears the button around a card when it is disabled too, dims the card and drops its states', () => {
        expect(css).toContain(':where(a[href], button):has(> .duc-card) {');
        expect(css).toMatch(
            /:where\(button:disabled\) > \.duc-card \{\s*opacity: var\(--durusu-sys-opacity-disabled-content\)/
        );
        expect(css).not.toMatch(/button\):(hover|active)/);
    });

    it('lets a grid column stay narrower than its longest word', () => {
        expect(css).toMatch(/\.duc-card \{[^}]*min-inline-size: 0;/);
    });

    it('keeps its corner in one token, radius-xl, with no radius modifiers', () => {
        expect(css).toContain('var(--duc-card-border-radius, var(--durusu-sys-radius-xl))');
        expect(css).not.toContain('duc-card--radius-');
    });

    it('sizes the images at 6, 8 and 10rem', () => {
        expect(css).toContain('var(--duc-card-small-image-height, 6rem)');
        expect(css).toContain('var(--duc-card-medium-image-height, 8rem)');
        expect(css).toContain('var(--duc-card-large-image-height, 10rem)');
    });
});

describe('overrides', () => {
    const themed = (body: string) =>
        compileString(`@use 'card/card-theme' as card;\n${body}`, sassOptions).css;

    it('write a known token as its hook', () => {
        const css = themed(
            `.plan { @include card.overrides((raised-border-color: red, raised-elevation-shadow: none)); }`
        );
        expect(css).toContain('--duc-card-raised-border-color: red');
        expect(css).toContain('--duc-card-raised-elevation-shadow: none');
    });

    it('name tokens after the CSS properties they set', () => {
        const css = themed(
            `.plan { @include card.overrides((border-radius: 0, title-font: 1rem sans-serif, font: 1rem sans-serif)); }`
        );
        expect(css).toContain('--duc-card-border-radius: 0');
        expect(css).toContain('--duc-card-title-font: 1rem sans-serif');
        expect(css).toContain('--duc-card-font: 1rem sans-serif');
    });

    it('fail the build on an unknown token', () => {
        for (const token of ['rounded', 'container-color', 'thumbnail-size', 'title-type']) {
            expect(() => themed(`.x { @include card.overrides((${token}: red)); }`), token).toThrow(
                /is not one of the component's tokens/
            );
        }
    });
});

describe('CardModule', () => {
    it('brings the card and every part', () => {
        @Component({
            imports: [CardModule],
            template: `
                <durusu-card>
                    <header cardHeader>
                        <span cardAvatar>A</span>
                        <h3 cardTitle>T</h3>
                        <p cardSubtitle>S</p>
                    </header>
                    <img cardImage alt="" />
                    <p cardContent>C</p>
                    <div cardActions><button type="button">Go</button></div>
                    <p cardFooter>F</p>
                </durusu-card>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class FromModule {}
        const fixture = render(FromModule);
        for (const part of PARTS) {
            expect(fixture.debugElement.query(By.directive(part)), part.name).not.toBeNull();
        }
    });
});
