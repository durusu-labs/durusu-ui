import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { compileString } from 'sass';
import { ColorWithNeutral, Size } from '@durusu/ui/common';
import {
    Button,
    ButtonAppearance,
    ButtonModule,
    Fab,
    IconButton,
    provideButtonConfig,
    provideFabConfig,
    provideIconButtonConfig
} from '@durusu/ui/button';

// Keyed by type, so a new value has to be added here too.
const BUTTON_APPEARANCES = Object.keys({
    filled: 0,
    tonal: 0,
    raised: 0,
    outlined: 0,
    text: 0
} satisfies Record<ButtonAppearance, 0>) as ButtonAppearance[];

@Component({
    imports: [Button, IconButton, Fab],
    template: `
        <button
            id="main"
            [durusuButton]="appearance()"
            [color]="color()"
            [size]="size()"
            [disabled]="disabled()"
            [disabledInteractive]="interactive()"
            [loading]="loading()"
            (click)="clicks.set(clicks() + 1)"
        >
            Save
        </button>
        <button id="loader" durusuButton loading>
            <svg id="loader-mark" buttonLoadingIndicator aria-hidden="true"></svg>
            Sending
        </button>
        <button id="icon" durusuIconButton aria-label="Settings" [disabled]="disabled()">
            <svg aria-hidden="true"></svg>
        </button>
        <button id="fab" durusuFab aria-label="Compose" [extended]="extended()">
            <svg aria-hidden="true"></svg>
        </button>
        <a id="link" durusuButton="text" href="#here" [disabled]="disabled()">Here</a>
        <a id="inert" durusuButton="text">Nowhere</a>
        <button id="own" durusuButton aria-disabled="true" tabindex="3">Own</button>
    `
})
class Host {
    readonly appearance = signal<ButtonAppearance | ''>('');
    readonly color = signal<ColorWithNeutral>('primary');
    readonly size = signal<Size>('medium');
    readonly disabled = signal(false);
    readonly interactive = signal(false);
    readonly loading = signal(false);
    readonly extended = signal(false);
    readonly clicks = signal(0);
}

async function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const get = <T extends HTMLElement>(id: string) => root.querySelector(`#${id}`) as T;
    const update = (change: (host: Host) => void) => {
        change(fixture.componentInstance);
        fixture.detectChanges();
    };
    return { fixture, host: fixture.componentInstance, get, update, root };
}

describe('Button', () => {
    it('adds no element inside the native button', async () => {
        const { get } = await setup();
        const button = get<HTMLButtonElement>('main');
        expect(button.children.length).toBe(0);
        expect(button.textContent?.trim()).toBe('Save');
    });

    it('is filled, primary and medium by default', async () => {
        const { get } = await setup();
        expect([...get('main').classList]).toEqual(
            expect.arrayContaining([
                'duc-button',
                'duc-button--filled',
                'duc-button--primary',
                'duc-button--medium'
            ])
        );
    });

    it('takes its emphasis from the attribute, and its role and size from inputs', async () => {
        const { get, update } = await setup();
        update(host => {
            host.appearance.set('outlined');
            host.color.set('danger');
            host.size.set('small');
        });
        const classes = get('main').classList;
        expect(classes.contains('duc-button--outlined')).toBe(true);
        expect(classes.contains('duc-button--danger')).toBe(true);
        expect(classes.contains('duc-button--small')).toBe(true);
        expect(classes.contains('duc-button--filled')).toBe(false);
    });

    it('takes every appearance, raised among them', async () => {
        const { get, update } = await setup();
        for (const appearance of BUTTON_APPEARANCES) {
            update(host => host.appearance.set(appearance));
            const modifiers = [...get('main').classList].filter(name =>
                BUTTON_APPEARANCES.some(value => name === `duc-button--${value}`)
            );
            expect(modifiers).toEqual([`duc-button--${appearance}`]);
        }
    });

    it('takes neutral as a modifier, as it takes a colour role', async () => {
        const { get, update } = await setup();
        update(host => host.color.set('neutral'));
        expect(get('main').classList.contains('duc-button--neutral')).toBe(true);
        expect(get('main').classList.contains('duc-button--primary')).toBe(false);
    });

    it('is never square: an icon-only button is the icon button', async () => {
        const { get } = await setup();
        expect(get('main').classList.contains('duc-button--icon')).toBe(false);
    });
});

