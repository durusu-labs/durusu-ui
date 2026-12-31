import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { LiveAnnouncer } from '@durusu/base/a11y';
import { Skeleton, SkeletonGroup } from './skeleton';
import { provideSkeletonConfig, provideSkeletonLabels } from './skeleton-config';
import { SkeletonModule } from './skeleton-module';
import { SkeletonAnimation, SkeletonShape } from './skeleton-types';

// Keyed by the type, so a value added there must be added here.
const SKELETON_SHAPES = Object.keys({
    text: 0,
    rectangle: 0,
    circle: 0,
    ring: 0
} satisfies Record<SkeletonShape, 0>) as SkeletonShape[];
const SKELETON_ANIMATIONS = Object.keys({
    shimmer: 0,
    none: 0
} satisfies Record<SkeletonAnimation, 0>) as SkeletonAnimation[];

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
    vi.restoreAllMocks();
});

/** Messages of the warnings raised. */
const warnings = () => warn.mock.calls.map((call: unknown[]) => String(call[0]));

/** Waits past the show delay, after which groups are announced. */
const afterShowDelay = () => new Promise(resolve => setTimeout(resolve, 320));

function render<T>(component: Type<T>) {
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const skeletons = () => [...root.querySelectorAll<HTMLElement>('durusu-skeleton')];
    const skeleton = (index = 0) => skeletons()[index] as HTMLElement;
    const set = (update: (host: T) => void) => {
        update(fixture.componentInstance);
        fixture.detectChanges();
    };
    return { fixture, root, skeletons, skeleton, set };
}

const classes = (element: Element) => [...element.classList].sort();
const lines = (element: Element) => element.querySelectorAll('.duc-skeleton__line').length;

