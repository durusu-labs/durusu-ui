// @vitest-environment jsdom

import { Component, Provider, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MotionService } from '@durusu/base/motion';
import { createPointerEvent, emulateInert } from '@durusu/base/testing';
import { Drawer, DrawerContent } from '@durusu/ui/drawer';
import { Sidebar } from './sidebar';
import { provideSidebarConfig } from './sidebar-config';
import { missingSubmenuLabelWarning } from './sidebar-errors';
import { SidebarGroup } from './sidebar-group';
import { SidebarItem } from './sidebar-item';
import { SidebarLayout } from './sidebar-layout';
import {
    SidebarFooter,
    SidebarGroupAction,
    SidebarHeader,
    SidebarItemAction,
    SidebarItemIcon,
    SidebarItemMeta,
    SidebarRail,
    SidebarRow,
    SidebarText
} from './sidebar-slots';
import { SidebarSubmenu } from './sidebar-submenu';
import { SidebarTrigger } from './sidebar-trigger';
import { SidebarCollapsible, SidebarVariant } from './sidebar-types';

const here = dirname(fileURLToPath(import.meta.url));

const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { animate: () => false, state: () => 'disabled', disabled: () => true }
};

const PARTS = [
    Sidebar,
    SidebarLayout,
    SidebarHeader,
    SidebarFooter,
    SidebarText,
    SidebarItem,
    SidebarItemIcon,
    SidebarItemMeta,
    SidebarGroup,
    SidebarSubmenu,
    SidebarTrigger
];

@Component({
    selector: 'durusu-test-host',
    imports: PARTS,
    template: `
        <durusu-sidebar-layout>
            <durusu-sidebar
                #nav="durusuSidebar"
                aria-label="Primary"
                [collapsed]="collapsed()"
                (collapsedChange)="collapsedChanges.push($event)"
            >
                <div sidebarHeader>
                    <span id="logo">K</span>
                    <span sidebarText>Kahawa</span>
                </div>
                <a sidebarItem id="home" href="#home" [current]="current() === 'home'">
                    <span sidebarItemIcon>H</span>
                    Home
                </a>
                <a sidebarItem id="inbox" href="#inbox" [current]="current() === 'inbox'">
                    <span sidebarItemIcon>I</span>
                    Inbox
                    <span sidebarItemMeta id="count">12</span>
                </a>
                <button sidebarItem id="new" [disabled]="disabled()" (click)="clicks = clicks + 1">
                    New
                </button>
                <durusu-sidebar-group
                    label="Workspace"
                    id="workspace"
                    [collapsible]="collapsible()"
                >
                    <durusu-sidebar-submenu label="Projects" id="projects">
                        <span sidebarItemIcon>P</span>
                        <a sidebarItem id="atlas" href="#atlas" [current]="current() === 'atlas'">
                            Atlas
                        </a>
                        <durusu-sidebar-submenu label="Archive" id="archive">
                            <a sidebarItem id="old" href="#old" [current]="current() === 'old'"
                                >Old</a
                            >
                        </durusu-sidebar-submenu>
                    </durusu-sidebar-submenu>
                    <a sidebarItem id="team" href="#team">
                        <span sidebarItemIcon>T</span>
                        Team
                    </a>
                </durusu-sidebar-group>
                <div sidebarFooter><span id="user">Ada</span></div>
            </durusu-sidebar>
            <main>
                <button id="menu" sidebarTriggerFor aria-label="Menu">≡</button>
            </main>
        </durusu-sidebar-layout>
        <button id="outside" [sidebarTriggerFor]="nav" aria-label="Menu">≡</button>
    `
})
class TestHost {
    readonly sidebar = viewChild.required(Sidebar);
    readonly collapsed = signal(false);
    readonly current = signal('home');
    readonly disabled = signal(false);
    readonly collapsible = signal(false);
    readonly collapsedChanges: boolean[] = [];
    clicks = 0;
}

let restoreInert: () => void;
beforeAll(() => (restoreInert = emulateInert()));
afterAll(() => restoreInert());
afterEach(() => {
    document.querySelectorAll('.dub-overlay-container').forEach(node => node.remove());
    vi.restoreAllMocks();
});

