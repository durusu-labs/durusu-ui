import { ChangeDetectionStrategy, Component, Provider, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { MotionService } from '@durusu/base/motion';
import { Breadcrumb } from './breadcrumb';
import { provideBreadcrumbConfig, provideBreadcrumbLabels } from './breadcrumb-config';
import { BreadcrumbModule } from './breadcrumb-module';

/** Animations off, so the overflow menu opens and closes immediately. */
const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { animate: () => false, state: () => 'disabled', disabled: () => true }
};

const TRAIL = ['Home', 'Projects', 'Durusu', 'Components', 'Breadcrumb'];

@Component({
    imports: [BreadcrumbModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-breadcrumb
            [maxVisible]="maxVisible()"
            [itemsBeforeCollapse]="before()"
            [itemsAfterCollapse]="after()"
            [separator]="separator()"
        >
            @for (crumb of crumbs(); track crumb; let last = $last) {
                <durusu-breadcrumb-item>
                    @if (last) {
                        <span>{{ crumb }}</span>
                    } @else {
                        <a [href]="'/' + crumb.toLowerCase()" (click)="followed.push(crumb)">{{
                            crumb
                        }}</a>
                    }
                </durusu-breadcrumb-item>
            }
        </durusu-breadcrumb>
    `
})
class Trail {
    readonly crumbs = signal<readonly string[]>(TRAIL);
    readonly maxVisible = signal<number | null | undefined>(null);
    readonly before = signal<number | undefined>(undefined);
    readonly after = signal<number | undefined>(undefined);
    readonly separator = signal<string | undefined>(undefined);
    readonly followed: string[] = [];
}

@Component({
    imports: [BreadcrumbModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-breadcrumb aria-label="Setup steps">
            <ng-template breadcrumbSeparator><svg class="arrow" viewBox="0 0 24 24" /></ng-template>
            <durusu-breadcrumb-item><a href="/account">Account</a></durusu-breadcrumb-item>
            <durusu-breadcrumb-item [current]="true"><span>Billing</span></durusu-breadcrumb-item>
            <durusu-breadcrumb-item><span>Review</span></durusu-breadcrumb-item>
        </durusu-breadcrumb>
    `
})
class Wizard {}

@Component({
    imports: [BreadcrumbModule],
    template: `
        <durusu-breadcrumb [maxVisible]="3">
            <durusu-breadcrumb-item><a href="/">Home</a></durusu-breadcrumb-item>
            <durusu-breadcrumb-item>
                <a href="/files" aria-label="Files"><svg aria-hidden="true" /></a>
            </durusu-breadcrumb-item>
            <durusu-breadcrumb-item><span>Archived</span></durusu-breadcrumb-item>
            <durusu-breadcrumb-item><a href="/files/2024">2024</a></durusu-breadcrumb-item>
            <durusu-breadcrumb-item><span>Report</span></durusu-breadcrumb-item>
        </durusu-breadcrumb>
    `
})
class Mixed {}

@Component({
    imports: [BreadcrumbModule],
    template: `<durusu-breadcrumb-item>Lost</durusu-breadcrumb-item>`
})
class Orphan {}

/** Invalid counts fall back to the config's value. */
@Component({
    imports: [BreadcrumbModule],
    template: `
        <durusu-breadcrumb maxVisible="many" itemsBeforeCollapse="-1" itemsAfterCollapse="0">
            @for (crumb of crumbs; track crumb) {
                <durusu-breadcrumb-item
                    ><span>{{ crumb }}</span></durusu-breadcrumb-item
                >
            }
        </durusu-breadcrumb>
    `
})
class Garbled {
    readonly crumbs = TRAIL;
}

afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

function render<T>(component: Type<T>, providers: Provider[] = []) {
    TestBed.configureTestingModule({ providers: [ANIMATIONS_OFF, ...providers] });
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    const update = () => {
        fixture.detectChanges();
        TestBed.tick();
    };
    update();
    const root = fixture.nativeElement as HTMLElement;
    const nav = () => {
        const found = root.querySelector<HTMLElement>('durusu-breadcrumb');
        if (!found) throw new Error('No breadcrumb.');
        return found;
    };
    const items = () => [...root.querySelectorAll<HTMLElement>('durusu-breadcrumb-item')];
    const text = (item: HTMLElement) =>
        item.querySelector('.duc-breadcrumb-item__content')?.textContent?.trim() ?? '';
    /** Visible crumbs, with "…" for the overflow button. */
    const shown = () =>
        items()
            .filter(item => !item.classList.contains('duc-breadcrumb-item--folded'))
            .map(item =>
                item.classList.contains('duc-breadcrumb-item--overflow') ? '…' : text(item)
            );
    const overflowButton = () =>
        root.querySelector<HTMLButtonElement>('button.duc-breadcrumb__overflow');
    const separators = (): (string | null)[] =>
        items().map(item => {
            const separator = item.querySelector(':scope > .duc-breadcrumb__separator');
            if (!separator) return null;
            return separator.querySelector('svg')
                ? 'chevron'
                : (separator.textContent?.trim() ?? '');
        });
    const menu = () => document.querySelector<HTMLElement>('.duc-menu__surface');
    const menuRows = () => [
        ...document.querySelectorAll<HTMLElement>('.duc-menu__surface .duc-menu__item')
    ];
    const openMenu = () => {
        overflowButton()?.click();
        update();
    };
    const breadcrumb = () =>
        fixture.debugElement.query(node => node.name === 'durusu-breadcrumb')
            .componentInstance as Breadcrumb;
    return {
        fixture,
        host: fixture.componentInstance,
        root,
        update,
        nav,
        items,
        shown,
        overflowButton,
        separators,
        menu,
        menuRows,
        openMenu,
        breadcrumb
    };
}

describe('the trail', () => {
    it('is a named navigation landmark holding a list of crumbs', () => {
        const { nav, items } = render(Trail);
        expect(nav().getAttribute('role')).toBe('navigation');
        expect(nav().getAttribute('aria-label')).toBe('Breadcrumb');
        expect(nav().querySelector(':scope > [role="list"]')).not.toBe(null);
        expect(items().every(item => item.getAttribute('role') === 'listitem')).toBe(true);
    });

    it('takes its own name', () => {
        const { nav } = render(Wizard);
        expect(nav().getAttribute('aria-label')).toBe('Setup steps');
    });

    it('marks the last crumb as the current page, and only it', () => {
        const { items } = render(Trail);
        const current = items().map(item => item.getAttribute('aria-current'));
        expect(current).toEqual([null, null, null, null, 'page']);
        expect(items().slice(-1)[0]?.classList).toContain('duc-breadcrumb-item--current');
    });

    it('marks the crumb given current, not the last, when the trail goes on past it', () => {
        const { items } = render(Wizard);
        expect(items().map(item => item.getAttribute('aria-current'))).toEqual([
            null,
            'page',
            null
        ]);
    });

    it('draws a chevron before every crumb but the first, hidden from a reader', () => {
        const { separators, items } = render(Trail);
        expect(separators()).toEqual([null, 'chevron', 'chevron', 'chevron', 'chevron']);
        const separator = items()[1]?.querySelector('.duc-breadcrumb__separator');
        expect(separator?.getAttribute('aria-hidden')).toBe('true');
    });

    it('draws text in place of the chevron from the input, then the config', () => {
        const { separators, host, update } = render(Trail, [
            provideBreadcrumbConfig({ separator: '/' })
        ]);
        expect(separators()[1]).toBe('/');
        host.separator.set('·');
        update();
        expect(separators()[1]).toBe('·');
    });

    it('draws a separator template in place of the chevron', () => {
        const { items } = render(Wizard);
        const separator = items()[1]?.querySelector('.duc-breadcrumb__separator');
        expect(separator?.querySelector('svg.arrow')).not.toBe(null);
        expect(separator?.querySelectorAll('svg').length).toBe(1);
    });

    it('keeps the projected links: the crumb owns no link of its own', () => {
        const { items } = render(Trail);
        const link = items()[0]?.querySelector('a');
        expect(link?.getAttribute('href')).toBe('/home');
        expect(items()[0]?.querySelectorAll('a').length).toBe(1);
    });

    it('focuses a crumb’s link', () => {
        const { fixture, items } = render(Trail);
        const crumb = fixture.debugElement.queryAll(
            node => node.name === 'durusu-breadcrumb-item'
        )[1]?.componentInstance as { focus(): void };
        crumb.focus();
        expect(document.activeElement).toBe(items()[1]?.querySelector('a'));
    });

    it('warns of a crumb outside a breadcrumb, and draws it alone', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { root } = render(Orphan);
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('not inside a <durusu-breadcrumb>')
        );
        expect(root.querySelector('.duc-breadcrumb__separator')).toBe(null);
        expect(root.textContent?.trim()).toBe('Lost');
    });
});

