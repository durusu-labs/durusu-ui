// @vitest-environment jsdom
//
// Animations are off, so the select's panel opens and closes at the next render.

import {
    ChangeDetectionStrategy,
    Component,
    EnvironmentProviders,
    Provider,
    signal,
    Type
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { LiveAnnouncer } from '@durusu/base/a11y';
import { provideMotionConfig } from '@durusu/base/motion';
import {
    installResizeObserverMock,
    required,
    resize,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { Paginator } from './paginator';
import { providePaginatorConfig, providePaginatorLabels } from './paginator-config';
import { fitWindow, PageEvent, pageWindow } from './paginator-types';
import { PaginatorModule } from './paginator-module';

const here = (path: string) => resolve(dirname(fileURLToPath(import.meta.url)), path);

const ANIMATIONS_OFF: EnvironmentProviders = provideMotionConfig({ animationsDisabled: true });

// The select's announcements, without a live region to read.
const ANNOUNCER: Provider = { provide: LiveAnnouncer, useValue: { announce: () => undefined } };

// jsdom lays nothing out, and has no `scrollIntoView`.
Element.prototype.scrollIntoView ??= () => undefined;

describe('fitWindow', () => {
    it('drops siblings first, then the ends, to fit', () => {
        expect(fitWindow(1, 1, Infinity)).toEqual([1, 1]);
        expect(fitWindow(1, 1, 7)).toEqual([1, 1]);
        expect(fitWindow(1, 1, 6)).toEqual([0, 1]);
        expect(fitWindow(2, 2, 7)).toEqual([0, 2]);
        expect(fitWindow(1, 1, 4)).toEqual([0, 0]);
        expect(fitWindow(1, 1, 1)).toEqual([0, 0]);
    });

    it('takes counts of any size at once', () => {
        expect(fitWindow(1e9, 1, 9)).toEqual([2, 1]);
        expect(fitWindow(1e9, 1e9, 9)).toEqual([0, 3]);
    });
});

describe('pageWindow', () => {
    const gaps = (items: unknown[]) =>
        items.map(item => (typeof item === 'number' ? item + 1 : '…')).join(' ');

    it('shows every page when they fit', () => {
        expect(pageWindow(7, 3, 1, 1)).toEqual([0, 1, 2, 3, 4, 5, 6]);
        expect(pageWindow(1, 0, 1, 1)).toEqual([0]);
        expect(pageWindow(0, 0, 1, 1)).toEqual([]);
    });

    it('keeps the ends and the current page, with gaps between', () => {
        expect(gaps(pageWindow(20, 0, 1, 1))).toBe('1 2 3 4 5 … 20');
        expect(gaps(pageWindow(20, 9, 1, 1))).toBe('1 … 9 10 11 … 20');
        expect(gaps(pageWindow(20, 19, 1, 1))).toBe('1 … 16 17 18 19 20');
        expect(gaps(pageWindow(20, 9, 2, 2))).toBe('1 2 … 8 9 10 11 12 … 19 20');
        expect(gaps(pageWindow(20, 9, 1, 0))).toBe('… 9 10 11 …');
    });

    it('always draws as many slots, holding the current page, never a gap for one page', () => {
        for (const [siblings, boundaries] of [
            [1, 1],
            [0, 1],
            [2, 1],
            [1, 0],
            [2, 2]
        ] as const) {
            for (let count = 1; count <= 30; count++) {
                const slots = Math.min(count, 2 * siblings + 2 * boundaries + 3);
                for (let index = 0; index < count; index++) {
                    const items = pageWindow(count, index, siblings, boundaries);
                    const pages = items.filter((item): item is number => typeof item === 'number');
                    expect(items, `${count}/${index}`).toHaveLength(slots);
                    expect(pages).toContain(index);
                    expect([...pages].sort((first, second) => first - second)).toEqual(pages);
                    expect(new Set(pages).size).toBe(pages.length);
                    // A gap hides at least two pages.
                    items.forEach((item, slot) => {
                        if (typeof item === 'number') return;
                        const before = (items[slot - 1] as number | undefined) ?? -1;
                        const after = (items[slot + 1] as number | undefined) ?? count;
                        expect(after - before - 1, `${count}/${index} gap`).toBeGreaterThanOrEqual(
                            2
                        );
                    });
                }
            }
        }
    });
});

@Component({
    imports: [Paginator],
    template: `
        <durusu-paginator
            #paginator="durusuPaginator"
            [length]="length()"
            [(pageIndex)]="index"
            [(pageSize)]="size"
            [pageSizeOptions]="options()"
            [showPages]="pages()"
            [showFirstLast]="firstLast()"
            [showGoTo]="goTo()"
            [showRange]="range()"
            [disabled]="disabled()"
            (page)="events.push($event)"
        />
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Host {
    readonly length = signal(240);
    readonly index = signal(0);
    readonly size = signal(10);
    readonly options = signal<number[] | undefined>(undefined);
    readonly pages = signal<boolean | undefined>(undefined);
    readonly firstLast = signal<boolean | undefined>(undefined);
    readonly goTo = signal<boolean | undefined>(undefined);
    readonly range = signal<boolean | undefined>(true);
    readonly disabled = signal(false);
    readonly events: PageEvent[] = [];
}

let fixture: ComponentFixture<unknown> | undefined;

afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    vi.restoreAllMocks();
    for (const element of Array.from(document.body.children)) element.remove();
});

function render<T>(type: Type<T>, providers: (Provider | EnvironmentProviders)[] = []) {
    TestBed.configureTestingModule({ providers: [ANIMATIONS_OFF, ANNOUNCER, ...providers] });
    const componentFixture: ComponentFixture<T> = TestBed.createComponent(type);
    fixture = componentFixture;
    document.body.appendChild(componentFixture.nativeElement as HTMLElement);
    const update = () => {
        componentFixture.detectChanges();
        TestBed.tick();
    };
    update();
    const query = <E extends Element = HTMLElement>(selector: string) =>
        document.querySelector<E>(selector);
    const all = <E extends Element = HTMLElement>(selector: string) =>
        Array.from(document.querySelectorAll<E>(selector));
    const button = (label: string) => {
        const found = query<HTMLButtonElement>(`button[aria-label="${label}"]`);
        if (!found) throw new Error(`No button "${label}".`);
        return found;
    };
    const click = (target: string | Element) => {
        (typeof target === 'string' ? button(target) : (target as HTMLElement)).click();
        update();
    };
    const select = () => {
        const found = query('durusu-select');
        if (!found) throw new Error('No select.');
        return found;
    };
    return {
        componentFixture,
        host: componentFixture.componentInstance,
        query,
        all,
        button,
        click,
        select,
        update,
        /** The sizes the select's panel offers, opening it and closing it again. */
        sizes: () => {
            click(select());
            const sizes = all('[role="option"]').map(option => option.textContent?.trim());
            click(select());
            return sizes;
        },
        /** Opens the select and chooses a size. */
        choose: (size: string) => {
            click(select());
            const option = all('[role="option"]').find(
                option => option.textContent?.trim() === `${size} per page`
            );
            if (!option) throw new Error(`No size ${size}.`);
            click(option);
        },
        range: () => query('.duc-paginator__range')?.textContent?.trim() ?? null,
        set: (change: (host: T) => void) => {
            change(componentFixture.componentInstance);
            update();
        }
    };
}

describe('the paginator', () => {
    it('is a named navigation landmark: the range, one group of steps and pages, the size select', () => {
        const { query, all, range, select } = render(Host);
        const nav = query('durusu-paginator');
        expect(nav?.getAttribute('role')).toBe('navigation');
        expect(nav?.getAttribute('aria-label')).toBe('Pagination');
        expect(nav?.classList).toContain('duc-paginator');
        expect(range()).toBe('1–10 of 240');
        expect(query('.duc-paginator__range')?.getAttribute('role')).toBe('status');
        // The select is the field's, after the group, named by the labels.
        expect(select().getAttribute('aria-label')).toBe('Items per page');
        expect(select().closest('durusu-field')?.classList).toContain('duc-paginator__page-size');
        expect(query('.duc-select__value')?.textContent?.trim()).toBe('10 per page');
        expect(query('.duc-paginator__group + durusu-field')).not.toBeNull();
        // The steps are chevrons, named, with the name as a tooltip, each a segment.
        const steps = all('.duc-paginator__group > .duc-paginator__step > button');
        expect(steps.map(element => element.getAttribute('aria-label'))).toEqual([
            'Previous page',
            'Next page'
        ]);
        expect(steps.map(element => element.title)).toEqual(['Previous page', 'Next page']);
        expect(steps.every(element => element.classList.contains('duc-button--icon'))).toBe(true);
        expect(all('.duc-paginator__pages > li.duc-paginator__segment')).toHaveLength(7);
        // Numbered pages by default: first, last, the current page and one neighbour each side.
        expect(all('.duc-paginator__pages > li').map(item => item.textContent?.trim())).toEqual([
            '1',
            '2',
            '3',
            '4',
            '5',
            '…',
            '24'
        ]);
        expect(query('.duc-paginator__status')).toBeNull();
        expect(query('input')).toBeNull();
    });

    it('moves a page, two-way, and says so', () => {
        const { host, click, range } = render(Host);
        click('Next page');
        expect(host.index()).toBe(1);
        expect(range()).toBe('11–20 of 240');
        expect(host.events).toEqual([
            { pageIndex: 1, previousPageIndex: 0, pageSize: 10, length: 240 }
        ]);
        click('Previous page');
        expect(host.index()).toBe(0);
    });

    it('keeps an arrow focusable at the end, marked aria-disabled, and does nothing', () => {
        const { host, button, click, set } = render(Host);
        const previous = button('Previous page');
        expect(previous.disabled).toBe(false);
        expect(previous.getAttribute('aria-disabled')).toBe('true');
        click('Previous page');
        set(component => component.index.set(23));
        expect(button('Next page').getAttribute('aria-disabled')).toBe('true');
        click('Next page');
        expect(host.index()).toBe(23);
        expect(host.events).toEqual([]);
    });

    it('changes the page size from the select, keeping the first item shown in view', () => {
        const { host, range, set, choose } = render(Host);
        set(component => component.index.set(2));
        expect(range()).toBe('21–30 of 240');
        choose('25');
        expect(host.size()).toBe(25);
        expect(host.index()).toBe(0);
        expect(range()).toBe('1–25 of 240');
        expect(host.events).toEqual([
            { pageIndex: 0, previousPageIndex: 2, pageSize: 25, length: 240 }
        ]);
    });

    it('offers the current size among the options, in order, and no select for one size', () => {
        const { query, set, sizes } = render(Host);
        set(component => {
            component.options.set([50, 5]);
            component.size.set(20);
        });
        expect(sizes()).toEqual(['5 per page', '20 per page', '50 per page']);
        set(component => component.options.set([]));
        expect(query('durusu-select')).toBeNull();
        expect(query('.duc-paginator__page-size')).toBeNull();
    });

    it('marks the current page, a tonal button, and moves to a page pressed', () => {
        const { query, all, host, click, set } = render(Host);
        set(component => component.index.set(9));
        const items = all('.duc-paginator__pages > li');
        expect(items.map(item => item.textContent?.trim())).toEqual([
            '1',
            '…',
            '9',
            '10',
            '11',
            '…',
            '24'
        ]);
        // A gap is hidden as an item, so that the list counts only pages.
        const gaps = all('.duc-paginator__pages > li.duc-paginator__gap');
        expect(gaps).toHaveLength(2);
        expect(gaps.every(gap => gap.getAttribute('aria-hidden') === 'true')).toBe(true);
        const current = query('[aria-current="page"]');
        expect(current?.textContent?.trim()).toBe('10');
        expect(current?.getAttribute('aria-label')).toBe('Page 10');
        expect(current?.classList).toContain('duc-button--filled');
        expect(current?.classList).toContain('duc-paginator__page');
        expect(query('[aria-label="Page 9"]')?.classList).toContain('duc-button--outlined');
        expect(query('[aria-label="Page 9"]')?.hasAttribute('aria-current')).toBe(false);
        click('Page 24');
        expect(host.index()).toBe(23);
        expect(host.events.slice(-1)[0]).toEqual({
            pageIndex: 23,
            previousPageIndex: 9,
            pageSize: 10,
            length: 240
        });
    });

    it('hides the numbered pages', () => {
        const { query, set } = render(Host);
        set(component => component.pages.set(false));
        expect(query('.duc-paginator__pages')).toBeNull();
    });

    it('does nothing, and says nothing, for the page already shown', () => {
        const { host, query, click, update, set } = render(Host);
        set(component => {
            component.goTo.set(true);
            component.index.set(23);
        });
        click('Page 24');
        const field = query<HTMLInputElement>('input');
        if (!field) throw new Error('No field.');
        field.value = '999';
        field.dispatchEvent(new Event('change'));
        update();
        expect(field.value).toBe('24');
        expect(host.events).toEqual([]);
    });

    it('goes to the first and last pages', () => {
        const { host, click, set, button } = render(Host);
        set(component => component.firstLast.set(true));
        expect(button('First page').getAttribute('aria-disabled')).toBe('true');
        click('Last page');
        expect(host.index()).toBe(23);
        click('First page');
        expect(host.index()).toBe(0);
    });

    it('goes to a typed page, kept in range, and shows where it went', () => {
        const { host, query, update, set } = render(Host);
        set(component => component.goTo.set(true));
        const field = query<HTMLInputElement>('input');
        if (!field) throw new Error('No field.');
        expect(field.value).toBe('1');
        expect(field.closest('durusu-field')).not.toBeNull();
        // "Go to [ 1 ] page": the words either side name the field.
        const name = (field.getAttribute('aria-labelledby') ?? '')
            .split(' ')
            .map(id => document.getElementById(id)?.textContent?.trim())
            .join(' ');
        expect(name).toBe('Go to page');
        const type = (value: string, event = 'change') => {
            field.value = value;
            field.dispatchEvent(
                event === 'change'
                    ? new Event('change')
                    : new KeyboardEvent('keydown', { key: 'Enter' })
            );
            update();
        };
        type('7');
        expect(host.index()).toBe(6);
        type('999', 'enter');
        expect(host.index()).toBe(23);
        expect(field.value).toBe('24');
        type('abc');
        expect(host.index()).toBe(23);
        type('');
        expect(field.value).toBe('24');
        type('2.5', 'enter');
        expect(field.value).toBe('24');
        expect(host.events).toHaveLength(2);
    });

    it('moves to the last page when the collection shrinks, two-way and with a page event', () => {
        const { host, range, set, button } = render(Host);
        set(component => component.index.set(20));
        set(component => component.length.set(45));
        expect(range()).toBe('41–45 of 45');
        expect(button('Next page').getAttribute('aria-disabled')).toBe('true');
        expect(host.index()).toBe(4);
        expect(host.events).toEqual([
            { pageIndex: 4, previousPageIndex: 20, pageSize: 10, length: 45 }
        ]);
    });

    it('keeps its page while there are no items, as while the first page loads', () => {
        const { host, range, set } = render(Host);
        set(component => {
            component.length.set(0);
            component.index.set(3);
        });
        expect(range()).toBe('0 of 0');
        expect(host.index()).toBe(3);
        expect(host.events).toEqual([]);
        set(component => component.length.set(240));
        expect(range()).toBe('31–40 of 240');
    });

    it('reads 0 of 0 with nothing to page', () => {
        const { range, set, button, all } = render(Host);
        set(component => component.length.set(0));
        expect(range()).toBe('0 of 0');
        expect(button('Previous page').getAttribute('aria-disabled')).toBe('true');
        expect(button('Next page').getAttribute('aria-disabled')).toBe('true');
        expect(all('.duc-paginator__pages > li')).toHaveLength(0);
    });

    it('disables every control', () => {
        const { host, all, set, click, select } = render(Host);
        set(component => {
            component.disabled.set(true);
            component.goTo.set(true);
        });
        expect(all<HTMLButtonElement>('button').every(element => element.disabled)).toBe(true);
        expect(all<HTMLInputElement>('input').every(input => input.disabled)).toBe(true);
        expect(select().getAttribute('aria-disabled')).toBe('true');
        click('Next page');
        expect(host.index()).toBe(0);
    });

    it('hides the range, still announcing the page; its buttons medium', () => {
        const { query, all, set } = render(Host);
        set(component => {
            component.range.set(false);
            component.firstLast.set(true);
        });
        expect(query('.duc-paginator__range')).toBeNull();
        const status = query('.duc-paginator__status');
        expect(status?.getAttribute('role')).toBe('status');
        expect(status?.textContent?.trim()).toBe('Page 1 of 24');
        expect([...(query('durusu-paginator')?.classList ?? [])]).toEqual(['duc-paginator']);
        const buttons = all('.duc-paginator__group button');
        expect(buttons.length).toBeGreaterThan(4);
        expect(buttons.every(element => element.classList.contains('duc-button--medium'))).toBe(
            true
        );
    });

    it("moves by its methods, disabled or not: they are the program's", () => {
        const { host, componentFixture, update } = render(Host);
        const paginator = componentFixture.debugElement.children[0]?.componentInstance as Paginator;
        host.disabled.set(true);
        update();
        paginator.lastPage();
        expect(host.index()).toBe(23);
        paginator.goToPage(-5);
        expect(host.index()).toBe(0);
        paginator.changePageSize(240);
        expect(host.size()).toBe(240);
        expect(paginator.pageCount()).toBe(1);
        expect(paginator.hasNextPage()).toBe(false);
        paginator.changePageSize(Number.NaN);
        expect(host.size()).toBe(240);
    });

    it('shows words for the steps, first and last too, with no tooltip', () => {
        @Component({
            imports: [Paginator],
            template: `<durusu-paginator [length]="50" stepLabels showFirstLast />`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Words {}
        const { all, click, button } = render(Words);
        const steps = all('.duc-paginator__step > button');
        expect(steps.map(element => element.textContent?.trim())).toEqual([
            'First',
            'Previous',
            'Next',
            'Last'
        ]);
        expect(steps.map(element => element.getAttribute('aria-label'))).toEqual([
            'First page',
            'Previous page',
            'Next page',
            'Last page'
        ]);
        expect(steps.every(element => element.classList.contains('duc-button--outlined'))).toBe(
            true
        );
        expect(steps.every(element => !element.title)).toBe(true);
        click('Last page');
        expect(button('Page 5').getAttribute('aria-current')).toBe('page');
    });

    it('hides the range by default, reading the page out instead', () => {
        @Component({
            imports: [Paginator],
            template: `<durusu-paginator [length]="50" />`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Plain {}
        const { query } = render(Plain);
        expect(query('.duc-paginator__range')).toBeNull();
        expect(query('.duc-paginator__status')?.textContent?.trim()).toBe('Page 1 of 5');
    });

    it('takes whole counts of 0 or more for its counts', () => {
        @Component({
            imports: [Paginator],
            template: `<durusu-paginator
                length="95.7"
                siblingCount="0"
                boundaryCount="0"
                showRange
            />`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Counts {}
        const { all, range } = render(Counts);
        expect(range()).toBe('1–10 of 95');
        expect(all('.duc-paginator__pages > li').map(item => item.textContent?.trim())).toEqual([
            '1',
            '2',
            '…'
        ]);
    });
});

@Component({
    selector: 'durusu-nested',
    imports: [Paginator],
    template: '<durusu-paginator [length]="30" />',
    providers: [providePaginatorLabels({ nextPage: 'Page suivante' })],
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Nested {}

@Component({
    imports: [Nested],
    template: '<durusu-nested />',
    providers: [
        providePaginatorLabels({
            paginator: 'Pages',
            previousPage: 'Page précédente',
            range: ({ first, last, length, page, pageCount }) =>
                `${String(first)}–${String(last)} sur ${String(length)}, ${String(page)}/${String(pageCount)}`
        }),
        providePaginatorConfig({
            showGoTo: true,
            showPages: false,
            showRange: true,
            pageSizeOptions: []
        })
    ],
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Configured {}

describe('paginator config and labels', () => {
    it('takes its words and settings from the providers, a nearer one over a farther', () => {
        const { query, range, button } = render(Configured);
        expect(query('durusu-paginator')?.getAttribute('aria-label')).toBe('Pages');
        expect(button('Page précédente')).toBeTruthy();
        expect(button('Page suivante')).toBeTruthy();
        expect(range()).toBe('1–10 sur 30, 1/3');
        expect(query('.duc-paginator__go-to')).not.toBeNull();
        expect(query('.duc-paginator__pages')).toBeNull();
        expect(query('durusu-select')).toBeNull();
    });
});

describe('PaginatorModule', () => {
    it('brings the paginator', () => {
        @Component({
            imports: [PaginatorModule],
            template: '<durusu-paginator [length]="30" />',
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class ModuleHost {}
        const { query } = render(ModuleHost);
        expect(query('.duc-paginator__status')?.textContent?.trim()).toBe('Page 1 of 3');
    });
});

const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the paginator stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./paginator.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('styles every class the template writes', () => {
        const hooks = [
            'duc-paginator',
            ...[
                'page-size',
                'label',
                'field',
                'range',
                'status',
                'group',
                'segment',
                'step',
                'pages',
                'page',
                'gap',
                'go-to'
            ].map(part => `duc-paginator__${part}`)
        ];
        for (const hook of hooks) expect(css, hook).toContain(`.${hook}`);
    });

    // A slot whose name is no token has no fallback: the property silently drops.
    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-paginator-[a-z0-9-]+\)/);
    });

    it('takes the design system values, under the engine names', () => {
        for (const reference of [
            'var(--duc-paginator-border-radius, var(--durusu-sys-radius-lg))',
            'var(--duc-paginator-border-color, var(--durusu-sys-outline))',
            'var(--duc-paginator-border-width, 1px)',
            'var(--duc-paginator-current-page-background-color, var(--durusu-sys-primary))',
            'var(--duc-paginator-current-page-text-color, var(--durusu-sys-on-primary))',
            'var(--duc-paginator-current-page-font-weight, var(--durusu-sys-font-weight-semibold))',
            'var(--duc-paginator-page-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-paginator-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-paginator-range-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-paginator-gap-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-paginator-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-paginator-range-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-paginator-page-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-label-medium-font-size)/var(--durusu-sys-label-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-paginator-move-duration, var(--durusu-sys-duration-200))',
            'var(--duc-paginator-move-easing, var(--durusu-sys-easing-move))'
        ]) {
            expect(css, reference).toContain(reference);
        }
        expect(css).toMatch(
            /--duc-paginator-disabled-text-color, [^;]*--durusu-sys-on-surface[^;]*--durusu-sys-opacity-disabled-content/
        );
        // The fields keep the field's own colours and shape.
        expect(css).not.toMatch(/--duc-field-(outlined|border-radius)/);
        // No draft names that the engine does not have.
        expect(css).not.toMatch(
            /--durusu-sys-(text|text-muted|text-primary|fill-primary|border)\b/
        );
    });

    it('points its buttons and fields at its tokens through their own', () => {
        for (const hook of [
            '--duc-button-outlined-text-color',
            '--duc-button-disabled-text-color',
            '--duc-button-filled-background-color',
            '--duc-button-filled-text-color',
            '--duc-button-font',
            '--duc-button-medium-padding-inline',
            '--duc-field-width',
            '--duc-field-width'
        ]) {
            expect(css, hook).toContain(`${hook}:`);
        }
    });

    it('groups its buttons, each drawing one divider, the last the outer end', () => {
        // By the writing direction, so that the far edge is drawn in a right-to-left page too.
        expect(css).toMatch(
            /border-width: var\(--duc-paginator-border-width, 1px\);\s*border-inline-end-width: 0;/
        );
        expect(css).not.toMatch(/margin-inline-start: calc\(-1/);
        expect(css).toMatch(
            /li:has\(> \[aria-current=page\]\) \+ li > \.duc-button[^{]*\{\s*border-inline-start-color: var\(--duc-paginator-current-page-background-color/
        );
    });

    it('styles no button or field of its own', () => {
        expect(css).not.toMatch(/__number|__button|select\.duc|input\.duc|!important/);
    });

    // In a flex row it would shrink to its buttons, and never grow back.
    it('fills its place, so that the page buttons fit to it', () => {
        expect(css).toMatch(/\.duc-paginator \{[^}]*inline-size: 100%[^}]*min-inline-size: 0/);
    });

    it('shows the current page in forced colours', () => {
        expect(css).toMatch(/forced-colors: active[\s\S]*aria-current=page[\s\S]*SelectedItem/);
    });
});

describe('paginator overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;

    it('writes a known token as its hook', () => {
        const css = themed(
            `.t { @include durusu.paginator-overrides((section-gap: 8px, border-radius: 0)); }`
        );
        expect(css).toContain('--duc-paginator-section-gap: 8px');
        expect(css).toContain('--duc-paginator-border-radius: 0');
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of [
            'field-height',
            'background-color',
            'page-border-radius',
            'field-border-color',
            'label-text-color',
            'focus-ring-color',
            'range-color',
            'content-color'
        ]) {
            expect(
                () => themed(`@include durusu.paginator-overrides((${unknown}: 0));`),
                unknown
            ).toThrow(/is not one of the component's tokens/);
        }
    }, 30_000);
});

describe('the pages that fit', () => {
    afterEach(() => {
        uninstallResizeObserverMock();
        vi.restoreAllMocks();
    });

    /** Lays the row out as a browser: 40px a button, squeezed where the place is narrower. */
    async function render(...widths: number[]): Promise<string[]> {
        installResizeObserverMock();
        let width = widths[0] ?? 0;
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
        vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
            this: HTMLElement
        ) {
            const group = this.closest<HTMLElement>('.duc-paginator__group');
            if (!group || group === this) return width;
            const buttons = group.querySelectorAll('.duc-paginator__segment').length;
            return group.style.minInlineSize ? 40 : Math.min(40, width / buttons);
        });
        TestBed.configureTestingModule({ providers: [ANIMATIONS_OFF, ANNOUNCER] });
        const fixture = TestBed.createComponent(Paginator);
        fixture.componentRef.setInput('length', 500);
        fixture.componentRef.setInput('pageIndex', 20);
        fixture.autoDetectChanges();
        await fixture.whenStable();
        const host = fixture.nativeElement as HTMLElement;
        for (width of widths) {
            resize(host);
            await fixture.whenStable();
        }
        expect(
            required(host.querySelector<HTMLElement>('.duc-paginator__group')).style.cssText
        ).toBe('');
        return Array.from(host.querySelectorAll('.duc-paginator__pages > li'), each =>
            (each.textContent ?? '').trim()
        );
    }

    it('draws the steps as chevrons where the words do not fit, and as words again', async () => {
        installResizeObserverMock();
        let width = 1000;
        let scale = 1;
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
        vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
            this: HTMLElement
        ) {
            if (this.classList.contains('duc-paginator__group')) return width;
            const chevron =
                !this.classList.contains('duc-paginator__step') || this.querySelector('svg');
            return (chevron ? 40 : 100) * scale;
        });
        TestBed.configureTestingModule({ providers: [ANIMATIONS_OFF, ANNOUNCER] });
        const fixture = TestBed.createComponent(Paginator);
        fixture.componentRef.setInput('length', 500);
        fixture.componentRef.setInput('stepLabels', true);
        fixture.autoDetectChanges();
        await fixture.whenStable();
        const host = fixture.nativeElement as HTMLElement;
        const group = required(host.querySelector<HTMLElement>('.duc-paginator__group'));
        const chevrons = () => host.querySelectorAll('.duc-paginator__step svg').length;
        const at = async (next: number, watched = host) => {
            width = next;
            resize(watched);
            await fixture.whenStable();
            return chevrons();
        };
        expect(chevrons()).toBe(0);
        expect(await at(200)).toBe(2);
        expect(await at(1000)).toBe(0);
        // Its font loads: the row is as wide, and its buttons twice as wide.
        expect(await at(300)).toBe(0);
        scale = 2;
        expect(await at(300, group)).toBe(2);
    });

    it('are the same in a row that got narrow as in one that was', async () => {
        const opened = await render(280);
        // 200px beside the two arrows.
        expect(opened).toHaveLength(5);
        TestBed.resetTestingModule();
        expect(await render(1000, 280)).toEqual(opened);
    });
});
