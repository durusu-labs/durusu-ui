import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { Orientation } from '@durusu/ui/common';
import { Divider, DividerContent, DividerLabel } from './divider';
import { provideDividerConfig } from './divider-config';
import { DividerModule } from './divider-module';
import { DividerPosition } from './divider-types';

// Every value, keyed by its type so a value added there must be added here.
const DIVIDER_POSITIONS = Object.keys({
    start: 0,
    center: 0,
    end: 0
} satisfies Record<DividerPosition, 0>) as DividerPosition[];

function render<T>(component: Type<T>) {
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const dividers = () => [...root.querySelectorAll<HTMLElement>('durusu-divider')];
    const divider = (index = 0) => dividers()[index] as HTMLElement;
    const set = (update: (host: T) => void) => {
        update(fixture.componentInstance);
        fixture.detectChanges();
    };
    return { fixture, root, divider, set };
}

const classes = (element: Element) => [...element.classList].sort();

/** The ARIA attributes a divider's host has. */
const aria = (host: Element) =>
    ['role', 'aria-hidden', 'aria-label', 'aria-labelledby', 'aria-orientation'].filter(name =>
        host.hasAttribute(name)
    );

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
    warn.mockRestore();
});

/** The warnings raised, as their messages. */
const warnings = () => warn.mock.calls.map((call: unknown[]) => String(call[0]));

