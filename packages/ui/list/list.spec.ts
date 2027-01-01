// @vitest-environment jsdom

import {
    ChangeDetectionStrategy,
    Component,
    CUSTOM_ELEMENTS_SCHEMA,
    signal,
    Type
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { RowCurrent } from '@durusu/base/a11y';
import { provideListConfig } from './list-config';
import { itemOutsideListWarning, multipleActionsWarning } from './list-errors';
import { ListDividers, ListMarker } from './list-types';
import { ListModule } from './list-module';

// Every value, keyed by its type so a value added there must be added here.
const DIVIDERS = Object.keys({
    none: 0,
    full: 0,
    inset: 0
} satisfies Record<ListDividers, 0>) as ListDividers[];
const MARKERS = Object.keys({
    auto: 0,
    none: 0,
    check: 0,
    disc: 0,
    circle: 0,
    square: 0,
    decimal: 0,
    'decimal-leading-zero': 0,
    'lower-alpha': 0,
    'upper-alpha': 0,
    'lower-roman': 0,
    'upper-roman': 0
} satisfies Record<ListMarker, 0>) as ListMarker[];

afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
});

/** Renders a component, and returns its element and a function that settles it. */
function render<T>(component: Type<T>, providers: unknown[] = []) {
    TestBed.configureTestingModule({ providers: providers as never[] });
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    return {
        root: fixture.nativeElement as HTMLElement,
        app: fixture.componentInstance,
        settle: () => fixture.detectChanges()
    };
}

/** Gets the one element that matches, or fails. */
function one(root: ParentNode, selector: string): HTMLElement {
    const found = root.querySelector<HTMLElement>(selector);
    if (!found) throw new Error(`Nothing matches ${selector}`);
    return found;
}