async function setup(
    providers: Provider[] = []
): Promise<{ fixture: ComponentFixture<TestHost>; host: TestHost }> {
    TestBed.configureTestingModule({ providers: [ANIMATIONS_OFF, ...providers] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.appendChild(fixture.nativeElement);
    await settle(fixture);
    return { fixture, host: fixture.componentInstance };
}

async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await new Promise(done => setTimeout(done));
    fixture.detectChanges();
}

const query = <T extends HTMLElement = HTMLElement>(selector: string): T =>
    document.querySelector<T>(selector) as T;

function key(target: HTMLElement, name: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
}

describe('Sidebar inline', () => {
    it('lays out a header, a named navigation and a footer', async () => {
        await setup();
        const sidebar = query('durusu-sidebar');
        const nav = query('nav');
        expect(sidebar.classList).toContain('duc-sidebar');
        expect(sidebar.classList).toContain('duc-sidebar--start');
        expect(sidebar.hasAttribute('aria-label')).toBe(false);
        expect(nav.getAttribute('aria-label')).toBe('Primary');
        expect(nav.classList).toContain('duc-sidebar__nav');
        const panel = query('.duc-sidebar__panel');
        expect([...panel.children].map(child => child.className)).toEqual([
            'duc-sidebar__header',
            'duc-sidebar__nav',
            'duc-sidebar__footer'
        ]);
        expect(nav.contains(query('#home'))).toBe(true);
        expect(query('#logo').closest('nav')).toBeNull();
    });

    it("names the navigation with the config's label by default", async () => {
        TestBed.configureTestingModule({ providers: [ANIMATIONS_OFF] });
        @Component({
            imports: [Sidebar, SidebarItem],
            template: '<durusu-sidebar><a sidebarItem href="#a">A</a></durusu-sidebar>'
        })
        class Bare {}
        const fixture = TestBed.createComponent(Bare);
        await settle(fixture);
        expect(fixture.nativeElement.querySelector('nav').getAttribute('aria-label')).toBe('Main');
    });

    it('marks the active link as the current page, and a button as current', async () => {
        const { fixture, host } = await setup();
        expect(query('#home').getAttribute('aria-current')).toBe('page');
        expect(query('#home').classList).toContain('duc-sidebar-item--current');
        expect(query('#inbox').hasAttribute('aria-current')).toBe(false);
        expect(query('#new').getAttribute('type')).toBe('button');
        expect(query('#home').hasAttribute('type')).toBe(false);
        host.current.set('inbox');
        await settle(fixture);
        expect(query('#inbox').getAttribute('aria-current')).toBe('page');
        expect(query('#home').hasAttribute('aria-current')).toBe(false);
    });

    it('takes a disabled item out of the tab order, and ignores its clicks', async () => {
        const { fixture, host } = await setup();
        host.disabled.set(true);
        await settle(fixture);
        const button = query('#new');
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.getAttribute('tabindex')).toBe('-1');
        button.click();
        expect(host.clicks).toBe(0);
        host.disabled.set(false);
        await settle(fixture);
        button.click();
        expect(host.clicks).toBe(1);
    });

    it('puts the icon, the label and the end in their places', async () => {
        await setup();
        const inbox = query('#inbox');
        expect(inbox.children[0]?.classList).toContain('duc-sidebar-item__icon');
        expect(inbox.children[0]?.getAttribute('aria-hidden')).toBe('true');
        expect(inbox.children[1]?.classList).toContain('duc-sidebar-item__label');
        expect(inbox.children[1]?.textContent?.trim()).toBe('Inbox');
        expect(inbox.children[2]?.id).toBe('count');
        expect(inbox.children[2]?.classList).toContain('duc-sidebar-item__meta');
    });

    it('collapses to a rail, and a trigger in the layout expands it again', async () => {
        const { fixture, host } = await setup();
        const menu = query('#menu');
        expect(menu.getAttribute('aria-expanded')).toBe('true');
        expect(menu.getAttribute('aria-controls')).toBe(query('nav').id);
        menu.click();
        await settle(fixture);
        const sidebar = query('durusu-sidebar');
        expect(sidebar.classList).toContain('duc-sidebar--rail');
        expect(sidebar.getAttribute('data-state')).toBe('collapsed');
        expect(menu.getAttribute('aria-expanded')).toBe('false');
        expect(menu.getAttribute('data-state')).toBe('collapsed');
        expect(host.collapsedChanges).toEqual([true]);
        query('#outside').click();
        await settle(fixture);
        expect(sidebar.classList).not.toContain('duc-sidebar--rail');
        expect(host.collapsedChanges).toEqual([true, false]);
    });

    it('follows a bound collapsed', async () => {
        const { fixture, host } = await setup();
        host.collapsed.set(true);
        await settle(fixture);
        expect(host.sidebar().collapsed()).toBe(true);
        expect(query('durusu-sidebar').classList).toContain('duc-sidebar--rail');
        expect(host.collapsedChanges).toEqual([]);
    });

    it("shows each label in a tooltip in the rail, keeping the label as the item's name", async () => {
        const { fixture, host } = await setup();
        const hit = query('#inbox .duc-sidebar-item__hit');
        expect(hit.getAttribute('aria-hidden')).toBe('true');
        expect(hit.hasAttribute('aria-label')).toBe(false);
        host.collapsed.set(true);
        await settle(fixture);
        // The tooltip names its own hidden host, never the item.
        expect(hit.getAttribute('aria-label')).toBe('Inbox');
        expect(query('#inbox').hasAttribute('aria-label')).toBe(false);
        expect(query('#inbox').hasAttribute('aria-describedby')).toBe(false);
        host.collapsed.set(false);
        await settle(fixture);
        expect(hit.hasAttribute('aria-label')).toBe(false);
    });

    it('turns the rail tooltips off by config', async () => {
        const { fixture, host } = await setup([provideSidebarConfig({ railTooltips: false })]);
        host.collapsed.set(true);
        await settle(fixture);
        expect(query('#inbox .duc-sidebar-item__hit').hasAttribute('aria-label')).toBe(false);
    });

    it('sits at the end by position, and the layout follows it', async () => {
        TestBed.configureTestingModule({ providers: [ANIMATIONS_OFF] });
        @Component({
            imports: [Sidebar, SidebarLayout],
            template:
                '<durusu-sidebar-layout><durusu-sidebar position="end" /><main></main></durusu-sidebar-layout>'
        })
        class End {}
        const fixture = TestBed.createComponent(End);
        await settle(fixture);
        const root = fixture.nativeElement as HTMLElement;
        expect(root.querySelector('durusu-sidebar')?.classList).toContain('duc-sidebar--end');
    });
});

