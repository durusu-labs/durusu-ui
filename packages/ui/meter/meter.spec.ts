// The examples page checks the drawing in a browser.
import { Component, LOCALE_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { registerLocaleData } from '@angular/common';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { provideMeterLabels, MeterFormat } from '@durusu/base/meter';
import { Meter } from './meter';
import { provideMeterConfig } from './meter-config';
import { MeterModule } from './meter-module';

/** Returns `value`, or fails the test naming what was missing. */
function present<T>(value: T | null | undefined, what: string): T {
    if (value === null || value === undefined) throw new Error(`Expected ${what}, found none.`);
    return value;
}

/** Silences `console.warn`; the result reads what dev mode has said so far. */
function captureWarnings(): () => string[] {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    return () => spy.mock.calls.map(call => String(call[0]));
}

afterEach(() => {
    vi.restoreAllMocks();
});

@Component({
    selector: 'durusu-meter-test-host',
    imports: [Meter],
    template: `
        <durusu-meter
            [value]="value()"
            [min]="min()"
            [max]="max()"
            [low]="low()"
            [high]="high()"
            [optimum]="optimum()"
            [format]="format()"
            [valueText]="valueText()"
            [label]="label()"
            [aria-label]="ariaLabel()"
            [aria-labelledby]="ariaLabelledby()"
            [showValue]="showValue()"
            [showThresholds]="showThresholds()"
        />
    `
})
class MeterTestHost {
    readonly value = signal<number | string>(40);
    readonly min = signal(0);
    readonly max = signal(100);
    readonly low = signal<number | undefined>(undefined);
    readonly high = signal<number | undefined>(undefined);
    readonly optimum = signal<number | undefined>(undefined);
    readonly format = signal<MeterFormat | undefined>(undefined);
    readonly valueText = signal<string | undefined>(undefined);
    readonly label = signal<string | undefined>('Storage');
    readonly ariaLabel = signal<string | undefined>(undefined);
    readonly ariaLabelledby = signal<string | undefined>(undefined);
    readonly showValue = signal<boolean | undefined>(undefined);
    readonly showThresholds = signal<boolean | undefined>(undefined);
}

function render<T>(type: new () => T, providers: unknown[] = []) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: providers as never[] });
    const fixture = TestBed.createComponent(type);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const update = (change: (host: T) => void) => {
        change(fixture.componentInstance);
        fixture.detectChanges();
    };
    return { fixture, root, host: fixture.componentInstance, update };
}

function meterOf(root: HTMLElement): HTMLElement {
    return present(root.querySelector<HTMLElement>('durusu-meter'), 'meter');
}

function valueOf(root: HTMLElement): string | undefined {
    return root.querySelector('.duc-meter__value')?.textContent.trim();
}

