// @vitest-environment jsdom

import { ChangeDetectionStrategy, Component, Provider, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Button, IconButton } from '@durusu/ui/button';
import { ColorWithNeutral, Orientation, Size } from '@durusu/ui/common';
import { ButtonGroup } from './button-group';
import { provideButtonGroupConfig } from './button-group-config';
import { unsupportedAppearanceWarning } from './button-group-errors';
import { ButtonGroupAppearance } from './button-group-types';

const APPEARANCES: readonly ButtonGroupAppearance[] = ['filled', 'tonal', 'raised', 'outlined'];

@Component({
    imports: [ButtonGroup, Button, IconButton],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-button-group
            aria-label="History"
            [appearance]="appearance()"
            [color]="color()"
            [size]="size()"
            [orientation]="orientation()"
            [disabled]="disabled()"
        >
            <button durusuButton="text" size="large" id="back">Back</button>
            <button durusuButton color="danger" id="forward">Forward</button>
            <button durusuIconButton aria-label="More" id="more">…</button>
        </durusu-button-group>
        <button durusuButton id="outside">Outside</button>
    `
})
class Host {
    readonly appearance = signal<ButtonGroupAppearance | undefined>(undefined);
    readonly color = signal<ColorWithNeutral | undefined>(undefined);
    readonly size = signal<Size | undefined>(undefined);
    readonly orientation = signal<Orientation>('horizontal');
    readonly disabled = signal(false);
}

afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

let fixture: ComponentFixture<Host>;
let host: Host;

function render(providers: Provider[] = []): void {
    TestBed.configureTestingModule({ providers });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
}

function update(change: () => void): void {
    change();
    fixture.detectChanges();
}

const group = () => document.querySelector<HTMLElement>('durusu-button-group') as HTMLElement;
const button = (id: string) => document.getElementById(id) as HTMLButtonElement;
const inside = () => [button('back'), button('forward'), button('more')];

describe('ButtonGroup', () => {
    it('is a group that is horizontal and outlined by default', () => {
        render();
        expect(group().getAttribute('role')).toBe('group');
        expect(group().classList).toContain('duc-button-group');
        expect(group().classList).toContain('duc-button-group--horizontal');
        expect(group().classList).toContain('duc-button-group--outlined');
    });

    it('gives every button its appearance and size, over the button’s own', () => {
        render();
        for (const each of inside()) {
            expect(each.classList).toContain('duc-button--outlined');
            expect(each.classList).toContain('duc-button--medium');
        }
        expect(button('back').classList).not.toContain('duc-button--text');
        expect(button('back').classList).not.toContain('duc-button--large');
        update(() => {
            host.appearance.set('tonal');
            host.size.set('small');
        });
        for (const each of inside()) {
            expect(each.classList).toContain('duc-button--tonal');
            expect(each.classList).toContain('duc-button--small');
        }
    });

    it('takes filled, tonal, raised and outlined', () => {
        render();
        for (const appearance of APPEARANCES) {
            update(() => host.appearance.set(appearance));
            expect(group().classList).toContain(`duc-button-group--${appearance}`);
            expect(button('more').classList).toContain(`duc-button--${appearance}`);
        }
    });

    it('gives its colour to a button that sets none', () => {
        render();
        update(() => host.color.set('secondary'));
        expect(button('back').classList).toContain('duc-button--secondary');
        expect(button('more').classList).toContain('duc-button--secondary');
        expect(button('forward').classList).toContain('duc-button--danger');
        expect(button('forward').classList).not.toContain('duc-button--secondary');
    });

    it('leaves a button outside it alone', () => {
        render();
        update(() => {
            host.appearance.set('outlined');
            host.size.set('small');
            host.disabled.set(true);
        });
        expect(button('outside').classList).toContain('duc-button--filled');
        expect(button('outside').classList).toContain('duc-button--medium');
        expect(button('outside').disabled).toBe(false);
    });

    it('disables every button', () => {
        render();
        update(() => host.disabled.set(true));
        expect(group().classList).toContain('duc-button-group--disabled');
        for (const each of inside()) {
            expect(each.disabled).toBe(true);
            expect(each.classList).toContain('duc-button--disabled');
        }
        update(() => host.disabled.set(false));
        for (const each of inside()) expect(each.disabled).toBe(false);
    });

    it('lays its buttons out in a column when vertical', () => {
        render();
        update(() => host.orientation.set('vertical'));
        expect(group().classList).toContain('duc-button-group--vertical');
        expect(group().classList).not.toContain('duc-button-group--horizontal');
    });

    it('keeps a tab stop on each button', () => {
        render();
        for (const each of inside()) expect(each.tabIndex).toBe(0);
    });

    it('warns of a text appearance, and uses the config’s instead', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render();
        // From an untyped template: the type has no text.
        update(() => host.appearance.set('text' as ButtonGroupAppearance));
        expect(warn).toHaveBeenCalledWith(
            unsupportedAppearanceWarning('text', 'outlined', APPEARANCES)
        );
        expect(group().classList).toContain('duc-button-group--outlined');
        expect(button('back').classList).toContain('duc-button--outlined');
    });

    it('reads its defaults from the config', () => {
        render([provideButtonGroupConfig({ appearance: 'filled', size: 'large' })]);
        expect(group().classList).toContain('duc-button-group--filled');
        expect(button('back').classList).toContain('duc-button--filled');
        expect(button('back').classList).toContain('duc-button--large');
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the button group stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./button-group.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('squares the joined corners and overlaps the edges into one', () => {
        expect(css).toMatch(
            /\.duc-button-group--horizontal > \.duc-button:not\(:first-child\) \{\s*margin-inline-start: calc\(-1 \* var\(--duc-button-border-width, 1px\)\);\s*border-start-start-radius: 0;\s*border-end-start-radius: 0;/
        );
        expect(css).toMatch(
            /\.duc-button-group--horizontal > \.duc-button:not\(:last-child\) \{\s*border-start-end-radius: 0;\s*border-end-end-radius: 0;/
        );
    });

    it('draws one line between neighbours: the earlier button gives up its shared edge', () => {
        expect(css).toMatch(
            /\.duc-button-group--horizontal > \.duc-button\.duc-button:not\(:last-child\):is\([^{]*\) \{\s*border-inline-end-color: transparent;/
        );
        expect(css).toMatch(
            /\.duc-button-group--vertical > \.duc-button\.duc-button:not\(:last-child\):is\([^{]*\) \{\s*border-block-end-color: transparent;/
        );
    });

    it('gives the line to the live button beside a disabled one', () => {
        // The live button keeps its edge when the next one is disabled.
        expect(css).toContain(
            ':not(:last-child):is(:disabled, .duc-button--disabled, a:not([href]), :not(:has(+ :is(:disabled, .duc-button--disabled, a:not([href])))))'
        );
        // The disabled one neither draws its own nor lies over the live one's.
        expect(css).toMatch(
            /\.duc-button-group--horizontal > \.duc-button:not\(:disabled, \.duc-button--disabled, a:not\(\[href\]\)\) \+ \.duc-button\.duc-button:is\(:disabled, \.duc-button--disabled, a:not\(\[href\]\)\) \{\s*margin-inline-start: 0;\s*border-inline-start-color: transparent;/
        );
        // Filled, tonal and raised buttons have no edge, so the live one takes the divider.
        expect(css).toMatch(
            /:has\(\+ \.duc-button:is\(:disabled, \.duc-button--disabled, a:not\(\[href\]\)\)\) \{\s*border-inline-end-color: color-mix/
        );
    });

    it('joins a column along the block axis', () => {
        expect(css).toMatch(
            /\.duc-button-group--vertical > \.duc-button:not\(:first-child\) \{\s*margin-block-start: calc\(-1 \* var\(--duc-button-border-width, 1px\)\);\s*border-start-start-radius: 0;\s*border-start-end-radius: 0;/
        );
    });

    it('draws a divider only where the buttons have no shared edge', () => {
        expect(css).toMatch(
            /\.duc-button-group--horizontal:is\(\.duc-button-group--filled, \.duc-button-group--tonal, \.duc-button-group--raised\) > \.duc-button:not\(:first-child\) \{\s*border-inline-start-color: color-mix/
        );
        expect(css).not.toMatch(/duc-button-group--outlined[^{]*\{[^}]*color-mix/);
        expect(css).toContain('var(--duc-button-group-divider-opacity, 0.32)');
    });

    it('casts one shadow for a raised group', () => {
        expect(css).toMatch(
            /\.duc-button-group\.duc-button-group--raised > \.duc-button\.duc-button:not\(:focus-visible\) \{\s*box-shadow: none/
        );
        expect(css).toMatch(
            /\.duc-button-group--raised:not\(\.duc-button-group--disabled\):has\(> \.duc-button:active\) \{\s*box-shadow: var\(--duc-button-raised-elevation-shadow,/
        );
    });

    it('has no text group', () => {
        expect(css).not.toContain('duc-button-group--text');
    });
});

describe('button group overrides', () => {
    const themeOnly = (body: string) =>
        compileString(`@use 'button-group/button-group-theme' as group;\n${body}`, options).css;

    it('writes a known token on the rule it is in', () => {
        const css = themeOnly(`.t { @include group.overrides((divider-opacity: 0.5)); }`);
        expect(css).toMatch(/\.t \{[^}]*--duc-button-group-divider-opacity: 0.5/);
    });

    it('fails the build on an unknown token', () => {
        expect(() => themeOnly(`@include group.overrides((border-radius: 0));`)).toThrow(
            /is not one of the component's tokens/
        );
    }, 30_000);
});
