import { ChangeDetectionStrategy, Component, Provider, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { MotionService } from '@durusu/base/motion';
import { Orientation } from '@durusu/ui/common';
import { Button, IconButton } from '@durusu/ui/button';
import { ToggleButtonModule } from '@durusu/ui/toggle-button';
import { Toolbar } from './toolbar';
import { provideToolbarConfig, provideToolbarLabels } from './toolbar-config';
import { ToolbarModule } from './toolbar-module';

/** Animations off, so the menu opens and closes at once. */
const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { animate: () => false, state: () => 'disabled', disabled: () => true }
};

afterEach(() => {
    vi.restoreAllMocks();
    document.querySelectorAll('.dub-overlay-container').forEach(each => each.remove());
});

let fixture: ComponentFixture<unknown>;

function setup<T>(component: Type<T>, providers: Provider[] = []): T {
    TestBed.configureTestingModule({ providers: [ANIMATIONS_OFF, ...providers] });
    fixture = TestBed.createComponent(component);
    fixture.autoDetectChanges();
    fixture.detectChanges();
    return fixture.componentInstance as T;
}

const render = () => fixture.detectChanges();
const root = () => fixture.nativeElement as HTMLElement;
const one = <E extends HTMLElement = HTMLElement>(selector: string, from: ParentNode = root()) => {
    const found = from.querySelector<E>(selector);
    if (!found) throw new Error(`Expected ${selector}, found none.`);
    return found;
};
const byLabel = (label: string) => one(`[aria-label="${label}"]`);
const toolbar = () => fixture.debugElement.children[0]?.componentInstance as Toolbar;
const stops = () =>
    Array.from(root().querySelectorAll<HTMLElement>('[tabindex="0"]')).map(
        each => each.getAttribute('aria-label') ?? each.textContent?.trim()
    );

function key(name: string, init: KeyboardEventInit = {}) {
    const target = document.activeElement;
    if (!target) throw new Error('Nothing is focused.');
    const event = new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
        ...init
    });
    target.dispatchEvent(event);
    render();
    return event;
}

const focused = () =>
    document.activeElement?.getAttribute('aria-label') ??
    document.activeElement?.textContent?.trim();

