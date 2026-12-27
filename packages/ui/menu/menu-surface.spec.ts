// @vitest-environment jsdom

import { Component, Provider, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MotionService } from '@durusu/base/motion';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MenuModule } from './menu-module';
import { MenuPanel } from './menu-panel';
import { MenuWidth } from './menu-types';

/** Animations off, so that an open completes at the next render and a close at once. */
const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { animate: () => false, state: () => 'disabled', disabled: () => true }
};

/** Animations on, so that an open waits in `opening` for its transition. */
const ANIMATIONS_ON: Provider = {
    provide: MotionService,
    useValue: { animate: () => true, state: () => 'enabled', disabled: () => false }
};

@Component({
    selector: 'durusu-surface-host',
    template: `
        <div #bar id="bar">
            <button id="trigger" [menuTriggerFor]="menu" [menuOrigin]="useBar() ? bar : undefined">
                Options
            </button>
        </div>

        <durusu-menu
            #menu
            aria-label="Options"
            panelClass="app-menu"
            [position]="position()"
            [overlapTrigger]="overlap()"
            [width]="width()"
        >
            <button id="copy" menuItem (click)="clicked.push('copy')">
                <svg menuItemIcon id="copy-icon"></svg>
                Copy
                <kbd menuItemHint id="copy-hint">Ctrl C</kbd>
            </button>
            <button id="share" menuItem [menuTriggerFor]="share">Share</button>
            <a id="help" menuItem disabled href="#help" (click)="clicked.push('help')">Help</a>
            <durusu-menu-separator />
            <button id="delete" menuItem danger (click)="clicked.push('delete')">Delete</button>

            <durusu-menu #share aria-label="Share">
                <button id="email" menuItem [menuTriggerFor]="email">Email</button>
                <durusu-menu #email aria-label="Email">
                    <button id="work" menuItem [menuTriggerFor]="work">Work</button>
                    <durusu-menu #work aria-label="Work">
                        <button id="team" menuItem>Team</button>
                    </durusu-menu>
                </durusu-menu>
            </durusu-menu>
        </durusu-menu>
    `,
    imports: [MenuModule]
})
class SurfaceHost {
    readonly position = signal<'bottom' | 'top'>('bottom');
    readonly overlap = signal(false);
    readonly width = signal<MenuWidth | undefined>(undefined);
    readonly useBar = signal(false);
    readonly clicked: string[] = [];
}

let fixture: ComponentFixture<SurfaceHost>;

function setup(providers: Provider[] = [ANIMATIONS_OFF]): SurfaceHost {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [SurfaceHost], providers });
    fixture = TestBed.createComponent(SurfaceHost);
    render();
    return fixture.componentInstance;
}

function render(): void {
    fixture.detectChanges();
    TestBed.tick();
}

function byId(id: string): HTMLElement {
    const element = document.getElementById(id);
    if (!element) throw Error(`No #${id}`);
    return element;
}

/** The menus' outer boxes, the overlay panes' children. */
const menus = () => Array.from(document.querySelectorAll<HTMLElement>('.duc-menu'));

function menu(index = 0): HTMLElement {
    const found = menus()[index];
    if (!found) throw Error(`No menu ${index}`);
    return found;
}

function click(element: HTMLElement): void {
    element.click();
    render();
}

function key(target: Element, name: string): void {
    target.dispatchEvent(
        new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
    );
    render();
}

afterEach(() => {
    fixture?.destroy();
    document.body.replaceChildren();
    vi.restoreAllMocks();
});

describe('entry', () => {
    it('draws its open style from the start of the entry, so the fade runs', () => {
        TestBed.resetTestingModule();
        const panel = TestBed.createComponent(MenuPanel);
        const outer = () => (panel.nativeElement as HTMLElement).firstElementChild;
        panel.componentRef.setInput('phase', 'closed');
        panel.detectChanges();
        expect(outer()?.className).toBe('duc-menu duc-menu--bottom duc-menu--gap');

        // The style must apply from `opening`, or the entry would never transition.
        panel.componentRef.setInput('phase', 'opening');
        panel.detectChanges();
        expect(outer()?.classList).toContain('duc-menu--open');

        panel.componentRef.setInput('phase', 'closing');
        panel.detectChanges();
        expect(outer()?.classList).not.toContain('duc-menu--open');
        expect(outer()?.classList).toContain('duc-menu--leaving');
        panel.destroy();
    });

    it('opens with animations on', () => {
        setup([ANIMATIONS_ON]);
        click(byId('trigger'));
        render();
        expect(byId('trigger').getAttribute('aria-expanded')).toBe('true');
        expect(menu().classList).toContain('duc-menu--open');
    });

    it('marks the side it rises from', () => {
        const host = setup();
        click(byId('trigger'));
        expect(menu().classList).toContain('duc-menu--bottom');
        key(byId('copy'), 'Escape');

        host.position.set('top');
        render();
        click(byId('trigger'));
        expect(menu().classList).toContain('duc-menu--top');
    });
});

