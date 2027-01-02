import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it, MockInstance, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { Orientation } from '@durusu/ui/common';
import { Tab } from './tab';
import { TabContent } from './tab-content';
import { TABS_PANEL_EASING, TabGroup } from './tab-group';
import { TabLabel } from './tab-label';
import { TabLink } from './tab-link';
import { TabNav } from './tab-nav';
import { provideTabsConfig, provideTabsLabels } from './tabs-config';
import { TabsModule } from './tabs-module';
import { TabChange, TabsActivation, TabsAlign, TabsRenderMode } from './tabs-types';

let warn: MockInstance<typeof console.warn>;

beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
    warn.mockRestore();
    for (const element of Array.from(document.body.children)) element.remove();
});

/** Counts its builds, to tell lazy panels from eager ones. */
@Component({
    selector: 'durusu-built',
    template: 'built',
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Built {
    static count = 0;
    constructor() {
        Built.count++;
    }
}

@Component({
    imports: [TabGroup, Tab, TabLabel, TabContent, Built],
    template: `
        <durusu-tab-group
            aria-label="Account"
            [(value)]="value"
            [(selectedIndex)]="index"
            [align]="align()"
            [orientation]="orientation()"
            [activation]="activation()"
            [renderMode]="renderMode()"
            (selectionChange)="changes.push($event)"
        >
            @if (admin()) {
                <durusu-tab label="Admin" value="admin">Admin panel</durusu-tab>
            }
            <durusu-tab label="Profile" value="profile">Profile panel</durusu-tab>
            <durusu-tab label="Billing" value="billing" [disabled]="billingDisabled()">
                Billing panel
            </durusu-tab>
            <durusu-tab value="reports" aria-label="Reports">
                <ng-template tabLabel><b>Reports</b></ng-template>
                <ng-template tabContent><durusu-built /></ng-template>
            </durusu-tab>
            @if (security()) {
                <durusu-tab label="Security" value="security">Security panel</durusu-tab>
            }
        </durusu-tab-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Host {
    readonly value = signal<unknown>('profile');
    readonly index = signal(0);
    readonly admin = signal(false);
    readonly security = signal(true);
    readonly billingDisabled = signal(false);
    readonly align = signal<TabsAlign | undefined>(undefined);
    readonly orientation = signal<Orientation | undefined>(undefined);
    readonly activation = signal<TabsActivation | undefined>(undefined);
    readonly renderMode = signal<TabsRenderMode | undefined>(undefined);
    readonly changes: TabChange[] = [];
}

@Component({
    imports: [TabGroup, Tab],
    template: `
        <durusu-tab-group aria-label="Steps" [(selectedIndex)]="index">
            <durusu-tab label="Cart">Cart panel</durusu-tab>
            <durusu-tab label="Delivery">Delivery panel</durusu-tab>
            <durusu-tab label="Payment">Payment panel</durusu-tab>
        </durusu-tab-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class ByIndex {
    readonly index = signal(0);
}

@Component({
    imports: [TabGroup, Tab],
    template: `
        <durusu-tab-group
            aria-label="Mixed"
            [(selectedIndex)]="index"
            (selectionChange)="changes.push($event)"
        >
            <durusu-tab label="A" value="a">A panel</durusu-tab>
            <durusu-tab label="B">B panel</durusu-tab>
            <durusu-tab label="C" value="c">C panel</durusu-tab>
        </durusu-tab-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class IndexOverValues {
    readonly index = signal(0);
    readonly changes: TabChange[] = [];
}

function render<T>(type: Type<T>) {
    const fixture: ComponentFixture<T> = TestBed.createComponent(type);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const all = <E extends Element = HTMLElement>(selector: string) =>
        Array.from(root.querySelectorAll<E>(selector));
    const tabs = () => all<HTMLButtonElement>('[role="tab"]');
    const tab = (name: string) => {
        const found = tabs().find(
            item => (item.getAttribute('aria-label') ?? item.textContent?.trim()) === name
        );
        if (!found) throw new Error(`No tab "${name}".`);
        return found;
    };
    const set = (update: (host: T) => void) => {
        update(fixture.componentInstance);
        fixture.detectChanges();
    };
    return {
        fixture,
        host: fixture.componentInstance,
        root,
        all,
        tabs,
        tab,
        set,
        click: (name: string) => {
            tab(name).click();
            fixture.detectChanges();
        },
        key: (key: string) => {
            const target = document.activeElement ?? tabs()[0];
            target?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
            fixture.detectChanges();
        },
        selected: () =>
            tabs()
                .find(item => item.getAttribute('aria-selected') === 'true')
                ?.textContent?.trim(),
        shown: () =>
            all('[role="tabpanel"]')
                .filter(panel => !panel.hidden)
                .map(panel => panel.textContent?.trim())
    };
}

describe('the tab group', () => {
    it('is a labelled tablist of tabs, each controlling its panel', () => {
        const { root, tabs, all } = render(Host);
        const list = root.querySelector('[role="tablist"]');
        expect(list?.getAttribute('aria-label')).toBe('Account');
        expect(list?.getAttribute('aria-orientation')).toBe('horizontal');
        expect(
            tabs().map(item => item.getAttribute('aria-label') ?? item.textContent?.trim())
        ).toEqual(['Profile', 'Billing', 'Reports', 'Security']);
        const [profile] = tabs();
        const panel = all('[role="tabpanel"]')[0];
        expect(profile?.getAttribute('aria-selected')).toBe('true');
        expect(profile?.getAttribute('aria-controls')).toBe(panel?.id);
        expect(panel?.getAttribute('aria-labelledby')).toBe(profile?.id);
        expect(panel?.textContent?.trim()).toBe('Profile panel');
        expect(panel?.getAttribute('tabindex')).toBe('0');
    });

    it('keeps one tab in the tab order: the selected one, marked selected, not current', () => {
        const { tabs } = render(Host);
        expect(tabs().map(item => item.tabIndex)).toEqual([0, -1, -1, -1]);
        expect(tabs().some(item => item.hasAttribute('aria-current'))).toBe(false);
    });

    it('selects on a click: both bindings, and a selection change', () => {
        const { host, click, selected, shown } = render(Host);
        click('Billing');
        expect(selected()).toBe('Billing');
        expect(host.value()).toBe('billing');
        expect(host.index()).toBe(1);
        expect(shown()).toEqual(['Billing panel']);
        expect(host.changes).toEqual([{ index: 1, value: 'billing' }]);
        click('Billing');
        expect(host.changes).toHaveLength(1);
    });

    it('follows a value set in code, with no selection change', () => {
        const { host, set, selected } = render(Host);
        set(host => host.value.set('security'));
        expect(selected()).toBe('Security');
        expect(host.index()).toBe(3);
        expect(host.changes).toEqual([]);
    });

    it('keeps the tab selected by value as tabs come before it', () => {
        const { host, set, click, selected } = render(Host);
        click('Billing');
        set(host => host.admin.set(true));
        expect(selected()).toBe('Billing');
        expect(host.index()).toBe(2);
        set(host => host.admin.set(false));
        expect(selected()).toBe('Billing');
        expect(host.index()).toBe(1);
    });

    it('binds by place where tabs have values but only the index is bound', () => {
        const { set, selected } = render(IndexOverValues);
        set(host => host.index.set(2));
        expect(selected()).toBe('C');
        set(host => host.index.set(0));
        expect(selected()).toBe('A');
    });

    it('selects a tab with no value among tabs with values, clearing the value', () => {
        const { host, click, selected, fixture } = render(IndexOverValues);
        click('B');
        expect(selected()).toBe('B');
        expect(host.index()).toBe(1);
        expect(host.changes).toEqual([{ index: 1, value: undefined }]);
        const group = fixture.debugElement.children[0]?.componentInstance as TabGroup;
        expect(group.value()).toBeUndefined();
        click('C');
        expect(selected()).toBe('C');
    });

    it('selects the tab before a removed last tab, quietly', () => {
        const { host, set, click, selected } = render(Host);
        click('Security');
        set(host => host.security.set(false));
        expect(selected()).toBe('Reports');
        expect(host.value()).toBe('reports');
        expect(warn).not.toHaveBeenCalled();
    });

    it('keeps a tab in the tab order when the focused one is disabled, and on leaving', () => {
        const { set, tab, key, tabs } = render(Host);
        set(host => host.activation.set('manual'));
        tab('Profile').focus();
        key('ArrowRight');
        expect(tab('Billing').tabIndex).toBe(0);
        set(host => host.billingDisabled.set(true));
        expect(
            tabs()
                .filter(item => item.tabIndex === 0)
                .map(item => item.textContent?.trim())
        ).toEqual(['Profile']);
        set(host => host.billingDisabled.set(false));
        tab('Profile').focus();
        key('ArrowRight');
        expect(tab('Billing').tabIndex).toBe(0);
        tab('Billing').dispatchEvent(new FocusEvent('focusout', { relatedTarget: document.body }));
        set(() => undefined);
        expect(tab('Profile').tabIndex).toBe(0);
    });

    it('leaves the browser its keys with a modifier', () => {
        const { tab, selected, fixture } = render(Host);
        tab('Profile').focus();
        const event = new KeyboardEvent('keydown', {
            key: 'ArrowRight',
            altKey: true,
            bubbles: true,
            cancelable: true
        });
        tab('Profile').dispatchEvent(event);
        fixture.detectChanges();
        expect(selected()).toBe('Profile');
        expect(event.defaultPrevented).toBe(false);
    });

    it('focuses its tab stop by focus()', () => {
        const { fixture } = render(Host);
        const group = fixture.debugElement.children[0]?.componentInstance as TabGroup;
        group.focus();
        expect(document.activeElement?.textContent?.trim()).toBe('Profile');
    });

    it('names the tablist, not its own host', () => {
        const { root } = render(Host);
        expect(root.querySelector('durusu-tab-group')?.hasAttribute('aria-label')).toBe(false);
    });

    it('binds by place where tabs have no value', () => {
        const { host, set, click, selected, shown } = render(ByIndex);
        click('Payment');
        expect(host.index()).toBe(2);
        set(host => host.index.set(1));
        expect(selected()).toBe('Delivery');
        expect(shown()).toEqual(['Delivery panel']);
    });

    it('moves a place past the end to the nearest tab, and says so', () => {
        const { host, set, selected } = render(ByIndex);
        set(host => host.index.set(7));
        expect(selected()).toBe('Payment');
        expect(host.index()).toBe(2);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('There is no tab 7'));
    });

    it("puts a value no tab has back to the selected tab's, as when its tab goes", () => {
        const { host, set, click, selected } = render(Host);
        set(host => host.value.set('nowhere'));
        expect(selected()).toBe('Profile');
        expect(host.value()).toBe('profile');
        set(host => host.admin.set(true));
        click('Admin');
        set(host => host.admin.set(false));
        expect(selected()).toBe('Profile');
        expect(host.value()).toBe('profile');
        expect(warn).not.toHaveBeenCalled();
    });

    it('passes a disabled tab by: no click, no key, and a selected one moves off it', () => {
        const { host, set, click, tab, key, selected } = render(Host);
        set(host => host.billingDisabled.set(true));
        expect(tab('Billing').disabled).toBe(true);
        click('Billing');
        expect(selected()).toBe('Profile');
        tab('Profile').focus();
        key('ArrowRight');
        expect(selected()).toBe('Reports');
        set(host => {
            host.billingDisabled.set(false);
            host.value.set('billing');
        });
        // Moves to the nearest tab, without a warning.
        set(host => host.billingDisabled.set(true));
        expect(selected()).toBe('Reports');
        expect(host.value()).toBe('reports');
        expect(warn).not.toHaveBeenCalled();
    });

    it('moves with the arrow keys, around the ends, and Home and End', () => {
        const { host, tab, key, selected } = render(Host);
        tab('Profile').focus();
        key('ArrowLeft');
        expect(selected()).toBe('Security');
        expect(document.activeElement?.textContent?.trim()).toBe('Security');
        key('ArrowRight');
        expect(selected()).toBe('Profile');
        key('End');
        expect(selected()).toBe('Security');
        key('Home');
        expect(selected()).toBe('Profile');
        key('ArrowDown');
        expect(selected()).toBe('Profile');
        expect(host.changes.map(change => change.value)).toEqual([
            'security',
            'profile',
            'security',
            'profile'
        ]);
    });

    it('stacked, moves with up and down', () => {
        const { root, set, tab, key, selected } = render(Host);
        set(host => host.orientation.set('vertical'));
        expect(root.querySelector('[role="tablist"]')?.getAttribute('aria-orientation')).toBe(
            'vertical'
        );
        tab('Profile').focus();
        key('ArrowRight');
        expect(selected()).toBe('Profile');
        key('ArrowDown');
        expect(selected()).toBe('Billing');
        key('ArrowUp');
        expect(selected()).toBe('Profile');
    });

    it('right to left, turns the side arrows round', () => {
        const { tab, key, selected } = render(Host);
        tab('Profile').setAttribute('dir', 'rtl');
        tab('Profile').focus();
        key('ArrowLeft');
        expect(selected()).toBe('Billing');
    });

    it('manual, moves focus with the keys and selects on a click, as Enter and Space do', () => {
        const { set, tab, key, selected, fixture } = render(Host);
        set(host => host.activation.set('manual'));
        tab('Profile').focus();
        key('ArrowRight');
        expect(document.activeElement?.textContent?.trim()).toBe('Billing');
        expect(selected()).toBe('Profile');
        expect(tab('Billing').tabIndex).toBe(0);
        (document.activeElement as HTMLElement).click();
        fixture.detectChanges();
        expect(selected()).toBe('Billing');
    });

    it('draws a panel when first selected and keeps it; a content template waits till then', () => {
        Built.count = 0;
        const { all, click, root } = render(Host);
        expect(all('[role="tabpanel"]')).toHaveLength(1);
        expect(Built.count).toBe(0);
        expect(root.querySelectorAll('[aria-controls]')).toHaveLength(1);
        click('Reports');
        expect(Built.count).toBe(1);
        click('Profile');
        click('Reports');
        expect(Built.count).toBe(1);
        expect(all('[role="tabpanel"]')).toHaveLength(2);
    });

    it('eager, draws every panel, the unselected hidden', () => {
        Built.count = 0;
        const { set, all, shown } = render(Host);
        set(host => host.renderMode.set('eager'));
        expect(all('[role="tabpanel"]')).toHaveLength(4);
        expect(shown()).toEqual(['Profile panel']);
        expect(Built.count).toBe(1);
    });

    it('labels a tab by its template, and names it by its aria-label', () => {
        const { tab } = render(Host);
        expect(tab('Reports').querySelector('b')?.textContent).toBe('Reports');
    });

    it('sets its orientation and alignment as host classes, and drops the align attribute', () => {
        const { root, set } = render(Host);
        const group = root.querySelector('durusu-tab-group');
        expect([...(group?.classList ?? [])].sort()).toEqual([
            'duc-tab-group',
            'duc-tabs',
            'duc-tabs--align-start',
            'duc-tabs--horizontal'
        ]);
        set(host => host.align.set('stretch'));
        expect(group?.classList).toContain('duc-tabs--align-stretch');
        expect(group?.hasAttribute('align')).toBe(false);
        // Alignment applies to horizontal bars only.
        set(host => host.orientation.set('vertical'));
        expect(group?.classList).toContain('duc-tabs--vertical');
        expect(group?.classList).toContain('duc-tabs--align-start');
    });

    it('has no size and no appearance: one look', () => {
        const { root } = render(Host);
        const classes = [...(root.querySelector('durusu-tab-group')?.classList ?? [])];
        expect(
            classes.some(className => /--(small|medium|large|underline|contained)$/.test(className))
        ).toBe(false);
    });

    it('draws no ripple on its tabs while the app’s ripples are off, the default', () => {
        const { tabs } = render(Host);
        expect(tabs().some(item => item.hasAttribute('data-duc-ripple'))).toBe(false);
    });

    it('draws the label and indicator layers in each tab', () => {
        const { tab } = render(Host);
        const parts = [...tab('Profile').children].map(child => child.className);
        expect(parts).toEqual(['duc-tab__label', 'duc-tab__indicator']);
    });

    it('marks the selected tab active, for its indicator', () => {
        const { root, click } = render(Host);
        click('Security');
        const active = root.querySelectorAll('.duc-tab--active');
        expect(active).toHaveLength(1);
        expect(active[0]?.textContent?.trim()).toBe('Security');
        expect(active[0]?.querySelector('.duc-tab__indicator')).not.toBeNull();
    });
});

@Component({
    imports: [TabGroup, Tab],
    template: `
        <durusu-tab-group aria-label="Outer" [(value)]="outer">
            <durusu-tab label="One" value="one">
                <durusu-tab-group aria-label="Inner" [(value)]="inner">
                    <durusu-tab label="A" value="a">A panel</durusu-tab>
                    <durusu-tab label="B" value="b">B panel</durusu-tab>
                </durusu-tab-group>
            </durusu-tab>
            <durusu-tab label="Two" value="two">Two panel</durusu-tab>
        </durusu-tab-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Nested {
    readonly outer = signal('one');
    readonly inner = signal('a');
}

@Component({
    imports: [TabGroup, Tab],
    template: `
        <durusu-tab-group aria-label="Late" [(value)]="value">
            @for (tab of tabs(); track tab) {
                <durusu-tab [label]="tab" [value]="values() ? tab : undefined">{{
                    tab
                }}</durusu-tab>
            }
        </durusu-tab-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class LateValues {
    readonly tabs = signal(['a', 'b']);
    readonly values = signal(false);
    readonly value = signal<unknown>(undefined);
}

describe('values that come after their tabs', () => {
    it("writes the selected tab's value back once it comes", () => {
        const { host, set } = render(LateValues);
        expect(host.value()).toBeUndefined();
        set(host => host.values.set(true));
        expect(host.value()).toBe('a');
    });
});

describe('nested groups', () => {
    it('each keeps its own tabs and selection', () => {
        const { root, host, fixture } = render(Nested);
        const lists = root.querySelectorAll('[role="tablist"]');
        const names = (list: Element | undefined) =>
            [...(list?.querySelectorAll(':scope > [role="tab"]') ?? [])].map(item =>
                item.textContent?.trim()
            );
        expect(names(lists[0])).toEqual(['One', 'Two']);
        expect(names(lists[1])).toEqual(['A', 'B']);
        lists[1]?.querySelectorAll<HTMLElement>('[role="tab"]')[1]?.click();
        fixture.detectChanges();
        expect(host.inner()).toBe('b');
        expect(host.outer()).toBe('one');
    });

    it('warns in development: tab sets are not to be nested', () => {
        render(Nested);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('Do not nest tab sets'));
    });
});

@Component({
    imports: [TabGroup, Tab],
    template: `
        <durusu-tab-group aria-label="Count">
            @for (tab of tabs(); track tab) {
                <durusu-tab [label]="tab">{{ tab }}</durusu-tab>
            }
        </durusu-tab-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Counted {
    readonly tabs = signal(['a', 'b']);
}

describe('the number of tabs', () => {
    it('is quiet from two to seven', () => {
        const { set } = render(Counted);
        set(host => host.tabs.set(['a', 'b', 'c', 'd', 'e', 'f', 'g']));
        expect(warn).not.toHaveBeenCalled();
    });

    it('warns once, in development, with one tab or more than seven', () => {
        const { set } = render(Counted);
        set(host => host.tabs.set(['a']));
        set(host => host.tabs.set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']));
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('has 1 tab.'));
    });
});

@Component({
    imports: [TabGroup, Tab],
    template: `
        <durusu-tab-group aria-label="Configured">
            <durusu-tab label="One">One</durusu-tab>
            <durusu-tab label="Two">Two</durusu-tab>
        </durusu-tab-group>
    `,
    providers: [
        provideTabsConfig({ align: 'stretch', orientation: 'vertical', renderMode: 'eager' }),
        provideTabsLabels({ scrollForward: 'Plus' })
    ],
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Configured {}

describe('tabs config', () => {
    it('takes its defaults from the provider', () => {
        const { root, all } = render(Configured);
        const group = root.querySelector('durusu-tab-group');
        expect(group?.classList).toContain('duc-tabs--vertical');
        expect(all('[role="tabpanel"]')).toHaveLength(2);
    });
});

@Component({
    imports: [TabNav, TabLink],
    template: `
        <nav tabNav aria-label="Project" align="end">
            @for (page of pages; track page) {
                <a
                    tabLink
                    [href]="'#' + page"
                    [current]="current() === page"
                    [disabled]="page === 'settings'"
                    tabindex="0"
                    (click)="clicked.push(page)"
                    >{{ page }}</a
                >
            }
        </nav>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Nav {
    readonly pages = ['overview', 'issues', 'settings'];
    readonly current = signal('overview');
    readonly clicked: string[] = [];
}

describe('the tab nav', () => {
    it('is a navigation landmark of links, the current one aria-current', () => {
        const { root, set, all } = render(Nav);
        const nav = root.querySelector('nav');
        expect(nav?.getAttribute('aria-label')).toBe('Project');
        expect(nav?.classList).toContain('duc-tabs--align-end');
        expect(nav?.classList).toContain('duc-tab-nav');
        expect(nav?.hasAttribute('align')).toBe(false);
        expect(root.querySelector('[role="tablist"], [role="tab"]')).toBeNull();
        const current = () => all('a').map(link => link.getAttribute('aria-current'));
        expect(current()).toEqual(['page', null, null]);
        set(host => host.current.set('issues'));
        expect(current()).toEqual([null, 'page', null]);
        expect(all('.duc-tab--active').map(link => link.textContent?.trim())).toEqual(['issues']);
    });

    it('keeps links in the tab order, and a disabled one out of it, unfollowed', () => {
        const { all, host } = render(Nav);
        const links = all<HTMLAnchorElement>('a');
        expect(links.map(link => link.getAttribute('tabindex'))).toEqual(['0', '0', '-1']);
        expect(links[2]?.getAttribute('aria-disabled')).toBe('true');
        const event = new MouseEvent('click', { bubbles: true, cancelable: true });
        links[2]?.dispatchEvent(event);
        links[1]?.click();
        expect(event.defaultPrevented).toBe(true);
        expect(host.clicked).toEqual(['issues']);
    });
});

describe('TabsModule', () => {
    it('brings the group, its tabs, labels and content, the nav and its links', () => {
        @Component({
            imports: [TabsModule],
            template: `
                <durusu-tab-group aria-label="Module">
                    <durusu-tab value="one">
                        <ng-template tabLabel><b>One</b></ng-template>
                        <ng-template tabContent>One panel</ng-template>
                    </durusu-tab>
                    <durusu-tab label="Two">Two panel</durusu-tab>
                </durusu-tab-group>
                <nav tabNav aria-label="Pages">
                    <a tabLink href="#a" current>A</a>
                </nav>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class ModuleHost {}
        const { tab, shown, all } = render(ModuleHost);
        expect(tab('One').querySelector('b')).not.toBeNull();
        expect(shown()).toEqual(['One panel']);
        expect(all('a').map(link => link.getAttribute('aria-current'))).toEqual(['page']);
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the tabs stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./tabs.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    // An unknown token has no fallback, so the property silently drops.
    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-tabs-[a-z0-9-]+\)/);
    });

    it('takes its values from the design system', () => {
        for (const reference of [
            'var(--duc-tabs-height, 2.25rem)',
            'var(--duc-tabs-touch-target-size, 1.5rem)',
            'var(--duc-tabs-padding-inline, 16px)',
            'var(--duc-tabs-gap, 8px)',
            'var(--duc-tabs-icon-size, 20px)',
            'var(--duc-tabs-border-radius, var(--durusu-sys-radius-lg))',
            'var(--duc-tabs-divider-width, 1px)',
            'var(--duc-tabs-divider-color, var(--durusu-sys-outline-subtle))',
            'var(--duc-tabs-indicator-width, 2px)',
            'var(--duc-tabs-indicator-border-radius, 0)',
            'var(--duc-tabs-indicator-background-color, var(--durusu-sys-primary))',
            'var(--duc-tabs-indicator-disabled-background-color,',
            'var(--duc-tabs-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-tabs-selected-text-color, light-dark(color-mix(in oklab, var(--durusu-sys-primary), var(--durusu-sys-on-surface) 20%), var(--durusu-sys-primary)))',
            'var(--duc-tabs-disabled-text-color,',
            'var(--duc-tabs-hover-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-tabs-press-text-color, light-dark(color-mix(in oklab, var(--durusu-sys-primary), var(--durusu-sys-on-surface) 20%), var(--durusu-sys-primary)))',
            'var(--duc-focus-ring-color, var(--durusu-sys-primary))',
            'var(--duc-focus-ring-width, 2px)',
            'var(--duc-tabs-focus-ring-offset, -2px)',
            'var(--duc-tabs-panel-padding, 24px)',
            'var(--duc-tabs-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-label-medium-font-size)/var(--durusu-sys-label-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-tabs-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-label-medium-font-size)/var(--durusu-sys-label-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-tabs-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-label-medium-font-size)/var(--durusu-sys-label-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-tabs-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-label-medium-font-size)/var(--durusu-sys-label-medium-line-height) var(--durusu-sys-font-family))',
            'var(--durusu-sys-label-medium-letter-spacing)',
            'var(--durusu-sys-duration-150)',
            'var(--durusu-sys-easing-move)',
            'var(--duc-tabs-indicator-transition-duration, var(--durusu-sys-duration-250))',
            'var(--duc-tabs-indicator-transition-easing, var(--durusu-sys-easing-move))',
            'var(--duc-tabs-panel-animation-duration, var(--durusu-sys-duration-250))',
            'var(--duc-tabs-panel-enter-easing, var(--durusu-sys-easing-enter))',
            'var(--duc-tabs-panel-exit-easing, var(--durusu-sys-easing-exit))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('is 2.25rem tall, never below the hit area', () => {
        expect(css).toMatch(
            /block-size: max\(\s*var\(--duc-tabs-height, 2\.25rem\),\s*var\(--duc-tabs-touch-target-size/
        );
    });

    it('shows focus with the ring alone, never a focus tint', () => {
        expect(css).not.toContain('focus-overlay-opacity');
        expect(css).not.toMatch(/\.duc-tab:focus-visible[^{]*\{[^}]*background-color/);
    });

    it('sets every part from its own rule, with no private properties', () => {
        expect(css).not.toMatch(/--_[\w-]+:/);
        // Matches the indicator's easing, as the stylesheet writes it.
        expect(css).toContain(TABS_PANEL_EASING);
    });

    it('reads only system tokens that exist', () => {
        for (const draft of [
            'sys-text)',
            'sys-text-muted',
            'sys-text-primary',
            'sys-fill-primary',
            'sys-border)',
            'overlay-hover-opacity',
            'disabled-text-opacity'
        ]) {
            expect(css, draft).not.toContain(draft);
        }
    });
});

describe('tabs overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;
    // Only the tabs' theme, since compiling the whole index per name is slow.
    const themeOnly = (body: string) =>
        compileString(`@use 'tabs/tabs-theme' as tabs;\n${body}`, options).css;

    it('writes a known token as its hook', () => {
        const css = themed(`.t { @include durusu.tabs-overrides((indicator-width: 4px)); }`);
        expect(css).toContain('--duc-tabs-indicator-width: 4px');
        // Scoped to the given selector.
        expect(css).not.toContain('.duc-tabs');
    });

    // One compile per name takes longer than the default timeout under load.
    it('fails the build on an old or unknown token', () => {
        for (const old of [
            'small-height',
            'medium-height',
            'large-padding-inline',
            'medium-font-size',
            'contained-track-padding',
            'contained-track-background-color',
            'contained-border-radius',
            'contained-indicator-background-color',
            'contained-indicator-elevation-shadow',
            'contained-selected-text-color',
            'overlay-color',
            'focus-overlay-opacity',
            'transition-duration',
            'transition-easing',
            'divider-thickness',
            'indicator-thickness',
            'indicator-radius',
            'indicator-color',
            'contained-track-radius',
            'contained-track-color',
            'contained-container-radius',
            'contained-indicator-color',
            'contained-indicator-elevation',
            'contained-selected-content-color',
            'content-color',
            'selected-content-color',
            'disabled-content-color',
            'disabled-indicator-color',
            'state-layer-color',
            'hovered-state-layer-opacity',
            'focused-state-layer-opacity',
            'pressed-state-layer-opacity',
            'medium-container-height',
            'medium-icon-gap',
            'label-text-font',
            'label-text-weight',
            'medium-label-text-size',
            'medium-label-text-line-height',
            'medium-label-text-tracking',
            'transition-timing',
            'indicator-duration',
            'panel-duration',
            'panel-enter-timing',
            'panel-exit-timing'
        ]) {
            expect(() => themeOnly(`@include tabs.overrides((${old}: 0));`), old).toThrow(
                /is not one of the component's tokens/
            );
        }
    }, 30_000);
});

@Component({
    imports: [TabsModule],
    template: `
        <durusu-tab-group aria-label="Files" [(selectedIndex)]="index">
            @for (name of names(); track name) {
                <durusu-tab [label]="name">{{ name }}</durusu-tab>
            }
        </durusu-tab-group>
        <form (submit)="submitted = submitted + 1; $event.preventDefault()">
            <nav tabNav aria-label="Views">
                <button id="plain" tabLink>Plain</button>
                <button id="submit" type="submit" tabLink>Submit</button>
            </nav>
        </form>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Listed {
    readonly names = signal<readonly string[]>(['A', 'B', 'C']);
    readonly index = signal(1);
    submitted = 0;
}

describe('tabs with no value', () => {
    it('keep the selected one as tabs before it come and go', () => {
        const { set, host, all } = render(Listed);
        const selected = () => all('[aria-selected="true"]').map(tab => tab.textContent?.trim());
        set(it => it.names.set(['B', 'C']));
        expect([selected(), host.index()]).toEqual([['B'], 0]);
        set(it => it.names.set(['X', 'Y', 'B', 'C']));
        expect([selected(), host.index()]).toEqual([['B'], 2]);
        // An index set together with the list is the one asked for.
        set(it => {
            it.names.set(['A', 'X', 'B']);
            it.index.set(0);
        });
        expect(selected()).toEqual(['A']);
    });
});

it('gives a button tab link a type, so it submits no form', () => {
    const { host, all } = render(Listed);
    all('#plain')[0]?.click();
    expect(host.submitted).toBe(0);
    expect(all('#submit')[0]?.getAttribute('type')).toBe('submit');
});
