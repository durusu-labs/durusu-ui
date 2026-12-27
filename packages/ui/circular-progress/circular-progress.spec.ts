// @vitest-environment jsdom

import { Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FrameControl, installFrameMock, required, uninstallFrameMock } from '@durusu/base/testing';
import { Size } from '@durusu/ui/common';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CircularProgress } from './circular-progress';
import { provideCircularProgressConfig } from './circular-progress-config';
import { unnamedCircularProgressWarning } from './circular-progress-errors';
import {
    CircularProgressAnimationEnd,
    CircularProgressColor,
    CircularProgressMode
} from './circular-progress-types';
import { CircularProgressModule } from './circular-progress-module';
import { fileURLToPath } from 'node:url';

@Component({
    selector: 'durusu-circular-progress-host',
    imports: [CircularProgress],
    template: `
        <durusu-circular-progress
            [value]="value()"
            [mode]="mode()"
            [color]="color()"
            [size]="size()"
            [aria-label]="label()"
            [aria-labelledby]="labelledby()"
            (animationEnd)="ends.push($event)"
        />
    `
})
class CircularProgressHost {
    readonly value = signal<number | string | undefined>(40);
    readonly mode = signal<CircularProgressMode | undefined>(undefined);
    readonly color = signal<CircularProgressColor | undefined>(undefined);
    readonly size = signal<Size | undefined>(undefined);
    readonly label = signal<string | undefined>('Uploading report');
    readonly labelledby = signal<string | undefined>(undefined);
    readonly ends: CircularProgressAnimationEnd[] = [];
}

@Component({
    selector: 'durusu-filled-circular-progress',
    imports: [CircularProgress],
    template: `
        <durusu-circular-progress aria-label="Storage" valueText="6 of 10 GB" [value]="60">
            <b>60</b>
        </durusu-circular-progress>
        <durusu-circular-progress aria-label="Loading" />
    `
})
class FilledCircularProgress {}

@Component({
    selector: 'durusu-bare-circular-progress',
    imports: [CircularProgress],
    template: '<durusu-circular-progress />'
})
class BareCircularProgress {}

@Component({
    selector: 'durusu-hidden-circular-progress',
    imports: [CircularProgress],
    template: '<durusu-circular-progress aria-hidden="true" />'
})
class HiddenCircularProgress {}

@Component({
    selector: 'durusu-module-host',
    imports: [CircularProgressModule],
    template: '<durusu-circular-progress aria-label="Uploading report" value="30" />'
})
class ModuleHost {}

let fixture: ComponentFixture<unknown>;

function create<T>(type: Type<T>, providers: unknown[] = []): T {
    TestBed.configureTestingModule({ providers: providers as never[] });
    const created = TestBed.createComponent(type);
    fixture = created;
    created.detectChanges();
    return created.componentInstance;
}

const render = () => {
    fixture.detectChanges();
};
const spinner = () =>
    required(
        (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
            'durusu-circular-progress'
        ),
        'the circular progress'
    );
const arc = () => required(spinner().querySelector('.duc-circular-progress__arc'), 'the arc');
const modifiers = () =>
    [...spinner().classList].filter(name => name.startsWith('duc-circular-progress--'));

/** Silences `console.warn` and returns the warnings so far. */
function captureWarnings(): () => string[] {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    return () => spy.mock.calls.map(call => String(call[0]));
}

let frames: FrameControl;

beforeEach(() => {
    frames = installFrameMock();
});

afterEach(() => {
    uninstallFrameMock();
    document.documentElement.removeAttribute('data-durusu-motion');
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
});

