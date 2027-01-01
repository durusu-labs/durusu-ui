import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { Orientation } from '@durusu/ui/common';
import { Timeline } from './timeline';
import { provideTimelineConfig, provideTimelineLabels } from './timeline-config';
import {
    TimelineConnector,
    TimelineMarker,
    TimelineOpposite,
    TimelineTitle
} from './timeline-slots';
import { TimelineItem } from './timeline-item';
import { TimelineAlign, TimelineStatus } from './timeline-types';
import { TimelineModule } from './timeline-module';

// Keyed by the type, so a new status must be added here.
const TIMELINE_ALIGNS = Object.keys({
    start: 0,
    end: 0,
    alternate: 0
} satisfies Record<TimelineAlign, 0>) as TimelineAlign[];
const TIMELINE_STATUSES = Object.keys({
    completed: 0,
    current: 0,
    upcoming: 0,
    success: 0,
    error: 0
} satisfies Record<TimelineStatus, 0>) as TimelineStatus[];

// Keyed by the type, so a new orientation must be added here.
const orientations: Record<Orientation, 0> = { horizontal: 0, vertical: 0 };
const ORIENTATIONS = Object.keys(orientations) as Orientation[];

afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
});

function render<T>(component: Type<T>) {
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const timeline = (index = 0) => root.querySelectorAll<HTMLElement>('durusu-timeline')[index];
    const items = () => [...root.querySelectorAll<HTMLElement>('durusu-timeline-item')];
    const item = (index: number) => {
        const found = items()[index];
        if (!found) throw new Error(`No item ${String(index)}`);
        return found;
    };
    const set = (change: (host: T) => void) => {
        change(fixture.componentInstance);
        fixture.detectChanges();
    };
    return { root, timeline, items, item, set };
}

const classes = (element: Element | undefined) => [...(element?.classList ?? [])].sort();
const statusWords = (item: HTMLElement) =>
    item.querySelector('.duc-timeline-item__status')?.textContent.trim() ?? null;

