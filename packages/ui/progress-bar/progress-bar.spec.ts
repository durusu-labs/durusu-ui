// @vitest-environment jsdom

import { Component, LOCALE_ID, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FrameControl, installFrameMock, required, uninstallFrameMock } from '@durusu/base/testing';
import { Color } from '@durusu/ui/common';
import { compile, compileString } from 'sass';
import { afterEach, beforeEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ProgressBar } from './progress-bar';
import { provideProgressBarConfig } from './progress-bar-config';
import { unnamedProgressBarWarning } from './progress-bar-errors';
import { ProgressBarAnimationEnd, ProgressBarMode } from './progress-bar-types';
import { ProgressBarModule } from './progress-bar-module';
import { fileURLToPath } from 'node:url';

@Component({
    selector: 'durusu-bar-host',
    imports: [ProgressBar],
    template: `
        <durusu-progress-bar
            [value]="value()"
            [bufferValue]="bufferValue()"
            [mode]="mode()"
            [color]="color()"
            [label]="label()"
            [valueText]="valueText()"
            [showValue]="showValue()"
            [disabled]="disabled()"
            [aria-label]="ariaLabel()"
            [aria-labelledby]="labelledby()"
            (animationEnd)="ends.push($event)"
        />
    `
})
class BarHost {
    readonly value = signal<number | string | undefined>(40);
    readonly bufferValue = signal<number | string | undefined>(undefined);
    readonly mode = signal<ProgressBarMode | undefined>(undefined);
    readonly color = signal<Color | undefined>(undefined);
    readonly label = signal<string | undefined>(undefined);
    readonly valueText = signal<string | undefined>(undefined);
    readonly showValue = signal(false);
    readonly disabled = signal(false);
    readonly ariaLabel = signal<string | undefined>('Uploading report');
    readonly labelledby = signal<string | undefined>(undefined);
    readonly ends: ProgressBarAnimationEnd[] = [];
}

@Component({
    selector: 'durusu-bare-bar',
    imports: [ProgressBar],
    template: '<durusu-progress-bar />'
})
class BareBar {}