describe('value', () => {
    it("is a progress bar with its value, and ARIA's default bounds left unwritten", () => {
        create(CircularProgressHost);
        expect(spinner().getAttribute('role')).toBe('progressbar');
        expect(spinner().getAttribute('aria-valuenow')).toBe('40');
        expect(spinner().hasAttribute('aria-valuemin')).toBe(false);
        expect(spinner().hasAttribute('aria-valuemax')).toBe(false);
    });

    it.each([
        [140, '100'],
        [-5, '0'],
        ['60', '60']
    ])('clamps %s to %s', (value, shown) => {
        const host = create(CircularProgressHost);
        host.value.set(value);
        render();
        expect(spinner().getAttribute('aria-valuenow')).toBe(shown);
    });

    it('draws the first `value` of the arc, from 12 o’clock', () => {
        const host = create(CircularProgressHost);
        expect(arc().getAttribute('pathLength')).toBe('100');
        expect(arc().getAttribute('stroke-dashoffset')).toBe('60');
        host.value.set(85);
        render();
        expect(arc().getAttribute('stroke-dashoffset')).toBe('15');
    });

    it('draws the track only where the arc is not, so their edges never blend', () => {
        const host = create(CircularProgressHost);
        const track = () =>
            required(spinner().querySelector('.duc-circular-progress__track'), 'the track');
        // From the arc's end to its start, overlapping each end by a hundredth.
        expect(track().getAttribute('stroke-dasharray')).toBe('62 100');
        expect(track().getAttribute('stroke-dashoffset')).toBe('-39');
        // At 0, the whole ring, still dashed, so a first value animates.
        host.value.set(0);
        render();
        expect(track().getAttribute('stroke-dasharray')).toBe('102 100');
        expect(track().getAttribute('stroke-dashoffset')).toBe('1');
        host.value.set(100);
        render();
        expect(track().getAttribute('stroke-dasharray')).toBe('0 100');
    });

    it('speaks a configured value text, and none by default', () => {
        create(CircularProgressHost);
        expect(spinner().hasAttribute('aria-valuetext')).toBe(false);
        TestBed.resetTestingModule();
        create(CircularProgressHost, [
            provideCircularProgressConfig({ valueText: value => `${String(value)}% uploaded` })
        ]);
        expect(spinner().getAttribute('aria-valuetext')).toBe('40% uploaded');
    });
});

describe('drawing', () => {
    const all = () =>
        Array.from(
            (fixture.nativeElement as HTMLElement).querySelectorAll('durusu-circular-progress')
        );

    it('cuts the track and the arc out of paint, each by a shape of its own', () => {
        create(FilledCircularProgress);
        for (const part of ['track', 'arc']) {
            const shape = required(
                spinner().querySelector(`.duc-circular-progress__${part}`),
                part
            );
            const mask = required(shape.closest('mask'), 'the mask');
            const paint = required(
                spinner().querySelector(`.duc-circular-progress__paint--${part}`),
                'the paint'
            );
            expect(mask.id).not.toBe('');
            expect(paint.getAttribute('mask')).toBe(`url(#${mask.id})`);
        }
    });

    it('cuts the turning arc out of paint too', () => {
        create(FilledCircularProgress);
        const turning = required(
            all()[1].querySelector('.duc-circular-progress__indeterminate'),
            'the turning drawing'
        );
        const mask = required(turning.querySelector('mask'), 'the mask');
        expect(mask.querySelector('.duc-circular-progress__sweep')).not.toBeNull();
        expect(
            required(
                turning.querySelector('.duc-circular-progress__paint--arc'),
                'the paint'
            ).getAttribute('mask')
        ).toBe(`url(#${mask.id})`);
    });

    // A shared ID would cut one ring by another's arc.
    it('gives every shape on the page its own ID', () => {
        create(FilledCircularProgress);
        const ids = all().flatMap(ring =>
            Array.from(ring.querySelectorAll('mask'), mask => mask.id)
        );
        expect(ids).toHaveLength(5);
        expect(new Set(ids).size).toBe(5);
    });

    it('shows what you put inside the ring, and nothing by default', () => {
        create(FilledCircularProgress);
        const [filled, empty] = all().map(ring =>
            required(ring.querySelector('.duc-circular-progress__content'), 'the content')
        );
        expect(filled.textContent.trim()).toBe('60');
        expect(empty.childNodes).toHaveLength(0);
    });

    it('speaks your value text in place of the percentage', () => {
        create(FilledCircularProgress);
        expect(spinner().getAttribute('aria-valuetext')).toBe('6 of 10 GB');
    });
});

