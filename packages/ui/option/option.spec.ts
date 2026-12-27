// @vitest-environment jsdom

import { ChangeDetectionStrategy, Component, forwardRef, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { required } from '@durusu/base/testing';
import { compile, compileString } from 'sass';
import { beforeAll, describe, expect, it } from 'vitest';

import { ListOption } from './option';
import { OptionGroup } from './option-group';
import { OptionModule } from './option-module';
import { DURUSU_OPTION_PARENT, OptionParent } from './option-parent';
import { fileURLToPath } from 'node:url';

/** A parent as small as the contract: it records what its options tell it. */
@Component({
    selector: 'durusu-option-host',
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [{ provide: DURUSU_OPTION_PARENT, useExisting: forwardRef(() => OptionHost) }],
    template: `
        <durusu-option id="apple" value="apple">
            <svg optionIcon aria-hidden="true"><title>Fruit</title></svg>
            Apple
        </durusu-option>
        <durusu-option id="pear" value="pear" [disabled]="pearDisabled()">Pear</durusu-option>
        <durusu-optgroup label="Citrus" [disabled]="citrusDisabled()">
            <durusu-option id="lemon" value="lemon">Lemon</durusu-option>
            <durusu-option id="lime" value="lime">Lime</durusu-option>
        </durusu-optgroup>
        <durusu-option>None</durusu-option>
        <durusu-option id="kiwi" value="kiwi">
            Kiwi
            <span optionDescription>Fuzzy outside</span>
        </durusu-option>
        <durusu-optgroup label="Berries">
            <span class="separator" id="separator"></span>
            <durusu-option id="fig" value="fig">Fig</durusu-option>
        </durusu-optgroup>
    `,
    imports: [ListOption, OptionGroup]
})
class OptionHost implements OptionParent {
    /** Read once, as a real parent's constant: set before `setup()`. */
    static combobox = false;

    readonly multiple = signal(false);
    readonly useActiveDescendant = OptionHost.combobox;
    readonly chosen = signal<unknown>(null);
    readonly pearDisabled = signal(false);
    readonly citrusDisabled = signal(false);
    readonly picks: unknown[] = [];
    readonly hovers: unknown[] = [];
    /** Values the parent disables, as a limit does. */
    readonly parentDisabled = signal<readonly unknown[]>([]);
    /** Values the parent hides, as a filter does. */
    readonly parentHidden = signal<readonly unknown[]>([]);

    _isOptionDisabled(option: ListOption): boolean {
        return this.parentDisabled().includes(option.value());
    }

    _isOptionHidden(option: ListOption): boolean {
        return this.parentHidden().includes(option.value());
    }

    _isSelected(option: ListOption): boolean {
        return option.value() !== undefined && option.value() === this.chosen();
    }

    _optionPicked(option: ListOption): void {
        this.picks.push(option.value());
    }

    _optionHovered(option: ListOption): void {
        this.hovers.push(option.value());
    }
}

/** No parent at all: an option on its own still renders. */
@Component({
    selector: 'durusu-orphan-host',
    template: `<durusu-option id="alone" value="x" (picked)="picked = $event.value()"
        >Alone</durusu-option
    >`,
    imports: [ListOption]
})
class OrphanHost {
    picked: unknown = null;
}

let fixture: ComponentFixture<unknown>;

function setup<T>(component: new () => T): T {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [component] });
    fixture = TestBed.createComponent(component);
    render();
    return fixture.componentInstance as T;
}

function render(): void {
    fixture.detectChanges();
    TestBed.tick();
}

function byId(id: string): HTMLElement {
    const element = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`#${id}`);
    if (!element) throw Error(`No #${id}`);
    return element;
}

/** Moves the pointer onto a row: it enters, then moves there. */
function hover(id: string): void {
    byId(id).dispatchEvent(new MouseEvent('mouseenter'));
    byId(id).dispatchEvent(new MouseEvent('mousemove', { movementX: 1 }));
}

function option(id: string): ListOption {
    const debug = fixture.debugElement.query(node => node.nativeElement?.id === id);
    return debug.injector.get(ListOption);
}