describe('Sidebar submenus and groups', () => {
    it('opens and closes a submenu by its button, inert while closed', async () => {
        const { fixture } = await setup([provideSidebarConfig({ expandCurrent: false })]);
        const button = query('#projects > button');
        const region = query('#projects > .duc-sidebar-submenu__region');
        const body = region.firstElementChild as HTMLElement;
        expect(button.getAttribute('aria-expanded')).toBe('false');
        expect(button.getAttribute('aria-controls')).toBe(body.id);
        expect(body.getAttribute('role')).toBe('group');
        expect(body.getAttribute('aria-labelledby')).toBe(button.id);
        expect(region.hasAttribute('inert')).toBe(true);
        expect(body.getAttribute('hidden')).toBe('until-found');
        button.click();
        await settle(fixture);
        expect(button.getAttribute('aria-expanded')).toBe('true');
        expect(region.hasAttribute('inert')).toBe(false);
        expect(body.hasAttribute('hidden')).toBe(false);
        expect(query('#projects').getAttribute('data-state')).toBe('expanded');
        button.click();
        await settle(fixture);
        expect(button.getAttribute('aria-expanded')).toBe('false');
    });

    it('steps nested items in by level', async () => {
        await setup();
        expect(query('#home').style.getPropertyValue('--_level')).toBe('0');
        expect(query('#atlas').style.getPropertyValue('--_level')).toBe('1');
        expect(query('#archive').style.getPropertyValue('--_level')).toBe('1');
        expect(query('#old').style.getPropertyValue('--_level')).toBe('2');
        expect(query('#atlas').classList).toContain('duc-sidebar-item--nested');
    });

    it('opens the submenus that hold the active item, and tints a closed one', async () => {
        const { fixture, host } = await setup();
        host.current.set('old');
        await settle(fixture);
        expect(query('#projects > button').getAttribute('aria-expanded')).toBe('true');
        expect(query('#archive > button').getAttribute('aria-expanded')).toBe('true');
        expect(query('#projects > button').classList).not.toContain(
            'duc-sidebar-item--current-within'
        );
        query('#archive > button').click();
        await settle(fixture);
        expect(query('#archive > button').classList).toContain('duc-sidebar-item--current-within');
    });

    it('leaves a submenu closed when the config says so', async () => {
        const { fixture, host } = await setup([provideSidebarConfig({ expandCurrent: false })]);
        host.current.set('atlas');
        await settle(fixture);
        expect(query('#projects > button').getAttribute('aria-expanded')).toBe('false');
        expect(query('#projects > button').classList).toContain('duc-sidebar-item--current-within');
    });

    it('closes submenus in the rail, and expands the sidebar from one', async () => {
        const { fixture, host } = await setup();
        host.current.set('atlas');
        await settle(fixture);
        host.collapsed.set(true);
        await settle(fixture);
        const button = query('#projects > button');
        expect(query('#projects > .duc-sidebar-submenu__region').hasAttribute('inert')).toBe(true);
        expect(button.getAttribute('aria-expanded')).toBe('true');
        expect(button.classList).toContain('duc-sidebar-item--current-within');
        host.current.set('home');
        await settle(fixture);
        button.click();
        await settle(fixture);
        expect(host.sidebar().collapsed()).toBe(false);
        expect(host.collapsedChanges).toEqual([false]);
        expect(query('#projects > .duc-sidebar-submenu__region').hasAttribute('inert')).toBe(false);
    });

    it('warns of a submenu with no label', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        TestBed.configureTestingModule({ providers: [ANIMATIONS_OFF] });
        @Component({
            imports: [Sidebar, SidebarSubmenu],
            template: '<durusu-sidebar><durusu-sidebar-submenu /></durusu-sidebar>'
        })
        class Unnamed {}
        const fixture = TestBed.createComponent(Unnamed);
        await settle(fixture);
        expect(warn).toHaveBeenCalledWith(missingSubmenuLabelWarning(), expect.anything());
    });

    it('labels a group, and makes a collapsible one a button', async () => {
        const { fixture, host } = await setup();
        const label = query('#workspace .duc-sidebar-group__label');
        const body = query('#workspace .duc-sidebar-group__body');
        expect(label.tagName).toBe('DIV');
        expect(body.getAttribute('role')).toBe('group');
        expect(body.getAttribute('aria-labelledby')).toBe(label.id);
        host.collapsible.set(true);
        await settle(fixture);
        const toggle = query('#workspace .duc-sidebar-group__toggle');
        expect(toggle.tagName).toBe('BUTTON');
        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        expect(toggle.getAttribute('aria-controls')).toBe(body.id);
        toggle.click();
        await settle(fixture);
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        expect(query('#workspace .duc-sidebar-group__region').hasAttribute('inert')).toBe(true);
        // In the rail the label is gone, so the items show.
        host.collapsed.set(true);
        await settle(fixture);
        expect(query('#workspace .duc-sidebar-group__region').hasAttribute('inert')).toBe(false);
        expect(toggle.getAttribute('tabindex')).toBe('-1');
    });

    it('opens a collapsed group when an item inside becomes current', async () => {
        const { fixture, host } = await setup();
        host.collapsible.set(true);
        await settle(fixture);
        query('#workspace .duc-sidebar-group__toggle').click();
        await settle(fixture);
        host.current.set('atlas');
        await settle(fixture);
        expect(query('#workspace .duc-sidebar-group__toggle').getAttribute('aria-expanded')).toBe(
            'true'
        );
    });
});