@Component({
    imports: [ToolbarModule],
    template: `
        <durusu-toolbar aria-label="Formatting" [orientation]="orientation()" [wrap]="wrap()">
            <button type="button" aria-label="Bold">B</button>
            <button type="button" aria-label="Italic">I</button>
            <button type="button" aria-label="Off" disabled>-</button>
            <button type="button" aria-label="Underline" aria-disabled="true">U</button>
            <durusu-toolbar-separator />
            <input aria-label="Font size" value="14" />
            <durusu-toolbar-spacer />
            <a href="#" aria-label="Help">?</a>
        </durusu-toolbar>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Formatting {
    readonly orientation = signal<Orientation>('horizontal');
    readonly wrap = signal<boolean | undefined>(undefined);
}

describe('a toolbar', () => {
    it('is a named toolbar, horizontal by default', () => {
        setup(Formatting);
        const bar = one('durusu-toolbar');
        expect(bar.getAttribute('role')).toBe('toolbar');
        expect(bar.getAttribute('aria-orientation')).toBe('horizontal');
        expect(bar.getAttribute('aria-label')).toBe('Formatting');
        expect(bar.classList).toContain('duc-toolbar--horizontal');
    });

    it('is one tab stop: its first control', () => {
        setup(Formatting);
        expect(stops()).toEqual(['Bold']);
        expect(byLabel('Italic').tabIndex).toBe(-1);
        expect(byLabel('Font size').tabIndex).toBe(-1);
    });

    it('moves by the arrows, over disabled buttons, to aria-disabled ones', () => {
        setup(Formatting);
        byLabel('Bold').focus();
        key('ArrowRight');
        expect(focused()).toBe('Italic');
        key('ArrowRight');
        // An aria-disabled button can still take focus.
        expect(focused()).toBe('Underline');
        key('ArrowLeft');
        expect(focused()).toBe('Italic');
    });

    it('goes to the ends by Home and End, and wraps round', () => {
        setup(Formatting);
        byLabel('Italic').focus();
        key('End');
        // The hidden "More" button isn't a control.
        expect(focused()).toBe('Help');
        key('ArrowRight');
        expect(focused()).toBe('Bold');
        key('ArrowLeft');
        expect(focused()).toBe('Help');
        key('Home');
        expect(focused()).toBe('Bold');
    });

    it('stops at the ends without wrap, from the input or the config', () => {
        const host = setup(Formatting);
        host.wrap.set(false);
        render();
        byLabel('Bold').focus();
        key('ArrowLeft');
        expect(focused()).toBe('Bold');
        TestBed.resetTestingModule();
        setup(Formatting, [provideToolbarConfig({ wrap: false })]);
        byLabel('Help').focus();
        key('ArrowRight');
        expect(focused()).toBe('Help');
    });

    it('comes back in on the control last used', () => {
        setup(Formatting);
        byLabel('Bold').focus();
        key('ArrowRight');
        render();
        expect(stops()).toEqual(['Italic']);
        // A click moves the stop too.
        byLabel('Help').focus();
        render();
        expect(stops()).toEqual(['Help']);
    });

    it('leaves a field its arrows, Home and End', () => {
        setup(Formatting);
        byLabel('Font size').focus();
        const event = key('ArrowLeft');
        expect(event.defaultPrevented).toBe(false);
        expect(focused()).toBe('Font size');
        expect(key('Home').defaultPrevented).toBe(false);
    });

    it('leaves Shift with an arrow, and other modifiers, alone', () => {
        setup(Formatting);
        byLabel('Bold').focus();
        key('ArrowRight', { shiftKey: true });
        key('ArrowRight', { ctrlKey: true });
        expect(focused()).toBe('Bold');
    });

    it('runs by ↑ and ↓ when vertical, ← and → left alone', () => {
        const host = setup(Formatting);
        host.orientation.set('vertical');
        render();
        const bar = one('durusu-toolbar');
        expect(bar.getAttribute('aria-orientation')).toBe('vertical');
        expect(bar.classList).toContain('duc-toolbar--vertical');
        byLabel('Bold').focus();
        key('ArrowRight');
        expect(focused()).toBe('Bold');
        key('ArrowDown');
        expect(focused()).toBe('Italic');
        key('ArrowUp');
        expect(focused()).toBe('Bold');
    });

    it('turns ← and → round, right to left', () => {
        setup(Formatting);
        document.documentElement.setAttribute('dir', 'rtl');
        byLabel('Bold').focus();
        key('ArrowLeft');
        expect(focused()).toBe('Italic');
        key('ArrowRight');
        expect(focused()).toBe('Bold');
        document.documentElement.removeAttribute('dir');
    });

    it('draws a separator across its run, and a spacer for no one to hear', () => {
        const host = setup(Formatting);
        const separator = one('durusu-toolbar-separator');
        expect(separator.getAttribute('role')).toBe('separator');
        expect(separator.getAttribute('aria-orientation')).toBe('vertical');
        host.orientation.set('vertical');
        render();
        expect(separator.getAttribute('aria-orientation')).toBe('horizontal');
        expect(one('durusu-toolbar-spacer').getAttribute('aria-hidden')).toBe('true');
    });

    it('focuses its stop on focus(), and lists its controls', () => {
        setup(Formatting);
        toolbar().focus();
        expect(focused()).toBe('Bold');
        expect(
            toolbar()
                .controls()
                .map(each => each.getAttribute('aria-label'))
        ).toEqual(['Bold', 'Italic', 'Underline', 'Font size', 'Help']);
    });

    it('works on an element of your own, with parts as attributes', () => {
        @Component({
            imports: [ToolbarModule],
            template: `<div durusuToolbar aria-label="Actions">
                <button type="button">A</button>
                <hr toolbarSeparator />
                <span toolbarSpacer></span>
                <button type="button">B</button>
            </div>`
        })
        class Own {}
        setup(Own);
        expect(one('div').getAttribute('role')).toBe('toolbar');
        expect(one('hr').classList).toContain('duc-toolbar__separator');
        expect(one('span').classList).toContain('duc-toolbar__spacer');
        expect(stops()).toEqual(['A']);
    });
});

describe('a toolbar’s name and title', () => {
    @Component({
        imports: [ToolbarModule],
        template: `
            <durusu-toolbar [aria-label]="label()">
                <h2 toolbarTitle>Invoices</h2>
                <button type="button">New</button>
            </durusu-toolbar>
        `,
        changeDetection: ChangeDetectionStrategy.OnPush
    })
    class Titled {
        readonly label = signal<string | undefined>(undefined);
    }

    it('is named by its title, unless it has a name of its own', () => {
        const host = setup(Titled);
        const bar = one('durusu-toolbar');
        const title = one('h2');
        expect(title.classList).toContain('duc-toolbar__title');
        expect(title.id).toMatch(/^duc-toolbar-title/);
        expect(bar.getAttribute('aria-labelledby')).toBe(title.id);
        host.label.set('Invoice actions');
        render();
        expect(bar.getAttribute('aria-label')).toBe('Invoice actions');
        expect(bar.hasAttribute('aria-labelledby')).toBe(false);
    });

    it('warns in development when it has neither a name nor a title', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [ToolbarModule],
            template: `<durusu-toolbar><button type="button">A</button></durusu-toolbar>`
        })
        class Unnamed {}
        setup(Unnamed);
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('[durusu-toolbar] A toolbar has no name'),
            expect.anything()
        );
    });

    it('warns of more than one filled button', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [ToolbarModule, Button],
            template: `<durusu-toolbar aria-label="Bar">
                <button durusuButton="filled">Save</button>
                <button durusuButton="filled">Publish</button>
            </durusu-toolbar>`
        })
        class TwoFilled {}
        setup(TwoFilled);
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('2 filled buttons'),
            expect.anything()
        );
    });
});

describe('a sticky toolbar', () => {
    @Component({
        imports: [ToolbarModule],
        template: `<div class="scroller" style="overflow-y: auto">
            <durusu-toolbar aria-label="Bar" [sticky]="sticky()"
                ><button type="button">A</button></durusu-toolbar
            >
        </div>`,
        changeDetection: ChangeDetectionStrategy.OnPush
    })
    class Sticky {
        readonly sticky = signal(true);
    }

    it('sticks, and lifts once content scrolls under it', () => {
        const host = setup(Sticky);
        const bar = one('durusu-toolbar');
        const scroller = one('.scroller');
        expect(bar.classList).toContain('duc-toolbar--sticky');
        expect(bar.classList).not.toContain('duc-toolbar--stuck');

        // Stuck at the scroller's top edge.
        Object.defineProperty(scroller, 'scrollTop', { configurable: true, value: 120 });
        scroller.dispatchEvent(new Event('scroll'));
        render();
        expect(bar.classList).toContain('duc-toolbar--stuck');

        // Not stuck below the edge.
        vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ top: 80 } as DOMRect);
        scroller.dispatchEvent(new Event('scroll'));
        render();
        expect(bar.classList).not.toContain('duc-toolbar--stuck');

        host.sticky.set(false);
        render();
        expect(bar.classList).not.toContain('duc-toolbar--sticky');
    });
});

describe('controls with keys of their own', () => {
    @Component({
        imports: [ToolbarModule, ToggleButtonModule],
        template: `
            <durusu-toolbar aria-label="Text">
                <button type="button" aria-label="Undo">U</button>
                <durusu-toggle-group aria-label="Align" [(value)]="align">
                    <button durusuToggleButton value="left" aria-label="Left">L</button>
                    <button durusuToggleButton value="center" aria-label="Center">C</button>
                    <button durusuToggleButton value="right" aria-label="Right">R</button>
                </durusu-toggle-group>
                <div role="listbox" aria-label="Styles">
                    <div role="option" tabindex="0" aria-selected="true" aria-label="Heading">
                        H
                    </div>
                    <div role="option" tabindex="-1" aria-selected="false" aria-label="Body">P</div>
                </div>
                <button type="button" aria-label="Redo">R</button>
            </durusu-toolbar>
        `,
        changeDetection: ChangeDetectionStrategy.OnPush
    })
    class Mixed {
        readonly align = signal('center');
    }

    it('takes a toggle group’s buttons in its run, one stop for them all', () => {
        setup(Mixed);
        // The listbox keeps its own tab stop and keys.
        expect(stops()).toEqual(['Undo', 'Heading']);
        byLabel('Undo').focus();
        key('ArrowRight');
        expect(focused()).toBe('Left');
        key('ArrowRight');
        key('ArrowRight');
        expect(focused()).toBe('Right');
        key('ArrowRight');
        // The toolbar steps over the listbox's own arrows.
        expect(focused()).toBe('Redo');
    });

    it('moves without pressing: Space or Enter press, as a button does', () => {
        const host = setup(Mixed);
        byLabel('Undo').focus();
        key('ArrowRight');
        expect(host.align()).toBe('center');
    });

    it('keeps one stop after a group sets its own tab index again', () => {
        const host = setup(Mixed);
        host.align.set('right');
        render();
        expect(stops()).toEqual(['Undo', 'Heading']);
    });
});

/** Fakes layout: every shown child of the bar is 100px wide, and the bar `width()`. */
function layOut(bar: HTMLElement, width: () => number) {
    vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
    Object.defineProperty(bar, 'clientWidth', { configurable: true, get: width });
    Object.defineProperty(bar, 'scrollWidth', {
        configurable: true,
        get: () =>
            Array.from(bar.children).filter(
                child =>
                    !child.matches(
                        '.duc-toolbar__item--collapsed, .duc-toolbar__separator--collapsed, ' +
                            '.duc-toolbar__more--hidden, .duc-toolbar__spacer, durusu-menu'
                    )
            ).length * 100
    });
}

@Component({
    imports: [ToolbarModule, ToggleButtonModule, IconButton],
    template: `
        <durusu-toolbar aria-label="Editor">
            <button durusuIconButton toolbarItem aria-label="Undo">
                <svg class="undo-icon" viewBox="0 0 24 24"><path d="M3 12h18" /></svg>
            </button>
            <durusu-toolbar-separator />
            <durusu-toggle-group toolbarItem multiple aria-label="Style" [(value)]="marks">
                <button durusuToggleButton value="bold" aria-label="Bold">B</button>
                <button durusuToggleButton value="italic" aria-label="Italic">I</button>
            </durusu-toggle-group>
            <durusu-toolbar-separator />
            <button type="button" toolbarItem="Insert a link" (click)="linked = linked + 1">
                Link
            </button>
            <input toolbarItem aria-label="Search" />
        </durusu-toolbar>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Editor {
    readonly marks = signal<string[]>(['bold']);
    linked = 0;
}

@Component({
    imports: [ToolbarModule],
    template: `
        <durusu-toolbar aria-label="Commands">
            @for (command of commands; track command) {
                <button toolbarItem>{{ command }}</button>
            }
        </durusu-toolbar>
    `
})
class LongBar {
    readonly commands = Array.from({ length: 200 }, (_, index) => `Command ${index}`);
}

describe('collapsing into the "More" menu', () => {
    const more = () => one('.duc-toolbar__more');
    const items = () => Array.from(document.querySelectorAll<HTMLElement>('[menuItem]'));
    const collapsed = () =>
        Array.from(root().querySelectorAll('.duc-toolbar__item--collapsed')).map(
            each => each.getAttribute('aria-label') ?? each.textContent?.trim()
        );

    function editor(width: number) {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const host = setup(Editor);
        let current = width;
        layOut(one('durusu-toolbar'), () => current);
        toolbar().measure();
        render();
        return {
            host,
            resize: (next: number) => {
                current = next;
                toolbar().measure();
                render();
            }
        };
    }

    it('shows everything, and no "More" button, when everything fits', () => {
        editor(1000);
        expect(collapsed()).toEqual([]);
        expect(more().classList).toContain('duc-toolbar__more--hidden');
    });

    it('draws "More" as a neutral text icon button', () => {
        editor(100);
        expect(more().classList).toContain('duc-button--text');
        expect(more().classList).toContain('duc-button--neutral');
    });

    it('collapses items from the last back until the bar fits, and shows "More"', () => {
        // 600px of items, 700px with More.
        const { resize } = editor(550);
        expect(collapsed()).toEqual(['Link']);
        expect(more().classList).not.toContain('duc-toolbar__more--hidden');
        expect(more().getAttribute('aria-label')).toBe('More');
        // The separator before Link collapses with it.
        const separators = root().querySelectorAll('durusu-toolbar-separator');
        expect(separators[1]?.classList).toContain('duc-toolbar__separator--collapsed');
        expect(separators[0]?.classList).not.toContain('duc-toolbar__separator--collapsed');
        resize(250);
        expect(collapsed()).toEqual(['Undo', 'Style', 'Link']);
        // Both separators collapsed with their items.
        expect(root().querySelectorAll('.duc-toolbar__separator--collapsed').length).toBe(2);
        resize(1000);
        expect(collapsed()).toEqual([]);
        expect(root().querySelectorAll('.duc-toolbar__separator--collapsed').length).toBe(0);
        expect(more().classList).toContain('duc-toolbar__more--hidden');
    });

    it('lays a long bar out a few times, not once for each item', () => {
        setup(LongBar);
        const bar = one('durusu-toolbar');
        layOut(bar, () => 1000);
        const shown = Object.getOwnPropertyDescriptor(bar, 'scrollWidth')?.get;
        const layouts = vi.fn(() => shown?.call(bar) as number);
        Object.defineProperty(bar, 'scrollWidth', { configurable: true, get: layouts });
        toolbar().measure();
        // Nine items and "More".
        expect(collapsed().length).toBe(191);
        expect(layouts.mock.calls.length).toBeLessThan(12);
    });

    it('never collapses an item holding a field, and warns of it', () => {
        editor(100);
        expect(collapsed()).toEqual(['Undo', 'Style', 'Link']);
        expect(root().querySelector('input')?.classList).not.toContain(
            'duc-toolbar__item--collapsed'
        );
        expect(console.warn).toHaveBeenCalledWith(
            expect.stringContaining('holds a field'),
            expect.anything()
        );
    });

    it('lists each collapsed control in the menu, grouped, with its state and icon', () => {
        editor(100);
        more().click();
        render();
        expect(items().map(each => each.textContent?.trim())).toEqual([
            'Undo',
            'Bold',
            'Italic',
            'Insert a link'
        ]);
        const [undo, bold, italic] = items();
        // A toggle is a checkbox item.
        expect(bold?.getAttribute('role')).toBe('menuitemcheckbox');
        expect(bold?.getAttribute('aria-checked')).toBe('true');
        expect(italic?.getAttribute('aria-checked')).toBe('false');
        // The control's icon, copied.
        expect(undo?.querySelector('.duc-toolbar__menu-icon .undo-icon')).not.toBeNull();
        // A group of controls starts and ends at a separator.
        expect(document.querySelectorAll('durusu-menu-separator').length).toBe(2);
    });

    it('clicks the control a menu item stands for', () => {
        const { host } = editor(100);
        more().click();
        render();
        const link = items().find(each => each.textContent?.trim() === 'Insert a link');
        link?.click();
        render();
        expect(host.linked).toBe(1);
        more().click();
        render();
        items()
            .find(each => each.textContent?.trim() === 'Italic')
            ?.click();
        render();
        expect(host.marks()).toEqual(['bold', 'italic']);
    });

    it('moves focus to "More" when the focused control collapses', () => {
        const { resize } = editor(1000);
        one('[toolbarItem="Insert a link"]').focus();
        resize(550);
        expect(document.activeElement).toBe(more());
        expect(stops()).toEqual(['More']);
    });

    it('takes the "More" label from the input or the config', () => {
        TestBed.configureTestingModule({
            providers: [provideToolbarLabels({ more: 'More actions' })]
        });
        editor(100);
        expect(more().getAttribute('aria-label')).toBe('More actions');
    });
});

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the toolbar stylesheet', () => {
    let css = '';
    const warnings: string[] = [];

    beforeAll(() => {
        css = compile(here('./toolbar.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('lays out one row that never wraps, or a column when vertical', () => {
        expect(css).toMatch(/\.duc-toolbar \{[^}]*display: flex;[^}]*flex-wrap: nowrap/);
        expect(css).toMatch(/\.duc-toolbar--vertical \{[^}]*flex-direction: column/);
    });

    it('is 3.5rem tall', () => {
        expect(css).toContain('min-block-size: var(--duc-toolbar-height, 3.5rem);');
    });

    it('takes the PDF’s values, through tokens named for the CSS properties they set', () => {
        for (const reference of [
            'var(--duc-toolbar-padding-inline, 16px)',
            'var(--duc-toolbar-gap, 8px)',
            'var(--duc-toolbar-background-color, var(--durusu-sys-surface))',
            'var(--duc-toolbar-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-toolbar-border-color, var(--durusu-sys-outline-subtle))',
            'var(--duc-toolbar-separator-color, var(--durusu-sys-outline-subtle))',
            'var(--duc-toolbar-separator-height, 24px)',
            'var(--duc-toolbar-stuck-elevation-shadow, var(--durusu-sys-elevation-2))',
            'var(--duc-toolbar-stuck-border-color, var(--durusu-sys-outline-subtle))',
            'var(--duc-toolbar-title-font, var(--durusu-sys-font-weight-semibold) var(--durusu-sys-title-medium-font-size)/var(--durusu-sys-title-medium-line-height) var(--durusu-sys-font-family))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('makes its text icon buttons neutral, below a colour role set on one', () => {
        expect(css).toMatch(
            /\.duc-toolbar :where\(\.duc-button--icon\) \{\s*--duc-button-text-text-color: var\(--duc-toolbar-icon-button-text-color, var\(--durusu-sys-on-surface\)\)/
        );
    });
});

describe('toolbar overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;

    it('writes a known token, and fails the build on an unknown one', () => {
        expect(themed('.x { @include durusu.toolbar-overrides((gap: 2px)); }')).toContain(
            '--duc-toolbar-gap: 2px'
        );
        expect(() => themed('.x { @include durusu.toolbar-overrides((spacing: 2px)); }')).toThrow();
    });
});