describe('an option', () => {
    it('is an option, its id its own unless given', () => {
        setup(OptionHost);
        expect(byId('apple').getAttribute('role')).toBe('option');
        expect(byId('apple').classList).toContain('duc-option');
        const none = (fixture.nativeElement as HTMLElement).querySelectorAll('durusu-option')[4];
        expect(none?.id).toMatch(/^duc-option-/);
        expect(option('apple').id()).toBe('apple');
    });

    it('keeps its own id when it is given none after all', () => {
        @Component({
            selector: 'durusu-id-host',
            imports: [ListOption],
            template: `<durusu-option [id]="id()">One</durusu-option>`
        })
        class IdHost {
            readonly id = signal<string | undefined>(undefined);
        }
        const host = setup(IdHost);
        const row = required(
            (fixture.nativeElement as HTMLElement).querySelector('durusu-option'),
            'the option'
        );
        expect(row.id).toMatch(/^duc-option-/);
        host.id.set('mine');
        render();
        expect(row.id).toBe('mine');
    });

    it('asks its parent whether it is chosen, and says so', () => {
        const host = setup(OptionHost);
        expect(byId('apple').getAttribute('aria-selected')).toBe('false');
        host.chosen.set('apple');
        render();
        expect(option('apple').selected()).toBe(true);
        expect(byId('apple').getAttribute('aria-selected')).toBe('true');
        expect(byId('apple').classList).toContain('duc-option--selected');
        expect(byId('pear').getAttribute('aria-selected')).toBe('false');
    });

    it('in a combobox, says the active one is selected', () => {
        OptionHost.combobox = true;
        const host = setup(OptionHost);
        OptionHost.combobox = false;
        host.chosen.set('apple');
        option('pear')._setActive(true);
        render();
        expect(byId('pear').getAttribute('aria-selected')).toBe('true');
        expect(byId('apple').getAttribute('aria-selected')).toBe('false');
        expect(byId('pear').classList).toContain('duc-option--active');
    });

    it('is reached by Tab only when active, and never in a combobox', () => {
        setup(OptionHost);
        expect(byId('apple').getAttribute('tabindex')).toBe('-1');
        option('apple')._setActive(true);
        render();
        expect(byId('apple').getAttribute('tabindex')).toBe('0');

        OptionHost.combobox = true;
        setup(OptionHost);
        OptionHost.combobox = false;
        option('apple')._setActive(true);
        render();
        expect(byId('apple').getAttribute('tabindex')).toBe('-1');
        expect(byId('apple').classList).toContain('duc-option--activedescendant');
    });

    it('tells its parent of a click, then says it was picked', () => {
        const host = setup(OptionHost);
        const picked: unknown[] = [];
        option('apple').picked.subscribe(each => picked.push(each.value()));
        byId('apple').click();
        expect(host.picks).toEqual(['apple']);
        expect(picked).toEqual(['apple']);
    });

    it('leaves the keyboard to its parent: a key on it picks nothing', () => {
        const host = setup(OptionHost);
        for (const key of ['Enter', ' ']) {
            byId('apple').dispatchEvent(
                new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
            );
        }
        expect(host.picks).toEqual([]);
    });

    it('tells its parent the pointer came onto it, once it moves there', () => {
        const host = setup(OptionHost);
        hover('apple');
        expect(host.hovers).toEqual(['apple']);

        // Once for each time the pointer comes.
        byId('apple').dispatchEvent(new MouseEvent('mousemove', { movementX: 1 }));
        expect(host.hovers).toEqual(['apple']);
        hover('apple');
        expect(host.hovers).toEqual(['apple', 'apple']);
    });

    it('says nothing of a pointer at rest that the list scrolled it under', () => {
        const host = setup(OptionHost);
        byId('apple').dispatchEvent(new MouseEvent('mouseenter'));
        expect(host.hovers).toEqual([]);

        // A move of no distance is the page moving, not the pointer.
        byId('apple').dispatchEvent(new MouseEvent('mousemove'));
        expect(host.hovers).toEqual([]);
        byId('apple').dispatchEvent(new MouseEvent('mousemove', { movementY: 1 }));
        expect(host.hovers).toEqual(['apple']);
    });

    it('disabled, says so and takes neither a click nor the pointer', () => {
        const host = setup(OptionHost);
        host.pearDisabled.set(true);
        render();
        expect(option('pear').disabled()).toBe(true);
        expect(byId('pear').getAttribute('aria-disabled')).toBe('true');
        expect(byId('pear').classList).toContain('duc-option--disabled');
        expect(byId('apple').hasAttribute('aria-disabled')).toBe(false);
        byId('pear').click();
        hover('pear');
        expect(host.picks).toEqual([]);
        expect(host.hovers).toEqual([]);
    });

    it('reads its text for the trigger, not an icon’s', () => {
        setup(OptionHost);
        expect(option('apple').viewValue).toBe('Apple');
    });

    it('reads a label written over several lines as one line', () => {
        setup(OptionHost);
        const label = required(
            byId('kiwi').querySelector<HTMLElement>('.duc-option__label'),
            'the label'
        );
        label.textContent = '\n    Golden\n    kiwi  ';
        expect(option('kiwi').viewValue).toBe('Golden kiwi');
    });

    it('reads its label alone, not its description', () => {
        setup(OptionHost);
        expect(option('kiwi').viewValue).toBe('Kiwi');
        expect(byId('kiwi').querySelector('.duc-option__description')?.textContent?.trim()).toBe(
            'Fuzzy outside'
        );
    });

    it('is disabled by its parent too, as by a reached limit', () => {
        const host = setup(OptionHost);
        host.parentDisabled.set(['apple']);
        render();
        expect(option('apple').disabled()).toBe(true);
        expect(byId('apple').getAttribute('aria-disabled')).toBe('true');
        byId('apple').click();
        expect(host.picks).toEqual([]);
    });

    it('is hidden by its parent, as by a filter, and then takes no pick', () => {
        const host = setup(OptionHost);
        host.parentHidden.set(['apple']);
        render();
        expect(byId('apple').hasAttribute('hidden')).toBe(true);
        option('apple')._pick();
        expect(host.picks).toEqual([]);

        host.parentHidden.set([]);
        render();
        expect(byId('apple').hasAttribute('hidden')).toBe(false);
    });

    it('names a cut-off label in a title, and leaves a title of its own alone', () => {
        setup(OptionHost);
        const label = required(
            byId('apple').querySelector<HTMLElement>('.duc-option__label'),
            'the label'
        );
        // jsdom lays nothing out, so the label's widths are given.
        Object.defineProperty(label, 'scrollWidth', { configurable: true, value: 300 });
        Object.defineProperty(label, 'clientWidth', { configurable: true, value: 100 });
        byId('apple').dispatchEvent(new MouseEvent('mouseenter'));
        expect(byId('apple').title).toBe('Apple');

        Object.defineProperty(label, 'scrollWidth', { configurable: true, value: 100 });
        byId('apple').dispatchEvent(new MouseEvent('mouseenter'));
        expect(byId('apple').hasAttribute('title')).toBe(false);

        byId('pear').title = 'Mine';
        const pearLabel = required(
            byId('pear').querySelector<HTMLElement>('.duc-option__label'),
            'the label'
        );
        Object.defineProperty(pearLabel, 'scrollWidth', { configurable: true, value: 300 });
        byId('pear').dispatchEvent(new MouseEvent('mouseenter'));
        expect(byId('pear').title).toBe('Mine');
    });

    it('scrolled into view, brings its group’s heading when it is the group’s first row', () => {
        const host = setup(OptionHost);
        const scrolled: string[] = [];
        for (const element of (fixture.nativeElement as HTMLElement).querySelectorAll('*')) {
            const name = element.tagName === 'SPAN' ? element.textContent?.trim() : element.id;
            element.scrollIntoView = () => scrolled.push(name ?? '');
        }
        option('lemon').scrollIntoView();
        expect(scrolled).toEqual(['Citrus', 'lemon']);

        // Not for a row with no group, nor for a group's later rows.
        scrolled.length = 0;
        option('pear').scrollIntoView();
        option('fig').scrollIntoView();
        expect(scrolled).toEqual(['pear', 'Berries', 'fig']);

        // A row its parent hides isn't the first.
        scrolled.length = 0;
        host.parentHidden.set(['lemon']);
        render();
        option('lime').scrollIntoView();
        expect(scrolled).toEqual(['Citrus', 'lime']);
    });

    it('single: a check at the end once chosen; multiple: a box at the start', () => {
        const host = setup(OptionHost);
        const apple = byId('apple');
        expect(apple.querySelector('.duc-option__checkmark')).toBeNull();
        host.chosen.set('apple');
        render();
        expect(apple.querySelector('.duc-option__checkmark')).not.toBeNull();
        expect(apple.querySelector('.duc-option__checkbox')).toBeNull();

        host.multiple.set(true);
        render();
        expect(apple.querySelector('.duc-option__checkmark')).toBeNull();
        const box = apple.querySelector('.duc-option__checkbox');
        expect(box?.tagName).toBe('DURUSU-PSEUDO-CHECKBOX');
        expect(box?.classList).toContain('duc-checkbox--checked');
        expect(box?.getAttribute('aria-hidden')).toBe('true');
        expect(apple.classList).toContain('duc-option--multiple');
        // The checkbox's look, not its control: nothing in a row may take focus.
        expect(apple.querySelector('input, button, [tabindex]')).toBeNull();

        host.chosen.set(null);
        render();
        expect(apple.querySelector('.duc-option__checkbox')?.classList).not.toContain(
            'duc-checkbox--checked'
        );
        expect(apple.querySelector('.duc-checkbox--disabled')).toBeNull();
        expect(apple.classList).toContain('duc-option--checkbox');

        // A disabled row's box takes the checkbox's disabled look.
        host.pearDisabled.set(true);
        render();
        expect(byId('pear').querySelector('.duc-checkbox--disabled')).not.toBeNull();
    });

    it('needs no parent', () => {
        const host = setup(OrphanHost);
        expect(byId('alone').getAttribute('aria-selected')).toBe('false');
        byId('alone').click();
        expect(host.picked).toBe('x');
    });
});