describe('loading', () => {
    it('sets aria-busy, aria-disabled and the loading modifier from one input', async () => {
        const { get, update } = await setup();
        const button = get<HTMLButtonElement>('main');
        expect(button.hasAttribute('aria-busy')).toBe(false);
        update(host => host.loading.set(true));
        expect(button.getAttribute('aria-busy')).toBe('true');
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.classList.contains('duc-button--loading')).toBe(true);
        // Still focusable, so not natively disabled.
        expect(button.disabled).toBe(false);
        update(host => host.loading.set(false));
        expect(button.hasAttribute('aria-busy')).toBe(false);
        expect(button.hasAttribute('aria-disabled')).toBe(false);
        expect(button.classList.contains('duc-button--loading')).toBe(false);
    });

    it('swallows the press while loading, before your handler', async () => {
        const { host, get, update } = await setup();
        const button = get<HTMLButtonElement>('main');
        update(component => component.loading.set(true));
        button.click();
        expect(host.clicks()).toBe(0);
        update(component => component.loading.set(false));
        button.click();
        expect(host.clicks()).toBe(1);
    });

    it('takes a static loading attribute, and keeps a [buttonLoadingIndicator] as a child', async () => {
        const { get } = await setup();
        const loader = get('loader');
        expect(loader.getAttribute('aria-busy')).toBe('true');
        expect(loader.querySelector('#loader-mark')?.parentElement).toBe(loader);
    });
});

describe('disabled', () => {
    it('disables a button natively', async () => {
        const { host, get, update } = await setup();
        const button = get<HTMLButtonElement>('main');
        update(component => component.disabled.set(true));
        expect(button.disabled).toBe(true);
        expect(button.hasAttribute('aria-disabled')).toBe(false);
        expect(button.classList.contains('duc-button--disabled')).toBe(true);
        button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect(host.clicks()).toBe(0);
    });

    it('keeps a disabledInteractive button focusable, marked aria-disabled', async () => {
        const { host, get, update } = await setup();
        const button = get<HTMLButtonElement>('main');
        update(component => {
            component.disabled.set(true);
            component.interactive.set(true);
        });
        expect(button.disabled).toBe(false);
        expect(button.getAttribute('aria-disabled')).toBe('true');
        button.focus();
        expect(document.activeElement).toBe(button);
        button.click();
        expect(host.clicks()).toBe(0);
    });

    it('takes a disabled link out of the tab order, marked aria-disabled', async () => {
        const { get, update } = await setup();
        const link = get<HTMLAnchorElement>('link');
        expect(link.hasAttribute('aria-disabled')).toBe(false);
        update(component => component.disabled.set(true));
        expect(link.hasAttribute('disabled')).toBe(false);
        expect(link.getAttribute('aria-disabled')).toBe('true');
        expect(link.getAttribute('tabindex')).toBe('-1');
    });

    it('keeps your own aria-disabled and tabindex', async () => {
        const { get } = await setup();
        const own = get('own');
        expect(own.getAttribute('aria-disabled')).toBe('true');
        expect(own.getAttribute('tabindex')).toBe('3');
    });

    it('styles a link with no href as the platform leaves it', async () => {
        const { get } = await setup();
        const inert = get<HTMLAnchorElement>('inert');
        expect(inert.hasAttribute('href')).toBe(false);
        expect(inert.classList.contains('duc-button--text')).toBe(true);
    });
});

describe('IconButton', () => {
    it('is square, text and primary by default', async () => {
        const { get } = await setup();
        expect([...get('icon').classList]).toEqual(
            expect.arrayContaining([
                'duc-button',
                'duc-button--icon',
                'duc-button--text',
                'duc-button--primary',
                'duc-button--medium'
            ])
        );
    });

    it('shares the state inputs', async () => {
        const { get, update } = await setup();
        update(component => component.disabled.set(true));
        expect((get('icon') as HTMLButtonElement).disabled).toBe(true);
    });

    it('warns when it has no name', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [IconButton],
            template: '<button durusuIconButton><svg aria-hidden="true"></svg></button>'
        })
        class Unnamed {}
        const fixture = TestBed.createComponent(Unnamed);
        fixture.detectChanges();
        await fixture.whenStable();
        expect(warn.mock.calls.some(([message]) => String(message).includes('no name'))).toBe(true);
        warn.mockRestore();
    });
});

describe('Fab', () => {
    it('is a disc, and a pill when extended', async () => {
        const { get, update } = await setup();
        const fab = get('fab');
        expect(fab.classList.contains('duc-button--fab')).toBe(true);
        expect(fab.classList.contains('duc-button--icon')).toBe(true);
        update(component => component.extended.set(true));
        expect(fab.classList.contains('duc-button--icon')).toBe(false);
    });
});