describe('overlay classes', () => {
    it('leaves the pane to the overlay and the caller, its own classes on its children', () => {
        setup();
        click(byId('trigger'));
        const pane = menu().closest<HTMLElement>('.dub-overlay__panel');
        if (!pane) throw Error('No pane');

        const ours = Array.from(pane.classList).filter(
            name => !name.startsWith('dub-overlay') && name !== 'app-menu'
        );
        expect(ours).toEqual([]);
        expect(pane.contains(menu())).toBe(true);
        expect(pane.classList).toContain('app-menu');
    });
});

describe('gap and width', () => {
    it('keeps the offset gap from its trigger, but not as a submenu', () => {
        setup();
        click(byId('trigger'));
        expect(menu(0).classList).toContain('duc-menu--gap');

        key(byId('copy'), 'ArrowDown');
        key(byId('share'), 'ArrowRight');
        expect(menu(1).classList).not.toContain('duc-menu--gap');
    });

    it('drops the gap over its trigger', () => {
        const host = setup();
        host.overlap.set(true);
        render();
        click(byId('trigger'));
        expect(menu().classList).not.toContain('duc-menu--gap');
    });

    it('is never narrower than its trigger', () => {
        setup();
        const trigger = byId('trigger');
        trigger.getBoundingClientRect = () =>
            ({ left: 0, top: 0, right: 300, bottom: 30, width: 300, height: 30 }) as DOMRect;
        click(trigger);

        expect(menu().style.getPropertyValue('--_duc-menu-trigger-width')).toBe('300px');
    });

    it('is the fixed width unless it is told to match its origin', () => {
        const host = setup();
        click(byId('trigger'));
        expect(menu().classList).not.toContain('duc-menu--origin-width');
        key(byId('copy'), 'Escape');

        host.width.set('origin');
        render();
        click(byId('trigger'));
        expect(menu().classList).toContain('duc-menu--origin-width');
    });

    it('takes its width from the origin it is given, not from the trigger', () => {
        const host = setup();
        const bar = byId('bar');
        bar.getBoundingClientRect = () =>
            ({ left: 0, top: 0, right: 420, bottom: 40, width: 420, height: 40 }) as DOMRect;
        byId('trigger').getBoundingClientRect = () =>
            ({ left: 380, top: 0, right: 420, bottom: 40, width: 40, height: 40 }) as DOMRect;
        host.useBar.set(true);
        render();
        click(byId('trigger'));

        expect(menu().style.getPropertyValue('--_duc-menu-trigger-width')).toBe('420px');
    });

    it('keeps up with its origin as its width changes while open', () => {
        let observed: Element | null = null;
        let notify: () => void = () => undefined;
        class FakeResizeObserver {
            constructor(callback: () => void) {
                notify = callback;
            }
            observe(target: Element): void {
                observed = target;
            }
            disconnect(): void {
                observed = null;
            }
        }
        vi.stubGlobal('ResizeObserver', FakeResizeObserver);
        setup();
        const trigger = byId('trigger');
        let width = 120;
        trigger.getBoundingClientRect = () =>
            ({ left: 0, top: 0, right: width, bottom: 30, width, height: 30 }) as DOMRect;
        click(trigger);
        expect(observed).toBe(trigger);

        width = 260;
        notify();
        expect(menu().style.getPropertyValue('--_duc-menu-trigger-width')).toBe('260px');

        key(byId('copy'), 'Escape');
        expect(observed).toBeNull();
        vi.unstubAllGlobals();
    });
});

describe('items', () => {
    it('put an icon first and a hint after the label, which type-ahead reads past', () => {
        setup();
        click(byId('trigger'));
        const copy = byId('copy');
        expect(copy.querySelector('.duc-menu__item-icon')?.contains(byId('copy-icon'))).toBe(true);
        expect(copy.querySelector('.duc-menu__item-hint')?.contains(byId('copy-hint'))).toBe(true);

        key(copy, 'ArrowDown');
        key(byId('share'), 'c');
        expect(document.activeElement?.id).toBe('copy');
    });

    it('show a destructive item in danger', () => {
        setup();
        click(byId('trigger'));
        expect(byId('delete').classList).toContain('duc-menu__item--danger');
        expect(byId('copy').classList).not.toContain('duc-menu__item--danger');
    });

    it('are buttons that submit nothing', () => {
        setup();
        click(byId('trigger'));
        expect(byId('copy').getAttribute('type')).toBe('button');
        expect(byId('help').hasAttribute('type')).toBe(false);
    });

    it('keep a disabled link from acting or closing the menu', () => {
        const host = setup();
        click(byId('trigger'));
        const help = byId('help');
        expect(help.getAttribute('aria-disabled')).toBe('true');
        expect(help.hasAttribute('disabled')).toBe(false);

        click(help);
        expect(host.clicked).toEqual([]);
        expect(menus()).toHaveLength(1);
    });
});

describe('submenu depth', () => {
    it('warns past the two levels the design system allows', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        setup();
        click(byId('trigger'));
        key(byId('copy'), 'ArrowDown');
        key(byId('share'), 'ArrowRight');
        key(byId('email'), 'ArrowRight');
        expect(warn).not.toHaveBeenCalled();

        key(byId('work'), 'ArrowRight');
        expect(menus()).toHaveLength(4);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('3 levels deep'));
    });
});
