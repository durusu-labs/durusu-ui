// @vitest-environment jsdom
//
// Animations are off, so an open completes at the next render and a close at once.

import {
    Component,
    Directive,
    inject,
    Injector,
    Provider,
    signal,
    TemplateRef,
    viewChild
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModalRef, ModalService } from '@durusu/base/modal';
import { MotionService } from '@durusu/base/motion';
import { emulateInert } from '@durusu/base/testing';
import { Drawer } from './drawer';
import { DrawerOptions, provideDrawerConfig, provideDrawerLabels } from './drawer-config';
import { offAxisLengthWarning } from './drawer-errors';
import {
    DrawerActions,
    DrawerClose,
    DrawerContent,
    DrawerFooter,
    DrawerHeader,
    DrawerTitle
} from './drawer-content';
import { DrawerContext, DrawerRef, injectDrawerData } from './drawer-ref';
import { DRAWER_FLOATING_INSET, DrawerService } from './drawer-service';
import { DrawerTrigger } from './drawer-trigger';

const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { animate: () => false, state: () => 'disabled', disabled: () => true }
};

interface CartData {
    items: number;
}

@Component({
    selector: 'durusu-cart-drawer',
    imports: [DrawerHeader, DrawerTitle, DrawerContent, DrawerActions, DrawerClose],
    template: `
        <header drawerHeader>
            <h2 drawerTitle>Cart</h2>
            <button id="close" drawerClose aria-label="Close">×</button>
        </header>
        <div drawerContent>
            <p id="count">{{ data.items }} items</p>
        </div>
        <div drawerActions align="start">
            <button id="keep" drawerClose>Keep shopping</button>
            <button id="checkout" [drawerClose]="'checkout'">Checkout</button>
        </div>
    `
})
class CartDrawer {
    readonly data = injectDrawerData<CartData>();
    readonly ref = inject<DrawerRef<string>>(DrawerRef);
}

@Component({
    selector: 'durusu-nav-drawer',
    imports: [DrawerTitle, DrawerContent, DrawerFooter, DrawerActions],
    template: `
        <h2 drawerTitle>Menu</h2>
        <nav drawerContent><a href="#inbox">Inbox</a></nav>
        <div drawerFooter>
            <span id="user">Ada Lovelace</span>
            <div drawerActions><button id="sign-out">Sign out</button></div>
        </div>
    `
})
class NavDrawer {}

@Component({
    selector: 'durusu-menu-drawer',
    imports: [DrawerHeader, DrawerTitle, DrawerContent],
    template: `
        <div drawerHeader><h2 drawerTitle>Menu</h2></div>
        <div drawerContent flush>
            <input id="search" type="search" aria-label="Search" />
            <ul id="menu">
                <li>Inbox</li>
            </ul>
        </div>
    `
})
class MenuDrawer {}

/** Whether `ToggledCloseDrawer` puts a close button in its header. */
const headerClose = signal(true);

@Component({
    selector: 'durusu-toggled-close-drawer',
    imports: [DrawerHeader, DrawerTitle, DrawerClose],
    template: `
        <div drawerHeader>
            <h2 drawerTitle>Notes</h2>
            @if (headerClose()) {
                <button id="own-close" drawerClose aria-label="Close">×</button>
            }
        </div>
    `
})
class ToggledCloseDrawer {
    protected readonly headerClose = headerClose;
}

/** Exposes the injector of the element it sits on. */
@Directive({ selector: '[injectorProbe]' })
class InjectorProbe {
    readonly injector = inject(Injector);
}