describe('warnings', () => {
    it('warns of an icon-only button', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [Button],
            template:
                '<button durusuButton aria-label="Add"><svg aria-hidden="true"></svg></button>'
        })
        class IconOnly {}
        const fixture = TestBed.createComponent(IconOnly);
        fixture.detectChanges();
        await fixture.whenStable();
        expect(
            warn.mock.calls.some(([message]) => String(message).includes('durusuIconButton'))
        ).toBe(true);
        warn.mockRestore();
    });

    it('does not count an effect layer as content or as an icon', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [Button],
            template: `
                <button id="text" durusuButton>
                    <span buttonEffect aria-hidden="true"></span>Save
                </button>
                <button id="drawn" durusuButton aria-label="Add">
                    <svg aria-hidden="true"></svg><svg buttonEffect aria-hidden="true"></svg>
                </button>
            `
        })
        class Effects {}
        const fixture = TestBed.createComponent(Effects);
        fixture.detectChanges();
        await fixture.whenStable();
        // A label with an effect isn't icon-only; an icon with an effect still is.
        const iconOnly = warn.mock.calls.filter(([message]) =>
            String(message).includes('durusuIconButton')
        );
        expect(iconOnly).toHaveLength(1);
        expect(iconOnly[0]?.[1]).toBe(
            (fixture.nativeElement as HTMLElement).querySelector('#drawn')
        );
        warn.mockRestore();
    });

    it('warns when your aria-disabled="false" contradicts loading', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [Button],
            template: '<button durusuButton aria-disabled="false" loading>Save</button>'
        })
        class Contradiction {}
        const fixture = TestBed.createComponent(Contradiction);
        fixture.detectChanges();
        await fixture.whenStable();
        expect(warn.mock.calls.some(([message]) => String(message).includes('aria-disabled'))).toBe(
            true
        );
        warn.mockRestore();
    });
});

describe('config', () => {
    @Component({
        imports: [Button, IconButton, Fab],
        template: `
            <button id="main" durusuButton disabled>Save</button>
            <button id="icon" durusuIconButton aria-label="Edit">
                <svg aria-hidden="true"></svg>
            </button>
            <button id="fab" durusuFab aria-label="Add"><svg aria-hidden="true"></svg></button>
        `
    })
    class Bare {}

    async function render(providers: Parameters<typeof TestBed.configureTestingModule>[0]) {
        TestBed.configureTestingModule(providers);
        const fixture = TestBed.createComponent(Bare);
        fixture.detectChanges();
        await fixture.whenStable();
        const root = fixture.nativeElement as HTMLElement;
        return (id: string) => root.querySelector(`#${id}`) as HTMLButtonElement;
    }

    it('sets each kind its defaults', async () => {
        const get = await render({
            providers: [
                provideButtonConfig({ appearance: 'tonal', size: 'small' }),
                provideIconButtonConfig({ appearance: 'outlined' }),
                provideFabConfig({ color: 'tertiary' })
            ]
        });
        expect(get('main').classList.contains('duc-button--tonal')).toBe(true);
        expect(get('main').classList.contains('duc-button--small')).toBe(true);
        expect(get('icon').classList.contains('duc-button--outlined')).toBe(true);
        expect(get('icon').classList.contains('duc-button--medium')).toBe(true);
        expect(get('fab').classList.contains('duc-button--tertiary')).toBe(true);
    });

    it('makes every disabled button interactive', async () => {
        const get = await render({
            providers: [provideButtonConfig({ disabledInteractive: true })]
        });
        expect(get('main').disabled).toBe(false);
        expect(get('main').getAttribute('aria-disabled')).toBe('true');
    });
});

describe('focus', () => {
    it('focuses with an origin', async () => {
        const { fixture, get } = await setup();
        const button = get('main');
        const instance = fixture.debugElement
            .query(node => node.nativeElement === button)
            .injector.get(Button);
        instance.focus(undefined, 'keyboard');
        expect(document.activeElement).toBe(button);
    });
});

describe('ButtonModule', () => {
    it('provides all three', async () => {
        @Component({
            imports: [ButtonModule],
            template: `
                <button durusuButton="outlined" type="button">Save</button>
                <button durusuIconButton type="button" aria-label="Edit">
                    <svg aria-hidden="true"></svg>
                </button>
                <button durusuFab type="button" aria-label="Add">
                    <svg aria-hidden="true"></svg>
                </button>
            `
        })
        class ThroughModule {}
        const fixture = TestBed.createComponent(ThroughModule);
        fixture.detectChanges();
        await fixture.whenStable();
        const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll('.duc-button');
        expect(buttons).toHaveLength(3);
    });
});