describe('Meter', () => {
    it('is a meter with its numbers', () => {
        const meter = meterOf(render(MeterTestHost).root);
        expect(meter.getAttribute('role')).toBe('meter');
        expect(meter.getAttribute('aria-valuenow')).toBe('40');
        expect(meter.getAttribute('aria-valuemin')).toBe('0');
        expect(meter.getAttribute('aria-valuemax')).toBe('100');
        expect(meter.getAttribute('aria-valuetext')).toBe('40');
    });

    it('is named by its visible label, and hides the drawing', () => {
        const meter = meterOf(render(MeterTestHost).root);
        const label = present(meter.querySelector('.duc-meter__label'), 'label');
        expect(label.textContent.trim()).toBe('Storage');
        expect(meter.getAttribute('aria-labelledby')).toBe(label.id);
        expect(label.id).toMatch(/^duc-meter-.+-label$/);
        expect(meter.querySelector('.duc-meter__header')?.getAttribute('aria-hidden')).toBe('true');
        expect(meter.querySelector('.duc-meter__track')?.getAttribute('aria-hidden')).toBe('true');
    });

    it('takes an aria-label without a visible label, and aria-labelledby over both', () => {
        const { root, update } = render(MeterTestHost);
        update(host => {
            host.label.set(undefined);
            host.ariaLabel.set('CPU');
        });
        const meter = meterOf(root);
        expect(meter.getAttribute('aria-label')).toBe('CPU');
        expect(meter.hasAttribute('aria-labelledby')).toBe(false);
        expect(meter.querySelector('.duc-meter__label')).toBeNull();
        update(host => {
            host.label.set('Storage');
            host.ariaLabelledby.set('heading');
        });
        expect(meter.getAttribute('aria-labelledby')).toBe('heading');
    });

    it('holds the value in the range, and reads a string', () => {
        const { root, update } = render(MeterTestHost);
        update(host => host.value.set('140'));
        expect(meterOf(root).getAttribute('aria-valuenow')).toBe('100');
        update(host => host.value.set('not a number'));
        expect(meterOf(root).getAttribute('aria-valuenow')).toBe('0');
    });

    it('gives the fill its share of the range', () => {
        const { root, update } = render(MeterTestHost);
        update(host => {
            host.min.set(20);
            host.max.set(220);
            host.value.set(70);
        });
        expect(meterOf(root).style.getPropertyValue('--_fraction')).toBe('0.25');
        expect(root.querySelector('.duc-meter__fill')).not.toBeNull();
    });

    it('judges the value, fills in its band, and writes the band beside it', () => {
        const { root, update } = render(MeterTestHost);
        update(host => {
            host.low.set(20);
            host.high.set(50);
            host.optimum.set(100);
            host.value.set(10);
        });
        const meter = meterOf(root);
        expect(meter.classList).toContain('duc-meter--critical');
        expect(meter.getAttribute('aria-valuetext')).toBe('10, poor');
        expect(valueOf(root)).toBe('10, poor');
        update(host => host.value.set(30));
        expect(meter.classList).toContain('duc-meter--caution');
        expect(valueOf(root)).toBe('30, fair');
        update(host => host.value.set(90));
        expect(meter.classList).toContain('duc-meter--optimum');
        expect(meter.getAttribute('aria-valuetext')).toBe('90, good');
    });

    it('isolates the value, so that a band word keeps its order right to left', () => {
        const { root } = render(MeterTestHost);
        expect(root.querySelector('.duc-meter__value > bdi')).not.toBeNull();
    });

    it('shows and says its own value text over the written one', () => {
        const { root, update } = render(MeterTestHost);
        update(host => host.valueText.set('92 of 100 GB, almost full'));
        expect(meterOf(root).getAttribute('aria-valuetext')).toBe('92 of 100 GB, almost full');
        expect(valueOf(root)).toBe('92 of 100 GB, almost full');
    });

    it('draws low and high where given, inside the range', () => {
        const { root, update } = render(MeterTestHost);
        const thresholds = () =>
            Array.from(root.querySelectorAll<HTMLElement>('.duc-meter__threshold'));
        expect(thresholds()).toHaveLength(0);
        update(host => host.low.set(25));
        expect(thresholds()).toHaveLength(1);
        expect(thresholds()[0]?.style.getPropertyValue('--_at')).toBe('0.25');
        update(host => host.high.set(100));
        // At the end, there is nothing to cut.
        expect(thresholds()).toHaveLength(1);
        update(host => host.high.set(75));
        expect(thresholds()).toHaveLength(2);
        update(host => host.showThresholds.set(false));
        expect(thresholds()).toHaveLength(0);
    });

    it('writes the value in the app’s locale', () => {
        // A trimmed `de` locale is enough for Intl; Angular only needs the id.
        registerLocaleData(['de', ...Array<unknown[]>(19).fill([])] as never);
        const { root, update } = render(MeterTestHost, [{ provide: LOCALE_ID, useValue: 'de-DE' }]);
        update(host => {
            host.max.set(10_000);
            host.value.set(1234.5);
        });
        expect(valueOf(root)).toBe('1.234,5');
    });

    it('writes a percentage as the share of the range', () => {
        const { root, update } = render(MeterTestHost);
        update(host => {
            host.max.set(1);
            host.value.set(0.42);
            host.format.set({ style: 'percent' });
        });
        expect(valueOf(root)).toBe('42%');
        expect(meterOf(root).getAttribute('aria-valuetext')).toBe('42%');
    });

    it('writes units, and takes a function', () => {
        const { root, update } = render(MeterTestHost);
        update(host => {
            host.value.set(42);
            host.format.set({ style: 'unit', unit: 'gigabyte' });
        });
        expect(valueOf(root)).toBe('42 GB');
        update(host =>
            host.format.set((value, range) => `${String(value)} of ${String(range.max)} seats`)
        );
        expect(valueOf(root)).toBe('42 of 100 seats');
    });

    it('writes plain numbers when the format is bad, and says so', () => {
        const warnings = captureWarnings();
        const { root, update } = render(MeterTestHost);
        update(host => host.format.set({ style: 'unit' }));
        expect(valueOf(root)).toBe('40');
        expect(warnings().some(warning => warning.includes('`format`'))).toBe(true);
    });

    it('hides the value, and the row with nothing in it', () => {
        const { root, update } = render(MeterTestHost);
        update(host => host.showValue.set(false));
        expect(root.querySelector('.duc-meter__value')).toBeNull();
        update(host => host.label.set(undefined));
        expect(root.querySelector('.duc-meter__header')).toBeNull();
        expect(root.querySelector('.duc-meter__track')).not.toBeNull();
    });

    it('has no modifier while unjudged', () => {
        expect(meterOf(render(MeterTestHost).root).className).toBe('duc-meter');
    });

    it('falls back to the config', () => {
        const { root } = render(MeterTestHost, [
            provideMeterConfig({ showValue: false, format: { style: 'percent' } })
        ]);
        expect(root.querySelector('.duc-meter__value')).toBeNull();
        expect(meterOf(root).getAttribute('aria-valuetext')).toBe('40%');
    });

    it('says and shows the band in the labels’ words', () => {
        const { root, update } = render(MeterTestHost, [
            provideMeterLabels({
                optimum: 'bien',
                valueText: (value, state) => (state ? `${value} (${state})` : value)
            })
        ]);
        update(host => {
            host.low.set(10);
            host.high.set(90);
        });
        expect(meterOf(root).getAttribute('aria-valuetext')).toBe('40 (bien)');
        expect(valueOf(root)).toBe('40 (bien)');
    });

    it('exposes its state and scale', () => {
        const { fixture, update } = render(MeterTestHost);
        update(host => {
            host.low.set(70);
            host.high.set(90);
            host.optimum.set(0);
            host.value.set(95);
        });
        const meter = fixture.debugElement.children[0]?.componentInstance as Meter;
        expect(meter.state()).toBe('critical');
        expect(meter.scale()).toMatchObject({ value: 95, low: 70, high: 90 });
    });

    it('warns of no name, and of a max below min', async () => {
        const warnings = captureWarnings();
        const { fixture, update } = render(MeterTestHost);
        update(host => {
            host.label.set(undefined);
            host.min.set(50);
            host.max.set(10);
        });
        await fixture.whenStable();
        expect(warnings().some(warning => warning.includes('`max` (10) is below `min` (50)'))).toBe(
            true
        );
        TestBed.resetTestingModule();
        const bare = TestBed.createComponent(MeterTestBare);
        bare.detectChanges();
        await bare.whenStable();
        expect(warnings().some(warning => warning.includes('no accessible name'))).toBe(true);
    });
});