describe('Sidebar keyboard', () => {
    it('moves between the rows in view with the arrows, Home and End', async () => {
        const { fixture } = await setup([provideSidebarConfig({ expandCurrent: false })]);
        const home = query('#home');
        home.focus();
        key(home, 'ArrowDown');
        expect(document.activeElement?.id).toBe('inbox');
        key(document.activeElement as HTMLElement, 'ArrowDown');
        expect(document.activeElement?.id).toBe('new');
        key(document.activeElement as HTMLElement, 'ArrowDown');
        // The closed submenu's items are skipped.
        expect(document.activeElement).toBe(query('#projects > button'));
        key(document.activeElement as HTMLElement, 'ArrowDown');
        expect(document.activeElement?.id).toBe('team');
        key(document.activeElement as HTMLElement, 'ArrowDown');
        expect(document.activeElement?.id).toBe('team');
        key(document.activeElement as HTMLElement, 'Home');
        expect(document.activeElement?.id).toBe('home');
        const event = key(home, 'End');
        expect(event.defaultPrevented).toBe(true);
        expect(document.activeElement?.id).toBe('team');
        key(document.activeElement as HTMLElement, 'ArrowUp');
        expect(document.activeElement).toBe(query('#projects > button'));
        fixture.detectChanges();
    });

    it('skips disabled items and leaves other keys alone', async () => {
        const { fixture, host } = await setup();
        host.disabled.set(true);
        await settle(fixture);
        query('#inbox').focus();
        key(query('#inbox'), 'ArrowDown');
        expect(document.activeElement).toBe(query('#projects > button'));
        expect(key(query('#inbox'), 'ArrowRight').defaultPrevented).toBe(false);
    });
});