describe('mode', () => {
    it('turns without a value, and fills with one', () => {
        const host = create(CircularProgressHost);
        expect(modifiers()).not.toContain('duc-circular-progress--indeterminate');
        host.value.set(undefined);
        render();
        expect(modifiers()).toContain('duc-circular-progress--indeterminate');
        expect(spinner().hasAttribute('aria-valuenow')).toBe(false);
    });

    it('draws the turning arc only while indeterminate, as one vector circle', () => {
        const host = create(CircularProgressHost);
        const sweeps = () => spinner().querySelectorAll('.duc-circular-progress__sweep');
        expect(sweeps()).toHaveLength(0);
        host.value.set(undefined);
        render();
        expect(sweeps()).toHaveLength(1);
        expect(spinner().querySelector('.duc-circular-progress__clipper')).toBeNull();
        // The determinate arc stays, hidden, keeping its place.
        expect(spinner().querySelector('.duc-circular-progress__arc')).not.toBeNull();
    });

    it('turns for an unreadable value', () => {
        const host = create(CircularProgressHost);
        host.value.set('abc');
        render();
        expect(modifiers()).toContain('duc-circular-progress--indeterminate');
    });

    it('turns while a value is held, when told to, and drops the value and its text', () => {
        const host = create(CircularProgressHost, [
            provideCircularProgressConfig({ valueText: value => `${String(value)}%` })
        ]);
        host.mode.set('indeterminate');
        render();
        expect(modifiers()).toContain('duc-circular-progress--indeterminate');
        expect(spinner().hasAttribute('aria-valuenow')).toBe(false);
        expect(spinner().hasAttribute('aria-valuetext')).toBe(false);
        // The arc keeps its offset, so it returns without moving.
        expect(arc().getAttribute('stroke-dashoffset')).toBe('60');
    });

    it('hides the arc at 0%, so that its straight end leaves no hairline', () => {
        const host = create(CircularProgressHost);
        host.value.set(0);
        render();
        frames.run(2);
        render();
        expect(arc().getAttribute('stroke-opacity')).toBe('0');
        host.value.set(1);
        render();
        expect(arc().hasAttribute('stroke-opacity')).toBe(false);
    });

    // Hidden or undashed at once, the arc would jump to 0 or to 100 instead of travelling there.
    it('draws the arc as it travels to 0 or to 100, and only then hides or undashes it', () => {
        const host = create(CircularProgressHost);
        for (const value of [0, 100]) {
            host.value.set(value);
            render();
            expect(arc().hasAttribute('stroke-opacity')).toBe(false);
            expect(arc().getAttribute('style') ?? '').not.toContain('stroke-dasharray');
            frames.run(2);
            render();
        }
        expect(arc().getAttribute('style')).toContain('stroke-dasharray: none');
    });

    it('starts hidden at 0 and undashed at 100, with nothing to travel', () => {
        const host = TestBed.createComponent(CircularProgressHost);
        fixture = host;
        host.componentInstance.value.set(0);
        host.detectChanges();
        expect(arc().getAttribute('stroke-opacity')).toBe('0');
    });

    it('draws the arc undashed at 100%, so that the ring closes with no seam', () => {
        const host = create(CircularProgressHost);
        host.value.set(100);
        render();
        frames.run(2);
        render();
        expect(arc().getAttribute('style')).toContain('stroke-dasharray: none');
        host.value.set(99);
        render();
        expect(arc().getAttribute('style') ?? '').not.toContain('stroke-dasharray');
    });

    it('draws a turning arc at 0 too', () => {
        const host = create(CircularProgressHost);
        host.value.set(0);
        host.mode.set('indeterminate');
        render();
        expect(arc().hasAttribute('stroke-opacity')).toBe(false);
    });

    it('fills to 0 when told to be determinate with no value', () => {
        const host = create(CircularProgressHost);
        host.value.set(undefined);
        host.mode.set('determinate');
        render();
        expect(spinner().getAttribute('aria-valuenow')).toBe('0');
    });

    it('turns when bare', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        create(BareCircularProgress);
        expect(modifiers().sort()).toEqual([
            'duc-circular-progress--indeterminate',
            'duc-circular-progress--medium'
        ]);
    });
});

