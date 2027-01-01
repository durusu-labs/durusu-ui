// @vitest-environment jsdom

import { Component, Provider, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { MotionService } from '@durusu/base/motion';
import { Color, Size } from '@durusu/ui/common';
import { MenuCloseReason } from '@durusu/ui/menu';
import { SplitButton } from './split-button';
import { provideSplitButtonConfig, provideSplitButtonLabels } from './split-button-config';
import {
    unmatchedSplitButtonValueWarning,
    unsupportedAppearanceWarning
} from './split-button-errors';
import { SplitButtonAppearance, SplitButtonType } from './split-button-types';
import { SplitButtonModule } from './split-button-module';

// Keyed by the type, so a value added there must be added here.
const SPLIT_BUTTON_APPEARANCES = Object.keys({
    filled: 0,
    tonal: 0,
    raised: 0,
    outlined: 0
} satisfies Record<SplitButtonAppearance, 0>) as SplitButtonAppearance[];

/** Motion service with animations off, so opens and closes complete at once. */
const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { animate: () => false, state: () => 'disabled', disabled: () => true }
};

@Component({
    selector: 'durusu-host',
    imports: [SplitButtonModule],
    template: `
        <durusu-split-button
            #split="durusuSplitButton"
            [appearance]="appearance()"
            [color]="color()"
            [size]="size()"
            [type]="type()"
            [disabled]="disabled()"
            [menuDisabled]="menuDisabled()"
            [loading]="loading()"
            [disabledInteractive]="disabledInteractive()"
            [menuLabel]="menuLabel()"
            (action)="actions = actions + 1"
        >
            @if (icon()) {
                <svg id="icon" viewBox="0 0 16 16"><path d="M2 2h12v12H2z" /></svg>
            }
            Save
            <durusu-menu aria-label="Save options" (closed)="reasons.push($event)">
                <button id="draft" menuItem (click)="chosen.push('draft')">Save as draft</button>
                <button id="template" menuItem (click)="chosen.push('template')">
                    Save as template
                </button>
            </durusu-menu>
        </durusu-split-button>
        <button id="outside">Outside</button>
    `
})
class Host {
    readonly split = viewChild.required<SplitButton>('split');

    readonly appearance = signal<SplitButtonAppearance | undefined>(undefined);
    readonly color = signal<Color | undefined>(undefined);
    readonly size = signal<Size | undefined>(undefined);
    readonly type = signal<SplitButtonType>('button');
    readonly disabled = signal(false);
    readonly menuDisabled = signal(false);
    readonly loading = signal(false);
    readonly disabledInteractive = signal<boolean | undefined>(undefined);
    readonly menuLabel = signal<string | undefined>(undefined);
    readonly icon = signal(false);

    actions = 0;
    readonly chosen: string[] = [];
    readonly reasons: MenuCloseReason[] = [];
}

/** Split button in a form, to see which half submits it. */
@Component({
    selector: 'durusu-in-form',
    imports: [SplitButton, SplitButtonModule],
    template: `
        <form (submit)="$event.preventDefault(); submits = submits + 1">
            <durusu-split-button type="submit">
                Publish
                <durusu-menu aria-label="Publish options">
                    <button menuItem>Schedule</button>
                </durusu-menu>
            </durusu-split-button>
        </form>
    `
})
class InForm {
    submits = 0;
}

afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

let fixture: ComponentFixture<Host>;
let host: Host;

function render(providers: Provider[] = []): void {
    TestBed.configureTestingModule({ providers: [ANIMATIONS_OFF, ...providers] });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
}

function update(change: () => void): void {
    change();
    fixture.detectChanges();
}

const root = () => document.querySelector<HTMLElement>('durusu-split-button') as HTMLElement;
const group = () => root().querySelector<HTMLElement>('durusu-button-group') as HTMLElement;
const action = () =>
    root().querySelector<HTMLButtonElement>('.duc-split-button__action') as HTMLButtonElement;
const menuButton = () =>
    root().querySelector<HTMLButtonElement>('.duc-split-button__menu') as HTMLButtonElement;
const item = (id: string) => document.getElementById(id);

function click(element: HTMLElement): void {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    fixture.detectChanges();
}

function key(element: HTMLElement, name: string): void {
    element.dispatchEvent(
        new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
    );
    fixture.detectChanges();
}