@Component({
    selector: 'durusu-drawer-host',
    imports: [Sidebar, SidebarItem, SidebarRail, Drawer, DrawerContent],
    template: `
        <durusu-drawer [(open)]="open" position="start" [showCloseButton]="false" aria-label="Menu">
            <ng-template>
                <div drawerContent flush>
                    <durusu-sidebar id="phone-nav" collapsed collapsible="offcanvas">
                        <a sidebarItem id="phone-inbox" href="#inbox">Inbox</a>
                        <button sidebarItem id="phone-off" disabled>Off</button>
                        <button sidebarRail><span></span></button>
                    </durusu-sidebar>
                </div>
            </ng-template>
        </durusu-drawer>
    `
})
class DrawerHost {
    readonly open = signal(true);
}

async function inDrawer(
    providers: Provider[] = []
): Promise<{ fixture: ComponentFixture<DrawerHost>; host: DrawerHost }> {
    TestBed.configureTestingModule({ providers: [ANIMATIONS_OFF, ...providers] });
    const fixture = TestBed.createComponent(DrawerHost);
    document.body.appendChild(fixture.nativeElement);
    await settle(fixture);
    return { fixture, host: fixture.componentInstance };
}

describe('Sidebar in a drawer', () => {
    it('fills the drawer and never collapses', async () => {
        await inDrawer();
        const sidebar = query('.duc-drawer durusu-sidebar');
        expect(sidebar.classList).toContain('duc-sidebar--contained');
        expect(sidebar.getAttribute('data-collapsible')).toBe('none');
        expect(sidebar.getAttribute('data-state')).toBe('expanded');
        expect(sidebar.hasAttribute('inert')).toBe(false);
        expect(sidebar.querySelector('nav')?.getAttribute('aria-label')).toBe('Main');
    });

    it('closes the drawer as an item is chosen, but not a disabled one', async () => {
        const { fixture, host } = await inDrawer();
        query('#phone-off').click();
        await settle(fixture);
        expect(host.open()).toBe(true);
        query('#phone-inbox').click();
        await settle(fixture);
        await settle(fixture);
        expect(host.open()).toBe(false);
        expect(document.querySelector('.duc-drawer')).toBeNull();
    });

    it('keeps the drawer open as an item opens in a new tab', async () => {
        const { fixture, host } = await inDrawer();
        query('#phone-inbox').dispatchEvent(
            new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true })
        );
        await settle(fixture);
        await settle(fixture);
        expect(host.open()).toBe(true);
    });

    it('keeps the drawer open as an item is chosen when the config says so', async () => {
        const { fixture, host } = await inDrawer([
            provideSidebarConfig({ closeOnNavigation: false })
        ]);
        query('#phone-inbox').click();
        await settle(fixture);
        expect(host.open()).toBe(true);
    });
});

describe('Sidebar styles', () => {
    it('compiles, and uses only system tokens that exist', () => {
        const css = compile(resolve(here, 'sidebar.scss'), {
            loadPaths: [resolve(here, '../../../node_modules')]
        }).css;
        expect(css).toContain('.duc-sidebar--rail');
        expect(css).toContain('--durusu-sys-opacity-hover');
        expect(css).toContain('--durusu-sys-outline-subtle');
        expect(css).not.toMatch(/--durusu-sys-border/);
    });
});