describe('List', () => {
    it('is on native lists only, and keeps their semantics', () => {
        @Component({
            imports: [ListModule],
            template: `
                <ul durusuList id="ul">
                    <li listItem>A</li>
                </ul>
                <ol durusuList id="ol">
                    <li listItem>A</li>
                </ol>
                <dl durusuList id="dl">
                    <div>
                        <dt>Plan</dt>
                        <dd>Team</dd>
                    </div>
                </dl>
                <div durusuList id="div"></div>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Lists {}
        const { root } = render(Lists);
        // Safari drops a styled list's role, so a <ul> and an <ol> say it again.
        expect(one(root, '#ul').getAttribute('role')).toBe('list');
        expect(one(root, '#ol').getAttribute('role')).toBe('list');
        expect(one(root, '#dl').hasAttribute('role')).toBe(false);
        expect(one(root, '#ul').classList).toContain('duc-list');
        expect(one(root, '#div').classList).not.toContain('duc-list');
    });

    it("draws a content list with the element's own markers", () => {
        @Component({
            imports: [ListModule],
            template: `<ul durusuList [marker]="marker()">
                <li listItem>Coffee</li>
            </ul>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Markers {
            readonly marker = signal<ListMarker>('auto');
        }
        const { root, app, settle } = render(Markers);
        const list = one(root, 'ul');
        expect(list.className).toBe('duc-list');
        for (const marker of MARKERS.filter(kind => kind !== 'auto')) {
            app.marker.set(marker);
            settle();
            expect(list.classList).toContain(`duc-list--marker-${marker}`);
        }
    });

    it('hides the markers of an unordered list of rows and of a description list, and numbers ordered rows', () => {
        @Component({
            imports: [ListModule],
            template: `
                <ul durusuList id="rows">
                    <li listItem><span listItemTitle>A</span></li>
                </ul>
                <ol durusuList id="ranked">
                    <li listItem><span listItemTitle>A</span></li>
                </ol>
                <ol durusuList id="roman" marker="lower-roman">
                    <li listItem><span listItemTitle>A</span></li>
                </ol>
                <dl durusuList id="terms" layout="inline">
                    <dt>A</dt>
                    <dd>B</dd>
                </dl>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Rows {}
        const { root } = render(Rows);
        expect(one(root, '#rows').classList).toContain('duc-list--marker-none');
        expect(one(root, '#rows').classList).toContain('duc-list--rows');
        expect(one(root, '#ranked').classList).toContain('duc-list--marker-decimal');
        expect(one(root, '#ranked').classList).toContain('duc-list--rows');
        expect(one(root, '#roman').classList).toContain('duc-list--marker-lower-roman');
        expect(one(root, '#terms').classList).toContain('duc-list--marker-none');
        expect(one(root, '#terms').classList).toContain('duc-list--inline');
    });

    it('takes the dividers, and the config where it sets none', () => {
        @Component({
            imports: [ListModule],
            template: `<ul durusuList [dividers]="dividers()">
                <li listItem>A</li>
            </ul>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Divided {
            readonly dividers = signal<ListDividers | undefined>(undefined);
        }
        const { root, app, settle } = render(Divided, [provideListConfig({ dividers: 'inset' })]);
        const list = one(root, 'ul');
        expect(list.classList).toContain('duc-list--dividers-inset');
        for (const dividers of DIVIDERS) {
            app.dividers.set(dividers);
            settle();
            expect(list.classList.contains(`duc-list--dividers-${dividers}`)).toBe(
                dividers !== 'none'
            );
        }
    });

    it("writes an ordered list's start back, and counts rows from it", () => {
        @Component({
            imports: [ListModule],
            template: `<ol durusuList [start]="3">
                <li listItem>C</li>
            </ol>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Ordered {}
        const list = one(render(Ordered).root, 'ol');
        expect(list.getAttribute('start')).toBe('3');
        expect(list.style.getPropertyValue('--_list-start')).toBe('2');
    });
});

describe('ListItem', () => {
    @Component({
        imports: [ListModule],
        template: `
            <ul durusuList>
                <li listItem id="row" [current]="current()" [disabled]="disabled()">
                    <span listItemEnd>9:41</span>
                    <span class="overline">Due Friday</span>
                    <span listItemTitle>Wanjiru</span>
                    <span listItemDescription>Can we move it?</span>
                    <span listItemStart>W</span>
                </li>
                <li listItem id="text">Plain text</li>
            </ul>
        `,
        changeDetection: ChangeDetectionStrategy.OnPush
    })
    class Rows {
        readonly current = signal<RowCurrent>(false);
        readonly disabled = signal(false);
    }

    it('lays a row out as start, content in written order, and end', () => {
        const row = one(render(Rows).root, '#row');
        expect([...row.children].map(child => child.className)).toEqual([
            'duc-list-item__start',
            'duc-list-item__content',
            'duc-list-item__end'
        ]);
        expect(one(row, '.duc-list-item__start').textContent).toBe('W');
        expect(
            [...one(row, '.duc-list-item__content').children].map(child => child.className)
        ).toEqual(['overline', 'duc-list-item__title', 'duc-list-item__description']);
    });

    it('is a row only with a row part, with no size class', () => {
        const { root } = render(Rows);
        expect(one(root, '#row').className).toBe('duc-list-item duc-list-item--row');
        expect(one(root, '#text').className).toBe('duc-list-item');
    });

    it('leads with an avatar or an icon, with no directive', () => {
        @Component({
            imports: [ListModule],
            template: `
                <ul durusuList>
                    <li listItem><span listItemTitle>A</span><durusu-icon id="icon" /></li>
                </ul>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush,
            schemas: [CUSTOM_ELEMENTS_SCHEMA]
        })
        class Led {}
        const row = one(render(Led).root, 'li');
        expect(one(row, '.duc-list-item__start').firstElementChild?.id).toBe('icon');
    });

    it('is announced as current, with its kind', () => {
        const { root, app, settle } = render(Rows);
        const row = one(root, '#row');
        expect(row.hasAttribute('aria-current')).toBe(false);
        app.current.set(true);
        settle();
        expect(row.getAttribute('aria-current')).toBe('true');
        expect(row.classList).toContain('duc-list-item--current');
        app.current.set('step');
        settle();
        expect(row.getAttribute('aria-current')).toBe('step');
    });

    it('is marked disabled when it has no action', () => {
        const { root, app, settle } = render(Rows);
        app.disabled.set(true);
        settle();
        expect(one(root, '#row').getAttribute('aria-disabled')).toBe('true');
        expect(one(root, '#row').classList).toContain('duc-list-item--disabled');
    });

    it('warns in a plain list inside a list, which does not count it', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            selector: 'durusu-nested-host',
            imports: [ListModule],
            template: `<ul durusuList>
                <li listItem>
                    Text
                    <ul>
                        <li listItem><span listItemTitle>Row</span></li>
                    </ul>
                </li>
            </ul>`
        })
        class NestedHost {}
        const nested = TestBed.createComponent(NestedHost);
        nested.detectChanges();
        TestBed.tick();
        const root = nested.nativeElement as HTMLElement;
        expect(root.querySelector('.duc-list')?.classList).not.toContain('duc-list--rows');
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
    });

    it('warns when it is outside a list', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [ListModule],
            template: '<ul><li listItem>A</li></ul>',
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Alone {}
        render(Alone);
        expect(warn.mock.calls.flat().join(' ')).toContain(itemOutsideListWarning());
    });
});