describe('an option group', () => {
    it('is a group named by its label', () => {
        setup(OptionHost);
        const group = (fixture.nativeElement as HTMLElement).querySelector('durusu-optgroup');
        const labelId = group?.getAttribute('aria-labelledby') ?? '';
        expect(group?.getAttribute('role')).toBe('group');
        expect(document.getElementById(labelId)?.textContent?.trim()).toBe('Citrus');
        expect(document.getElementById(labelId)?.tagName).toBe('SPAN');
    });

    it('projects everything in it, not only options', () => {
        setup(OptionHost);
        expect(byId('separator').closest('durusu-optgroup')).not.toBeNull();
    });

    it('disabled, disables its options', () => {
        const host = setup(OptionHost);
        host.citrusDisabled.set(true);
        render();
        expect(option('lemon').disabled()).toBe(true);
        const group = (fixture.nativeElement as HTMLElement).querySelector('durusu-optgroup');
        expect(group?.getAttribute('aria-disabled')).toBe('true');
        byId('lemon').click();
        expect(host.picks).toEqual([]);
    });
});

describe('OptionModule', () => {
    it('brings the option and the group', () => {
        @Component({
            selector: 'durusu-module-host',
            imports: [OptionModule],
            template: `<durusu-optgroup label="G"
                ><durusu-option id="m" value="m">M</durusu-option></durusu-optgroup
            >`
        })
        class ModuleHost {}
        setup(ModuleHost);
        expect(byId('m').getAttribute('role')).toBe('option');
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the option stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./option.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    // A slot whose name is no token has no fallback: the property silently drops.
    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-option-[a-z0-9-]+\)/);
    });

    it('names tokens after the CSS properties they set', () => {
        for (const reference of [
            'var(--duc-option-padding-inline, 8px)',
            'var(--duc-option-gap, 8px)',
            'var(--duc-option-border-radius, var(--duc-panel-inner-radius, var(--durusu-sys-radius-md)))',
            'var(--duc-option-icon-size, 20px)',
            'var(--duc-option-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-option-icon-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-option-overlay-color, currentColor)',
            'var(--durusu-sys-opacity-hover)',
            'var(--durusu-sys-opacity-hover)',
            'var(--durusu-sys-opacity-press)',
            'var(--duc-option-selected-text-color, light-dark(color-mix(in oklch, var(--durusu-sys-primary), var(--durusu-sys-on-surface) 20%), var(--durusu-sys-primary)))',
            'var(--duc-option-checkmark-color, var(--durusu-sys-primary))',
            'var(--duc-option-optgroup-label-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-option-optgroup-label-padding-block, 8px)',
            'var(--duc-option-transition-duration, var(--durusu-sys-duration-150))',
            'var(--duc-option-transition-easing, var(--durusu-sys-easing-move))',
            'var(--duc-option-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-option-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-option-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-option-optgroup-label-font, var(--durusu-sys-font-weight-semibold) var(--durusu-sys-label-medium-font-size)/var(--durusu-sys-label-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-option-optgroup-label-font, var(--durusu-sys-font-weight-semibold) var(--durusu-sys-label-medium-font-size)/var(--durusu-sys-label-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-option-optgroup-label-font, var(--durusu-sys-font-weight-semibold) var(--durusu-sys-label-medium-font-size)/var(--durusu-sys-label-medium-line-height) var(--durusu-sys-font-family))',
            'var(--durusu-sys-label-medium-letter-spacing)',
            'var(--duc-option-description-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-option-description-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-option-description-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-option-selected-background-color, color-mix(in oklch, var(--durusu-sys-primary) calc(var(--durusu-sys-opacity-hover) * 100%), transparent))',
            'var(--duc-option-disabled-text-color, color-mix(in oklch, var(--durusu-sys-on-surface) calc(var(--durusu-sys-opacity-disabled-content) * 100%), transparent))'
        ]) {
            expect(css, reference).toContain(reference);
        }
        expect(css).not.toMatch(
            /--duc-option-(option-[a-z-]+|checkbox-[a-z-]+|[a-z]+-container-color|selected-color|checkbox-fill-color|checkbox-check-color|disabled-color|optgroup-label-color|duration|easing|text-size|text-line-height|optgroup-label-size|optgroup-label-weight)[,)]/
        );
        // Only the engine's names: none of the draft's, which the engine never emitted.
        expect(css).not.toMatch(
            /--durusu-sys-(text|fill-|overlay-|disabled-text-opacity|outline|state-layer|rounded|label-small-font-weight-strong)/
        );
    });

    it('draws no box of its own: the checkbox’s stylesheet does', () => {
        expect(css).not.toMatch(/\.duc-option__check(box|-path)\b/);
    });

    it('sizes a row at 36px, and a row with a description at 64px', () => {
        expect(css).toContain('var(--duc-option-min-height, 2.25rem)');
        expect(css).toContain('min-height: var(--duc-option-two-line-min-height, 4rem)');
    });

    // The tint is the state layer's background, so states mix into one colour.
    it('tints a chosen row with a check under its state layer, and a row with a box not at all', () => {
        expect(css).toMatch(/\.duc-option \{[^}]*background-color: transparent;/);
        expect(css).toMatch(
            /\.duc-option--selected:where\(:not\(\.duc-option--checkbox\)\) \{\s*background-color: var\(--duc-option-selected-background-color/
        );
        expect(css).toMatch(
            /\.duc-option--selected:where\(:not\(\.duc-option--checkbox\)\):where\(:hover, [^)]+\) \{\s*background-color: color-mix\(in srgb, var\(--duc-option-overlay-color, currentColor\) calc\(var\(--durusu-sys-opacity-hover\) \* 100%\), var\(--duc-option-selected-background-color/
        );
        expect(css).not.toMatch(/\.duc-option--selected \{[^}]*background-color/);
        expect(css).not.toContain('background-image');
    });

    it('takes the colour from a disabled row: no layer, no tint, the disabled text colour', () => {
        expect(css).toMatch(
            /\.duc-option--disabled \{\s*background-color: transparent;\s*color: var\(--duc-option-disabled-text-color/
        );
        expect(css).not.toMatch(/\.duc-option--disabled \{[^}]*opacity: var/);
    });

    it('marks the chosen row by its colour, at its own weight', () => {
        expect(css).toMatch(
            /\.duc-option--selected \{[^}]*color: var\(--duc-option-selected-text-color/
        );
        expect(css).not.toMatch(/\.duc-option--selected \{[^}]*font-weight/);
    });

    // The rows' one layer: the pointer and the keys at hover's strength, then a press.
    it('paints a state layer: the pointer or the keys, then a press, never when disabled', () => {
        expect(css).not.toMatch(/--_row-/);
        const layer = (opacity: string) =>
            `\\{\\s*background-color: color-mix\\(in srgb, var\\(--duc-option-overlay-color, currentColor\\) calc\\(var\\(--durusu-sys-opacity-${opacity}\\)`;
        const at = (pattern: string) => css.search(new RegExp(pattern));
        // The keys' row by the parent's focus model: the active row in a combobox, focus in a select.
        const pointerOrKeys = at(
            `\\.duc-option:where\\(:hover, \\.duc-option--active\\.duc-option--activedescendant, :focus-visible\\) ${layer('hover')}`
        );
        // A ripple host's press is its ripple, so the press tint skips it.
        const press = at(
            `\\.duc-option:where\\(:active:not\\(\\[data-duc-ripple\\]\\)\\) ${layer('press')}`
        );
        const disabled = css.search(/\.duc-option--disabled \{\s*background-color: transparent/);
        expect(pointerOrKeys).toBeGreaterThan(-1);
        expect(press).toBeGreaterThan(pointerOrKeys);
        expect(disabled).toBeGreaterThan(press);
    });

    it('hides a filtered row over any display, and a group with no row left', () => {
        expect(css).toMatch(/\.duc-option\[hidden\] \{\s*display: none !important/);
        expect(css).toContain('.duc-optgroup:not(:has(.duc-option:not([hidden])))');
    });

    it('keeps the selection in forced colours', () => {
        expect(css).toMatch(/forced-colors: active[\s\S]*\.duc-option--selected/);
    });
});

describe('option overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;
    // The option's theme alone, since compiling the whole index per name is slow.
    const themeOnly = (body: string) =>
        compileString(`@use 'option/option-theme' as option;\n${body}`, options).css;

    it('writes a known token as its hook, on the selector it is in', () => {
        const css = themed(
            `.brand-panel { @include durusu.option-overrides((selected-text-color: red)); }`
        );
        // Options render in the overlay, so overrides aren't wrapped in `.duc-option`.
        expect(css).toMatch(/\.brand-panel \{\s*--duc-option-selected-text-color: red/);
    });

    it('fails the build on an old or unknown token', () => {
        for (const old of [
            'option-min-height',
            'option-radius',
            'option-inline-padding',
            'option-gap',
            'option-icon-size',
            'checkbox-radius',
            'checkbox-size',
            'checkbox-border-color',
            'checkbox-checked-background-color',
            'checkbox-mark-color',
            'hover-container-color',
            'active-container-color',
            'hover-background-color',
            'focus-background-color',
            'selected-color',
            'checkbox-fill-color',
            'checkbox-check-color',
            'disabled-color',
            'optgroup-label-color',
            'duration',
            'easing',
            'text-size',
            'text-line-height',
            'optgroup-label-size',
            'optgroup-label-weight',
            'disabled-opacity',
            'description-padding-block'
        ]) {
            expect(() => themeOnly(`.t { @include option.overrides((${old}: 0)); }`), old).toThrow(
                /is not one of the component's tokens/
            );
        }
    }, 30_000);
});