@Component({
    imports: [Skeleton],
    template: `
        <durusu-skeleton
            [shape]="shape()"
            [animation]="animation()"
            [width]="width()"
            [height]="height()"
            [strokeWidth]="strokeWidth()"
            [lines]="lines()"
        />
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Host {
    readonly shape = signal<SkeletonShape | undefined>(undefined);
    readonly animation = signal<SkeletonAnimation | undefined>(undefined);
    readonly width = signal<string | number | null>(null);
    readonly height = signal<string | number | null>(null);
    readonly strokeWidth = signal<string | number | null>(null);
    readonly lines = signal<number | undefined>(undefined);
}

describe('a skeleton', () => {
    // Never read: its group, or the region it stands in, says what is loading.
    it('is hidden from assistive technology, whatever its shape', () => {
        const { skeleton, set } = render(Host);
        for (const shape of SKELETON_SHAPES) {
            set(host => host.shape.set(shape));
            expect(skeleton().getAttribute('aria-hidden')).toBe('true');
            expect(skeleton().hasAttribute('role')).toBe(false);
        }
    });

    it('is one line of text, shimmering, by default', () => {
        const { skeleton } = render(Host);
        expect(classes(skeleton())).toEqual([
            'duc-skeleton',
            'duc-skeleton--animation-shimmer',
            'duc-skeleton--text'
        ]);
        expect(lines(skeleton())).toBe(1);
    });

    it('writes its shape and animation', () => {
        const { skeleton, set } = render(Host);
        set(host => {
            host.shape.set('circle');
            host.animation.set('none');
        });
        expect(classes(skeleton())).toEqual([
            'duc-skeleton',
            'duc-skeleton--animation-none',
            'duc-skeleton--circle'
        ]);
    });

    it('draws a paragraph’s lines for text, and none for any other shape', () => {
        const { skeleton, set } = render(Host);
        set(host => host.lines.set(4));
        expect(lines(skeleton())).toBe(4);
        set(host => {
            host.lines.set(undefined);
            host.shape.set('rectangle');
        });
        expect(lines(skeleton())).toBe(0);
    });

    // A number is pixels; a string as written.
    it('takes a width and a height as lengths', () => {
        const { skeleton, set } = render(Host);
        set(host => {
            host.shape.set('rectangle');
            host.width.set(200);
            host.height.set('7.5rem');
        });
        expect(skeleton().style.inlineSize).toBe('200px');
        expect(skeleton().style.blockSize).toBe('7.5rem');
        set(host => {
            host.width.set('60%');
            host.height.set('120');
        });
        expect(skeleton().style.inlineSize).toBe('60%');
        expect(skeleton().style.blockSize).toBe('120px');
        set(host => {
            host.width.set(null);
            host.height.set(null);
        });
        expect(skeleton().getAttribute('style') ?? '').toBe('');
        expect(warn).not.toHaveBeenCalled();
    });

    // The minimum is for a skeleton that nothing sizes: it would widen a 40px square to 64px.
    it('drops its minimum width once given a width', () => {
        const { skeleton, set } = render(Host);
        expect(skeleton().style.minInlineSize).toBe('');
        set(host => host.width.set(20));
        expect(['0', '0px']).toContain(skeleton().style.minInlineSize);
        set(host => host.width.set(null));
        expect(skeleton().style.minInlineSize).toBe('');
    });

    // A circle stays round by its aspect ratio: only its width is set.
    it('sizes a circle by its width alone', () => {
        const { skeleton, set } = render(Host);
        set(host => {
            host.shape.set('circle');
            host.width.set(64);
        });
        expect(skeleton().style.inlineSize).toBe('64px');
        expect(skeleton().style.blockSize).toBe('');
    });

    // A ring sets its width and its band.
    it('sizes a ring by its width and its stroke width', () => {
        const { skeleton, set } = render(Host);
        set(host => {
            host.shape.set('ring');
            host.width.set('9rem');
            host.strokeWidth.set(8);
        });
        expect(skeleton().classList).toContain('duc-skeleton--ring');
        expect(lines(skeleton())).toBe(0);
        expect(skeleton().style.inlineSize).toBe('9rem');
        expect(skeleton().style.blockSize).toBe('');
        expect(skeleton().style.getPropertyValue('--duc-skeleton-ring-stroke-width')).toBe('8px');
        set(host => host.strokeWidth.set('0.5rem'));
        expect(skeleton().style.getPropertyValue('--duc-skeleton-ring-stroke-width')).toBe(
            '0.5rem'
        );
        set(host => {
            host.width.set(null);
            host.strokeWidth.set(null);
        });
        expect(skeleton().getAttribute('style') ?? '').toBe('');
        expect(warn).not.toHaveBeenCalled();
    });
});

@Component({
    imports: [Skeleton, SkeletonGroup],
    template: `
        <durusu-skeleton-group [label]="label()" [animation]="animation()">
            <durusu-skeleton />
            <durusu-skeleton animation="none" />
        </durusu-skeleton-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Group {
    readonly label = signal<string | undefined>('Loading profile');
    readonly animation = signal<SkeletonAnimation | undefined>(undefined);
}

describe('a skeleton group', () => {
    const group = (root: HTMLElement) => root.querySelector('durusu-skeleton-group') as HTMLElement;
    const label = (root: HTMLElement) =>
        root.querySelector('.duc-skeleton-group__label')?.textContent ?? null;

    it('is the busy container, its label first, for a screen reader', () => {
        const { root } = render(Group);
        expect(group(root).classList).toContain('duc-skeleton-group');
        expect(group(root).getAttribute('aria-busy')).toBe('true');
        expect(group(root).firstElementChild?.className).toBe('duc-skeleton-group__label');
        expect(label(root)).toBe('Loading profile');
    });

    // Announced once it has shown; not again as it changes.
    it('announces its label once, after the show delay', async () => {
        const announce = vi
            .spyOn(TestBed.inject(LiveAnnouncer), 'announce')
            .mockResolvedValue(undefined);
        const { fixture, set } = render(Group);
        await fixture.whenStable();
        expect(announce).not.toHaveBeenCalled();
        await afterShowDelay();
        expect(announce).toHaveBeenCalledTimes(1);
        expect(announce).toHaveBeenCalledWith('Loading profile');
        set(host => host.label.set('Loading account'));
        await afterShowDelay();
        expect(announce).toHaveBeenCalledTimes(1);
    });

    it('says “Loading” with no label of its own, or a blank one', () => {
        const { root, set } = render(Group);
        set(host => host.label.set(undefined));
        expect(label(root)).toBe('Loading');
        set(host => host.label.set('  '));
        expect(label(root)).toBe('Loading');
    });

    // Its skeletons' animation set once; a skeleton's own still wins.
    it('sets its skeletons’ animation, each one’s own winning', () => {
        const { skeleton, set } = render(Group);
        expect(skeleton(0).classList).toContain('duc-skeleton--animation-shimmer');
        set(host => host.animation.set('none'));
        expect(skeleton(0).classList).toContain('duc-skeleton--animation-none');
        expect(skeleton(1).classList).toContain('duc-skeleton--animation-none');
    });
});

@Component({
    imports: [Skeleton, SkeletonGroup],
    template: `
        <durusu-skeleton-group label="Loading profile"><durusu-skeleton /></durusu-skeleton-group>
        @if (feed()) {
            <durusu-skeleton-group label="Loading feed"><durusu-skeleton /></durusu-skeleton-group>
        }
        <durusu-skeleton-group label="Loading feed"><durusu-skeleton /></durusu-skeleton-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Together {
    readonly feed = signal(true);
}

describe('groups appearing together', () => {
    const spied = () =>
        vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce').mockResolvedValue(undefined);

    // The announcer keeps only its latest message: one each would cancel the rest.
    it('are announced as one, in the page’s order, each label once', async () => {
        const announce = spied();
        const { fixture } = render(Together);
        await fixture.whenStable();
        await afterShowDelay();
        expect(announce).toHaveBeenCalledTimes(1);
        expect(announce).toHaveBeenCalledWith('Loading profile, Loading feed');
    });

    // Its content already there: nothing left loading to say.
    it('leave out a group gone before they are announced', async () => {
        const announce = spied();
        const { fixture, set } = render(Together);
        await fixture.whenStable();
        set(host => host.feed.set(false));
        await afterShowDelay();
        // The other group of that label is still there: said, but only once.
        expect(announce).toHaveBeenCalledWith('Loading profile, Loading feed');
    });

    it('are announced by the label they have by then', async () => {
        const announce = spied();
        const { fixture, set } = render(Group);
        await fixture.whenStable();
        set(host => host.label.set('Loading account'));
        await afterShowDelay();
        expect(announce).toHaveBeenCalledWith('Loading account');
    });

    // What is left of an earlier group's delay would announce a load too quick to have shown.
    it('wait their own delay when an earlier group has gone', async () => {
        const announce = spied();
        const wait = (time: number) => new Promise(resolve => setTimeout(resolve, time));
        const first = render(Group);
        await first.fixture.whenStable();
        await wait(150);
        first.fixture.destroy();
        const second = render(Group);
        await second.fixture.whenStable();
        await wait(200);
        expect(announce).not.toHaveBeenCalled();
        await wait(150);
        expect(announce).toHaveBeenCalledTimes(1);
    });

    it('say nothing when every group is gone first', async () => {
        const announce = spied();
        const fixture = TestBed.createComponent(Group);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.destroy();
        await afterShowDelay();
        expect(announce).not.toHaveBeenCalled();
    });
});

@Component({
    imports: [Skeleton, SkeletonGroup],
    template: `
        @if (loading()) {
            <durusu-skeleton-group label="Loading profile"
                ><durusu-skeleton
            /></durusu-skeleton-group>
            <durusu-skeleton shape="circle" />
        } @else {
            <p>Amara Okafor</p>
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Arriving {
    readonly loading = signal(true);
}

describe('content arriving', () => {
    // Too quick to have shown, or with motion off: replaced at once.
    it('replaces the skeletons at once before they have shown', async () => {
        const { fixture, root, set } = render(Arriving);
        await fixture.whenStable();
        set(host => host.loading.set(false));
        await fixture.whenStable();
        expect(root.querySelector('durusu-skeleton-group')).toBeNull();
        expect(root.querySelector('durusu-skeleton')).toBeNull();
        expect(root.querySelector('p')?.textContent).toBe('Amara Okafor');
    });
});

@Component({
    imports: [Skeleton, SkeletonGroup],
    template: `
        <durusu-skeleton />
        <durusu-skeleton shape="rectangle" animation="shimmer" />
        <durusu-skeleton-group><durusu-skeleton /></durusu-skeleton-group>
    `,
    providers: [
        provideSkeletonConfig({ shape: 'circle', animation: 'none' }),
        provideSkeletonLabels({ loading: 'Chargement' })
    ],
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Configured {}

describe('skeleton config and labels', () => {
    it('takes its defaults from the provider; its inputs win', () => {
        const { skeleton } = render(Configured);
        expect(classes(skeleton(0))).toEqual([
            'duc-skeleton',
            'duc-skeleton--animation-none',
            'duc-skeleton--circle'
        ]);
        expect(classes(skeleton(1))).toEqual([
            'duc-skeleton',
            'duc-skeleton--animation-shimmer',
            'duc-skeleton--rectangle'
        ]);
    });

    it('says the provider’s word for loading', () => {
        const { root } = render(Configured);
        expect(root.querySelector('.duc-skeleton-group__label')?.textContent).toBe('Chargement');
    });
});

@Component({
    imports: [Skeleton],
    template: '<durusu-skeleton aria-label="Loading profile" />',
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Named {}

@Component({
    imports: [Skeleton, SkeletonGroup],
    template: `
        <durusu-skeleton-group [animation]="groupAnimation()">
            <durusu-skeleton
                [shape]="shape()"
                [animation]="animation()"
                [lines]="lines()"
                [width]="width()"
                [height]="height()"
                [strokeWidth]="strokeWidth()"
            />
        </durusu-skeleton-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Misused {
    readonly shape = signal<SkeletonShape | undefined>('text');
    readonly animation = signal<SkeletonAnimation | undefined>(undefined);
    readonly groupAnimation = signal<SkeletonAnimation | undefined>(undefined);
    readonly lines = signal<number | undefined>(undefined);
    readonly width = signal<string | number | null>(null);
    readonly height = signal<string | number | null>(null);
    readonly strokeWidth = signal<string | number | null>(null);
}

describe('misuse', () => {
    // An aria-label on a hidden element is never read.
    it('warns for an aria-label, pointing to the group', () => {
        render(Named);
        expect(warnings().join()).toMatch(/aria-label[\s\S]*durusu-skeleton-group/);
    });

    it('warns for a shape or an animation it does not know, naming those it takes, and drops it', () => {
        const misuse: [string, (host: Misused) => void, string][] = [
            [
                'shape ignored "square"',
                host => host.shape.set('square' as SkeletonShape),
                'duc-skeleton--text'
            ],
            [
                'animation ignored "pulse"',
                host => host.animation.set('pulse' as SkeletonAnimation),
                'duc-skeleton--animation-shimmer'
            ],
            [
                'animation ignored "wave"',
                host => host.groupAnimation.set('wave' as SkeletonAnimation),
                'duc-skeleton--animation-shimmer'
            ]
        ];
        for (const [said, change, used] of misuse) {
            warn.mockClear();
            const { skeleton, set } = render(Misused);
            set(change);
            expect(warnings().join(), said).toContain(`${said}. It accepts one of `);
            expect(skeleton().classList, said).toContain(used);
        }
    });

    it('warns for a negative width, drops it, and takes 0', () => {
        const { skeleton, set } = render(Misused);
        set(host => host.width.set(0));
        expect(['0', '0px']).toContain(skeleton().style.inlineSize);
        expect(warn).not.toHaveBeenCalled();
        set(host => host.width.set(-5));
        expect(warnings().join()).toMatch(/width="-5px" is negative/);
        expect(skeleton().style.inlineSize).toBe('');
    });

    it('warns for lines on a shape other than text, drawing none', () => {
        const { skeleton, set } = render(Misused);
        set(host => {
            host.shape.set('rectangle');
            host.lines.set(3);
        });
        expect(warnings().join()).toMatch(/shape="text" only/);
        expect(lines(skeleton())).toBe(0);
    });

    it('warns for lines that are not a whole number, 1 or more, drawing one', () => {
        for (const count of [0, 2.5, -1]) {
            warn.mockClear();
            const { skeleton, set } = render(Misused);
            set(host => host.lines.set(count));
            expect(warn, String(count)).toHaveBeenCalled();
            expect(lines(skeleton()), String(count)).toBe(1);
        }
    });

    // Text is as tall as its lines, a circle or a ring as tall as it is wide.
    it('warns for a height on text, a circle or a ring, and ignores it', () => {
        for (const shape of ['text', 'circle', 'ring'] as const) {
            warn.mockClear();
            const { skeleton, set } = render(Misused);
            set(host => {
                host.shape.set(shape);
                host.height.set(40);
            });
            expect(warnings().join(), shape).toMatch(new RegExp(`shape="${shape}" has a height`));
            expect(skeleton().style.blockSize, shape).toBe('');
        }
    });

    it('warns for a stroke width on a shape other than a ring, and ignores it', () => {
        for (const shape of ['text', 'rectangle', 'circle'] as const) {
            warn.mockClear();
            const { skeleton, set } = render(Misused);
            set(host => {
                host.shape.set(shape);
                host.strokeWidth.set(6);
            });
            expect(warnings().join(), shape).toMatch(/strokeWidth is for shape="ring" only/);
            expect(
                skeleton().style.getPropertyValue('--duc-skeleton-ring-stroke-width'),
                shape
            ).toBe('');
        }
    });

    it('warns for a negative stroke width, and drops it', () => {
        const { skeleton, set } = render(Misused);
        set(host => {
            host.shape.set('ring');
            host.strokeWidth.set(-2);
        });
        expect(warnings().join()).toMatch(/strokeWidth="-2px" is negative/);
        expect(skeleton().style.getPropertyValue('--duc-skeleton-ring-stroke-width')).toBe('');
    });
});

describe('SkeletonModule', () => {
    it('brings the skeleton and its group', () => {
        @Component({
            imports: [SkeletonModule],
            template: `
                <durusu-skeleton-group label="Loading profile"
                    ><durusu-skeleton [lines]="2"
                /></durusu-skeleton-group>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class ModuleHost {}
        const { root, skeleton } = render(ModuleHost);
        expect(root.querySelector('.duc-skeleton-group__label')?.textContent).toBe(
            'Loading profile'
        );
        expect(lines(skeleton())).toBe(2);
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the skeleton stylesheet', () => {
    const sassWarnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./skeleton.scss'), {
            ...options,
            logger: { warn: message => sassWarnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(sassWarnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('styles every class the TypeScript writes', () => {
        const hooks = [
            'duc-skeleton',
            ...SKELETON_SHAPES.map(shape => `duc-skeleton--${shape}`),
            ...SKELETON_ANIMATIONS.filter(animation => animation !== 'none').map(
                animation => `duc-skeleton--animation-${animation}`
            ),
            'duc-skeleton__line',
            'duc-skeleton--leaving',
            'duc-skeleton-group',
            'duc-skeleton-group--leaving',
            'duc-skeleton-group__label'
        ];
        // The hook itself, not a longer one it begins.
        for (const hook of hooks) expect(css, hook).toMatch(new RegExp(`\\.${hook}[\\s,{:.)]`));
    });

    // A flex row stretches an automatic height to its tallest item, whatever the aspect ratio.
    it('keeps a circle and a ring round in a stretching row', () => {
        for (const shape of ['circle', 'ring']) {
            expect(css, shape).toMatch(
                new RegExp(`\\.duc-skeleton--${shape} \\{[^}]*block-size: fit-content;`)
            );
        }
    });

    it('waits as long as the scripts, which read the same token', () => {
        expect(css).toContain('var(--duc-skeleton-show-delay, 300ms)');
    });

    // Physical sides would sweep the shimmer the wrong way in right-to-left text.
    it('keeps to logical sides, no !important, and no direction attribute', () => {
        expect(css).not.toMatch(
            /(border|margin|padding)-(top|bottom|left|right)\b|[^-](left|right|top|bottom):|[^-](width|height):/
        );
        expect(css).not.toMatch(/!important|\[dir=/);
        expect(css).toMatch(
            /\.duc-skeleton__line:where\(:dir\(rtl\)\) \{\s*animation-name: duc-skeleton-shimmer-rtl;/
        );
        expect(css).toMatch(
            /@keyframes duc-skeleton-shimmer-rtl \{\s*from \{\s*background-position: right /
        );
    });

    it('reads only tokens it defines, and only private properties it sets', () => {
        expect(css).not.toMatch(/var\(--duc-skeleton-[a-z0-9-]+\)/);
        const read = new Set([...css.matchAll(/var\((--_[a-z-]+)\)/g)].map(match => match[1]));
        const set = new Set([...css.matchAll(/(--_[a-z-]+):/g)].map(match => match[1]));
        expect([...read].filter(name => !set.has(name))).toEqual([]);
        expect([...set].filter(name => !read.has(name))).toEqual([]);
    });

    it('takes the spec’s values', () => {
        for (const reference of [
            'var(--duc-skeleton-background-color, var(--durusu-sys-surface-subtle))',
            'var(--duc-skeleton-shimmer-color, var(--durusu-sys-surface-strong))',
            'var(--duc-skeleton-border-radius, var(--durusu-sys-radius-md))',
            'var(--duc-skeleton-text-height, 12px)',
            'var(--duc-skeleton-line-border-radius, var(--durusu-sys-radius-full))',
            'var(--duc-skeleton-last-line-width, 60%)',
            'var(--duc-skeleton-circle-border-radius, var(--durusu-sys-radius-full))',
            'var(--duc-skeleton-ring-size, 6rem)',
            'var(--duc-skeleton-ring-stroke-width, 6px)',
            'var(--duc-skeleton-shimmer-duration, calc(var(--durusu-sys-duration-800) * 2))',
            'var(--duc-skeleton-shimmer-easing, var(--durusu-sys-easing-linear))',
            'var(--duc-skeleton-show-delay, 300ms)',
            'var(--duc-skeleton-exit-duration, var(--durusu-sys-duration-150))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    // Fixed to the screen: the band crosses every skeleton at one speed.
    it('sweeps the shimmer across the screen, not across each skeleton', () => {
        expect(css).toMatch(/--animation-shimmer[^{]*\{[^}]*background-attachment: fixed/);
        expect(css).toMatch(/to \{\s*background-position: left 100vw top 0;/);
    });

    it('shows only after the show delay', () => {
        expect(css).toMatch(
            /\.duc-skeleton \{[^}]*animation: duc-skeleton-show 0s var\(--duc-skeleton-show-delay/
        );
        expect(css).toMatch(/@keyframes duc-skeleton-show \{\s*from \{\s*visibility: hidden;/);
    });

    // A block shrinks to nothing in a flex row: a set width fills it there too.
    it('makes text and rectangles as wide as their place', () => {
        expect(css).toMatch(
            /\.duc-skeleton--text,\s*\.duc-skeleton--rectangle \{\s*inline-size: 100%;\s*min-inline-size: var\(--duc-skeleton-min-width/
        );
    });

    // A paragraph as tall as its text: line margins that add up, not collapse.
    it('centres each line’s bar in a line of its text', () => {
        expect(css).toMatch(/\.duc-skeleton--text \{[^}]*flex-direction: column/);
        expect(css).toMatch(/\.duc-skeleton__line \{[^}]*margin-block: max\(0px, \(1lh - /);
    });

    // The band of an SVG ring of the same size and stroke: the real ring covers it exactly.
    it('draws a ring as a band round a hole, as wide as its stroke', () => {
        expect(css).toMatch(
            /\.duc-skeleton--ring \{[^}]*aspect-ratio: 1;[^}]*border-radius: 50%;[^}]*mask-image: radial-gradient\(circle closest-side, transparent calc\(100% - var\(--duc-skeleton-ring-stroke-width, 6px\) - 0\.5px\), #000 calc\(100% - var\(--duc-skeleton-ring-stroke-width, 6px\) \+ 0\.5px\)\)/
        );
        // It shows, shimmers and stops as a rectangle or a circle does.
        expect(css).toMatch(
            /\.duc-skeleton--animation-shimmer:is\([^)]*\.duc-skeleton--ring\) \{\s*animation:\s*duc-skeleton-show/
        );
        expect(css).toMatch(
            /forced-colors: active[\s\S]*\.duc-skeleton--ring,\s*\.duc-skeleton__line \{\s*background-color: GrayText/
        );
    });

    it('stops the shimmer when the system’s motion is reduced or off, or the OS asks', () => {
        for (const state of ['reduced', 'disabled']) {
            expect(css).toMatch(
                new RegExp(`data-durusu-motion=${state}\\][^{]*\\{[^}]*animation: none`)
            );
        }
        expect(css).toMatch(
            /prefers-reduced-motion: reduce[\s\S]*:root:not\(\[data-durusu-motion\]\)[^{]*\{[^}]*background-image: none/
        );
    });

    it('fills in the colour of disabled text in forced colours, still', () => {
        expect(css).toMatch(/forced-colors: active[\s\S]*__line \{\s*background-color: GrayText/);
        expect(css).toMatch(
            /forced-colors: active[\s\S]*__line \{\s*background-image: none;\s*animation: none/
        );
    });
});

describe('skeleton overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;

    it('writes a known token as its hook', () => {
        expect(themed(`.s { @include durusu.skeleton-overrides((border-radius: 0)); }`)).toContain(
            '--duc-skeleton-border-radius: 0'
        );
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of ['color', 'rounded', 'wave-color', 'pulse-opacity', 'text-gap']) {
            expect(
                () => themed(`@include durusu.skeleton-overrides((${unknown}: 0));`),
                unknown
            ).toThrow(/is not one of the component's tokens/);
        }
    });
});