describe('ListItemEnd', () => {
    it('stacks, or sits in a line', () => {
        @Component({
            imports: [ListModule],
            template: `
                <ul durusuList>
                    <li listItem><span listItemEnd id="stack">A</span></li>
                    <li listItem><span listItemEnd id="line" layout="inline">B</span></li>
                </ul>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Ends {}
        const { root } = render(Ends);
        expect(one(root, '#stack').className).toBe('duc-list-item__end');
        expect(one(root, '#line').classList).toContain('duc-list-item__end--inline');
    });
});

describe('ListItemAction', () => {
    @Component({
        imports: [ListModule],
        template: `
            <ul durusuList>
                <li listItem id="link" [current]="current()" [disabled]="disabled()">
                    <a listItemTitle listItemAction href="#inbox" (click)="clicks = clicks + 1"
                        >Inbox</a
                    >
                    <span listItemEnd><button type="button" class="menu">More</button></span>
                </li>
                <li listItem id="button" [current]="current()" [disabled]="disabled()">
                    <button listItemTitle listItemAction type="button">Drafts</button>
                </li>
            </ul>
        `,
        changeDetection: ChangeDetectionStrategy.OnPush
    })
    class Actions {
        readonly current = signal<RowCurrent>(false);
        readonly disabled = signal(false);
        clicks = 0;
    }

    it('makes its row interactive', () => {
        const { root } = render(Actions);
        for (const id of ['link', 'button']) {
            expect(one(root, `#${id}`).classList).toContain('duc-list-item--interactive');
        }
    });

    it('carries the current state: page for a link, true for a button, or the kind given', () => {
        const { root, app, settle } = render(Actions);
        app.current.set(true);
        settle();
        expect(one(root, '#link a').getAttribute('aria-current')).toBe('page');
        expect(one(root, '#button button').getAttribute('aria-current')).toBe('true');
        expect(one(root, '#link').hasAttribute('aria-current')).toBe(false);
        app.current.set('location');
        settle();
        expect(one(root, '#link a').getAttribute('aria-current')).toBe('location');
    });

    it('takes a disabled row out of reach', () => {
        const { root, app, settle } = render(Actions);
        const link = one(root, '#link a');
        const button = one(root, '#button button') as HTMLButtonElement;
        app.disabled.set(true);
        settle();
        expect(link.getAttribute('aria-disabled')).toBe('true');
        expect(link.getAttribute('tabindex')).toBe('-1');
        expect(button.disabled).toBe(true);
        expect(one(root, '#link').classList).not.toContain('duc-list-item--interactive');
        const click = new MouseEvent('click', { bubbles: true, cancelable: true });
        link.dispatchEvent(click);
        expect(click.defaultPrevented).toBe(true);
        expect(app.clicks).toBe(0);
    });

    it('warns of a second action in one row', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [ListModule],
            template: `
                <ul durusuList>
                    <li listItem>
                        <a listItemAction href="#a">A</a>
                        <a listItemAction href="#b">B</a>
                    </li>
                </ul>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Two {}
        render(Two);
        expect(warn.mock.calls.flat().join(' ')).toContain(multipleActionsWarning());
    });

    it('unregisters when it goes, and the item stops being a row', () => {
        @Component({
            imports: [ListModule],
            template: `
                <ul durusuList>
                    <li listItem>
                        @if (linked()) {
                            <a listItemAction href="#a">A</a>
                        }
                    </li>
                </ul>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Toggled {
            readonly linked = signal(true);
        }
        const { root, app, settle } = render(Toggled);
        const item = one(root, 'li');
        const list = one(root, 'ul');
        expect(item.classList).toContain('duc-list-item--interactive');
        expect(list.classList).toContain('duc-list--marker-none');
        app.linked.set(false);
        settle();
        settle();
        expect(item.classList).not.toContain('duc-list-item--row');
        expect(list.classList).not.toContain('duc-list--marker-none');
    });
});