@Component({
    selector: 'durusu-drawer-test-host',
    imports: [InjectorProbe, DrawerTitle, DrawerTrigger, Drawer],
    template: `
        <button id="opener">Open</button>
        <button
            id="filters-trigger"
            [drawerTriggerFor]="filters"
            [drawerTriggerOptions]="{ position: 'start', data: 'Shoes' }"
            (drawerClosed)="closedWith.push($event)"
        >
            Filters
        </button>
        <button
            id="side-trigger"
            [drawerTriggerFor]="filters"
            [drawerTriggerOptions]="{ modal: false, data: 'Hats' }"
        >
            Side
        </button>
        @if (showTrigger()) {
            <button id="doomed" [drawerTriggerFor]="filters">Doomed</button>
        }
        <ng-template #filters let-category let-ref="drawerRef">
            <h2 drawerTitle>Filter {{ category }}</h2>
            <button id="apply" (click)="ref.close('applied')">Apply</button>
        </ng-template>

        <button id="details-trigger" [drawerTriggerFor]="details">Details</button>
        <durusu-drawer
            #details
            [(open)]="detailsOpen"
            position="bottom"
            data="Order 42"
            (closed)="detailsClosedWith.push($event)"
        >
            <ng-template let-order let-ref="drawerRef">
                <h2 drawerTitle>{{ order }}</h2>
                <button id="done" (click)="ref.close('done')">Done</button>
            </ng-template>
        </durusu-drawer>

        <div dir="rtl"><span injectorProbe></span></div>
    `
})
class DrawerTestHost {
    readonly drawers = inject(DrawerService);
    readonly modals = inject(ModalService);
    readonly rtl = viewChild.required(InjectorProbe);
    readonly filters = viewChild.required<TemplateRef<DrawerContext<string, string>>>('filters');
    readonly showTrigger = signal(true);
    readonly detailsOpen = signal(false);
    readonly closedWith: unknown[] = [];
    readonly detailsClosedWith: unknown[] = [];
}

let fixture: ComponentFixture<DrawerTestHost>;
let host: DrawerTestHost;

function render(): void {
    fixture.detectChanges();
    TestBed.tick();
}

/** Settles the promises a close resolves, and renders what they changed. */
async function settle(): Promise<void> {
    for (let tick = 0; tick < 3; tick++) await Promise.resolve();
    render();
}

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
    const element = document.getElementById(id);
    if (!element) throw Error(`No #${id}`);
    return element as T;
}

const drawers = () => [...document.querySelectorAll<HTMLElement>('.duc-drawer')];
const drawerHost = () => {
    const found = document.querySelector<HTMLElement>('.duc-drawer');
    if (!found) throw Error('No drawer');
    return found;
};
const pane = () => {
    const found = drawerHost().parentElement;
    if (!found) throw Error('No pane');
    return found;
};
const inert = () => fixture.nativeElement.closest('[inert]') !== null;

function keydown(key: string, target: Element = document.body, shiftKey = false): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    render();
    return event;
}

function openCart(options: DrawerOptions<CartData> = {}): DrawerRef<string> {
    const ref = host.drawers.open<string, CartData>(CartDrawer, {
        data: { items: 3 },
        ...options
    });
    render();
    return ref;
}

function setup(providers: Provider[] = []): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
        imports: [DrawerTestHost],
        providers: [ANIMATIONS_OFF, ...providers]
    });
    fixture = TestBed.createComponent(DrawerTestHost);
    host = fixture.componentInstance;
    render();
}

let undoInert: () => void = () => undefined;
beforeAll(() => (undoInert = emulateInert()));
afterAll(() => undoInert());

beforeEach(() => setup());

afterEach(() => {
    host.modals.closeAll();
    render();
    fixture.destroy();
    vi.restoreAllMocks();
});