@Component({
    imports: [Timeline, TimelineItem, TimelineTitle, TimelineOpposite, TimelineConnector],
    template: `
        <durusu-timeline [orientation]="orientation()" [align]="align()" aria-label="Order">
            <durusu-timeline-item [status]="first()">
                <time timelineOpposite datetime="2026-11-20T09:15">09:15</time>
                <span timelineTitle>Ordered</span>
                <p>Confirmation sent.</p>
                <span timelineConnector>2 days</span>
            </durusu-timeline-item>
            <durusu-timeline-item status="current">
                <span timelineTitle>Packed</span>
            </durusu-timeline-item>
            <durusu-timeline-item status="upcoming">
                <span timelineTitle>Shipped</span>
            </durusu-timeline-item>
            <durusu-timeline-item status="success">
                <span timelineTitle>Delivered</span>
            </durusu-timeline-item>
            <durusu-timeline-item status="error">
                <span timelineTitle>Refund failed</span>
            </durusu-timeline-item>
            <durusu-timeline-item>
                <span timelineTitle>A note</span>
            </durusu-timeline-item>
        </durusu-timeline>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Host {
    readonly orientation = signal<Orientation | undefined>(undefined);
    readonly align = signal<TimelineAlign | undefined>(undefined);
    readonly first = signal<TimelineStatus | undefined>('completed');
}

describe('Timeline', () => {
    it('is a list of list items, vertical with the content at the start by default', () => {
        const { timeline, items } = render(Host);
        expect(timeline()?.getAttribute('role')).toBe('list');
        expect(timeline()?.getAttribute('aria-label')).toBe('Order');
        expect(classes(timeline())).toEqual([
            'duc-timeline',
            'duc-timeline--align-start',
            'duc-timeline--vertical'
        ]);
        expect(items().every(item => item.getAttribute('role') === 'listitem')).toBe(true);
    });

    it('lays out horizontally, with the content at the end or on each side in turn', () => {
        const { timeline, set } = render(Host);
        set(host => {
            host.orientation.set('horizontal');
            host.align.set('alternate');
        });
        expect(classes(timeline())).toEqual([
            'duc-timeline',
            'duc-timeline--align-alternate',
            'duc-timeline--horizontal'
        ]);
        set(host => host.align.set('end'));
        expect(classes(timeline())).toContain('duc-timeline--align-end');
    });
});

describe('inputs', () => {
    it('drop a value they do not know, and say so', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { timeline, item, set } = render(Host);
        set(host => {
            host.orientation.set('sideways' as never);
            host.align.set('middle' as never);
            host.first.set('done' as never);
        });
        expect(classes(timeline())).toEqual([
            'duc-timeline',
            'duc-timeline--align-start',
            'duc-timeline--vertical'
        ]);
        expect(item(0).classList).toContain('duc-timeline-item--status-none');
        expect(warn).toHaveBeenCalledTimes(3);
    });
});

describe('TimelineItem status', () => {
    it('writes its status as a class, a plain event none', () => {
        const { items } = render(Host);
        expect(
            items().map(item => [...item.classList].find(name => name.includes('--status-')))
        ).toEqual([
            'duc-timeline-item--status-completed',
            'duc-timeline-item--status-current',
            'duc-timeline-item--status-upcoming',
            'duc-timeline-item--status-success',
            'duc-timeline-item--status-error',
            'duc-timeline-item--status-none'
        ]);
    });

    it('draws status events as icon discs, and every other item as a dot', () => {
        const { items } = render(Host);
        expect(
            items().map(item => item.classList.contains('duc-timeline-item--icon-marker'))
        ).toEqual([false, false, false, true, true, false]);
    });

    it('reads its status out, and the current step as aria-current', () => {
        const { items } = render(Host);
        expect(items().map(statusWords)).toEqual([
            'Completed',
            null,
            'Upcoming',
            'Succeeded',
            'Failed',
            null
        ]);
        expect(items().map(item => item.getAttribute('aria-current'))).toEqual([
            null,
            'step',
            null,
            null,
            null,
            null
        ]);
    });

    // The accessible text leaves out the hidden marker, line and label.
    it('reads its status after the opposite and before the content', () => {
        const { item } = render(Host);
        const read = item(0).cloneNode(true) as HTMLElement;
        read.querySelectorAll('[aria-hidden="true"]').forEach(hidden => {
            hidden.remove();
        });
        const walker = document.createTreeWalker(read, NodeFilter.SHOW_TEXT);
        const words: string[] = [];
        while (walker.nextNode()) words.push(walker.currentNode.textContent?.trim() ?? '');
        expect(words.filter(Boolean)).toEqual([
            '09:15',
            'Completed',
            'Ordered',
            'Confirmation sent.'
        ]);
    });

    it('follows its status bound to state', () => {
        const { item, set } = render(Host);
        set(host => host.first.set('current'));
        expect(item(0).getAttribute('aria-current')).toBe('step');
        expect(statusWords(item(0))).toBeNull();
        set(host => host.first.set('error'));
        expect(item(0).classList).toContain('duc-timeline-item--icon-marker');
        expect(statusWords(item(0))).toBe('Failed');
        set(host => host.first.set(undefined));
        expect(item(0).hasAttribute('aria-current')).toBe(false);
        expect(item(0).classList).toContain('duc-timeline-item--status-none');
        expect(item(0).classList).not.toContain('duc-timeline-item--icon-marker');
    });

    // Success and failure differ by more than colour.
    it('draws a check for success and an exclamation mark for an error, and no glyph else', () => {
        const { items } = render(Host);
        expect(
            items().map(item => item.querySelectorAll('.duc-timeline-item__glyph').length)
        ).toEqual([0, 0, 0, 1, 1, 0]);
        const path = (index: number) =>
            items()[index]?.querySelector('.duc-timeline-item__glyph path')?.getAttribute('d');
        expect(path(3)).not.toBe(path(4));
        expect(
            items().every(item =>
                [...item.querySelectorAll('svg')].every(
                    svg => svg.getAttribute('aria-hidden') === 'true'
                )
            )
        ).toBe(true);
    });
});

describe('TimelineItem slots', () => {
    it('places the opposite, the title and the content, and hides the line and its words', () => {
        const { item } = render(Host);
        const first = item(0);
        expect(first.querySelector('.duc-timeline-item__opposite > time')?.textContent).toBe(
            '09:15'
        );
        expect(
            first.querySelector('.duc-timeline-item__content > .duc-timeline-item__title')
        ).not.toBeNull();
        const axis = first.querySelector('.duc-timeline-item__axis');
        expect(axis?.getAttribute('aria-hidden')).toBe('true');
        expect(
            axis?.querySelector(
                '.duc-timeline-item__connector > .duc-timeline-item__connector-label'
            )?.textContent
        ).toBe('2 days');
    });

    it('leaves the opposite empty without one', () => {
        const { item } = render(Host);
        expect(item(1).querySelector('.duc-timeline-item__opposite')?.childNodes.length).toBe(0);
    });
});

@Component({
    imports: [Timeline, TimelineItem, TimelineTitle, TimelineMarker],
    template: `
        <durusu-timeline aria-label="Steps">
            <durusu-timeline-item status="completed">
                <span timelineMarker>1</span>
                <span timelineTitle>One</span>
            </durusu-timeline-item>
            <durusu-timeline-item status="error">
                <span timelineMarker>2</span>
                <span timelineTitle>Two</span>
            </durusu-timeline-item>
            <durusu-timeline-item>
                <span timelineTitle>Three</span>
            </durusu-timeline-item>
        </durusu-timeline>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class CustomMarker {}

describe('TimelineMarker', () => {
    it('takes the glyph’s place in an icon disc', () => {
        const { item } = render(CustomMarker);
        for (const index of [0, 1]) {
            expect(item(index).classList).toContain('duc-timeline-item--custom-marker');
            expect(item(index).classList).toContain('duc-timeline-item--icon-marker');
            expect(item(index).querySelector('.duc-timeline-item__glyph')).toBeNull();
        }
        expect(
            item(0).querySelector('.duc-timeline-item__marker > .duc-timeline-item__marker-content')
                ?.textContent
        ).toBe('1');
        expect(item(2).classList).not.toContain('duc-timeline-item--custom-marker');
    });

    it('is hidden from a screen reader', () => {
        const { item } = render(CustomMarker);
        const marker = item(0).querySelector('.duc-timeline-item__marker-content');
        expect(marker?.closest('[aria-hidden="true"]')).not.toBeNull();
    });
});

@Component({
    imports: [Timeline, TimelineItem, TimelineMarker],
    template: `
        <durusu-timeline aria-label="Deep">
            <durusu-timeline-item status="success">
                <div><span timelineMarker>1</span></div>
            </durusu-timeline-item>
        </durusu-timeline>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class DeepMarker {}

describe('a marker deeper in the content', () => {
    it('is content, and the status glyph stays', () => {
        const { item } = render(DeepMarker);
        expect(item(0).classList).not.toContain('duc-timeline-item--custom-marker');
        expect(item(0).querySelector('.duc-timeline-item__glyph')).not.toBeNull();
        expect(
            item(0).querySelector('.duc-timeline-item__content .duc-timeline-item__marker-content')
        ).not.toBeNull();
    });
});

@Component({
    imports: [Timeline, TimelineItem],
    template: `
        <durusu-timeline aria-label="A">
            <durusu-timeline-item status="completed">A</durusu-timeline-item>
            <durusu-timeline-item status="error">B</durusu-timeline-item>
            <durusu-timeline-item status="success">C</durusu-timeline-item>
        </durusu-timeline>
        <durusu-timeline aria-label="B" orientation="vertical" align="end">
            <durusu-timeline-item status="upcoming">D</durusu-timeline-item>
        </durusu-timeline>
    `,
    providers: [
        provideTimelineConfig({ orientation: 'horizontal', align: 'alternate' }),
        provideTimelineLabels({ completed: 'Terminé', error: 'Échec' })
    ],
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Configured {}

describe('provideTimelineConfig and provideTimelineLabels', () => {
    it('take the defaults from the provider, and the inputs win', () => {
        const { timeline } = render(Configured);
        expect(classes(timeline(0))).toContain('duc-timeline--horizontal');
        expect(classes(timeline(0))).toContain('duc-timeline--align-alternate');
        expect(classes(timeline(1))).toContain('duc-timeline--vertical');
        expect(classes(timeline(1))).toContain('duc-timeline--align-end');
    });

    it('read the statuses in the provider’s words, keeping the rest', () => {
        const { items } = render(Configured);
        expect(items().map(statusWords)).toEqual(['Terminé', 'Échec', 'Succeeded', 'Upcoming']);
    });
});

@Component({
    imports: [TimelineItem],
    template: '<durusu-timeline-item status="completed">Alone</durusu-timeline-item>',
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Orphan {}

@Component({
    imports: [Timeline, TimelineItem],
    template: `
        <durusu-timeline aria-label="Wrapped">
            <div><durusu-timeline-item>Wrapped</durusu-timeline-item></div>
        </durusu-timeline>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Wrapped {}

@Component({
    imports: [Timeline, TimelineItem, TimelineMarker],
    template: `
        <durusu-timeline aria-label="Unprojected">
            <durusu-timeline-item>
                <ng-container><span timelineMarker>1</span></ng-container>
            </durusu-timeline-item>
        </durusu-timeline>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Unprojected {}

describe('misuse warnings', () => {
    const warned = () =>
        (vi.mocked(console.warn).mock.calls as unknown[][]).map(call => String(call[0]));

    it('warns of an item outside a timeline, and still renders it', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { item } = render(Orphan);
        expect(warned()).toEqual([
            expect.stringMatching(/^\[durusu-timeline\].*outside a durusu-timeline/)
        ]);
        expect(item(0).getAttribute('role')).toBe('listitem');
        expect(statusWords(item(0))).toBe('Completed');
    });

    it('warns of an item wrapped inside a timeline', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render(Wrapped);
        expect(warned()).toEqual([expect.stringMatching(/not its direct child/)]);
    });

    it('warns of a marker the item cannot show', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render(Unprojected);
        expect(warned()).toEqual([expect.stringContaining('ngProjectAs="[timelineMarker]"')]);
    });

    it('warns of nothing in a timeline used as documented', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render(Host);
        render(CustomMarker);
        expect(warned()).toEqual([]);
    });

    describe('in production', () => {
        const flags = globalThis as { ngDevMode?: unknown };
        let devMode: unknown;
        beforeAll(() => {
            devMode = flags.ngDevMode;
            flags.ngDevMode = false;
        });
        afterAll(() => {
            flags.ngDevMode = devMode;
        });

        it('checks nothing', () => {
            vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            render(Orphan);
            expect(warned()).toEqual([]);
        });
    });
});

describe('TimelineModule', () => {
    it('brings the timeline, its items and their slots', () => {
        @Component({
            imports: [TimelineModule],
            template: `
                <durusu-timeline aria-label="Module">
                    <durusu-timeline-item status="completed">
                        <time timelineOpposite>09:15</time>
                        <span timelineMarker>1</span>
                        <span timelineTitle>Ordered</span>
                        <span timelineConnector>2 days</span>
                    </durusu-timeline-item>
                    <durusu-timeline-item>Next</durusu-timeline-item>
                </durusu-timeline>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class ModuleHost {}
        const { item } = render(ModuleHost);
        const first = item(0);
        expect(first.querySelector('.duc-timeline-item__opposite > time')).not.toBeNull();
        expect(first.querySelector('.duc-timeline-item__marker-content')?.textContent).toBe('1');
        expect(first.querySelector('.duc-timeline-item__title')).not.toBeNull();
        expect(first.querySelector('.duc-timeline-item__connector-label')).not.toBeNull();
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('timeline stylesheet', () => {
    const warnings: string[] = [];
    let css = '';
    /** Declarations of the first rule whose selector is exactly `selector`. */
    const rule = (selector: string) => {
        const start = css.indexOf(`${selector} {`);
        if (start < 0) throw new Error(`No rule ${selector}.`);
        return css.slice(start, css.indexOf('}', start));
    };

    beforeAll(() => {
        css = compile(here('./timeline.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('styles every class the TypeScript writes', () => {
        const hooks = [
            ...ORIENTATIONS.map(orientation => `duc-timeline--${orientation}`),
            ...TIMELINE_ALIGNS.map(align => `duc-timeline--align-${align}`),
            ...[...TIMELINE_STATUSES, 'none']
                .filter(status => !['completed', 'none'].includes(status))
                .map(status => `duc-timeline-item--status-${status}`),
            'duc-timeline-item--icon-marker',
            ...[
                'opposite',
                'axis',
                'head',
                'marker',
                'glyph',
                'connector',
                'connector-label',
                'content',
                'title',
                'status'
            ].map(element => `duc-timeline-item__${element}`)
        ];
        for (const hook of hooks) expect(css, hook).toMatch(new RegExp(`\\.${hook}[\\s,{:.]`));
    });

    // Physical sides would break right-to-left layouts.
    it('keeps to logical sides, with no !important and no direction attribute', () => {
        expect(css).not.toMatch(
            /(border|margin|padding)-(top|bottom|left|right)\b|[^-](left|right|top|bottom):/
        );
        expect(css).not.toMatch(/!important|\[dir=/);
    });

    it('reads only tokens it defines, and only private properties it sets', () => {
        expect(css).not.toMatch(/var\(--duc-timeline-[a-z0-9-]+\)/);
        const read = new Set([...css.matchAll(/var\((--_[a-z-]+)\)/g)].map(match => match[1]));
        const set = new Set([...css.matchAll(/(--_[a-z-]+):/g)].map(match => match[1]));
        expect([...read].filter(name => !set.has(name))).toEqual([]);
        expect([...set].filter(name => !read.has(name))).toEqual([]);
    });

    it('takes the design system’s values', () => {
        for (const reference of [
            'var(--duc-timeline-marker-size, 12px)',
            'var(--duc-timeline-icon-marker-size, 32px)',
            'var(--duc-timeline-marker-color, var(--durusu-sys-primary))',
            'var(--duc-timeline-upcoming-marker-color, var(--durusu-sys-outline))',
            'var(--duc-timeline-upcoming-marker-background-color, var(--durusu-sys-surface))',
            'var(--duc-timeline-success-marker-background-color, var(--durusu-sys-success-container))',
            'var(--duc-timeline-success-marker-color, var(--durusu-sys-on-success-container))',
            'var(--duc-timeline-error-marker-background-color, var(--durusu-sys-danger-container))',
            'var(--duc-timeline-error-marker-color, var(--durusu-sys-on-danger-container))',
            'var(--duc-timeline-icon-marker-background-color, var(--durusu-sys-primary-container))',
            'var(--duc-timeline-connector-color, var(--durusu-sys-outline-subtle))',
            'var(--duc-timeline-rail-min-width, 20px)',
            'var(--duc-timeline-gap, 12px)',
            'var(--duc-timeline-item-gap, 24px)',
            'var(--duc-timeline-title-font-size, var(--durusu-sys-title-small-font-size))',
            'var(--duc-timeline-title-font-weight, var(--durusu-sys-font-weight-semibold))',
            'var(--duc-timeline-title-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-timeline-opposite-font-size, var(--durusu-sys-body-small-font-size))',
            'var(--duc-timeline-opposite-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-timeline-font-size, var(--durusu-sys-body-small-font-size))',
            'var(--duc-timeline-text-color, var(--durusu-sys-on-surface-muted))'
        ]) {
            expect(css, reference).toContain(reference);
        }
        expect(css).toMatch(/--duc-timeline-connector-width, 2px/);
        expect(css).toContain(
            'var(--duc-timeline-completed-connector-color, var(--duc-timeline-marker-color, var(--durusu-sys-primary)))'
        );
        expect(css).toMatch(
            /--duc-timeline-current-halo-color, color-mix\(in oklch, var\(--duc-timeline-marker-color, var\(--durusu-sys-primary\)\)[^;]*--durusu-sys-opacity-press/
        );
    });

    // Separate boxes snap apart and miss each other by up to 1.5px at some zooms.
    it('paints the dot and the line at the middle of the same box', () => {
        expect(css).toMatch(
            /__head::before \{[^}]*inset-inline: 0;[^}]*radial-gradient\(\s*circle at 50% 50%/
        );
        expect(css).toMatch(
            /--vertical > \* > \* > \.duc-timeline-item__head,\s*\.duc-timeline--vertical > \* > \* > \.duc-timeline-item__connector \{\s*align-self: stretch/
        );
        expect(css).toMatch(
            /--vertical > \* > \* > \.duc-timeline-item__connector::after \{[^}]*linear-gradient\(\s*90deg/
        );
        expect(css).toMatch(
            /--horizontal > \* > \* > \.duc-timeline-item__connector::after \{[^}]*linear-gradient\(\s*180deg/
        );
        expect(css).not.toMatch(/__connector::(before|after)[^{]*\{[^}]*border/);
    });

    // Horizontally, the head's start half takes the colour of the line coming in.
    it('colours the line after a completed step, and the start half of the next head', () => {
        const completed = 'var(--duc-timeline-completed-connector-color';
        expect(css).toMatch(
            /--vertical > :where\(\.duc-timeline-item--status-completed\) > \* > \.duc-timeline-item__connector::before,[^{]*\{\s*background: linear-gradient\(90deg[^}]*var\(--duc-timeline-completed-connector-color/
        );
        const nextHead = css.match(
            /--horizontal > :where\(\.duc-timeline-item--status-completed \+ \.duc-timeline-item\) > \* > \.duc-timeline-item__head::before \{([^}]*)\}/
        )?.[1];
        // The start half is the second layer.
        const layers = nextHead?.split('linear-gradient(') ?? [];
        expect(layers[1]).toContain(completed);
        expect(layers[2]).not.toContain(completed);
        expect(css).not.toMatch(/--_(line|lead)-color/);
    });

    // Edges ease over one device pixel at each density.
    it('eases every edge over one device pixel', () => {
        expect(css).toMatch(/\.duc-timeline \{[^}]*--_half-pixel: 0\.5px/);
        expect(css).toMatch(
            /@media \(resolution >= 2dppx\) \{\s*\.duc-timeline \{\s*--_half-pixel: 0\.25px/
        );
        expect(css).toMatch(
            /radial-gradient\(circle at 50% 50%, var\(--_fill\) calc\([^,]*- var\(--_half-pixel\)\), var\(--_edge\) min\(/
        );
        expect(rule('.duc-timeline-item__glyph')).toContain('shape-rendering: geometricPrecision;');
    });

    it('registers the dot’s colours, so they ease between statuses', () => {
        for (const name of ['--_fill', '--_edge', '--_halo']) {
            expect(css).toMatch(new RegExp(`@property ${name} \\{[^}]*syntax: "<color>"`));
        }
        expect(css).toMatch(/\.duc-timeline-item \{[^}]*transition:[^;]*--_fill/);
    });

    it('keeps the drawing in system colours under forced colours', () => {
        const forced = css.slice(css.indexOf('@media (forced-colors: active)'));
        expect(forced).toMatch(/--_fill: CanvasText/);
        expect(forced).toMatch(/--_halo: Highlight/);
        expect(forced).toMatch(/forced-color-adjust: none/);
        expect(forced).toMatch(
            /--icon-marker > \* > \* > \.duc-timeline-item__marker \{[^}]*border:/
        );
    });
});

describe('timeline-overrides', () => {
    const themed = (body: string) =>
        compileString(`@use 'index' as durusu;\n${body}`, sassOptions).css;

    it('writes a known token as its custom property', () => {
        expect(
            themed(`.t { @include durusu.timeline-overrides((marker-size: 16px, item-gap: 0)); }`)
        ).toMatch(/\.t \{[^}]*--duc-timeline-marker-size: 16px/);
    });

    it('fails the build on an unknown token', () => {
        expect(() =>
            themed(`.t { @include durusu.timeline-overrides((marker-diameter: 16px)); }`)
        ).toThrow(/is not one of the component's tokens/);
    });
});