describe('ListItemDescription', () => {
    it('is cut short after one line, or its number of lines', () => {
        @Component({
            imports: [ListModule],
            template: `
                <ul durusuList>
                    <li listItem>
                        <span listItemDescription id="one">One</span>
                        <span listItemDescription id="three" lines="3">Three</span>
                    </li>
                </ul>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Lines {}
        const { root } = render(Lines);
        expect(one(root, '#one').style.getPropertyValue('--_lines')).toBe('1');
        expect(one(root, '#three').style.getPropertyValue('--_lines')).toBe('3');
        expect(one(root, '#three').classList).toContain('duc-list-item__description--multiline');
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./list.scss'), {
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
            'duc-list',
            ...MARKERS.filter(marker => marker !== 'auto').map(
                marker => `duc-list--marker-${marker}`
            ),
            ...DIVIDERS.filter(divider => divider !== 'none').map(
                divider => `duc-list--dividers-${divider}`
            ),
            'duc-list--inline',
            'duc-list-item',
            ...['row', 'interactive', 'current', 'disabled'].map(
                modifier => `duc-list-item--${modifier}`
            ),
            ...['start', 'content', 'end', 'title', 'description', 'action'].map(
                part => `duc-list-item__${part}`
            ),
            'duc-list-item__end--inline',
            'duc-list-item__description--multiline'
        ];
        for (const hook of hooks) expect(css, hook).toContain(`.${hook}`);
    });

    it("draws one row height, 3.5rem, with the medium avatar's size at the start", () => {
        expect(css).toContain('var(--duc-list-row-height, 3.5rem)');
        expect(css).toContain('var(--duc-list-start-size, 2.5rem)');
        expect(css).toContain('var(--duc-list-start-icon-size, 1.5rem)');
        expect(css).not.toMatch(/--duc-list-(small|medium|large)-/);
        expect(css).not.toMatch(/\.duc-list-item--(small|medium|large)/);
    });

    it('fades the state layer as panel rows do', () => {
        expect(css).toContain(
            'var(--duc-list-transition-duration, var(--durusu-sys-duration-150))'
        );
        expect(css).toContain('var(--duc-list-transition-easing, var(--durusu-sys-easing-move))');
    });

    it('draws the row text in the medium step of each role, and the markers, from the system roles', () => {
        expect(css).toContain(
            'var(--duc-list-title-font, var(--durusu-sys-font-weight-semibold) var(--durusu-sys-title-medium-font-size)/var(--durusu-sys-title-medium-line-height) var(--durusu-sys-font-family))'
        );
        expect(css).toContain(
            'var(--duc-list-description-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))'
        );
        expect(css).toContain('var(--duc-list-marker-color, var(--durusu-sys-on-surface-muted))');
        expect(css).toContain('var(--duc-list-check-marker-color, var(--durusu-sys-success))');
        expect(css).toContain(
            'var(--duc-list-term-text-color, var(--durusu-sys-on-surface-muted))'
        );
    });

    it('washes the current row in primary, with no shadow unless a theme gives one', () => {
        // Darkened in the light scheme, so the title stays readable on the wash.
        expect(css).toContain(
            'var(--duc-list-current-title-text-color, light-dark(color-mix(in oklch, var(--durusu-sys-primary), var(--durusu-sys-on-surface) 20%), var(--durusu-sys-primary)))'
        );
        expect(css).toContain('var(--duc-list-current-elevation-shadow, none)');
        expect(css).toContain(
            '--duc-list-current-background-color, color-mix(in oklch, var(--durusu-sys-primary) calc(var(--durusu-sys-opacity-hover) * 100%), transparent)'
        );
    });

    it('draws dividers in outline-subtle, and none beside the current row', () => {
        expect(css).toContain('var(--duc-list-divider-color, var(--durusu-sys-outline-subtle))');
        expect(css).toContain('.duc-list > :has(+ .duc-list-item--current)::after');
    });

    it('gives a row with an action hover, press and a primary focus ring', () => {
        expect(css).toContain('calc(var(--durusu-sys-opacity-hover) * 100%)');
        expect(css).toContain('calc(var(--durusu-sys-opacity-press) * 100%)');
        expect(css).toContain(
            'outline: var(--duc-list-focus-ring-width, 2px) solid var(--duc-list-focus-ring-color, var(--durusu-sys-primary))'
        );
    });
});

describe('overrides', () => {
    const themed = (body: string) =>
        compileString(`@use 'list/list-theme' as list;\n${body}`, sassOptions).css;

    it('write a known token as its hook', () => {
        const css = themed(
            `.inbox { @include list.overrides((current-elevation-shadow: none, marker-color: red)); }`
        );
        expect(css).toContain('--duc-list-current-elevation-shadow: none');
        expect(css).toContain('--duc-list-marker-color: red');
    });

    it('refuse an unknown token', () => {
        expect(() => themed(`.inbox { @include list.overrides((nope: 1px)); }`)).toThrow();
    });
});
