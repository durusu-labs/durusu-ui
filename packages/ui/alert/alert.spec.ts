// @vitest-environment jsdom

import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { required } from '@durusu/base/testing';
import { Alert } from './alert';
import { provideAlertConfig, provideAlertLabels } from './alert-config';
import { DURUSU_EMBEDDED_ALERT } from './alert-slots';
import { AlertAppearance, AlertColor, AlertLive } from './alert-types';
import { AlertModule } from './alert-module';
import { ALERT_MOTION_TOKENS } from './alert-motion';

// Keyed by type, so a new value has to be added here too.
const ALERT_COLORS = Object.keys({
    neutral: 0,
    info: 0,
    success: 0,
    warning: 0,
    danger: 0
} satisfies Record<AlertColor, 0>) as AlertColor[];
const ALERT_APPEARANCES = Object.keys({
    tonal: 0,
    outlined: 0,
    filled: 0
} satisfies Record<AlertAppearance, 0>) as AlertAppearance[];

afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
});

const root = (fixture: ComponentFixture<unknown>) => fixture.nativeElement as HTMLElement;
const find = (fixture: ComponentFixture<unknown>, selector: string) =>
    required(root(fixture).querySelector<HTMLElement>(selector), selector);
const classes = (element: Element) => [...element.classList].sort();

function render<T>(type: new () => T): ComponentFixture<T> {
    const fixture = TestBed.createComponent(type);
    fixture.detectChanges();
    TestBed.tick();
    return fixture;
}

