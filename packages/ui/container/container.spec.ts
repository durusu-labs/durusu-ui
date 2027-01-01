import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { Size } from '@durusu/ui/common';
import { Container } from './container';
import { provideContainerConfig } from './container-config';
import { ContainerModule } from './container-module';
import { ContainerPadding } from './container-types';

// Every value, keyed by its type, so new values must be added here.
const CONTAINER_PADDINGS = Object.keys({
    none: 0,
    small: 0,
    medium: 0,
    large: 0,
    auto: 0
} satisfies Record<ContainerPadding, 0>) as ContainerPadding[];

function render<T>(component: Type<T>) {
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const containers = () => [...root.querySelectorAll<HTMLElement>('.duc-container')];
    const container = (index = 0) => containers()[index] as HTMLElement;
    const set = (update: (host: T) => void) => {
        update(fixture.componentInstance);
        fixture.detectChanges();
    };
    return { fixture, root, container, set };
}

const classes = (element: Element) => [...element.classList].sort();

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
    warn.mockRestore();
});

/** Returns the warning messages raised. */
const warnings = () => warn.mock.calls.map((call: unknown[]) => String(call[0]));

@Component({
    imports: [Container],
    template: `
        <durusu-container
            [size]="size()"
            [fluid]="fluid()"
            [paddingInline]="paddingInline()"
            [paddingBlock]="paddingBlock()"
        >
            <p>Content</p>
        </durusu-container>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Host {
    readonly size = signal<Size | undefined>(undefined);
    readonly fluid = signal<boolean | undefined>(undefined);
    readonly paddingInline = signal<ContainerPadding | undefined>(undefined);
    readonly paddingBlock = signal<ContainerPadding | undefined>(undefined);
}

describe('Container', () => {
    it('caps a large page, auto padding at the sides and none above and below, by default', () => {
        const { container } = render(Host);
        expect(container().tagName).toBe('DURUSU-CONTAINER');
        expect(classes(container())).toEqual([
            'duc-container',
            'duc-container--large',
            'duc-container--padding-block-none',
            'duc-container--padding-inline-auto'
        ]);
    });

    it('projects its content and adds no role or attributes of its own', () => {
        const { container } = render(Host);
        expect(container().querySelector('p')?.textContent).toBe('Content');
        expect([...container().attributes].map(attribute => attribute.name)).toEqual(['class']);
    });

    it('takes each size, and fluid in place of it', () => {
        const { container, set } = render(Host);
        for (const size of ['small', 'medium', 'large'] as const) {
            set(host => host.size.set(size));
            expect(container().classList).toContain(`duc-container--${size}`);
        }
        set(host => {
            host.size.set(undefined);
            host.fluid.set(true);
        });
        expect(
            classes(container()).filter(name => /--(small|medium|large|fluid)$/.test(name))
        ).toEqual(['duc-container--fluid']);
    });

    it('takes each padding on each axis, independently', () => {
        const { container, set } = render(Host);
        for (const padding of CONTAINER_PADDINGS) {
            set(host => {
                host.paddingInline.set(padding);
                host.paddingBlock.set(padding === 'none' ? 'large' : 'none');
            });
            expect(container().classList).toContain(`duc-container--padding-inline-${padding}`);
            expect(container().classList).toContain(
                `duc-container--padding-block-${padding === 'none' ? 'large' : 'none'}`
            );
        }
    });

    it('warns of a fluid container given a size, and draws it fluid', () => {
        const { container, set } = render(Host);
        set(host => {
            host.fluid.set(true);
            host.size.set('small');
        });
        TestBed.tick();
        expect(container().classList).toContain('duc-container--fluid');
        expect(container().classList).not.toContain('duc-container--small');
        expect(
            warnings().some((message: string) => message.includes('A fluid container has a size'))
        ).toBe(true);
    });

    it('raises no warning when used as documented', () => {
        const { set } = render(Host);
        set(host => host.size.set('medium'));
        TestBed.tick();
        expect(warn).not.toHaveBeenCalled();
    });
});

describe('the attribute form', () => {
    @Component({
        imports: [Container],
        template: `
            <main durusuContainer>Page</main>
            <section durusuContainer="small">Reading</section>
            <article durusuContainer="small" size="medium">Both</article>
            <div durusuContainer fluid paddingBlock="medium">Fluid</div>
        `,
        changeDetection: ChangeDetectionStrategy.OnPush
    })
    class AttributeHost {}

    it('keeps its element, and takes its size from the attribute; size wins over it', () => {
        const { container } = render(AttributeHost);
        expect(container(0).tagName).toBe('MAIN');
        expect(container(0).classList).toContain('duc-container--large');
        expect(container(1).classList).toContain('duc-container--small');
        expect(container(2).classList).toContain('duc-container--medium');
        expect(container(3).classList).toContain('duc-container--fluid');
        expect(container(3).classList).toContain('duc-container--padding-block-medium');
        expect(warn).not.toHaveBeenCalled();
    });

    it('takes static attributes for every input', () => {
        @Component({
            imports: [Container],
            template: `<div
                durusuContainer
                size="small"
                paddingInline="large"
                paddingBlock="auto"
            ></div>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class StaticHost {}
        const { container } = render(StaticHost);
        expect(classes(container())).toEqual([
            'duc-container',
            'duc-container--padding-block-auto',
            'duc-container--padding-inline-large',
            'duc-container--small'
        ]);
    });

    it('drops an unknown padding with a warning, and a blank one quietly', () => {
        @Component({
            imports: [Container],
            template: `
                <div durusuContainer [paddingInline]="huge"></div>
                <div durusuContainer paddingBlock=""></div>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class BadHost {
            // A value outside the template's types, as from untyped data.
            readonly huge = 'huge' as ContainerPadding;
        }
        const { container } = render(BadHost);
        expect(container(0).classList).toContain('duc-container--padding-inline-auto');
        expect(container(1).classList).toContain('duc-container--padding-block-none');
        expect(warnings()).toEqual([
            '[durusu] paddingInline ignored "huge". It accepts one of none, small, medium, large, auto.'
        ]);
    });
});

describe('nesting', () => {
    @Component({
        imports: [Container],
        template: `
            <durusu-container>
                <durusu-container size="small">Column</durusu-container>
                <durusu-container size="small" paddingInline="small">Padded</durusu-container>
            </durusu-container>
        `,
        changeDetection: ChangeDetectionStrategy.OnPush
    })
    class NestedHost {}

    it('gives a nested container no inline padding of its own unless asked', () => {
        const { container } = render(NestedHost);
        expect(container(0).classList).toContain('duc-container--padding-inline-auto');
        expect(container(1).classList).toContain('duc-container--padding-inline-none');
        expect(container(2).classList).toContain('duc-container--padding-inline-small');
    });
});

describe('ContainerConfig', () => {
    @Component({
        imports: [Container],
        providers: [
            provideContainerConfig({
                size: 'medium',
                paddingInline: 'medium',
                paddingBlock: 'auto'
            })
        ],
        template: `
            <durusu-container />
            <durusu-container size="small" paddingBlock="none" />
        `,
        changeDetection: ChangeDetectionStrategy.OnPush
    })
    class ConfigHost {}

    it('supplies the defaults, and a container’s inputs win over it', () => {
        const { container } = render(ConfigHost);
        expect(classes(container(0))).toEqual([
            'duc-container',
            'duc-container--medium',
            'duc-container--padding-block-auto',
            'duc-container--padding-inline-medium'
        ]);
        expect(classes(container(1))).toEqual([
            'duc-container',
            'duc-container--padding-block-none',
            'duc-container--padding-inline-medium',
            'duc-container--small'
        ]);
    });

    it('can make every container fluid', () => {
        @Component({
            imports: [Container],
            providers: [provideContainerConfig({ fluid: true })],
            template: `
                <durusu-container />
                <durusu-container [fluid]="false" />
                <durusu-container size="small" />
                <div durusuContainer="medium"></div>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class FluidHost {}
        const { container } = render(FluidHost);
        expect(container(0).classList).toContain('duc-container--fluid');
        expect(container(1).classList).toContain('duc-container--large');
        // A size of its own wins over the config.
        expect(container(2).classList).toContain('duc-container--small');
        expect(container(3).classList).toContain('duc-container--medium');
        TestBed.tick();
        expect(warn).not.toHaveBeenCalled();
    });
});