describe('SplitButton', () => {
    describe('anatomy', () => {
        it('renders an action button and a menu button, joined in one host', () => {
            render();
            expect(root().classList).toContain('duc-split-button');
            expect(action().tagName).toBe('BUTTON');
            expect(menuButton().tagName).toBe('BUTTON');
            expect(action().nextElementSibling).toBe(menuButton());
            expect(action().textContent?.trim()).toBe('Save');
        });

        it('makes both halves buttons of the button system', () => {
            render();
            expect(action().classList).toContain('duc-button');
            expect(menuButton().classList).toContain('duc-button');
            expect(menuButton().classList).toContain('duc-button--icon');
        });

        it('defaults to a filled, medium, primary pair', () => {
            render();
            expect(group().classList).toContain('duc-button-group--filled');
            expect(root().classList).toContain('duc-split-button--medium');
            for (const half of [action(), menuButton()]) {
                expect(half.classList).toContain('duc-button--filled');
                expect(half.classList).toContain('duc-button--medium');
                // Primary is baked in: no modifier.
                expect(half.className).not.toMatch(/duc-button--(secondary|danger)/);
            }
        });

        it('gives both halves the appearance, colour and size', () => {
            render();
            update(() => {
                host.appearance.set('outlined');
                host.color.set('danger');
                host.size.set('small');
            });
            expect(group().classList).toContain('duc-button-group--outlined');
            expect(root().classList).toContain('duc-split-button--small');
            for (const half of [action(), menuButton()]) {
                expect(half.classList).toContain('duc-button--outlined');
                expect(half.classList).toContain('duc-button--danger');
                expect(half.classList).toContain('duc-button--small');
            }
        });

        it('takes filled, tonal, raised and outlined, and no text', () => {
            expect(SPLIT_BUTTON_APPEARANCES).toEqual(['filled', 'tonal', 'raised', 'outlined']);
            render();
            for (const appearance of SPLIT_BUTTON_APPEARANCES) {
                update(() => host.appearance.set(appearance));
                expect(group().classList).toContain(`duc-button-group--${appearance}`);
                expect(menuButton().classList).toContain(`duc-button--${appearance}`);
            }
        });

        it('warns of a text appearance, and uses the config’s instead', () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            render();
            // From an untyped template: the type has no text.
            update(() => host.appearance.set('text' as SplitButtonAppearance));
            expect(warn).toHaveBeenCalledWith(
                unsupportedAppearanceWarning('text', 'filled', SPLIT_BUTTON_APPEARANCES)
            );
            expect(group().classList).toContain('duc-button-group--filled');
            expect(group().classList).not.toContain('duc-button-group--text');
            for (const half of [action(), menuButton()]) {
                expect(half.classList).toContain('duc-button--filled');
                expect(half.classList).not.toContain('duc-button--text');
            }
        });

        it('falls back to the configured appearance', () => {
            vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            render([provideSplitButtonConfig({ appearance: 'outlined' })]);
            update(() => host.appearance.set('text' as SplitButtonAppearance));
            expect(group().classList).toContain('duc-button-group--outlined');
        });

        it('falls back to filled when the config itself names text', () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            render([provideSplitButtonConfig({ appearance: 'text' as SplitButtonAppearance })]);
            expect(group().classList).toContain('duc-button-group--filled');
            expect(warn).toHaveBeenCalledWith(
                unsupportedAppearanceWarning('text', 'filled', SPLIT_BUTTON_APPEARANCES)
            );
        });

        it('names the warning’s way out', () => {
            const message = unsupportedAppearanceWarning(
                'text',
                'filled',
                SPLIT_BUTTON_APPEARANCES
            );
            expect(message).toContain('filled, tonal, raised, outlined');
            expect(message).toContain('text button that opens a menu');
        });

        it('writes no radius modifier: the corner is the button’s border-radius token', () => {
            render();
            expect(root().className).not.toMatch(/--radius-/);
        });

        it('hands a projected icon to the action, ahead of its label', () => {
            render();
            update(() => host.icon.set(true));
            const icon = item('icon');
            expect(icon?.parentElement).toBe(action());
            expect(action().firstElementChild).toBe(icon);
        });

        it('keeps the menu out of the action button', () => {
            render();
            expect(action().querySelector('durusu-menu')).toBeNull();
            expect(action().textContent).not.toContain('Save as draft');
        });

        it('draws a chevron that assistive technology skips', () => {
            render();
            const chevron = menuButton().querySelector('svg');
            expect(chevron?.classList).toContain('duc-split-button__chevron');
            expect(chevron?.getAttribute('aria-hidden')).toBe('true');
        });
    });

    describe('the menu button pattern', () => {
        it('marks the menu button as one that opens a menu, closed', () => {
            render();
            expect(menuButton().getAttribute('aria-haspopup')).toBe('menu');
            expect(menuButton().getAttribute('aria-expanded')).toBe('false');
            expect(menuButton().getAttribute('type')).toBe('button');
        });

        it('names the menu button "More options" by default', () => {
            render();
            expect(menuButton().getAttribute('aria-label')).toBe('More options');
        });

        it('names it with menuLabel', () => {
            render();
            update(() => host.menuLabel.set('More save options'));
            expect(menuButton().getAttribute('aria-label')).toBe('More save options');
        });

        it('names it from the config', () => {
            render([provideSplitButtonLabels({ menu: 'Other actions' })]);
            expect(menuButton().getAttribute('aria-label')).toBe('Other actions');
        });

        it('warns of no unnamed button', () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            render();
            expect(warn.mock.calls.map(call => String(call[0]))).toEqual([]);
        });

        it('opens the menu on a click, and points at it', () => {
            render();
            click(menuButton());
            expect(menuButton().getAttribute('aria-expanded')).toBe('true');
            const menu = document.querySelector('[role="menu"]');
            expect(menu).not.toBeNull();
            expect(menuButton().getAttribute('aria-controls')).toBe(menu?.id);
            expect(menu?.getAttribute('aria-label')).toBe('Save options');
            expect(item('draft')).not.toBeNull();
        });

        it('makes the menu as wide as the whole split button, not the chevron', () => {
            render();
            root().getBoundingClientRect = () =>
                ({ left: 100, top: 0, right: 260, bottom: 36, width: 160, height: 36 }) as DOMRect;
            menuButton().getBoundingClientRect = () =>
                ({ left: 224, top: 0, right: 260, bottom: 36, width: 36, height: 36 }) as DOMRect;
            click(menuButton());
            const panel = document.querySelector<HTMLElement>('.duc-menu');
            expect(panel?.classList).toContain('duc-menu--origin-width');
            expect(panel?.style.getPropertyValue('--_duc-menu-trigger-width')).toBe('160px');
        });

        it('opens with ArrowDown and focuses the first item', () => {
            render();
            menuButton().focus();
            key(menuButton(), 'ArrowDown');
            fixture.detectChanges();
            expect(document.activeElement).toBe(item('draft'));
        });

        it('opens with ArrowUp and focuses the last item', () => {
            render();
            menuButton().focus();
            key(menuButton(), 'ArrowUp');
            fixture.detectChanges();
            expect(document.activeElement).toBe(item('template'));
        });

        it('closes on a choice, runs it, and does not run the action', () => {
            render();
            click(menuButton());
            click(item('draft') as HTMLElement);
            expect(host.chosen).toEqual(['draft']);
            expect(host.actions).toBe(0);
            expect(host.reasons).toEqual(['click']);
            expect(menuButton().getAttribute('aria-expanded')).toBe('false');
        });

        it('closes on Escape and gives focus back to the menu button', () => {
            render();
            menuButton().focus();
            key(menuButton(), 'ArrowDown');
            key(item('draft') as HTMLElement, 'Escape');
            expect(menuButton().getAttribute('aria-expanded')).toBe('false');
            expect(document.activeElement).toBe(menuButton());
            expect(host.reasons).toEqual(['escape']);
        });
    });

    describe('the action', () => {
        it('emits action when the action button is pressed', () => {
            render();
            click(action());
            click(action());
            expect(host.actions).toBe(2);
        });

        it('does not emit action when the menu button is pressed', () => {
            render();
            click(menuButton());
            expect(host.actions).toBe(0);
        });

        it('is a plain button by default, and submits a form only when asked', () => {
            render();
            expect(action().getAttribute('type')).toBe('button');
            update(() => host.type.set('submit'));
            expect(action().getAttribute('type')).toBe('submit');
            expect(menuButton().getAttribute('type')).toBe('button');
        });

        it('submits its form from the action, never from the menu button', () => {
            TestBed.configureTestingModule({ providers: [ANIMATIONS_OFF] });
            const form = TestBed.createComponent(InForm);
            document.body.appendChild(form.nativeElement);
            form.detectChanges();
            const element = form.nativeElement as HTMLElement;
            (element.querySelector('.duc-split-button__menu') as HTMLButtonElement).click();
            form.detectChanges();
            expect(form.componentInstance.submits).toBe(0);
            (element.querySelector('.duc-split-button__action') as HTMLButtonElement).click();
            expect(form.componentInstance.submits).toBe(1);
        });
    });

    describe('states', () => {
        it('disables both halves natively', () => {
            render();
            update(() => host.disabled.set(true));
            expect(action().disabled).toBe(true);
            expect(menuButton().disabled).toBe(true);
        });

        it('opens nothing and emits nothing while disabled', () => {
            render();
            update(() => host.disabled.set(true));
            click(action());
            click(menuButton());
            expect(host.actions).toBe(0);
            expect(document.querySelector('[role="menu"]')).toBeNull();
        });

        it('disabled-interactive: both stay focusable, marked aria-disabled, and do nothing', () => {
            render();
            update(() => {
                host.disabled.set(true);
                host.disabledInteractive.set(true);
            });
            for (const half of [action(), menuButton()]) {
                expect(half.disabled).toBe(false);
                expect(half.getAttribute('aria-disabled')).toBe('true');
            }
            click(action());
            click(menuButton());
            menuButton().focus();
            key(menuButton(), 'ArrowDown');
            expect(host.actions).toBe(0);
            expect(document.querySelector('[role="menu"]')).toBeNull();
        });

        it('takes disabledInteractive from the config', () => {
            render([provideSplitButtonConfig({ disabledInteractive: true })]);
            update(() => host.disabled.set(true));
            expect(menuButton().disabled).toBe(false);
            expect(menuButton().getAttribute('aria-disabled')).toBe('true');
        });

        it('menuDisabled turns off the menu alone', () => {
            render();
            update(() => host.menuDisabled.set(true));
            expect(menuButton().disabled).toBe(true);
            expect(action().disabled).toBe(false);
            click(action());
            expect(host.actions).toBe(1);
        });

        it('menuDisabled closes an open menu', () => {
            render();
            click(menuButton());
            expect(host.split().isMenuOpen()).toBe(true);
            update(() => host.menuDisabled.set(true));
            expect(host.split().isMenuOpen()).toBe(false);
        });

        it('loading: the action is busy, and the menu waits for it', () => {
            render();
            update(() => host.loading.set(true));
            expect(action().getAttribute('aria-busy')).toBe('true');
            expect(root().classList).toContain('duc-split-button--loading');
            // Unavailable, but still in the tab order.
            expect(menuButton().disabled).toBe(false);
            expect(menuButton().getAttribute('aria-disabled')).toBe('true');
            click(action());
            click(menuButton());
            expect(host.actions).toBe(0);
            expect(document.querySelector('[role="menu"]')).toBeNull();
        });

        it('loading closes an open menu', () => {
            render();
            click(menuButton());
            update(() => host.loading.set(true));
            expect(host.split().isMenuOpen()).toBe(false);
        });

        it('lets the menu open again once loading is done', () => {
            render();
            update(() => host.loading.set(true));
            update(() => host.loading.set(false));
            expect(menuButton().hasAttribute('aria-disabled')).toBe(false);
            click(menuButton());
            expect(host.split().isMenuOpen()).toBe(true);
        });
    });

    describe('config', () => {
        it('supplies the appearance, colour and size', () => {
            render([
                provideSplitButtonConfig({ appearance: 'tonal', color: 'secondary', size: 'large' })
            ]);
            expect(group().classList).toContain('duc-button-group--tonal');
            expect(root().classList).toContain('duc-split-button--large');
            expect(menuButton().classList).toContain('duc-button--secondary');
        });

        it('lets the inputs win over the config', () => {
            render([provideSplitButtonConfig({ appearance: 'tonal' })]);
            update(() => host.appearance.set('outlined'));
            expect(group().classList).toContain('duc-button-group--outlined');
        });
    });

    describe('methods', () => {
        it('focus() focuses the action button', () => {
            render();
            host.split().focus();
            expect(document.activeElement).toBe(action());
        });

        it('openMenu(), isMenuOpen() and closeMenu()', () => {
            render();
            expect(host.split().isMenuOpen()).toBe(false);
            host.split().openMenu();
            fixture.detectChanges();
            expect(host.split().isMenuOpen()).toBe(true);
            expect(document.activeElement).toBe(item('draft'));
            host.split().closeMenu();
            fixture.detectChanges();
            expect(host.split().isMenuOpen()).toBe(false);
        });

        it('openMenu() does nothing while the menu is blocked', () => {
            render();
            update(() => host.loading.set(true));
            host.split().openMenu();
            fixture.detectChanges();
            expect(host.split().isMenuOpen()).toBe(false);
        });
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

/** Split button whose menu chooses the action. */
@Component({
    selector: 'durusu-chooser',
    imports: [SplitButtonModule],
    template: `
        <durusu-split-button
            menuLabel="Choose how to merge"
            [(value)]="method"
            (action)="ran.push(method())"
        >
            <durusu-menu aria-label="How to merge">
                <button menuItem splitButtonOption="merge">
                    Merge
                    <span menuItemHint>Keeps every commit</span>
                </button>
                <button menuItem splitButtonOption="squash" [disabled]="squashOff()">
                    {{ squashLabel() }}
                </button>
                @if (rebase()) {
                    <button menuItem splitButtonOption="rebase">Rebase and merge</button>
                }
            </durusu-menu>
        </durusu-split-button>
    `
})
class Chooser {
    readonly method = signal<string | undefined>('merge');
    readonly squashOff = signal(false);
    readonly squashLabel = signal('Squash and merge');
    readonly rebase = signal(true);
    readonly ran: (string | undefined)[] = [];
}

describe('a split button whose menu chooses the action', () => {
    function render() {
        TestBed.configureTestingModule({ providers: [ANIMATIONS_OFF] });
        const fixture = TestBed.createComponent(Chooser);
        document.body.appendChild(fixture.nativeElement as HTMLElement);
        const settle = () => {
            fixture.detectChanges();
            TestBed.tick();
            fixture.detectChanges();
        };
        settle();
        const root = fixture.nativeElement as HTMLElement;
        const action = root.querySelector('.duc-split-button__action') as HTMLButtonElement;
        const menu = root.querySelector('.duc-split-button__menu') as HTMLButtonElement;
        const label = () => action.textContent.trim();
        const open = () => {
            menu.click();
            settle();
        };
        const items = () => Array.from(document.querySelectorAll<HTMLElement>('.duc-menu__item'));
        const choose = (index: number) => {
            items()[index]?.click();
            settle();
        };
        const set = (update: (host: Chooser) => void) => {
            update(fixture.componentInstance);
            settle();
        };
        return { host: fixture.componentInstance, action, label, open, items, choose, set };
    }

    it('shows the chosen option’s label, without its hint, before the menu opens', () => {
        const { label } = render();
        expect(label()).toBe('Merge');
    });

    it('makes the options radio items, with the chosen one checked', () => {
        const { open, items } = render();
        open();
        expect(items().map(item => item.getAttribute('role'))).toEqual([
            'menuitemradio',
            'menuitemradio',
            'menuitemradio'
        ]);
        expect(items().map(item => item.getAttribute('aria-checked'))).toEqual([
            'true',
            'false',
            'false'
        ]);
        expect(items()[0]?.querySelector('.duc-menu__item-check')).not.toBeNull();
    });

    it('takes the option chosen in the menu, and runs nothing until the action is pressed', () => {
        const { host, action, label, open, choose } = render();
        open();
        choose(1);
        expect(host.method()).toBe('squash');
        expect(label()).toBe('Squash and merge');
        expect(host.ran).toEqual([]);
        expect(document.querySelector('.duc-menu__item')).toBeNull();
        action.click();
        expect(host.ran).toEqual(['squash']);
    });

    it('follows a value set in code and a label that changes', () => {
        const { label, set, open, items } = render();
        set(host => host.method.set('rebase'));
        expect(label()).toBe('Rebase and merge');
        set(host => {
            host.method.set('squash');
            host.squashLabel.set('Squash');
        });
        expect(label()).toBe('Squash');
        open();
        expect(items().map(item => item.getAttribute('aria-checked'))).toEqual([
            'false',
            'true',
            'false'
        ]);
    });

    it('shows the first option that can be chosen when the value matches none, and warns', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { host, label, set } = render();
        expect(warn.mock.calls.map(call => String(call[0]))).toEqual([]);
        set(host => host.method.set('gone'));
        expect(label()).toBe('Merge');
        expect(host.method()).toBe('gone');
        expect(warn.mock.calls.map(call => String(call[0]))).toContain(
            unmatchedSplitButtonValueWarning()
        );
    });

    it('falls back when the chosen option leaves, and keeps the value', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { host, label, set } = render();
        set(host => host.method.set('rebase'));
        set(host => host.rebase.set(false));
        expect(label()).toBe('Merge');
        expect(host.method()).toBe('rebase');
    });

    it('does not choose a disabled option', () => {
        const { host, label, open, items, set } = render();
        set(host => host.squashOff.set(true));
        open();
        items()[1]?.click();
        expect(host.method()).toBe('merge');
        expect(label()).toBe('Merge');
    });
});