@Component({
    selector: 'durusu-feature-host',
    imports: [
        Sidebar,
        SidebarLayout,
        SidebarItem,
        SidebarItemIcon,
        SidebarGroup,
        SidebarTrigger,
        SidebarRow,
        SidebarItemAction,
        SidebarGroupAction,
        SidebarRail
    ],
    template: `
        <durusu-sidebar-layout>
            <durusu-sidebar
                id="nav"
                [collapsible]="collapsible()"
                [variant]="variant()"
                [width]="width()"
                [openOnHover]="hover()"
                [(collapsed)]="collapsed"
            >
                <a sidebarItem id="home" href="#home"><span sidebarItemIcon>H</span> Home</a>
                <durusu-sidebar-group label="Chats" id="chats">
                    <button sidebarGroupAction id="new-chat" aria-label="New chat">+</button>
                    <div sidebarRow id="row">
                        <a sidebarItem id="chat" href="#chat">Roast schedule</a>
                        <button sidebarItemAction showOnHover id="delete" aria-label="Delete">
                            ×
                        </button>
                    </div>
                </durusu-sidebar-group>
                <button sidebarRail id="rail"><span></span></button>
            </durusu-sidebar>
            <main><button id="menu" sidebarTriggerFor aria-label="Menu">≡</button></main>
            <durusu-sidebar
                id="chat-panel"
                position="end"
                collapsible="offcanvas"
                aria-label="Chat"
            >
                <a sidebarItem href="#x">X</a>
            </durusu-sidebar>
        </durusu-sidebar-layout>
    `
})
class FeatureHost {
    readonly layout = viewChild.required(SidebarLayout);
    readonly collapsible = signal<SidebarCollapsible | undefined>(undefined);
    readonly variant = signal<SidebarVariant | undefined>(undefined);
    readonly width = signal<string | undefined>(undefined);
    readonly hover = signal(false);
    readonly collapsed = signal(false);
}

async function features(
    providers: Provider[] = []
): Promise<{ fixture: ComponentFixture<FeatureHost>; host: FeatureHost }> {
    TestBed.configureTestingModule({ providers: [ANIMATIONS_OFF, ...providers] });
    const fixture = TestBed.createComponent(FeatureHost);
    document.body.appendChild(fixture.nativeElement);
    await settle(fixture);
    return { fixture, host: fixture.componentInstance };
}

describe('Sidebar collapsing', () => {
    it('collapses to a rail by default, and says so', async () => {
        const { fixture, host } = await features();
        const nav = query('#nav');
        expect(nav.getAttribute('data-collapsible')).toBe('icon');
        host.collapsed.set(true);
        await settle(fixture);
        expect(nav.classList).toContain('duc-sidebar--rail');
        expect(query('#menu').getAttribute('aria-expanded')).toBe('false');
    });

    it('slides out of the layout offcanvas, out of reach', async () => {
        const { fixture, host } = await features();
        host.collapsible.set('offcanvas');
        await settle(fixture);
        query('#menu').click();
        await settle(fixture);
        const nav = query('#nav');
        expect(host.collapsed()).toBe(true);
        expect(nav.classList).toContain('duc-sidebar--offcanvas');
        expect(nav.classList).not.toContain('duc-sidebar--rail');
        expect(nav.hasAttribute('inert')).toBe(true);
        expect(nav.getAttribute('data-state')).toBe('collapsed');
        expect(query('#menu').getAttribute('aria-expanded')).toBe('false');
        query('#menu').click();
        await settle(fixture);
        expect(nav.hasAttribute('inert')).toBe(false);
        expect(query('#menu').getAttribute('aria-expanded')).toBe('true');
    });

    it('stays open inline when it is not collapsible', async () => {
        const { fixture, host } = await features();
        host.collapsible.set('none');
        await settle(fixture);
        query('#menu').click();
        await settle(fixture);
        expect(host.collapsed()).toBe(false);
        host.collapsed.set(true);
        await settle(fixture);
        expect(query('#nav').classList).not.toContain('duc-sidebar--rail');
        expect(query('#menu').getAttribute('aria-expanded')).toBe('true');
    });

    it('warns of an unknown collapsible or variant', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { fixture, host } = await features();
        host.collapsible.set('rail' as SidebarCollapsible);
        host.variant.set('card' as SidebarVariant);
        await settle(fixture);
        expect(warn).toHaveBeenCalledWith(
            '[durusu] collapsible ignored "rail". It accepts one of icon, offcanvas, none.'
        );
        expect(warn).toHaveBeenCalledWith(
            '[durusu] variant ignored "card". It accepts one of sidebar, floating, inset.'
        );
        expect(query('#nav').getAttribute('data-collapsible')).toBe('icon');
    });

    it('collapses and expands from its rail handle, out of the tab order', async () => {
        const { fixture, host } = await features();
        const rail = query('#rail');
        expect(rail.getAttribute('aria-label')).toBe('Toggle sidebar');
        expect(rail.getAttribute('tabindex')).toBe('-1');
        expect(rail.getAttribute('type')).toBe('button');
        expect(rail.parentElement?.classList).toContain('duc-sidebar__panel');
        rail.click();
        await settle(fixture);
        expect(host.collapsed()).toBe(true);
        rail.click();
        await settle(fixture);
        expect(host.collapsed()).toBe(false);
    });

    it('toggles by the configured shortcut', async () => {
        const { fixture, host } = await features([provideSidebarConfig({ shortcut: 'b' })]);
        const press = (init: KeyboardEventInit) => {
            const event = new KeyboardEvent('keydown', {
                key: 'b',
                bubbles: true,
                cancelable: true,
                ...init
            });
            document.body.dispatchEvent(event);
            return event;
        };
        expect(press({}).defaultPrevented).toBe(false);
        expect(press({ ctrlKey: true }).defaultPrevented).toBe(true);
        await settle(fixture);
        expect(host.collapsed()).toBe(true);
        press({ metaKey: true });
        await settle(fixture);
        expect(host.collapsed()).toBe(false);
    });

    it('toggles every sidebar by a shortcut they share, once however long it is held', async () => {
        const { fixture, host } = await features([provideSidebarConfig({ shortcut: 'b' })]);
        const press = (repeat: boolean) =>
            document.body.dispatchEvent(
                new KeyboardEvent('keydown', {
                    key: 'b',
                    ctrlKey: true,
                    repeat,
                    bubbles: true,
                    cancelable: true
                })
            );
        press(false);
        press(true);
        await settle(fixture);
        expect(
            host
                .layout()
                .sidebars()
                .map(sidebar => sidebar.collapsed())
        ).toEqual([true, true]);
        // One that never collapses leaves the keys to the browser.
        host.collapsible.set('none');
        fixture.destroy();
        expect(press(false)).toBe(true);
    });

    it('moves focus to a trigger outside as it slides out of the layout', async () => {
        const { fixture, host } = await features();
        host.collapsible.set('offcanvas');
        await settle(fixture);
        query('#home').focus();
        host.collapsed.set(true);
        await settle(fixture);
        expect(document.activeElement?.id).toBe('menu');
    });

    it('leaves focus alone outside it as it slides out', async () => {
        const { fixture, host } = await features();
        host.collapsible.set('offcanvas');
        await settle(fixture);
        query('#chat-panel a').focus();
        host.collapsed.set(true);
        await settle(fixture);
        expect(document.activeElement).toBe(query('#chat-panel a'));
    });

    it('moves focus from an action the rail hides to its item', async () => {
        const { fixture, host } = await features();
        query('#delete').focus();
        host.collapsed.set(true);
        await settle(fixture);
        expect(document.activeElement?.id).toBe('chat');
    });
});