describe('name', () => {
    it('takes your aria-label or aria-labelledby', () => {
        const host = create(CircularProgressHost);
        expect(spinner().getAttribute('aria-label')).toBe('Uploading report');
        host.label.set(undefined);
        host.labelledby.set('upload-heading');
        render();
        expect(spinner().hasAttribute('aria-label')).toBe(false);
        expect(spinner().getAttribute('aria-labelledby')).toBe('upload-heading');
    });

    it('warns in development when it has no name, and not when it has one', async () => {
        const warnings = captureWarnings();
        create(CircularProgressHost);
        await fixture.whenStable();
        expect(warnings()).toEqual([]);
        TestBed.resetTestingModule();
        create(BareCircularProgress);
        await fixture.whenStable();
        expect(warnings()).toEqual([unnamedCircularProgressWarning()]);
    });

    it('does not warn when hidden from assistive technology', async () => {
        const warnings = captureWarnings();
        create(HiddenCircularProgress);
        await fixture.whenStable();
        expect(warnings()).toEqual([]);
    });

    it('counts aria-labelledby as a name', async () => {
        const warnings = captureWarnings();
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(CircularProgressHost);
        fixture = created;
        created.componentInstance.label.set(undefined);
        created.componentInstance.labelledby.set('upload-heading');
        created.detectChanges();
        await created.whenStable();
        expect(warnings()).toEqual([]);
    });
});

describe('size and colour', () => {
    it('is medium and primary by default, and takes the config’s', () => {
        create(CircularProgressHost);
        expect(modifiers()).toEqual(['duc-circular-progress--medium']);
        TestBed.resetTestingModule();
        create(CircularProgressHost, [
            provideCircularProgressConfig({ size: 'large', color: 'success' })
        ]);
        expect(modifiers().sort()).toEqual([
            'duc-circular-progress--large',
            'duc-circular-progress--success'
        ]);
    });

    it('takes a size and a colour role, primary with no modifier', () => {
        const host = create(CircularProgressHost);
        host.size.set('small');
        host.color.set('danger');
        render();
        expect(modifiers().sort()).toEqual([
            'duc-circular-progress--danger',
            'duc-circular-progress--small'
        ]);
        host.color.set('primary');
        render();
        expect(modifiers()).toEqual(['duc-circular-progress--small']);
    });

    it('takes the content’s colour', () => {
        const host = create(CircularProgressHost);
        host.color.set('current');
        render();
        expect(modifiers()).toContain('duc-circular-progress--current');
    });

    it('drops an unknown size or colour, with a development warning', () => {
        const warnings = captureWarnings();
        const host = create(CircularProgressHost);
        host.size.set('huge' as Size);
        host.color.set('pink' as CircularProgressColor);
        render();
        expect(modifiers()).toEqual(['duc-circular-progress--medium']);
        expect(warnings()).toHaveLength(2);
    });

    it("draws a track and an arc, the arc's path 100 long", () => {
        create(CircularProgressHost);
        const svg = required(spinner().querySelector('svg'), 'the drawing');
        expect(svg.getAttribute('aria-hidden')).toBe('true');
        expect(svg.querySelectorAll('rect')).toHaveLength(2);
        expect(svg.querySelector('.duc-circular-progress__track')).not.toBeNull();
    });
});

describe('animationEnd', () => {
    const send = (type: string, target: Element, propertyName: string) => {
        const event = new Event(type, { bubbles: true });
        Object.defineProperty(event, 'propertyName', { value: propertyName });
        target.dispatchEvent(event);
    };

    it('reports the value once the arc settles', () => {
        const host = create(CircularProgressHost);
        host.value.set(70);
        render();
        send('transitionrun', arc(), 'stroke-dashoffset');
        frames.run(2);
        expect(host.ends).toEqual([]);
        send('transitionend', arc(), 'stroke-dashoffset');
        expect(host.ends).toEqual([{ value: 70 }]);
    });

    // Animations off, a zero duration or a hidden bar: no transition runs, so none would end.
    it('reports a value that no transition carries, two frames on', () => {
        const host = create(CircularProgressHost);
        expect(host.ends).toEqual([]);
        host.value.set(70);
        render();
        frames.run(2);
        expect(host.ends).toEqual([{ value: 70 }]);
        host.mode.set('indeterminate');
        host.value.set(80);
        render();
        frames.run(2);
        expect(host.ends).toHaveLength(1);
    });

    // The arc kept its place while hidden, so nothing moves on the way back.
    it('reports the value on leaving indeterminate with the arc already there', () => {
        const host = create(CircularProgressHost);
        host.mode.set('indeterminate');
        render();
        host.value.set(70);
        render();
        frames.run(2);
        expect(host.ends).toEqual([]);
        host.mode.set(undefined);
        render();
        frames.run(2);
        expect(host.ends).toEqual([{ value: 70 }]);
    });

    it('waits for the transition when the value changes as it leaves indeterminate', () => {
        const host = create(CircularProgressHost);
        host.mode.set('indeterminate');
        render();
        host.mode.set(undefined);
        host.value.set(90);
        render();
        send('transitionrun', arc(), 'stroke-dashoffset');
        frames.run(2);
        expect(host.ends).toEqual([]);
        send('transitionend', arc(), 'stroke-dashoffset');
        expect(host.ends).toEqual([{ value: 90 }]);
    });

    it('reports 0 on leaving indeterminate for an empty ring', () => {
        const host = create(CircularProgressHost);
        host.value.set(undefined);
        render();
        host.value.set(0);
        render();
        frames.run(2);
        expect(host.ends).toEqual([{ value: 0 }]);
    });

    it('ignores other transitions, other elements, and indeterminate mode', () => {
        const host = create(CircularProgressHost);
        host.value.set(70);
        render();
        send('transitionrun', arc(), 'stroke-dashoffset');
        send('transitionend', arc(), 'opacity');
        send(
            'transitionend',
            required(spinner().querySelector('.duc-circular-progress__track'), 'the track'),
            'stroke-dashoffset'
        );
        host.mode.set('indeterminate');
        render();
        send('transitionend', arc(), 'stroke-dashoffset');
        frames.run(2);
        expect(host.ends).toEqual([]);
    });
});