describe('the button stylesheet', () => {
    const css = compileString('@use "./button";', {
        url: new URL(`file://${__dirname}/spec.scss`),
        loadPaths: [`${__dirname}/../../../node_modules`]
    }).css;

    it('reads every token where it uses it, through no private property', () => {
        expect(css).not.toMatch(/--_[a-z-]+:/);
        expect(css).toContain('block-size: var(--duc-button-medium-height, 2.25rem)');
    });

    it('cuts a text label with an ellipsis: a button holding text alone lays it out as a block', () => {
        // Text in a flex box can't be truncated, so the layout switches to block.
        expect(css).toMatch(
            /\.duc-button:where\(:not\(:has\(> :not\(\[buttonLoadingIndicator\], \[buttonEffect\]\)\)\)\) \{\s*display: inline-block;\s*align-content: center;\s*overflow: clip;\s*overflow-clip-margin: var\(--duc-button-border-width[^;]*;\s*text-overflow: ellipsis;/
        );
    });

    it('cuts a label wrapped in a span, beside an icon', () => {
        expect(css).toMatch(
            /\.duc-button > span:not\(\[buttonLoadingIndicator\], \[buttonEffect\], \.duc-badge\) \{\s*min-inline-size: 0;\s*overflow: hidden;\s*text-overflow: ellipsis;/
        );
    });

    it('draws the states from the modifiers, so loading keeps its colours', () => {
        expect(css).toContain(
            '.duc-button.duc-button--loading:not(:disabled, .duc-button--disabled, a:not([href]))'
        );
        expect(css).toMatch(
            /\.duc-button\.duc-button:is\(:disabled, \.duc-button--disabled, a:not\(\[href\]\)\)/
        );
        expect(css).not.toContain('aria-busy');
        expect(css).not.toContain('aria-disabled');
    });

    it("places an effect layer over the fill and under the content, in the button's shape", () => {
        expect(css).toMatch(
            /\.duc-button > \[buttonEffect\] \{\s*position: absolute;\s*z-index: -1;\s*inset: calc\(-1 \* var\(--duc-button-border-width[^;]*;\s*box-sizing: border-box;\s*border-radius: inherit;\s*overflow: hidden;\s*pointer-events: none;/
        );
        // The host is its own stacking context, so the layer stays above the fill.
        expect(css).toMatch(/\.duc-button \{[^}]*isolation: isolate;/);
    });

    it("pads an icon's side less than the label's, on whichever side it is written", () => {
        const trim =
            'max(0px, var(--duc-button-medium-padding-inline, 16px) - var(--duc-button-medium-icon-padding-inline, 12px))';
        // An icon button is square and is left alone.
        const start = css.indexOf(
            '.duc-button--medium:not(.duc-button--icon):has(> :is(svg, img, .duc-icon):not([buttonLoadingIndicator], [buttonEffect]))'
        );
        expect(start).toBeGreaterThan(-1);
        const block = css.slice(start);
        // The icon reaches over the padding on both sides and the gap grows by as much, so the
        // label stays 8px away.
        expect(block).toContain(`gap: calc(var(--duc-button-gap, 8px) + ${trim});`);
        expect(block).toContain(`margin-inline: calc(-1 * ${trim});`);
    });

    it('never takes an effect layer for an icon', () => {
        expect(css).toContain(
            ':is(svg, img, .duc-icon):not([buttonLoadingIndicator], [buttonEffect])'
        );
    });

    it('drops the effect layer when disabled and in forced colours, and stops it with motion off', () => {
        expect(css).toMatch(
            /\.duc-button:is\(:disabled, \.duc-button--disabled, a:not\(\[href\]\)\) > \[buttonEffect\] \{\s*display: none;/
        );
        expect(css).toMatch(
            /@media \(forced-colors: active\)[\s\S]*\.duc-button > \[buttonEffect\] \{\s*display: none;/
        );
        expect(css).toMatch(
            /:root\[data-durusu-motion=disabled\] \.duc-button > \[buttonEffect\] \*[^{]*\{\s*animation: none;\s*transition: none;/
        );
    });

    it("mixes the state layer into each appearance's own fill", () => {
        expect(css).toMatch(
            /\.duc-button--filled:hover[^{]*\{\s*background-color: color-mix\(in oklab, var\(--duc-button-filled-text-color/
        );
    });
});