describe('Sidebar opening on hover', () => {
    it('opens the rail over the page while the pointer rests on it', async () => {
        const { fixture, host } = await features();
        host.collapsed.set(true);
        host.hover.set(true);
        await settle(fixture);
        const nav = query('#nav');
        vi.useFakeTimers();
        try {
            nav.dispatchEvent(createPointerEvent('pointerenter'));
            vi.advanceTimersByTime(100);
            fixture.detectChanges();
            expect(nav.classList).not.toContain('duc-sidebar--peek');
            vi.advanceTimersByTime(100);
            fixture.detectChanges();
            expect(nav.classList).toContain('duc-sidebar--peek');
            expect(nav.classList).not.toContain('duc-sidebar--rail');
            // Still collapsed: the layout keeps the rail's room.
            expect(host.collapsed()).toBe(true);
            nav.dispatchEvent(createPointerEvent('pointerleave'));
            vi.advanceTimersByTime(350);
            fixture.detectChanges();
            expect(nav.classList).toContain('duc-sidebar--rail');
        } finally {
            vi.useRealTimers();
        }
    });

    it('stays a rail on hover unless asked', async () => {
        const { fixture, host } = await features();
        host.collapsed.set(true);
        await settle(fixture);
        vi.useFakeTimers();
        try {
            query('#nav').dispatchEvent(createPointerEvent('pointerenter'));
            vi.advanceTimersByTime(1000);
            fixture.detectChanges();
            expect(query('#nav').classList).toContain('duc-sidebar--rail');
        } finally {
            vi.useRealTimers();
        }
    });

    it('ignores a touch, which goes to a page rather than hovers', async () => {
        const { fixture, host } = await features();
        host.collapsed.set(true);
        host.hover.set(true);
        await settle(fixture);
        vi.useFakeTimers();
        try {
            query('#nav').dispatchEvent(
                createPointerEvent('pointerenter', 0, 0, { pointerType: 'touch' })
            );
            vi.advanceTimersByTime(1000);
            fixture.detectChanges();
            expect(query('#nav').classList).toContain('duc-sidebar--rail');
        } finally {
            vi.useRealTimers();
        }
    });

    it('closes by Escape, and as opening on hover is turned off', async () => {
        const { fixture, host } = await features([
            provideSidebarConfig({ openDelay: 0, closeDelay: 0 })
        ]);
        host.collapsed.set(true);
        host.hover.set(true);
        await settle(fixture);
        const nav = query('#nav');
        const hover = async () => {
            nav.dispatchEvent(createPointerEvent('pointerenter'));
            await new Promise(resolve => setTimeout(resolve, 5));
            await settle(fixture);
        };
        await hover();
        expect(nav.classList).toContain('duc-sidebar--peek');
        // Focus is elsewhere while the pointer holds it open.
        key(document.body, 'Escape');
        await settle(fixture);
        expect(nav.classList).toContain('duc-sidebar--rail');
        await hover();
        expect(nav.classList).toContain('duc-sidebar--peek');
        host.hover.set(false);
        await settle(fixture);
        expect(nav.classList).toContain('duc-sidebar--rail');
    });
});