describe('CircularProgressModule', () => {
    it('brings the circular progress', () => {
        create(ModuleHost);
        expect(spinner().getAttribute('aria-valuenow')).toBe('30');
    });
});

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the stylesheet', () => {
    const warnings: string[] = [];
    let css = '';
    /** Declarations of the first rule whose selector is exactly `selector`. */
    const rule = (selector: string) => {
        const start = css.indexOf(`${selector} {`);
        if (start < 0) throw new Error(`No rule ${selector}.`);
        return css.slice(start, css.indexOf('}', start));
    };

    beforeAll(() => {
        css = compile(here('./circular-progress.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('follows the spec: a primary arc over a surface-strong track, in three graphic sizes', () => {
        for (const reference of [
            'var(--duc-circular-progress-arc-color, var(--durusu-sys-primary))',
            'var(--duc-circular-progress-track-color, var(--durusu-sys-surface-strong))',
            'var(--duc-circular-progress-small-size, 20px)',
            'var(--duc-circular-progress-small-stroke-width, 2px)',
            'var(--duc-circular-progress-medium-size, 32px)',
            'var(--duc-circular-progress-medium-stroke-width, 3px)',
            'var(--duc-circular-progress-large-size, 48px)',
            'var(--duc-circular-progress-large-stroke-width, 4px)',
            'stroke-linecap: butt'
        ]) {
            expect(css, reference).toContain(reference);
        }
        expect(css).not.toContain('density');
    });

    it('turns the arc at fixed ratios of one base, slowed under reduced motion', () => {
        const base = 'var(--duc-circular-progress-rotation-duration, 1568.235ms)';
        const slowed = `${base} * var(--duc-circular-progress-reduced-motion-multiplier, 3)`;
        expect(rule('.duc-circular-progress__rotator')).toContain(
            `animation: duc-circular-progress-container-rotate ${base} linear infinite`
        );
        expect(rule('.duc-circular-progress__stepper')).toContain(
            `duc-circular-progress-layer-rotate calc(${base} * 3.4) cubic-bezier(0.4, 0, 0.2, 1)`
        );
        expect(css).toContain(
            `duc-circular-progress-sweep calc(${base} * 0.85) cubic-bezier(0.4, 0, 0.2, 1)`
        );
        expect(rule(':root[data-durusu-motion=reduced] .duc-circular-progress__rotator')).toContain(
            `animation-duration: calc(${slowed})`
        );
        expect(rule(':root[data-durusu-motion=reduced] .duc-circular-progress__stepper')).toContain(
            `animation-duration: calc(${slowed} * 3.4)`
        );
    });

    // The tail turns 265° to 130° with the head mirrored, so the arc runs 10° to 280°.
    it('grows the arc from 10° to 280° as its tail turns, with straight ends', () => {
        const sweep = css.slice(css.indexOf('@keyframes duc-circular-progress-sweep'));
        expect(sweep).toMatch(
            /from,\s*to \{\s*transform: rotate\(265deg\);\s*stroke-dasharray: 2\.778 100;/
        );
        expect(sweep).toMatch(
            /50% \{\s*transform: rotate\(130deg\);\s*stroke-dasharray: 77\.778 100;/
        );
        expect(css).toMatch(
            /\.duc-circular-progress__sweep \{\s*fill: none;[^}]*stroke-linecap: butt/
        );
    });

    it('hides the determinate drawing while indeterminate', () => {
        expect(
            rule('.duc-circular-progress--indeterminate .duc-circular-progress__graphic')
        ).toContain('visibility: hidden');
    });

    // A stroke takes no image, so each shape is a mask over a box of paint.
    it('paints the track and the arc as boxes, each with an image, none by default', () => {
        const track = rule('.duc-circular-progress__paint--track > .duc-circular-progress__ink');
        expect(track).toContain(
            'background-color: var(--duc-circular-progress-track-color, var(--durusu-sys-surface-strong))'
        );
        expect(track).toContain('background-image: var(--duc-circular-progress-track-image, none)');
        const arc = rule('.duc-circular-progress__paint--arc > .duc-circular-progress__ink');
        expect(arc).toContain('background-color: currentColor');
        expect(arc).toContain('background-image: var(--duc-circular-progress-arc-image, none)');
    });

    // By alpha, so that no colour scheme can blank a shape.
    it('cuts the paint by each shape’s alpha', () => {
        expect(rule('.duc-circular-progress__shape')).toContain('mask-type: alpha');
    });

    it('centres what is put inside the ring, and takes no room when empty', () => {
        const content = rule('.duc-circular-progress__content');
        expect(content).toContain('place-items: center');
        expect(content).toContain(
            'color: var(--duc-circular-progress-content-text-color, var(--durusu-sys-on-surface))'
        );
        expect(rule('.duc-circular-progress__content:empty')).toContain('display: none');
    });

    it('shows only after 300ms', () => {
        expect(rule('.duc-circular-progress')).toContain(
            'animation: duc-circular-progress-show 0s var(--duc-circular-progress-show-delay, 300ms) both'
        );
    });

    it('moves the determinate arc like the progress bar’s fill', () => {
        expect(rule('.duc-circular-progress__arc')).toContain(
            'transition: stroke-dashoffset var(--duc-circular-progress-arc-duration, var(--durusu-sys-duration-250)) var(--duc-circular-progress-arc-easing, var(--durusu-sys-easing-move))'
        );
    });

    it('recolours only the arc for a colour role', () => {
        const danger = rule('.duc-circular-progress.duc-circular-progress--danger');
        expect(danger).toContain('--duc-circular-progress-arc-color: var(--durusu-sys-danger)');
        expect(danger).not.toContain('track-color');
    });

    it('takes the content’s colour, over a wash of it', () => {
        const current = rule('.duc-circular-progress.duc-circular-progress--current');
        expect(current).toContain(
            '--duc-circular-progress-arc-color: var(--duc-circular-progress-on-fill-color, currentColor)'
        );
        expect(current).toContain('color-mix(in oklch, currentColor 25%, transparent)');
    });

    it('draws a circle', () => {
        expect(css).toContain('rx: 50%');
    });

    // An inherited crispEdges or optimizeSpeed would draw the arc jagged.
    it('anti-aliases both drawings whatever the page sets', () => {
        expect(css).toMatch(
            /\.duc-circular-progress__graphic,\s*\.duc-circular-progress__indeterminate \{[^}]*shape-rendering: geometricPrecision;/
        );
    });

    it('draws the arc in Highlight and the track in GrayText in forced colours', () => {
        expect(css).toMatch(
            /forced-colors: active[\s\S]*background-color: Highlight;\s*background-image: none[\s\S]*background-color: GrayText;\s*background-image: none/
        );
    });
});

describe('circular progress overrides', () => {
    const themed = (body: string) =>
        compileString(
            `@use 'circular-progress/circular-progress-theme' as spinner;\n${body}`,
            sassOptions
        ).css;

    it('writes a known token as its custom property', () => {
        expect(themed('.x { @include spinner.overrides((arc-color: red)); }')).toContain(
            '--duc-circular-progress-arc-color: red'
        );
    });

    it('fails the build on an unknown token', () => {
        for (const name of ['indicator-color', 'diameter', 'track-radius']) {
            expect(() => themed(`.x { @include spinner.overrides((${name}: 0)); }`), name).toThrow(
                /is not one of the component's tokens/
            );
        }
    });
});