@Component({
    imports: [Divider, DividerLabel],
    template: `
        <durusu-divider [orientation]="orientation()" [inset]="inset()" [aria-label]="name()" />
        <durusu-divider [labelAlign]="align()">
            <span dividerLabel>or</span>
        </durusu-divider>
        <durusu-divider aria-label="Unread messages">
            <span dividerLabel>New</span>
        </durusu-divider>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Host {
    readonly orientation = signal<Orientation | undefined>(undefined);
    readonly inset = signal<boolean | undefined>(undefined);
    readonly name = signal<string | undefined>(undefined);
    readonly align = signal<DividerPosition | undefined>(undefined);
}

describe('Divider', () => {
    it('is horizontal decoration by default: role="presentation", nothing else said', () => {
        const { divider } = render(Host);
        expect(aria(divider())).toEqual(['role']);
        expect(divider().getAttribute('role')).toBe('presentation');
        expect(classes(divider())).toEqual(['duc-divider', 'duc-divider--horizontal']);
    });

    it('is a separator once named, and decoration again when the name goes', () => {
        const { divider, set } = render(Host);
        set(host => host.name.set('Older messages'));
        expect(divider().getAttribute('role')).toBe('separator');
        expect(divider().getAttribute('aria-label')).toBe('Older messages');
        set(host => host.name.set(undefined));
        expect(aria(divider())).toEqual(['role']);
        expect(divider().getAttribute('role')).toBe('presentation');
        // Blank text is no name.
        set(host => host.name.set('  '));
        expect(aria(divider())).toEqual(['role']);
    });

    it('says vertical on a separator only, and insets horizontal dividers only', () => {
        const { divider, set } = render(Host);
        set(host => {
            host.orientation.set('vertical');
            host.inset.set(true);
        });
        expect(classes(divider())).toEqual(['duc-divider', 'duc-divider--vertical']);
        // Decoration has no orientation to say.
        expect(divider().hasAttribute('aria-orientation')).toBe(false);
        set(host => host.name.set('Formatting'));
        expect(divider().getAttribute('aria-orientation')).toBe('vertical');
        set(host => host.orientation.set('horizontal'));
        expect(divider().hasAttribute('aria-orientation')).toBe(false);
        expect(classes(divider())).toEqual([
            'duc-divider',
            'duc-divider--horizontal',
            'duc-divider--inset'
        ]);
    });

    // A separator's content is not read: the label names it instead.
    it('is a separator named by its label', () => {
        const { divider } = render(Host);
        const label = divider(1).querySelector('[dividerLabel]') as HTMLElement;
        expect(label.id).toMatch(/^duc-divider-label-/);
        expect(label.classList).toContain('duc-divider__label');
        expect(divider(1).getAttribute('role')).toBe('separator');
        expect(divider(1).getAttribute('aria-labelledby')).toBe(label.id);
    });

    it('takes aria-label over its label, naming it once', () => {
        const { divider } = render(Host);
        expect(divider(2).getAttribute('aria-label')).toBe('Unread messages');
        expect(divider(2).hasAttribute('aria-labelledby')).toBe(false);
    });

    it('sets its label in the centre, or at the start or the end', () => {
        const { divider, set } = render(Host);
        const label = () => divider(1).querySelector('[dividerLabel]') as HTMLElement;
        expect(classes(divider(1))).toEqual([
            'duc-divider',
            'duc-divider--horizontal',
            'duc-divider--with-content'
        ]);
        expect(classes(label())).toEqual(['duc-divider__label', 'duc-divider__label--center']);
        set(host => host.align.set('end'));
        expect(classes(label())).toEqual(['duc-divider__label', 'duc-divider__label--end']);
    });

    it('raises no warning when used as meant', () => {
        render(Host);
        expect(warnings()).toEqual([]);
    });
});

@Component({
    imports: [Divider, DividerContent, DividerLabel],
    template: `
        <durusu-divider>
            <h3 dividerContent="start">Projects</h3>
            <button dividerContent="end" type="button">New project</button>
        </durusu-divider>
        <durusu-divider>
            <button dividerContent type="button">Add section</button>
        </durusu-divider>
        <durusu-divider>
            <span dividerLabel>or</span>
            <button [dividerContent]="position()" type="button">More</button>
        </durusu-divider>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class WithContent {
    readonly position = signal<DividerPosition>('end');
}

describe('content in the line', () => {
    // With content the divider has no role, so its content reads as itself.
    it('takes no role and no name, so the content reads as itself', () => {
        const { divider } = render(WithContent);
        for (const index of [0, 1, 2]) {
            expect(aria(divider(index)), `divider ${String(index)}`).toEqual([]);
            expect(divider(index).classList).toContain('duc-divider--with-content');
        }
    });

    it('places each part where its value says, the centre by default', () => {
        const { divider, set } = render(WithContent);
        const parts = (index: number) =>
            [...divider(index).querySelectorAll('.duc-divider__content, .duc-divider__label')].map(
                part => classes(part).join(' ')
            );
        expect(parts(0)).toEqual([
            'duc-divider__content duc-divider__content--start',
            'duc-divider__content duc-divider__content--end'
        ]);
        expect(parts(1)).toEqual(['duc-divider__content duc-divider__content--center']);
        expect(parts(2)).toEqual([
            'duc-divider__label duc-divider__label--center',
            'duc-divider__content duc-divider__content--end'
        ]);
        set(host => host.position.set('start'));
        expect(parts(2)[1]).toBe('duc-divider__content duc-divider__content--start');
    });
});

@Component({
    imports: [Divider, DividerContent],
    template: `
        <durusu-divider>
            <ng-container ngProjectAs="[dividerContent]">
                <button dividerContent type="button">Projected</button>
            </ng-container>
        </durusu-divider>
        <durusu-divider>
            <button dividerContent type="button">One</button>
            <button dividerContent type="button">Two</button>
        </durusu-divider>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Parts {}

describe('its parts', () => {
    it('shows content in an ng-container projected as content', () => {
        const { divider } = render(Parts);
        expect(divider(0).querySelector(':scope > button')?.textContent).toBe('Projected');
        expect(divider(0).hasAttribute('role')).toBe(false);
        expect(warnings()).toEqual([]);
    });

    it('sets two parts in the centre side by side, the line either side of both', () => {
        const { divider } = render(Parts);
        expect(
            [...divider(1).children].map(part =>
                part.classList.contains('duc-divider__content--center')
            )
        ).toEqual([true, true]);
    });
});

@Component({
    imports: [Divider, DividerLabel],
    template: `
        <durusu-divider><span dividerLabel>Today</span></durusu-divider>
        <durusu-divider [inset]="false" labelAlign="end">
            <span dividerLabel>Earlier</span>
        </durusu-divider>
        <durusu-divider inset />
    `,
    providers: [provideDividerConfig({ inset: true, labelAlign: 'start' })],
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Configured {}

describe('DividerConfig', () => {
    it('gives the defaults, and a divider input wins', () => {
        const { divider } = render(Configured);
        expect(divider(0).classList).toContain('duc-divider--inset');
        expect(divider(0).querySelector('.duc-divider__label--start')).not.toBeNull();
        expect(divider(1).classList).not.toContain('duc-divider--inset');
        expect(divider(1).querySelector('.duc-divider__label--end')).not.toBeNull();
        // A bare attribute is on.
        expect(divider(2).classList).toContain('duc-divider--inset');
    });
});

@Component({
    imports: [Divider, DividerContent, DividerLabel],
    template: `
        <durusu-divider [orientation]="orientation()">
            <span dividerLabel>or</span>
            <button dividerContent type="button">Add</button>
        </durusu-divider>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class VerticalParts {
    readonly orientation = signal<Orientation>('horizontal');
}

@Component({
    imports: [Divider, DividerContent],
    template: `
        <durusu-divider aria-label="Actions">
            <button dividerContent type="button">Add</button>
        </durusu-divider>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class NamedContent {}

@Component({
    imports: [Divider, DividerContent, DividerLabel],
    template: `
        <durusu-divider>
            <ng-container>
                <button dividerContent type="button">Lost</button>
            </ng-container>
        </durusu-divider>
        <durusu-divider>
            <div><span dividerLabel>Nested</span></div>
        </durusu-divider>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Unprojected {}

@Component({
    imports: [Divider, DividerContent, DividerLabel],
    template: `
        <durusu-divider>
            <div dividerContent>
                <durusu-divider><span dividerLabel>or</span></durusu-divider>
            </div>
        </durusu-divider>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Nested {}

describe('misuse', () => {
    // A vertical divider has no room for words: its parts are not laid out, and it says so.
    it('warns for a label or content on a vertical divider, and lays neither out', () => {
        const { divider, set } = render(VerticalParts);
        expect(warnings()).toEqual([]);
        set(host => host.orientation.set('vertical'));
        expect(warnings()).toEqual([
            expect.stringMatching(/vertical divider has a \[dividerLabel\]/)
        ]);
        expect(classes(divider())).toEqual(['duc-divider', 'duc-divider--vertical']);
        // Upright, it is named by its label and a separator still.
        expect(divider().getAttribute('role')).toBe('separator');
        expect(divider().getAttribute('aria-orientation')).toBe('vertical');
    });

    // With content it is no separator: there is nothing to name.
    it('warns for aria-label on a divider with content, and drops it', () => {
        const { divider } = render(NamedContent);
        expect(warnings()).toEqual([expect.stringMatching(/has an aria-label/)]);
        expect(aria(divider())).toEqual([]);
    });

    // Counted but never shown: content would vanish without a word.
    it('warns for a part that is not a child of its divider', () => {
        const { divider } = render(Unprojected);
        expect(warnings()).toHaveLength(2);
        expect(warnings()[0]).toMatch(/ngProjectAs/);
        // A label nested deeper names nothing: decoration.
        expect(divider(1).getAttribute('role')).toBe('presentation');
        expect(divider(1).classList).not.toContain('duc-divider--with-content');
    });

    it('says nothing of the label of a divider nested in its content', () => {
        const { divider } = render(Nested);
        expect(warnings()).toEqual([]);
        expect(divider(0).hasAttribute('role')).toBe(false);
        expect(divider(1).getAttribute('role')).toBe('separator');
    });
});

describe('DividerModule', () => {
    it('brings the divider, its label and its content', () => {
        @Component({
            imports: [DividerModule],
            template: `
                <durusu-divider>
                    <span dividerLabel>or</span>
                    <button dividerContent="end" type="button">More</button>
                </durusu-divider>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class ModuleHost {}
        const { divider } = render(ModuleHost);
        expect(divider().querySelector('.duc-divider__label--center')).not.toBeNull();
        expect(divider().querySelector('.duc-divider__content--end')).not.toBeNull();
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the divider stylesheet', () => {
    const sassWarnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./divider.scss'), {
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
            ...['horizontal', 'vertical', 'inset', 'with-content'].map(
                modifier => `duc-divider--${modifier}`
            ),
            ...['label', 'content'].flatMap(part =>
                DIVIDER_POSITIONS.map(position => `duc-divider__${part}--${position}`)
            ),
            'duc-divider__label'
        ];
        // The hook itself, not a longer one it begins: `__label--start` is not `__label`.
        for (const hook of hooks) expect(css, hook).toMatch(new RegExp(`\\.${hook}[\\s,{:.]`));
    });

    // Physical sides would leave the inset on the left in right-to-left text.
    it('keeps to logical sides, no !important, and no direction attribute', () => {
        expect(css).not.toMatch(/(border|margin|padding)-(top|bottom|left|right)\b/);
        expect(css).not.toMatch(/!important|\[dir=/);
    });

    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-divider-[a-z0-9-]+\)/);
    });

    it('takes the design system values', () => {
        for (const reference of [
            'var(--duc-divider-line-width, 1px) solid var(--duc-divider-line-color, var(--durusu-sys-outline-subtle))',
            'margin-inline-start: var(--duc-divider-inset-margin-inline-start, 56px)',
            'block-size: var(--duc-divider-vertical-height, 24px)',
            'min-inline-size: var(--duc-divider-line-min-width, 16px)',
            'margin-inline: var(--duc-divider-label-gap, 12px)',
            'color: var(--duc-divider-label-text-color, var(--durusu-sys-on-surface-muted))',
            'font: var(--duc-divider-label-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-label-small-font-size)/var(--durusu-sys-label-small-line-height) var(--durusu-sys-font-family))',
            'letter-spacing: var(--duc-divider-label-letter-spacing, var(--durusu-sys-label-small-letter-spacing))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    // Never the control edge colour, which means "control".
    it('never draws in outline', () => {
        expect(css).not.toMatch(/--durusu-sys-outline\)/);
    });

    // The layout gives it its room.
    it('has no margin of its own beyond the inset and the gaps', () => {
        expect(css).toContain('margin: 0;');
        expect(css).not.toMatch(/margin-block/);
    });

    // A column or a grid that centers its items would shrink the line to nothing.
    it('fills its place across, taking no more than the room left in a row', () => {
        expect(css).toMatch(
            /\.duc-divider--horizontal \{\s*flex-basis: max-content;[^}]*inline-size: stretch;/
        );
    });

    it('hides what a vertical divider has no room for', () => {
        expect(css).toMatch(/\.duc-divider--vertical > \* \{\s*display: none;/);
    });

    it('leaves a label selectable', () => {
        expect(css).not.toMatch(/user-select/);
    });
});

describe('divider overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;

    it('writes a known token as its custom property', () => {
        expect(
            themed(`.t { @include durusu.divider-overrides((line-width: 2px, label-gap: 4px)); }`)
        ).toContain('--duc-divider-line-width: 2px');
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of ['thickness', 'color', 'margin', 'vertical-block-size']) {
            expect(
                () => themed(`@include durusu.divider-overrides((${unknown}: 0));`),
                unknown
            ).toThrow(/is not one of the component's tokens/);
        }
    });
});

describe('the divider, in production', () => {
    // As `enableProdMode()` does, undone after: the misuse checks are off for these tests.
    const global = globalThis as { ngDevMode?: unknown };
    let devMode: unknown;

    beforeEach(() => {
        devMode = global.ngDevMode;
        global.ngDevMode = false;
    });

    afterEach(() => {
        global.ngDevMode = devMode;
    });

    it('lays no label or content out on a vertical divider, and warns of nothing', () => {
        const { divider, set } = render(VerticalParts);
        set(host => host.orientation.set('vertical'));
        expect(classes(divider())).toEqual(['duc-divider', 'duc-divider--vertical']);
        expect(divider().getAttribute('role')).toBe('separator');
        expect(warnings()).toEqual([]);
    });
});