describe('folding', () => {
    it('folds past four crumbs by default: one before the button, two after', () => {
        const { shown, host, update, breadcrumb } = render(Trail);
        host.maxVisible.set(undefined);
        update();
        expect(shown()).toEqual(['Home', '…', 'Components', 'Breadcrumb']);
        expect(breadcrumb().folded()).toBe(true);
    });

    it('shows every crumb when maxVisible is null, whatever the config says', () => {
        const { shown, overflowButton } = render(Trail, [
            provideBreadcrumbConfig({ maxVisible: 2 })
        ]);
        expect(shown()).toEqual(TRAIL);
        expect(overflowButton()).toBe(null);
    });

    it('shows four crumbs whole', () => {
        const { shown, host, update } = render(Trail);
        host.crumbs.set(TRAIL.slice(0, 4));
        host.maxVisible.set(undefined);
        update();
        expect(shown()).toEqual(TRAIL.slice(0, 4));
    });

    it('puts the button in the first folded crumb’s place, with the separator before it', () => {
        const { items, host, update } = render(Trail);
        host.maxVisible.set(3);
        update();
        const holder = items()[1];
        expect(holder?.classList).toContain('duc-breadcrumb-item--overflow');
        expect(holder?.querySelector('.duc-breadcrumb__separator')).not.toBe(null);
        expect(holder?.querySelector('button.duc-breadcrumb__overflow')).not.toBe(null);
        expect(items()[2]?.classList).toContain('duc-breadcrumb-item--folded');
    });

    it('names the button by how many crumbs it holds, as a menu button', () => {
        const { overflowButton, host, update } = render(Trail);
        host.maxVisible.set(3);
        update();
        expect(overflowButton()?.getAttribute('aria-label')).toBe('Show 2 more pages');
        expect(overflowButton()?.getAttribute('type')).toBe('button');
        expect(overflowButton()?.getAttribute('aria-haspopup')).toBe('menu');
        expect(overflowButton()?.getAttribute('aria-expanded')).toBe('false');
    });

    it('keeps as many crumbs either side as it is told', () => {
        const { shown, host, update } = render(Trail);
        host.maxVisible.set(2);
        host.before.set(0);
        host.after.set(1);
        update();
        expect(shown()).toEqual(['…', 'Breadcrumb']);
        host.before.set(2);
        update();
        expect(shown()).toEqual(['Home', 'Projects', '…', 'Breadcrumb']);
    });

    it('folds only when the fold hides a crumb', () => {
        const { shown, host, update } = render(Trail);
        host.crumbs.set(['Home', 'Projects', 'Durusu']);
        host.maxVisible.set(2);
        update();
        expect(shown()).toEqual(['Home', 'Projects', 'Durusu']);
    });

    it('takes maxVisible from the config', () => {
        const { shown, host, update } = render(Trail, [provideBreadcrumbConfig({ maxVisible: 3 })]);
        host.maxVisible.set(undefined);
        update();
        expect(shown()).toEqual(['Home', '…', 'Components', 'Breadcrumb']);
    });

    it('treats a count it cannot read as unset, with a warning', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { shown } = render(Garbled, [provideBreadcrumbConfig({ maxVisible: 3 })]);
        expect(shown()).toEqual(['Home', '…', 'Components', 'Breadcrumb']);
        expect(warn).toHaveBeenCalledTimes(3);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('maxVisible ignored "many"'));
    });

    it('folds a new, longer trail, as a navigation brings one', () => {
        const { shown, host, update } = render(Trail);
        host.maxVisible.set(undefined);
        host.crumbs.set(['Home', 'Settings', 'Team']);
        update();
        expect(shown()).toEqual(['Home', 'Settings', 'Team']);
        host.crumbs.set(['Home', 'Settings', 'Team', 'Members', 'Invite', 'Roles']);
        update();
        expect(shown()).toEqual(['Home', '…', 'Invite', 'Roles']);
    });
});