@Component({
    selector: 'durusu-meter-test-bare',
    imports: [Meter],
    template: '<durusu-meter value="3" />'
})
class MeterTestBare {}

describe('MeterModule', () => {
    @Component({
        selector: 'durusu-meter-test-module',
        imports: [MeterModule],
        template: '<durusu-meter value="3" aria-label="A" />'
    })
    class MeterTestModule {}

    it('brings the meter', () => {
        const { root } = render(MeterTestModule);
        expect(root.querySelector('durusu-meter')?.getAttribute('aria-valuenow')).toBe('3');
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the meter stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./meter.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('holds up in forced colours, and with motion off', () => {
        expect(css).toContain('forced-colors: active');
        expect(css).toContain('[data-durusu-motion=disabled] .duc-meter__fill');
    });

    it('lays its images over the track and the fill, and drops them in forced colours', () => {
        expect(css).toContain('background-image: var(--duc-meter-track-image, none)');
        expect(css).toContain('background-image: var(--duc-meter-fill-image, none)');
        expect(css.slice(css.indexOf('forced-colors: active'))).toMatch(
            /\.duc-meter__image \{\s*background-image: none;/
        );
    });

    it('fills each band through its token', () => {
        for (const band of ['optimum', 'caution', 'critical']) {
            expect(css).toContain(`.duc-meter--${band}`);
            expect(css).toContain(`--duc-meter-${band}-fill-color`);
        }
    });

    it('reads the spec’s system tokens', () => {
        for (const token of [
            'radius-full',
            'surface-strong',
            'primary',
            'success',
            'warning',
            'danger',
            'on-surface-muted',
            'body-small-font-size',
            'label-small-font-size'
        ]) {
            expect(css, token).toContain(`--durusu-sys-${token}`);
        }
    });
});

describe('meter overrides', () => {
    const themed = (body: string) =>
        compileString(`@use 'meter/meter-theme' as meter;\n${body}`, sassOptions).css;

    it('writes a known token as its property', () => {
        expect(themed(`.t { @include meter.overrides((height: 12px)); }`)).toContain(
            '--duc-meter-height: 12px'
        );
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of [
            'medium-track-height',
            'bar-background-color',
            'suboptimal-fill-color'
        ]) {
            expect(
                () => themed(`.t { @include meter.overrides((${unknown}: 0)); }`),
                unknown
            ).toThrow();
        }
    });
});