describe('DrawerService', () => {
    it('opens a modal dialog at the end edge, with its data', () => {
        openCart();
        const drawer = drawers()[0];
        expect(drawer?.getAttribute('role')).toBe('dialog');
        expect(drawer?.getAttribute('aria-modal')).toBe('true');
        expect(drawerHost().classList).toContain('duc-drawer--end');
        expect(byId('count').textContent).toBe('3 items');
    });

    it('is named by its title, and classes its parts as a drawer', () => {
        openCart();
        const title = document.querySelector('h2');
        expect(title?.classList).toContain('duc-drawer__title');
        expect(title?.classList).not.toContain('duc-dialog__title');
        expect(drawers()[0]?.getAttribute('aria-labelledby')).toBe(title?.id);
        expect(document.querySelector('header')?.classList).toContain('duc-drawer__header');
        expect(document.querySelector('.duc-drawer__content')).not.toBeNull();
        expect(document.querySelector('.duc-drawer__actions--align-start')).not.toBeNull();
    });

    it('pins a footer below the content, holding a user card and actions', () => {
        host.drawers.open(NavDrawer, { position: 'start' });
        render();
        const footer = document.querySelector('.duc-drawer__footer');
        expect(footer?.contains(byId('user'))).toBe(true);
        expect(footer?.querySelector('.duc-drawer__actions')).not.toBeNull();
        expect(document.querySelector('.duc-drawer__content')?.nextElementSibling).toBe(footer);
    });

    it('sits flush by default, and floats off the edges when asked', () => {
        const ref = openCart();
        expect(drawerHost().classList).not.toContain('duc-drawer--floating');
        expect(pane().style.height).toBe('100%');
        ref.close();
        render();
        openCart({ floating: true });
        expect(drawerHost().classList).toContain('duc-drawer--floating');
        // The overlay places the pane by the inset token, which the pane resolves.
        expect(pane().style.height).toBe(`calc(100% - 2 * ${DRAWER_FLOATING_INSET})`);
        expect(pane().className).toBe('dub-overlay__panel');
    });

    it('slides from the edge it is given', () => {
        for (const position of ['start', 'top', 'bottom'] as const) {
            const ref = openCart({ position });
            expect(drawerHost().classList).toContain(`duc-drawer--${position}`);
            ref.close();
            render();
        }
    });

    it('takes a width at the sides and a height at the top or bottom, which the pane fits', () => {
        // Unsized, it takes the theme's tokens, and the pane fits it.
        const unsized = openCart();
        expect(drawerHost().style.getPropertyValue('--_duc-drawer-size')).toBe('');
        expect(pane().style.width).toBe('');
        unsized.close();
        render();
        const side = openCart({ position: 'start', width: '30rem' });
        expect(drawerHost().style.getPropertyValue('--_duc-drawer-size')).toBe('30rem');
        expect(pane().style.width).toBe('');
        expect(pane().style.height).toBe('100%');
        side.close();
        render();
        openCart({ position: 'bottom', height: '50vh' });
        expect(drawerHost().style.getPropertyValue('--_duc-drawer-size')).toBe('50vh');
        expect(pane().style.width).toBe('100%');
    });

    it('ignores a length across the axis it slides on, with a warning', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const side = openCart({ position: 'end', height: '50vh' });
        expect(drawerHost().style.getPropertyValue('--_duc-drawer-size')).toBe('');
        expect(warn).toHaveBeenCalledWith(offAxisLengthWarning('height', 'end'));
        side.close();
        render();
        warn.mockClear();
        openCart({ position: 'top', width: '30rem' });
        expect(drawerHost().style.getPropertyValue('--_duc-drawer-size')).toBe('');
        expect(warn).toHaveBeenCalledWith(offAxisLengthWarning('width', 'top'));
        warn.mockRestore();
    });

    it('has its edge class in place before anything reads layout', () => {
        // The surface must rest off-screen at the first style, which the scroll block measures.
        let classesAtFirstRead: string | null = null;
        Object.defineProperty(document.documentElement, 'clientWidth', {
            configurable: true,
            get: () => {
                const found = document.querySelector('.duc-drawer');
                classesAtFirstRead ??= found ? found.className : null;
                return 1000;
            }
        });
        openCart();
        expect(classesAtFirstRead).toContain('duc-drawer--end');
        delete (document.documentElement as { clientWidth?: number }).clientWidth;
    });

    it('leaves the overlay’s pane and scrim their own classes, and the caller’s', () => {
        openCart({ backdropClass: 'frosted', panelClass: 'inspector' });
        const scrim = document.querySelector('.dub-overlay__backdrop');
        // Motion is off here, so the scrim shows at once, `--visible` from the start.
        expect(scrim?.className).toBe(
            'dub-overlay__backdrop dub-overlay__backdrop--dim frosted dub-overlay__backdrop--visible'
        );
        // The scrim sits just before the pane, which is how the stylesheet reaches it.
        expect(scrim?.nextElementSibling).toBe(pane());
        expect(pane().className).toBe('dub-overlay__panel inspector');
    });

    it('draws a close button that asks the guard, as Escape does', async () => {
        const ref = host.drawers.open(NavDrawer, { canDismiss: false });
        render();
        const surface = document.querySelector('.duc-drawer__surface');
        const close = document.querySelector<HTMLButtonElement>('.duc-drawer__close');
        expect(surface?.classList).toContain('duc-drawer__surface--closable');
        expect(close?.getAttribute('aria-label')).toBe('Close');
        expect(close?.type).toBe('button');
        // The same medium text Button the dialog draws.
        expect(close?.classList).toContain('duc-button--text');
        // Last in the tab order, so that focus starts in the content.
        expect(Array.from(surface?.querySelectorAll('button, a[href]') ?? []).pop()).toBe(close);
        close?.click();
        render();
        expect(drawers().length).toBe(1);
        ref.canDismiss = true;
        close?.click();
        render();
        expect(await ref.closed).toBeUndefined();
        expect(drawers().length).toBe(0);
    });

    it('leaves its close button out for a close in the header', () => {
        openCart();
        expect(document.querySelector('.duc-drawer__close')).toBeNull();
        expect(document.querySelector('.duc-drawer__surface--closable')).toBeNull();
        expect(byId('close').closest('.duc-drawer__header')).not.toBeNull();
    });

    it('draws its close button again when the header’s leaves', () => {
        headerClose.set(true);
        host.drawers.open(ToggledCloseDrawer);
        render();
        expect(document.querySelector('.duc-drawer__close')).toBeNull();
        headerClose.set(false);
        render();
        expect(document.querySelector('.duc-drawer__close')).not.toBeNull();
        headerClose.set(true);
        render();
        expect(document.querySelector('.duc-drawer__close')).toBeNull();
    });

    it('leaves its close button out, or names it, as asked', () => {
        host.drawers.open(NavDrawer, { showCloseButton: false });
        render();
        expect(document.querySelector('.duc-drawer__close')).toBeNull();
        host.modals.closeAll();
        render();
        setup([provideDrawerLabels({ close: 'Fermer' })]);
        host.drawers.open(NavDrawer, { injector: host.rtl().injector });
        render();
        expect(document.querySelector('.duc-drawer__close')?.getAttribute('aria-label')).toBe(
            'Fermer'
        );
    });

    it('lays a flush content out as a column that pads and scrolls nothing itself', () => {
        host.drawers.open(MenuDrawer);
        render();
        const content = document.querySelector('.duc-drawer__content');
        expect(content?.classList).toContain('duc-drawer__content--flush');
        expect(content?.contains(byId('search'))).toBe(true);
        expect(content?.contains(byId('menu'))).toBe(true);
        host.modals.closeAll();
        render();
        openCart();
        expect(document.querySelector('.duc-drawer__content--flush')).toBeNull();
    });

    it('closes with a result', async () => {
        const ref = openCart();
        byId('checkout').click();
        render();
        expect(await ref.closed).toBe('checkout');
        expect(drawers().length).toBe(0);
    });

    it('keeps the dialog contract: inert page, Escape, the scrim, the guard', () => {
        const opener = byId('opener');
        opener.focus();
        const ref = openCart({ canDismiss: false });
        expect(inert()).toBe(true);
        keydown('Escape');
        document.querySelector<HTMLElement>('.dub-overlay__backdrop')?.click();
        render();
        expect(drawers().length).toBe(1);
        ref.canDismiss = true;
        keydown('Escape');
        expect(drawers().length).toBe(0);
        expect(inert()).toBe(false);
        expect(document.activeElement).toBe(opener);
    });

    it('reads its defaults from the injector it opens with', () => {
        setup([provideDrawerConfig({ position: 'start' })]);
        openCart();
        expect(drawerHost().classList).toContain('duc-drawer--start');
    });

    it('takes the direction of where it opened', () => {
        openCart({ injector: host.rtl().injector });
        expect(pane().getAttribute('dir')).toBe('rtl');
    });

    it('stacks a drawer opened from it, which Escape closes first', () => {
        openCart();
        openCart({ position: 'start' });
        expect(drawers().length).toBe(2);
        keydown('Escape');
        expect(drawers().length).toBe(1);
        expect(drawerHost().classList).toContain('duc-drawer--end');
    });

    it('closes every drawer with closeAll', () => {
        openCart();
        openCart({ position: 'start' });
        host.drawers.closeAll();
        render();
        expect(drawers().length).toBe(0);
    });

    it('hands out the engine’s ref, which every modal surface shares', () => {
        const ref = openCart();
        expect(DrawerRef).toBe(ModalRef);
        expect(ref).toBeInstanceOf(ModalRef);
    });
});