describe('ContainerModule', () => {
    it('provides the container', () => {
        @Component({
            imports: [ContainerModule],
            template: `<durusu-container />`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class ModuleHost {}
        const { container } = render(ModuleHost);
        expect(container()).toBeDefined();
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the container stylesheet', () => {
    const sassWarnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./container.scss'), {
            ...options,
            logger: { warn: message => sassWarnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(sassWarnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('styles every class the TypeScript writes', () => {
        const hooks = [
            'duc-container',
            ...['small', 'medium', 'large', 'fluid'].map(modifier => `duc-container--${modifier}`),
            ...CONTAINER_PADDINGS.filter(padding => padding !== 'none').flatMap(padding => [
                `duc-container--padding-inline-${padding}`,
                `duc-container--padding-block-${padding}`
            ])
        ];
        for (const hook of hooks) expect(css, hook).toMatch(new RegExp(`\\.${hook}[\\s,{:.)]`));
    });

    it('keeps to logical sides, no !important, and no direction attribute', () => {
        expect(css).not.toMatch(/(width|height|margin|padding)-(top|bottom|left|right)\b/);
        expect(css).not.toMatch(/[^-](width|height):/);
        expect(css).not.toMatch(/!important|\[dir=|@media/);
    });

    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-container-[a-z0-9-]+\)/);
    });

    it('takes the design system values', () => {
        for (const reference of [
            'var(--duc-container-small-max-width, 48rem)',
            'var(--duc-container-medium-max-width, 64rem)',
            'var(--duc-container-large-max-width, 80rem)',
            'var(--duc-container-small-padding-inline, 16px)',
            'var(--duc-container-medium-padding-inline, 32px)',
            'var(--duc-container-large-padding-inline, 64px)',
            'var(--duc-container-small-padding-block, 24px)',
            'var(--duc-container-medium-padding-block, 32px)',
            'var(--duc-container-large-padding-block, 48px)',
            'var(--duc-container-padding-inline-auto-ratio, 4%)',
            'var(--duc-container-padding-block-auto-ratio, 3%)',
            'max-inline-size: calc(var(--duc-container-medium-max-width, 64rem) + 2 * var(--duc-container-medium-padding-inline, 32px))',
            'margin-inline: auto',
            'min-inline-size: 0'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });
});

describe('container overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;

    it('writes a known token as its custom property', () => {
        const css = themed(
            `.t { @include durusu.container-overrides((large-max-width: 90rem, large-padding-inline: 72px)); }`
        );
        expect(css).toContain('--duc-container-large-max-width: 90rem');
        expect(css).toContain('--duc-container-large-padding-inline: 72px');
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of ['max-width', 'padding', 'gutter', 'xl-max-inline-size']) {
            expect(
                () => themed(`@include durusu.container-overrides((${unknown}: 0));`),
                unknown
            ).toThrow(/is not one of the component's tokens/);
        }
    });
});