@Component({
    selector: 'durusu-module-host',
    imports: [ProgressBarModule],
    template: '<durusu-progress-bar aria-label="Uploading report" value="30" />'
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
const bar = () =>
    required(
        (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('durusu-progress-bar'),
        'the bar'
    );
const part = (name: string) => bar().querySelector<HTMLElement>(`.duc-progress-bar__${name}`);
const fill = () => required(part('fill'), 'the fill');
const modifiers = () => [...bar().classList].filter(name => name.startsWith('duc-progress-bar--'));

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
    it('is a progress bar with its value, and no min or max: ARIA defaults to 0 and 100', () => {
        create(BarHost);
        expect(bar().getAttribute('role')).toBe('progressbar');
        expect(bar().getAttribute('aria-valuenow')).toBe('40');
        expect(bar().hasAttribute('aria-valuemin')).toBe(false);
        expect(bar().hasAttribute('aria-valuemax')).toBe(false);
    });

    it('slides the fill in from the start of the track, to the value', () => {
        const host = create(BarHost);
        expect(fill().style.transform).toBe('translateX(-60%)');
        host.value.set(100);
        render();
        expect(fill().style.transform).toBe('translateX(0%)');
        host.value.set(0);
        render();
        expect(fill().style.transform).toBe('translateX(-100%)');
    });

    // The image is as wide as the track, so the opposite slide keeps it where the track is.
    it('slides the fill’s image the other way, so that it stays put on the track', () => {
        const host = create(BarHost);
        const image = () => required(part('image'), 'the image');
        expect(image().parentElement).toBe(fill());
        expect(image().style.transform).toBe('translateX(60%)');
        host.value.set(100);
        render();
        expect(image().style.transform).toBe('translateX(0%)');
        host.value.set(0);
        render();
        expect(image().style.transform).toBe('translateX(100%)');
    });

    it.each([
        [-20, '0'],
        [140, '100'],
        ['25', '25'],
        [12.5, '12.5']
    ])('clamps and reads %s as %s', (value, expected) => {
        const host = create(BarHost);
        host.value.set(value);
        render();
        expect(bar().getAttribute('aria-valuenow')).toBe(expected);
    });

    it('treats an unreadable value as unset: indeterminate', () => {
        const host = create(BarHost);
        host.value.set('soon');
        render();
        expect(modifiers()).toContain('duc-progress-bar--indeterminate');
        expect(bar().hasAttribute('aria-valuenow')).toBe(false);
    });
});

describe('mode', () => {
    it('is indeterminate without a value: a segment travels, and there is no value', () => {
        const host = create(BarHost);
        host.value.set(undefined);
        render();
        expect(modifiers()).toEqual([
            'duc-progress-bar--primary',
            'duc-progress-bar--indeterminate'
        ]);
        expect(part('segment')).not.toBeNull();
        expect(bar().hasAttribute('aria-valuenow')).toBe(false);
    });

    it('is determinate with a value, and draws no segment', () => {
        create(BarHost);
        expect(modifiers()).toEqual(['duc-progress-bar--primary']);
        expect(part('segment')).toBeNull();
    });

    // The fill holds its place, hidden, so it returns to it without moving.
    it('travels while a value is held when set to indeterminate', () => {
        const host = create(BarHost);
        host.mode.set('indeterminate');
        render();
        expect(modifiers()).toContain('duc-progress-bar--indeterminate');
        expect(fill().style.transform).toBe('translateX(-60%)');
        expect(bar().hasAttribute('aria-valuenow')).toBe(false);
    });

    it('fills from 0 when set to determinate without a value', () => {
        const host = create(BarHost);
        host.value.set(undefined);
        host.mode.set('determinate');
        render();
        expect(bar().getAttribute('aria-valuenow')).toBe('0');
        expect(part('segment')).toBeNull();
    });

    it('ignores an unknown mode, and the value decides', () => {
        const host = create(BarHost);
        host.mode.set('query' as ProgressBarMode);
        render();
        expect(modifiers()).toEqual(['duc-progress-bar--primary']);
    });
});

describe('buffer', () => {
    it('fills in beneath the value when set', () => {
        const host = create(BarHost);
        expect(part('buffer')).toBeNull();
        host.bufferValue.set(70);
        render();
        expect(required(part('buffer'), 'the buffer').style.transform).toBe('translateX(-30%)');
        // The fill is drawn over it.
        const track = required(part('track'), 'the track');
        expect([...track.children].map(child => child.className)).toEqual([
            'duc-progress-bar__buffer',
            'duc-progress-bar__fill'
        ]);
    });

    it('clamps, and is not announced', () => {
        const host = create(BarHost);
        host.bufferValue.set(180);
        render();
        expect(required(part('buffer'), 'the buffer').style.transform).toBe('translateX(0%)');
        expect(bar().getAttribute('aria-valuenow')).toBe('40');
        expect(bar().hasAttribute('aria-valuetext')).toBe(false);
    });

    it('is not drawn while indeterminate', () => {
        const host = create(BarHost);
        host.bufferValue.set(70);
        host.value.set(undefined);
        render();
        expect(part('buffer')).toBeNull();
    });
});

describe('label and value row', () => {
    it('shows no row by default', () => {
        create(BarHost);
        expect(part('header')).toBeNull();
    });

    it('shows the label, which names the bar', () => {
        const host = create(BarHost);
        host.ariaLabel.set(undefined);
        host.label.set('  Uploading report ');
        render();
        const label = required(part('label'), 'the label');
        expect(label.textContent).toBe('Uploading report');
        expect(bar().getAttribute('aria-labelledby')).toBe(label.id);
        expect(label.id).toMatch(/^duc-progress-bar-[\w-]+-label$/);
        expect(bar().hasAttribute('aria-label')).toBe(false);
    });

    // Hidden from assistive technology, which gets the name and value text.
    it('hides the row, which the name and value text carry', () => {
        const host = create(BarHost);
        host.label.set('Upload');
        render();
        expect(required(part('header'), 'the row').getAttribute('aria-hidden')).toBe('true');
    });

    it('lets aria-label or aria-labelledby name the bar over the label', () => {
        const host = create(BarHost);
        host.label.set('Upload');
        render();
        expect(bar().getAttribute('aria-label')).toBe('Uploading report');
        expect(bar().hasAttribute('aria-labelledby')).toBe(false);
        host.ariaLabel.set(undefined);
        host.labelledby.set('heading');
        render();
        expect(bar().getAttribute('aria-labelledby')).toBe('heading');
    });

    it('shows the percentage with showValue, in the locale', () => {
        const host = create(BarHost, [{ provide: LOCALE_ID, useValue: 'fr' }]);
        host.showValue.set(true);
        host.value.set(33.4);
        render();
        expect(required(part('value'), 'the value').textContent).toBe(
            new Intl.NumberFormat('fr', { style: 'percent' }).format(0.33)
        );
        expect(part('label')).toBeNull();
    });

    it('shows and speaks the value text, whatever the mode', () => {
        const host = create(BarHost);
        host.valueText.set('Done');
        host.color.set('success');
        render();
        expect(required(part('value'), 'the value').textContent).toBe('Done');
        expect(bar().getAttribute('aria-valuetext')).toBe('Done');
        host.value.set(undefined);
        host.valueText.set('Connecting');
        render();
        expect(required(part('value'), 'the value').textContent).toBe('Connecting');
        expect(bar().getAttribute('aria-valuetext')).toBe('Connecting');
    });

    it('shows no percentage while indeterminate', () => {
        const host = create(BarHost);
        host.showValue.set(true);
        host.value.set(undefined);
        render();
        expect(part('header')).toBeNull();
    });

    it("speaks the config's value text, and shows it with showValue", () => {
        const host = create(BarHost, [
            provideProgressBarConfig({ valueText: value => `${String(value)}% uploaded` })
        ]);
        expect(bar().getAttribute('aria-valuetext')).toBe('40% uploaded');
        expect(part('value')).toBeNull();
        host.showValue.set(true);
        render();
        expect(required(part('value'), 'the value').textContent).toBe('40% uploaded');
        host.value.set(undefined);
        render();
        expect(bar().hasAttribute('aria-valuetext')).toBe(false);
    });

    // An empty one would be spoken in place of the percentage.
    it("drops an empty value text from the config, and a blank input's", () => {
        const host = create(BarHost, [provideProgressBarConfig({ valueText: () => '' })]);
        expect(bar().hasAttribute('aria-valuetext')).toBe(false);
        host.valueText.set('   ');
        render();
        expect(bar().hasAttribute('aria-valuetext')).toBe(false);
    });
});

describe('name', () => {
    it('warns in development when it has none', async () => {
        const warnings = captureWarnings();
        create(BareBar);
        await fixture.whenStable();
        expect(warnings()).toEqual([unnamedProgressBarWarning()]);
    });

    it.each([
        ['a label', { label: 'Upload' }],
        ['aria-labelledby', { labelledby: 'heading' }],
        ['aria-label', { ariaLabel: 'Upload' }]
    ] as const)('does not warn with %s', async (_, name) => {
        const warnings = captureWarnings();
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(BarHost);
        fixture = created;
        const host = created.componentInstance;
        host.ariaLabel.set(undefined);
        if ('label' in name) host.label.set(name.label);
        if ('labelledby' in name) host.labelledby.set(name.labelledby);
        if ('ariaLabel' in name) host.ariaLabel.set(name.ariaLabel);
        created.detectChanges();
        await created.whenStable();
        expect(warnings()).toEqual([]);
    });
});

describe('colour and disabled', () => {
    it('is primary by default', () => {
        create(BarHost);
        expect(modifiers()).toEqual(['duc-progress-bar--primary']);
    });

    it('takes a colour role and disabled', () => {
        const host = create(BarHost);
        host.color.set('danger');
        host.disabled.set(true);
        render();
        expect(modifiers().sort()).toEqual([
            'duc-progress-bar--danger',
            'duc-progress-bar--disabled'
        ]);
    });

    it('drops an unknown colour with a warning', () => {
        const warnings = captureWarnings();
        const host = create(BarHost);
        host.color.set('accent' as Color);
        render();
        expect(modifiers()).toEqual(['duc-progress-bar--primary']);
        expect(warnings().some(warning => warning.includes('"accent"'))).toBe(true);
    });

    it('takes its defaults from the config', () => {
        create(BarHost, [provideProgressBarConfig({ color: 'tertiary' })]);
        expect(modifiers()).toEqual(['duc-progress-bar--tertiary']);
    });

    it('lets its inputs win over the config', () => {
        const host = create(BarHost, [provideProgressBarConfig({ color: 'tertiary' })]);
        host.color.set('primary');
        render();
        expect(modifiers()).toEqual(['duc-progress-bar--primary']);
    });

    // There is no ARIA disabled state on a progress bar.
    it('writes no ARIA state when disabled', () => {
        const host = create(BarHost);
        host.disabled.set(true);
        render();
        expect(bar().hasAttribute('aria-disabled')).toBe(false);
        expect(bar().getAttribute('aria-valuenow')).toBe('40');
    });
});

describe('animationEnd', () => {
    const send = (type: string, target: Element, propertyName: string) => {
        const event = new Event(type, { bubbles: true });
        Object.defineProperty(event, 'propertyName', { value: propertyName });
        target.dispatchEvent(event);
    };

    it('reports the value once the fill settles', () => {
        const host = create(BarHost);
        host.value.set(70);
        render();
        send('transitionrun', fill(), 'transform');
        frames.run(2);
        expect(host.ends).toEqual([]);
        send('transitionend', fill(), 'transform');
        expect(host.ends).toEqual([{ value: 70 }]);
    });

    // Animations off, a zero duration or a hidden bar: no transition runs, so none would end.
    it('reports a value that no transition carries, two frames on', () => {
        const host = create(BarHost);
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

    // The fill kept its place while hidden, so nothing moves on the way back.
    it('reports the value on leaving indeterminate with the fill already there', () => {
        const host = create(BarHost);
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
        const host = create(BarHost);
        host.mode.set('indeterminate');
        render();
        host.mode.set(undefined);
        host.value.set(90);
        render();
        send('transitionrun', fill(), 'transform');
        frames.run(2);
        expect(host.ends).toEqual([]);
        send('transitionend', fill(), 'transform');
        expect(host.ends).toEqual([{ value: 90 }]);
    });

    it("ignores other properties, the buffer's transition, and indeterminate mode", () => {
        const host = create(BarHost);
        host.bufferValue.set(80);
        render();
        host.value.set(70);
        render();
        send('transitionrun', fill(), 'transform');
        send('transitionend', fill(), 'opacity');
        send('transitionend', required(part('buffer'), 'the buffer'), 'transform');
        host.mode.set('indeterminate');
        render();
        send('transitionend', fill(), 'transform');
        frames.run(2);
        expect(host.ends).toEqual([]);
    });
});

describe('ProgressBarModule', () => {
    it('brings the bar', () => {
        create(ModuleHost);
        expect(bar().getAttribute('aria-valuenow')).toBe('30');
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
        css = compile(here('./progress-bar.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('follows the spec: a rounded surface-strong track, a primary fill, a outline-subtle buffer', () => {
        for (const reference of [
            'var(--duc-progress-bar-height, 4px)',
            'border-radius: var(--duc-progress-bar-border-radius, var(--durusu-sys-radius-full))',
            'border-radius: var(--duc-progress-bar-fill-border-radius, var(--durusu-sys-radius-xs))',
            'var(--duc-progress-bar-track-color, var(--durusu-sys-surface-strong))',
            'var(--duc-progress-bar-fill-color, var(--durusu-sys-primary))',
            'var(--duc-progress-bar-buffer-color, var(--durusu-sys-outline-subtle))',
            'var(--duc-progress-bar-label-gap, 8px)',
            'var(--duc-progress-bar-label-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-progress-bar-label-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-label-small-font-size)/var(--durusu-sys-label-small-line-height) var(--durusu-sys-font-family))',
            'var(--duc-progress-bar-value-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-progress-bar-value-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-small-font-size)/var(--durusu-sys-body-small-line-height) var(--durusu-sys-font-family))'
        ]) {
            expect(css, reference).toContain(reference);
        }
        // A bar's thickness is fixed.
        expect(css).not.toContain('density');
    });

    it('moves the fill and the buffer on 250ms and easing-move', () => {
        expect(css).toContain(
            'transition: transform var(--duc-progress-bar-fill-duration, var(--durusu-sys-duration-250)) var(--duc-progress-bar-fill-easing, var(--durusu-sys-easing-move))'
        );
    });

    it('travels a 40% segment across the track every 1600ms on a gentle ease-in-out', () => {
        const start = css.indexOf('.duc-progress-bar__segment {\n    inset-inline-end: auto;');
        const segment = css.slice(start, css.indexOf('}', start));
        expect(segment).toContain('inline-size: 40%');
        // At rest, it sits in the middle, 30% from either end.
        expect(segment).toContain('transform: translateX(75%)');
        expect(segment).toContain(
            'animation: duc-progress-bar-travel var(--duc-progress-bar-indeterminate-duration, 1600ms) var(--duc-progress-bar-indeterminate-easing, cubic-bezier(0.4, 0, 0.6, 1)) infinite both'
        );
        expect(css).toMatch(
            /@keyframes duc-progress-bar-travel \{\s*from \{\s*transform: translateX\(-100%\);\s*\}\s*to \{\s*transform: translateX\(250%\);/
        );
    });

    it('pulses the segment at rest under reduced motion, instead of moving it', () => {
        for (const selector of [
            ':root[data-durusu-motion=reduced] .duc-progress-bar:not(.duc-progress-bar--disabled) .duc-progress-bar__segment',
            ':root:not([data-durusu-motion]) .duc-progress-bar:not(.duc-progress-bar--disabled) .duc-progress-bar__segment'
        ]) {
            expect(rule(selector)).toContain('animation: duc-progress-bar-pulse');
        }
        expect(css).toContain('@media (prefers-reduced-motion: reduce)');
        expect(css).toMatch(
            /@keyframes duc-progress-bar-pulse \{\s*to \{\s*opacity: var\(--duc-progress-bar-pulse-opacity, 0\.3\)/
        );
    });

    it('holds the segment still in the middle when disabled or with motion off', () => {
        for (const selector of [
            '.duc-progress-bar--disabled .duc-progress-bar__segment',
            ':root[data-durusu-motion=disabled] .duc-progress-bar .duc-progress-bar__segment'
        ]) {
            expect(rule(selector)).toContain('animation: none');
        }
    });

    it('takes an image over the track, the fill and the segment, none by default', () => {
        expect(rule('.duc-progress-bar__track')).toContain(
            'background-image: var(--duc-progress-bar-track-image, none)'
        );
        expect(rule('.duc-progress-bar__image')).toContain(
            'background-image: var(--duc-progress-bar-fill-image, none)'
        );
        expect(css).toMatch(
            /\.duc-progress-bar__segment \{[^}]*background-image: var\(--duc-progress-bar-segment-image, none\)/
        );
    });

    // The image is as wide as the track and moves against the fill on the same clock.
    it('holds the fill’s image still while the fill slides over it', () => {
        expect(rule('.duc-progress-bar__fill')).toContain('overflow: hidden');
        const image = rule('.duc-progress-bar__image');
        expect(image).toContain('inset: 0');
        expect(image).toContain(
            'transition: transform var(--duc-progress-bar-fill-duration, var(--durusu-sys-duration-250)) var(--duc-progress-bar-fill-easing, var(--durusu-sys-easing-move))'
        );
    });

    it('drops every image when disabled, which would hide the grey, and in forced colours', () => {
        expect(css).toMatch(
            /\.duc-progress-bar--disabled \.duc-progress-bar__track,\s*\.duc-progress-bar--disabled \.duc-progress-bar__image,\s*\.duc-progress-bar--disabled \.duc-progress-bar__segment \{\s*background-image: none/
        );
        expect(css).toMatch(
            /forced-colors: active[\s\S]*\.duc-progress-bar \.duc-progress-bar__image,\s*\.duc-progress-bar \.duc-progress-bar__segment \{\s*background-image: none/
        );
    });

    it('mirrors the track right to left, not the host', () => {
        expect(rule('.duc-progress-bar:dir(rtl) > .duc-progress-bar__track')).toContain(
            'transform: scaleX(-1)'
        );
    });

    it('hides the fill while indeterminate, keeping its place', () => {
        expect(css).toMatch(
            /\.duc-progress-bar--indeterminate \.duc-progress-bar__fill,\s*\.duc-progress-bar--indeterminate \.duc-progress-bar__buffer \{\s*visibility: hidden;/
        );
    });

    it('recolours only the fill for a colour role', () => {
        const success = rule('.duc-progress-bar.duc-progress-bar--success');
        expect(success).toContain('--duc-progress-bar-fill-color: var(--durusu-sys-success)');
        expect(success).not.toContain('track-color');
    });

    it('greys a disabled bar with on-surface at the disabled opacities', () => {
        expect(css).toContain(
            'color-mix(in oklch, var(--durusu-sys-on-surface) calc(var(--durusu-sys-opacity-disabled-content) * 100%), transparent)'
        );
        expect(css).toContain('opacity-disabled-container');
    });

    it('draws a Highlight fill on an outlined Canvas track in forced colours', () => {
        expect(css).toMatch(
            /forced-colors: active[\s\S]*outline: 1px solid CanvasText[\s\S]*background-color: Highlight/
        );
    });
});

describe('progress bar overrides', () => {
    const themed = (body: string) =>
        compileString(`@use 'progress-bar/progress-bar-theme' as bar;\n${body}`, sassOptions).css;

    it('writes a known token as its custom property', () => {
        expect(themed('.x { @include bar.overrides((fill-color: red)); }')).toContain(
            '--duc-progress-bar-fill-color: red'
        );
    });

    it('fails the build on an unknown token', () => {
        for (const name of ['thickness', 'thick-height', 'segment-color', 'radius']) {
            expect(() => themed(`.x { @include bar.overrides((${name}: 0)); }`), name).toThrow(
                /is not one of the component's tokens/
            );
        }
    });
});