describe('a split button with no options', () => {
    it('keeps its own label and warns of nothing', () => {
        const warn = vi.spyOn(console, 'warn');
        TestBed.configureTestingModule({ providers: [ANIMATIONS_OFF] });
        const fixture = TestBed.createComponent(Host);
        document.body.appendChild(fixture.nativeElement as HTMLElement);
        fixture.detectChanges();
        TestBed.tick();
        const root = fixture.nativeElement as HTMLElement;
        expect(root.querySelector('.duc-split-button__action')?.textContent.trim()).toBe('Save');
        expect(root.querySelector('.duc-split-button__label')).toBeNull();
        expect(warn).not.toHaveBeenCalled();
    });
});

describe('the split button stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./split-button.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-split-button-[a-z0-9-]+\)/);
        expect(css).not.toContain('--radius-');
    });

    it('reads its own tokens and the engine’s system tokens', () => {
        for (const reference of [
            'var(--duc-split-button-medium-menu-width, 2.25rem)',
            'var(--duc-split-button-small-menu-width, 2rem)',
            'var(--duc-split-button-large-menu-width, 2.5rem)',
            'var(--duc-split-button-large-chevron-size, 1.5rem)',
            'var(--duc-split-button-chevron-duration, var(--durusu-sys-duration-150))',
            'var(--duc-split-button-chevron-easing, var(--durusu-sys-easing-move))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('lets the action shrink below its label, so that the button cuts it, and the menu button not', () => {
        expect(css).toMatch(
            /\.duc-split-button__action\.duc-button \{\s*flex: 0 1 auto;\s*min-inline-size: 0;/
        );
        expect(css).toMatch(/\.duc-split-button__menu\.duc-button \{\s*flex: none;/);
    });

    it('sizes the menu button and its chevron over the button’s own icon size', () => {
        expect(css).toMatch(
            /\.duc-split-button--medium \.duc-split-button__menu\.duc-button \{\s*inline-size: var\(--duc-split-button-medium-menu-width, 2\.25rem\);/
        );
        expect(css).toMatch(
            /\.duc-split-button--medium \.duc-split-button__menu\.duc-button\.duc-button--icon > \.duc-split-button__chevron \{\s*font-size: var\(--duc-split-button-medium-chevron-size, 1\.25rem\)/
        );
    });

    it('has no text pair', () => {
        expect(css).not.toContain('duc-split-button--text');
    });
});

describe('split button overrides', () => {
    const themeOnly = (body: string) =>
        compileString(`@use 'split-button/split-button-theme' as split;\n${body}`, options).css;

    it('writes a known token on the rule it is in', () => {
        const css = themeOnly(
            `.t { @include split.overrides((chevron-open-rotation: 90deg, medium-menu-width: 2rem)); }`
        );
        expect(css).toMatch(/\.t \{[^}]*--duc-split-button-chevron-open-rotation: 90deg/);
        expect(css).toContain('--duc-split-button-medium-menu-width: 2rem');
    });

    it('fails the build on an unknown token', () => {
        expect(() =>
            themeOnly(`@include split.overrides((filled-background-color: red));`)
        ).toThrow(/is not one of the component's tokens/);
    }, 30_000);
});