describe('the overflow menu', () => {
    it('renders nothing until the button opens it', () => {
        const { menu, host, update } = render(Trail);
        host.maxVisible.set(3);
        update();
        expect(menu()).toBe(null);
    });

    it('opens from the button, a row for each folded crumb, in trail order', () => {
        const { menu, menuRows, openMenu, overflowButton, host, update } = render(Trail);
        host.maxVisible.set(3);
        update();
        openMenu();
        expect(menu()?.getAttribute('role')).toBe('menu');
        expect(menu()?.getAttribute('aria-label')).toBe('More pages');
        expect(overflowButton()?.getAttribute('aria-expanded')).toBe('true');
        expect(menuRows().map(row => row.textContent?.trim())).toEqual(['Projects', 'Durusu']);
        expect(menuRows().map(row => row.getAttribute('href'))).toEqual(['/projects', '/durusu']);
        expect(document.activeElement).toBe(menuRows()[0]);
    });

    it('follows a row through the crumb’s own link, and closes', () => {
        const { menu, menuRows, openMenu, host, update, items } = render(Trail);
        host.maxVisible.set(3);
        update();
        openMenu();
        const row = menuRows()[1];
        const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
        // jsdom can't navigate, so the link's default is prevented after its listeners run.
        const link = items()[2]?.querySelector('a');
        const linkClicks: boolean[] = [];
        link?.addEventListener('click', click => {
            linkClicks.push(click.isTrusted);
            click.preventDefault();
        });
        row?.dispatchEvent(event);
        update();
        expect(event.defaultPrevented).toBe(true);
        expect(linkClicks.length).toBe(1);
        expect(host.followed).toEqual(['Durusu']);
        expect(menu()).toBe(null);
    });

    it('leaves a modifier click to the browser, which opens the row’s href', () => {
        const { menuRows, openMenu, host, update } = render(Trail);
        host.maxVisible.set(3);
        update();
        openMenu();
        const event = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
        const row = menuRows()[0];
        row?.addEventListener('click', click => {
            // The browser would handle this, but jsdom can't open a tab.
            expect(click.defaultPrevented).toBe(false);
            click.preventDefault();
        });
        row?.dispatchEvent(event);
        expect(host.followed).toEqual([]);
    });

    it('names an icon-only crumb by its link, and disables a crumb with no link', () => {
        const { menuRows, openMenu } = render(Mixed);
        openMenu();
        expect(menuRows().map(row => row.textContent?.trim())).toEqual(['Files', 'Archived']);
        expect(menuRows()[1]?.tagName).toBe('BUTTON');
        expect(menuRows()[1]?.getAttribute('aria-disabled')).toBe('true');
    });
});