describe('DrawerService, not modal', () => {
    it('is a complementary region beside a page that stays in use', () => {
        openCart({ modal: false });
        const drawer = drawers()[0];
        expect(drawer?.getAttribute('role')).toBe('complementary');
        expect(drawer?.hasAttribute('aria-modal')).toBe(false);
        expect(drawer?.getAttribute('aria-labelledby')).toBe(document.querySelector('h2')?.id);
        expect(inert()).toBe(false);
        expect(document.querySelector('.dub-overlay__backdrop')).toBeNull();
    });

    it('lets Tab leave', () => {
        openCart({ modal: false });
        const last = byId('checkout');
        last.focus();
        expect(keydown('Tab', last).defaultPrevented).toBe(false);
    });

    it('closes on Escape only while focus is inside', () => {
        openCart({ modal: false });
        byId('opener').focus();
        keydown('Escape', byId('opener'));
        expect(drawers().length).toBe(1);
        const inside = byId('keep');
        inside.focus();
        keydown('Escape', inside);
        expect(drawers().length).toBe(0);
    });
});

describe('DrawerTrigger', () => {
    it('opens its template with the options, and reflects the state', async () => {
        const trigger = byId('filters-trigger');
        expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        trigger.focus();
        trigger.click();
        render();
        expect(drawerHost().classList).toContain('duc-drawer--start');
        expect(document.querySelector('h2')?.textContent).toBe('Filter Shoes');
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(trigger.getAttribute('aria-controls')).toBe(drawers()[0]?.id);

        byId('apply').click();
        render();
        await settle();
        expect(host.closedWith).toEqual(['applied']);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(trigger.hasAttribute('aria-controls')).toBe(false);
        expect(document.activeElement).toBe(trigger);
    });

    it('toggles a drawer that is not modal, as a disclosure', async () => {
        const trigger = byId('side-trigger');
        expect(trigger.hasAttribute('aria-haspopup')).toBe(false);
        trigger.click();
        render();
        expect(document.querySelector('h2')?.textContent).toBe('Filter Hats');
        trigger.click();
        render();
        await settle();
        expect(drawers().length).toBe(0);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
    });

    it('closes its drawer when it is destroyed, emitting nothing', async () => {
        byId('doomed').click();
        render();
        expect(drawers().length).toBe(1);
        host.showTrigger.set(false);
        render();
        await settle();
        expect(drawers().length).toBe(0);
        expect(host.closedWith).toEqual([]);
    });
});