@Component({
    imports: [AlertModule],
    template: `
        @if (shown()) {
            <durusu-alert
                [color]="color()"
                [appearance]="appearance()"
                [icon]="icon()"
                [dismissible]="dismissible()"
                [dismissLabel]="dismissLabel()"
                [live]="live()"
                (dismissed)="dismissals = dismissals + 1"
            >
                <h3 alertTitle>Title</h3>
                Body text.
            </durusu-alert>
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Host {
    readonly shown = signal(true);
    readonly color = signal<AlertColor | undefined>(undefined);
    readonly appearance = signal<AlertAppearance | undefined>(undefined);
    readonly icon = signal<boolean | undefined>(undefined);
    readonly dismissible = signal<boolean | undefined>(undefined);
    readonly dismissLabel = signal<string | undefined>(undefined);
    readonly live = signal<AlertLive | undefined>(undefined);
    dismissals = 0;
}

function host(): { fixture: ComponentFixture<Host>; app: Host; alert: () => HTMLElement } {
    const fixture = render(Host);
    return { fixture, app: fixture.componentInstance, alert: () => find(fixture, 'durusu-alert') };
}

function update(fixture: ComponentFixture<unknown>): void {
    fixture.detectChanges();
    TestBed.tick();
}

describe('Alert', () => {
    it('is a neutral, tonal alert with its icon and no dismiss button by default', () => {
        const { alert } = host();
        expect(classes(alert())).toEqual(['duc-alert', 'duc-alert--neutral', 'duc-alert--tonal']);
        expect(alert().querySelector('.duc-alert__icon svg')).not.toBeNull();
        expect(alert().querySelector('.duc-alert__dismiss')).toBeNull();
    });

    it('adds a modifier for each colour, neutral included', () => {
        const { fixture, app, alert } = host();
        for (const color of ALERT_COLORS) {
            app.color.set(color);
            update(fixture);
            const modifier = `duc-alert--${color}`;
            expect(classes(alert())).toContain(modifier);
        }
    });

    it('takes each appearance as a modifier', () => {
        const { fixture, app, alert } = host();
        for (const appearance of ALERT_APPEARANCES) {
            app.appearance.set(appearance);
            update(fixture);
            expect(classes(alert())).toContain(`duc-alert--${appearance}`);
        }
    });

    it('draws each status its own glyph, and neutral the info glyph', () => {
        const { fixture, app, alert } = host();
        const glyph = () => required(alert().querySelector('.duc-alert__glyph'), 'glyph').innerHTML;
        const drawn = new Map<AlertColor, string>();
        for (const color of ALERT_COLORS) {
            app.color.set(color);
            update(fixture);
            drawn.set(color, glyph());
        }
        expect(drawn.get('neutral')).toBe(drawn.get('info'));
        expect(new Set(drawn.values()).size).toBe(4);
    });

    it('hides the icon from assistive technology, and drops it with icon off', () => {
        const { fixture, app, alert } = host();
        expect(find(fixture, '.duc-alert__icon').getAttribute('aria-hidden')).toBe('true');
        app.icon.set(false);
        update(fixture);
        expect(alert().querySelector('.duc-alert__icon')).toBeNull();
    });

    it('shows a projected icon in place of the colour’s own', () => {
        @Component({
            imports: [AlertModule],
            template: `<durusu-alert color="success"
                ><i alertIcon class="mine"></i>Saved.</durusu-alert
            >`
        })
        class Custom {}
        const fixture = render(Custom);
        expect(find(fixture, '.duc-alert__icon > .mine')).toBeTruthy();
        expect(root(fixture).querySelector('.duc-alert__glyph')).toBeNull();
    });

    describe('roles', () => {
        it('interrupts for danger, and waits for the rest', () => {
            const { fixture, app, alert } = host();
            const roles = ALERT_COLORS.map(color => {
                app.color.set(color);
                update(fixture);
                return [color, alert().getAttribute('role')];
            });
            expect(Object.fromEntries(roles)).toEqual({
                neutral: 'status',
                info: 'status',
                success: 'status',
                warning: 'status',
                danger: 'alert'
            });
        });

        it('follows live, whatever the colour', () => {
            const { fixture, app, alert } = host();
            app.color.set('danger');
            for (const [live, role] of [
                ['polite', 'status'],
                ['assertive', 'alert'],
                ['off', null]
            ] as const) {
                app.live.set(live);
                update(fixture);
                expect(alert().getAttribute('role'), live).toBe(role);
            }
        });

        it('declares no live region inside a surface that announces it', () => {
            TestBed.configureTestingModule({
                providers: [{ provide: DURUSU_EMBEDDED_ALERT, useValue: true }]
            });
            const { alert } = host();
            expect(alert().hasAttribute('role')).toBe(false);
        });
    });

    describe('dismissal', () => {
        it('shows a small icon button, named by dismissLabel', () => {
            const { fixture, app } = host();
            app.dismissible.set(true);
            update(fixture);
            const button = find(fixture, '.duc-alert__dismiss > button');
            expect(button.classList).toContain('duc-button--icon');
            expect(button.classList).toContain('duc-button--small');
            expect(button.classList).toContain('duc-button--text');
            expect(button.getAttribute('type')).toBe('button');
            expect(button.getAttribute('aria-label')).toBe('Dismiss');
            app.dismissLabel.set('Dismiss the renewal notice');
            update(fixture);
            expect(button.getAttribute('aria-label')).toBe('Dismiss the renewal notice');
        });

        it('asks to be removed when its button is clicked, and does not remove itself', () => {
            const { fixture, app, alert } = host();
            app.dismissible.set(true);
            update(fixture);
            find(fixture, '.duc-alert__dismiss > button').click();
            update(fixture);
            expect(app.dismissals).toBe(1);
            expect(alert()).toBeTruthy();
        });

        it('asks from an alertDismiss button, which never submits a form', () => {
            @Component({
                imports: [AlertModule],
                template: `
                    <form (submit)="submitted = true; $event.preventDefault()">
                        <durusu-alert (dismissed)="dismissed = true">
                            Hi
                            <div alertActions><button alertDismiss>Later</button></div>
                        </durusu-alert>
                    </form>
                `
            })
            class WithDismiss {
                dismissed = false;
                submitted = false;
            }
            const fixture = render(WithDismiss);
            const button = find(fixture, '[alertDismiss]');
            expect(button.getAttribute('type')).toBe('button');
            button.click();
            expect(fixture.componentInstance.dismissed).toBe(true);
            expect(fixture.componentInstance.submitted).toBe(false);
        });

        it('asks from dismiss(), as the button does', () => {
            @Component({
                imports: [AlertModule],
                template: `<durusu-alert #a="durusuAlert" (dismissed)="n = n + 1">Hi</durusu-alert>`
            })
            class ByMethod {
                n = 0;
            }
            const fixture = render(ByMethod);
            fixture.debugElement.children[0]?.injector.get(Alert).dismiss();
            expect(fixture.componentInstance.n).toBe(1);
        });
    });

    describe('parts', () => {
        it('projects the title first, then the content, then the actions', () => {
            @Component({
                imports: [AlertModule],
                template: `
                    <durusu-alert>
                        <div alertActions><button>Undo</button></div>
                        Body
                        <strong alertTitle>Saved</strong>
                    </durusu-alert>
                `
            })
            class Order {}
            const fixture = render(Order);
            const main = find(fixture, '.duc-alert__main');
            expect([...main.children].map(child => child.className)).toEqual([
                'duc-alert__content',
                'duc-alert__actions'
            ]);
            expect(find(fixture, '.duc-alert__content').firstElementChild?.className).toBe(
                'duc-alert__title'
            );
        });

        it('places the actions below the content, or at the end of its row', () => {
            @Component({
                imports: [AlertModule],
                template: `
                    <durusu-alert><div alertActions></div></durusu-alert>
                    <durusu-alert><div alertActions position="end"></div></durusu-alert>
                `
            })
            class Placements {}
            const fixture = render(Placements);
            expect(
                [...root(fixture).querySelectorAll('[alertActions]')].map(
                    element => element.className
                )
            ).toEqual(['duc-alert__actions', 'duc-alert__actions duc-alert__actions--end']);
        });
    });

    describe('config', () => {
        it('supplies every unset input', () => {
            TestBed.configureTestingModule({
                providers: [
                    provideAlertConfig({
                        color: 'info',
                        appearance: 'outlined',
                        icon: false,
                        dismissible: true
                    }),
                    provideAlertLabels({ dismiss: 'Close' })
                ]
            });
            const { fixture, alert } = host();
            expect(classes(alert())).toEqual([
                'duc-alert',
                'duc-alert--info',
                'duc-alert--outlined'
            ]);
            expect(alert().querySelector('.duc-alert__icon')).toBeNull();
            expect(find(fixture, '.duc-alert__dismiss > button').getAttribute('aria-label')).toBe(
                'Close'
            );
        });

        it('yields to the inputs', () => {
            TestBed.configureTestingModule({
                providers: [provideAlertConfig({ appearance: 'filled', dismissible: true })]
            });
            const { fixture, app, alert } = host();
            app.appearance.set('tonal');
            app.dismissible.set(false);
            update(fixture);
            expect(classes(alert())).toContain('duc-alert--tonal');
            expect(alert().querySelector('.duc-alert__dismiss')).toBeNull();
        });
    });

    it('takes boolean attributes as written', () => {
        @Component({
            imports: [AlertModule],
            template: `<durusu-alert dismissible icon="false">Hi</durusu-alert>`
        })
        class Attributes {}
        const fixture = render(Attributes);
        expect(root(fixture).querySelector('.duc-alert__dismiss')).not.toBeNull();
        expect(root(fixture).querySelector('.duc-alert__icon')).toBeNull();
    });

    it('exports the alert and every part from one module', () => {
        @Component({
            imports: [AlertModule],
            template: `
                <durusu-alert>
                    <i alertIcon></i><span alertTitle>T</span>
                    <div alertActions><button alertDismiss>Later</button></div>
                </durusu-alert>
            `
        })
        class WithModule {}
        const fixture = render(WithModule);
        for (const part of ['.duc-alert__title', '.duc-alert__actions', '.duc-alert__icon > i']) {
            expect(find(fixture, part)).toBeTruthy();
        }
        expect(find(fixture, '[alertDismiss]').getAttribute('type')).toBe('button');
    });

    it('is removed at once when it cannot animate', async () => {
        const { fixture, app } = host();
        app.shown.set(false);
        update(fixture);
        await fixture.whenStable();
        expect(root(fixture).querySelector('durusu-alert')).toBeNull();
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./alert.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('styles every class the TypeScript and the template write', () => {
        const hooks = [
            'duc-alert',
            'duc-alert--moving',
            ...ALERT_APPEARANCES.map(appearance => `duc-alert--${appearance}`),
            ...ALERT_COLORS.filter(color => color !== 'neutral').map(
                color => `duc-alert--${color}`
            ),
            'duc-alert__actions--end',
            ...['container', 'icon', 'glyph', 'main', 'content', 'title', 'actions', 'dismiss'].map(
                part => `duc-alert__${part}`
            )
        ];
        for (const hook of hooks) expect(css, hook).toContain(`.${hook}`);
    });

    it('draws the spec’s corners, gap, icon and type', () => {
        expect(css).toContain('var(--duc-alert-border-radius, var(--durusu-sys-radius-lg))');
        expect(css).toContain('var(--duc-alert-gap, 8px)');
        expect(css).toContain('var(--duc-alert-icon-size, 1.25rem)');
        expect(css).toContain(
            'var(--duc-alert-title-font-size, var(--durusu-sys-title-small-font-size))'
        );
        expect(css).toContain('var(--duc-alert-font-size, var(--durusu-sys-body-small-font-size))');
    });

    it('is padded 10px by 12px', () => {
        expect(css).toContain('padding: var(--duc-alert-padding, 10px 12px)');
    });

    it('places the dismiss button the same with an icon and without', () => {
        expect(css).not.toMatch(/:has\(> \.duc-alert__icon\)/);
    });

    it('centres the icon and the dismiss button on the title’s line when there is one', () => {
        expect(css).toMatch(
            /\.duc-alert > \.duc-alert__container > :is\(\.duc-alert__icon, \.duc-alert__dismiss\) \{\s*block-size: var\(--duc-alert-line-height, var\(--durusu-sys-body-small-line-height\)\)/
        );
        expect(css).toMatch(
            /\.duc-alert__title\) > \.duc-alert__container > :is\(\.duc-alert__icon, \.duc-alert__dismiss\) \{\s*block-size: var\(--duc-alert-title-line-height, var\(--durusu-sys-title-small-line-height\)\)/
        );
    });

    it('draws neutral on the page’s surfaces', () => {
        expect(css).toContain(
            'var(--duc-alert-tonal-background-color, var(--durusu-sys-surface-subtle))'
        );
        expect(css).toContain('var(--duc-alert-tonal-text-color, var(--durusu-sys-on-surface))');
        expect(css).toContain(
            'var(--duc-alert-filled-background-color, var(--durusu-sys-surface-inverse))'
        );
        expect(css).toContain(
            'var(--duc-alert-outlined-border-color, light-dark(color-mix(in oklch, var(--durusu-sys-on-surface) 7%, transparent), color-mix(in oklch, var(--durusu-sys-on-surface) 12%, transparent)))'
        );
    });

    it('points each status at its container pair and its role', () => {
        for (const status of ['info', 'success', 'warning', 'danger']) {
            expect(css).toMatch(
                new RegExp(
                    `\\.duc-alert\\.duc-alert--${status} \\{[^}]*--duc-alert-tonal-background-color: var\\(--durusu-sys-${status}-container\\);[^}]*--duc-alert-tonal-text-color: var\\(--durusu-sys-on-${status}-container\\);[^}]*--duc-alert-filled-background-color: var\\(--durusu-sys-${status}\\);`
                )
            );
        }
        expect(css).not.toContain('duc-alert--primary');
    });

    it.each([
        ['tonal', 'tonal-text-color', 'filled-background-color', 'filled-text-color'],
        ['outlined', 'outlined-text-color', 'filled-background-color', 'filled-text-color'],
        // Swapped, or a filled button would vanish into its ground.
        ['filled', 'filled-text-color', 'filled-text-color', 'filled-background-color']
    ])('gives the buttons in a %s alert its colours', (appearance, content, ground, label) => {
        const rule = new RegExp(`\\.duc-alert--${appearance} \\{([^}]*)\\}`).exec(css)?.[1];
        const token = (name: string) =>
            new RegExp(`--duc-${name}: var\\(--duc-alert-([a-z-]+),`).exec(rule ?? '')?.[1];
        expect(token('button-text-text-color')).toBe(content);
        expect(token('button-outlined-text-color')).toBe(content);
        expect(token('button-outlined-border-color')).toBe(content);
        expect(token('button-filled-background-color')).toBe(ground);
        expect(token('button-filled-text-color')).toBe(label);
        expect(token('focus-ring-color')).toBe(content);
    });

    it('lets the script read the motion tokens as the theme writes them, with no private copy', () => {
        const slots = compileString(
            `@use '@durusu/theming/component';
            @use 'alert/alert-tokens';
            @each $name in (enter-duration, exit-duration, move-easing, enter-easing, exit-easing) {
                .#{$name} { slot: component.slot($name, alert-tokens.all-tokens(), alert); }
            }`,
            sassOptions
        ).css;
        const slot = (name: string) =>
            new RegExp(`\\.${name} \\{\\s*slot: ([^;]*);`).exec(slots)?.[1];
        expect(ALERT_MOTION_TOKENS).toEqual({
            enterDuration: slot('enter-duration'),
            exitDuration: slot('exit-duration'),
            moveEasing: slot('move-easing'),
            enterEasing: slot('enter-easing'),
            exitEasing: slot('exit-easing')
        });
        // Dismissal collapses in 150ms on easing-move.
        expect(ALERT_MOTION_TOKENS.exitDuration).toContain('--durusu-sys-duration-150');
        expect(ALERT_MOTION_TOKENS.moveEasing).toContain('--durusu-sys-easing-move');
        expect(css).not.toMatch(/--_/);
    });

    it('uses only system tokens that exist', () => {
        const gone = /--durusu-sys-(text|fill|border|overlay)[-)]/;
        expect(css).not.toMatch(gone);
    });
});

describe('overrides', () => {
    const themed = (body: string) =>
        compileString(`@use 'alert/alert-theme' as alert;\n${body}`, sassOptions).css;

    it('write a known token as its hook', () => {
        const css = themed(
            `.brand { @include alert.overrides((border-radius: 0, padding: 1.25rem, tonal-icon-color: red)); }`
        );
        expect(css).toContain('--duc-alert-border-radius: 0');
        expect(css).toContain('--duc-alert-padding: 1.25rem');
        expect(css).toContain('--duc-alert-tonal-icon-color: red');
    });

    it('fail the build on an unknown token', () => {
        for (const token of ['rounded', 'tint-color', 'dismiss-size', 'title-type']) {
            expect(
                () => themed(`.x { @include alert.overrides((${token}: red)); }`),
                token
            ).toThrow(/is not one of the component's tokens/);
        }
    });
});