describe('labels', () => {
    it('speaks another language', () => {
        const { nav, overflowButton, openMenu, menu, host, update } = render(Trail, [
            provideBreadcrumbLabels({
                navigation: 'Fil d’Ariane',
                overflow: count => `Afficher ${count} pages`,
                overflowMenu: 'Autres pages'
            })
        ]);
        host.maxVisible.set(3);
        update();
        expect(nav().getAttribute('aria-label')).toBe('Fil d’Ariane');
        expect(overflowButton()?.getAttribute('aria-label')).toBe('Afficher 2 pages');
        openMenu();
        expect(menu()?.getAttribute('aria-label')).toBe('Autres pages');
    });

    it('says page for one crumb folded', () => {
        const { overflowButton, host, update } = render(Trail);
        host.maxVisible.set(4);
        host.after.set(3);
        update();
        expect(overflowButton()?.getAttribute('aria-label')).toBe('Show 1 more page');
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the breadcrumb stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        const logger = { warn: (message: string) => warnings.push(message) };
        css = compile(here('./breadcrumb.scss'), { ...options, logger }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('reads every token through its hook', () => {
        for (const token of [
            'gap',
            'separator-size',
            'icon-size',
            'icon-gap',
            'item-max-width',
            'link-border-radius',
            'hover-text-decoration-line',
            'overflow-size',
            'overflow-icon-size',
            'overflow-border-radius',
            'press-overlay-opacity',
            'text-color',
            'hover-text-color',
            'current-text-color',
            'separator-color',
            'overflow-text-color',
            'overflow-hover-text-color',
            'transition-duration',
            'transition-easing',
            'font',
            'current-font'
        ]) {
            expect(css).toContain(`var(--duc-breadcrumb-${token},`);
        }
    });

    it('defaults to the design system’s values', () => {
        expect(css).toContain('var(--duc-breadcrumb-gap, 8px)');
        for (const [token, system] of [
            ['link-border-radius', 'radius-lg'],
            ['text-color', 'on-surface-muted'],
            ['hover-text-color', 'on-surface'],
            ['current-text-color', 'on-surface'],
            ['separator-color', 'on-surface-muted'],
            ['font', 'font-weight-medium) var(--durusu-sys-label-small-font-size'],
            ['current-font', 'font-weight-medium) var(--durusu-sys-label-small-font-size']
        ]) {
            expect(css).toContain(`var(--duc-breadcrumb-${token}, var(--durusu-sys-${system}`);
        }
        expect(css).toContain('var(--durusu-sys-opacity-hover)');
        expect(css).toContain('var(--duc-focus-ring-color, var(--durusu-sys-primary))');
        expect(css).toContain('var(--duc-breadcrumb-separator-size, 1em)');
        expect(css).toContain('var(--duc-breadcrumb-overflow-size, 1.5rem)');
    });

    it('mirrors an icon separator on a right-to-left page', () => {
        expect(css).toMatch(
            /:dir\(rtl\) \.duc-breadcrumb__separator svg \{\s*transform: scaleX\(-1\)/
        );
    });

    it('prints the whole trail, without the button', () => {
        expect(css).toMatch(/@media print[\s\S]*\.duc-breadcrumb__overflow \{\s*display: none/);
    });

    it('stills its fades where motion is reduced', () => {
        expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*transition: none/);
    });
});

describe('breadcrumb overrides', () => {
    const themeOnly = (body: string) =>
        compileString(`@use 'breadcrumb/breadcrumb-theme' as breadcrumb;\n${body}`, options).css;

    it('writes a known token as its hook', () => {
        expect(
            themeOnly(`.t { @include breadcrumb.overrides((separator-color: red)); }`)
        ).toContain('--duc-breadcrumb-separator-color: red');
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of ['medium-font-size', 'expand-text-color', 'overlay-color']) {
            expect(() =>
                themeOnly(`.t { @include breadcrumb.overrides((${unknown}: red)); }`)
            ).toThrow();
        }
    });

    it('is in the index, as breadcrumb-overrides', () => {
        const themed = compileString(
            `@use 'index' as durusu;\n.t { @include durusu.breadcrumb-overrides((gap: 4px)); }`,
            options
        ).css;
        expect(themed).toContain('--duc-breadcrumb-gap: 4px');
    });
});

@Component({
    imports: [BreadcrumbModule],
    template: `
        <durusu-breadcrumb>
            @for (name of names; track name) {
                <durusu-breadcrumb-item>
                    <button
                        type="button"
                        [disabled]="name === 'Locked'"
                        (click)="pressed.push(name)"
                    >
                        {{ name }}
                    </button>
                </durusu-breadcrumb-item>
            }
        </durusu-breadcrumb>
    `
})
class ButtonCrumbs {
    readonly names = ['Home', 'Files', 'Locked', 'Reports', 'Today'];
    readonly pressed: string[] = [];
}

describe('crumbs that are buttons', () => {
    it('stay reachable in the overflow menu, which presses the crumb’s own button', () => {
        const { menuRows, openMenu, host } = render(ButtonCrumbs);
        openMenu();
        expect(menuRows().map(row => row.getAttribute('aria-disabled'))).toEqual([null, 'true']);
        menuRows()[0]?.click();
        expect(host.pressed).toEqual(['Files']);
    });
});