describe('Drawer', () => {
    it('opens from a trigger, with its inputs, and closes back to open = false', async () => {
        const trigger = byId('details-trigger');
        expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
        trigger.click();
        render();
        expect(host.detailsOpen()).toBe(true);
        expect(drawerHost().classList).toContain('duc-drawer--bottom');
        expect(document.querySelector('h2')?.textContent).toBe('Order 42');
        expect(trigger.getAttribute('aria-controls')).toBe(drawers()[0]?.id);

        byId('done').click();
        render();
        await settle();
        expect(host.detailsOpen()).toBe(false);
        expect(host.detailsClosedWith).toEqual(['done']);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
    });

    it('opens and closes with its open model', async () => {
        host.detailsOpen.set(true);
        render();
        expect(drawers().length).toBe(1);
        host.detailsOpen.set(false);
        render();
        await settle();
        expect(drawers().length).toBe(0);
        expect(host.detailsClosedWith).toEqual([undefined]);
    });
});

describe('the drawer stylesheet', () => {
    const here = (path: string) => resolve(dirname(fileURLToPath(import.meta.url)), path);
    let css = '';

    beforeAll(() => {
        css = compile(here('./drawer.scss'), {
            loadPaths: [here('../../../node_modules'), here('..')]
        }).css;
    });

    it('lets the service write the inset token inline as the theme writes it, with no private copy', () => {
        const slots = compileString(
            `@use '@durusu/theming/component';
            @use 'drawer/drawer-tokens';
            .inset { slot: component.slot(inset, drawer-tokens.all-tokens(), drawer); }`,
            { loadPaths: [here('../../../node_modules'), here('..')] }
        ).css;
        expect(slots).toContain(`slot: ${DRAWER_FLOATING_INSET};`);
        expect(css).not.toContain('--_duc-drawer-inset');
    });

    it('draws the one scrollbar: greyed at rest, stronger over the area, muted ink on the thumb', () => {
        const thumb = `var(--duc-scrollbar-thumb-color, color-mix(in oklch, var(--durusu-sys-on-surface) 18%, transparent))`;
        expect(css).toContain(`.duc-drawer__content::-webkit-scrollbar-thumb {`);
        expect(css).toContain(`background-color: ${thumb};`);
        expect(css).toContain(
            `.duc-drawer__content:hover::-webkit-scrollbar-thumb {\n      background-color: var(--duc-scrollbar-hover-thumb-color, color-mix(in oklch, var(--durusu-sys-on-surface) 40%, transparent));`
        );
        expect(css).toContain(
            'background-color: var(--duc-scrollbar-active-thumb-color, var(--durusu-sys-on-surface-muted))'
        );
        expect(css).toMatch(
            /@supports not selector\(::-webkit-scrollbar\) \{[^@]*scrollbar-width: thin;/
        );
    });
});