describe('Sidebar looks and size', () => {
    it('takes a variant, and the layout raises the page beside an inset one', async () => {
        const { fixture, host } = await features();
        expect(query('#nav').classList).toContain('duc-sidebar--sidebar');
        host.variant.set('floating');
        await settle(fixture);
        expect(query('#nav').classList).toContain('duc-sidebar--floating');
        expect(query('durusu-sidebar-layout').classList).not.toContain('duc-sidebar-layout--inset');
        host.variant.set('inset');
        await settle(fixture);
        expect(query('#nav').getAttribute('data-variant')).toBe('inset');
        expect(query('durusu-sidebar-layout').classList).toContain('duc-sidebar-layout--inset');
    });

    it('sets its width', async () => {
        const { fixture, host } = await features();
        host.width.set('14rem');
        await settle(fixture);
        expect(query('#nav').style.getPropertyValue('--duc-sidebar-width')).toBe('14rem');
    });
});

describe('Sidebar layout and actions', () => {
    it('holds a sidebar on each side, and its trigger toggles the first', async () => {
        const { fixture, host } = await features();
        const layout = host.layout();
        expect(layout.sidebars().length).toBe(2);
        expect(query('#chat-panel').classList).toContain('duc-sidebar--end');
        expect(query('#menu').getAttribute('aria-controls')).toBe(query('#nav nav').id);
        fixture.detectChanges();
    });

    it("puts a group's action in its label row", async () => {
        await features();
        const action = query('#new-chat');
        expect(action.parentElement?.classList).toContain('duc-sidebar-group__header');
        expect(action.classList).toContain('duc-sidebar-group__action');
        expect(action.getAttribute('type')).toBe('button');
        expect(action.closest('[role="group"]')).toBeNull();
    });

    it("puts an item's action beside it in a row, shown on hover when asked", async () => {
        await features();
        const action = query('#delete');
        expect(query('#row').classList).toContain('duc-sidebar__row');
        expect(action.classList).toContain('duc-sidebar-item__action');
        expect(action.classList).toContain('duc-sidebar-action--on-hover');
        expect(action.getAttribute('type')).toBe('button');
        expect(query('#chat').contains(action)).toBe(false);
    });

    it('reaches item actions by Tab, not by the arrows', async () => {
        await features();
        query('#home').focus();
        key(query('#home'), 'ArrowDown');
        expect(document.activeElement?.id).toBe('chat');
    });

    it('moves on from the row of a focused action', async () => {
        await features();
        const action = query('#delete');
        action.focus();
        key(action, 'ArrowUp');
        expect(document.activeElement?.id).toBe('home');
        action.focus();
        // The last row: its own item.
        key(action, 'ArrowDown');
        expect(document.activeElement?.id).toBe('chat');
    });

    it('leaves the keys of another control in it to that control', async () => {
        await features();
        const search = document.createElement('input');
        query('#home').before(search);
        search.focus();
        for (const name of ['Home', 'End', 'ArrowDown']) key(search, name);
        expect(document.activeElement).toBe(search);
        const handled = new KeyboardEvent('keydown', {
            key: 'ArrowDown',
            bubbles: true,
            cancelable: true
        });
        handled.preventDefault();
        query('#home').focus();
        query('#home').dispatchEvent(handled);
        expect(document.activeElement?.id).toBe('home');
    });
});
