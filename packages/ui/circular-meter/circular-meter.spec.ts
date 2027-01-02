import { Component, LOCALE_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { provideMeterLabels, MeterFormat } from '@durusu/base/meter';
import { Size } from '@durusu/ui/common';
import { CircularMeter } from './circular-meter';
import { provideCircularMeterConfig } from './circular-meter-config';
import { CircularMeterLabelPosition } from './circular-meter-types';
import { CircularMeterModule } from './circular-meter-module';

/** Returns `value`, or fails the test naming what was missing. */
function present<T>(value: T | null | undefined, what: string): T {
    if (value === null || value === undefined) throw new Error(`Expected ${what}, found none.`);
    return value;
}

/** Silences `console.warn` and returns the warnings so far. */
function captureWarnings(): () => string[] {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    return () => spy.mock.calls.map(call => String(call[0]));
}

afterEach(() => {
    vi.restoreAllMocks();
});

@Component({
    selector: 'durusu-circular-meter-test-host',
    imports: [CircularMeter],
    template: `
        <durusu-circular-meter
            #meter="durusuCircularMeter"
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
            [showThresholds]="showThresholds()"
            [size]="size()"
            [labelPosition]="labelPosition()"
        />
    `
})
class CircularMeterTestHost {
    readonly value = signal<number | string>(40);
    readonly min = signal(0);
    readonly max = signal(100);
    readonly low = signal<number | undefined>(undefined);
    readonly high = signal<number | undefined>(undefined);
    readonly optimum = signal<number | undefined>(undefined);
    readonly format = signal<MeterFormat | undefined>(undefined);
    readonly valueText = signal<string | undefined>(undefined);
    readonly label = signal<string | undefined>('Goal');
    readonly ariaLabel = signal<string | undefined>(undefined);
    readonly ariaLabelledby = signal<string | undefined>(undefined);
    readonly showThresholds = signal<boolean | undefined>(undefined);
    readonly size = signal<Size | undefined>(undefined);
    readonly labelPosition = signal<CircularMeterLabelPosition | undefined>(undefined);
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
    return present(root.querySelector<HTMLElement>('durusu-circular-meter'), 'circular meter');
}

const text = (root: HTMLElement, part: string) =>
    root.querySelector(`.duc-circular-meter__${part}`)?.textContent.trim();

/** Share of the ring the fill is drawn at. */
const drawn = (root: HTMLElement) => meterOf(root).style.getPropertyValue('--_fraction');

describe('CircularMeter', () => {
    it('is a meter with its numbers', () => {
        const meter = meterOf(render(CircularMeterTestHost).root);
        expect(meter.getAttribute('role')).toBe('meter');
        expect(meter.getAttribute('aria-valuenow')).toBe('40');
        expect(meter.getAttribute('aria-valuemin')).toBe('0');
        expect(meter.getAttribute('aria-valuemax')).toBe('100');
        expect(meter.getAttribute('aria-valuetext')).toBe('40');
    });

    it('is named by its visible label, and hides the drawing and the text', () => {
        const meter = meterOf(render(CircularMeterTestHost).root);
        const label = present(meter.querySelector('.duc-circular-meter__label'), 'label');
        expect(label.textContent.trim()).toBe('Goal');
        expect(meter.getAttribute('aria-labelledby')).toBe(label.id);
        expect(label.id).toMatch(/^duc-meter-.+-label$/);
        for (const part of ['ring', 'text']) {
            expect(
                meter.querySelector(`.duc-circular-meter__${part}`)?.getAttribute('aria-hidden')
            ).toBe('true');
        }
        expect(label.getAttribute('aria-hidden')).toBe('true');
    });

    it('takes an aria-label without a visible label, and aria-labelledby over both', () => {
        const { root, update } = render(CircularMeterTestHost);
        update(host => {
            host.label.set(undefined);
            host.ariaLabel.set('Quota');
        });
        const meter = meterOf(root);
        expect(meter.getAttribute('aria-label')).toBe('Quota');
        expect(meter.hasAttribute('aria-labelledby')).toBe(false);
        expect(meter.querySelector('.duc-circular-meter__label')).toBeNull();
        update(host => {
            host.label.set('Goal');
            host.ariaLabelledby.set('heading');
        });
        expect(meter.getAttribute('aria-labelledby')).toBe('heading');
    });

    it('always writes the value, in the middle of the ring', () => {
        const { root } = render(CircularMeterTestHost);
        expect(text(root, 'value')).toBe('40');
        const middle = present(root.querySelector('.duc-circular-meter__text'), 'text');
        expect(middle.querySelector('.duc-circular-meter__value bdi')).not.toBeNull();
        expect(middle.querySelector('.duc-circular-meter__label')).toBeNull();
    });

    it('holds the value in the range, and reads a string', () => {
        const { root, update } = render(CircularMeterTestHost);
        update(host => host.value.set('140'));
        expect(meterOf(root).getAttribute('aria-valuenow')).toBe('100');
        update(host => host.value.set(-5));
        expect(meterOf(root).getAttribute('aria-valuenow')).toBe('0');
    });

    it('grows the fill from zero once it has appeared, then follows the value', async () => {
        const { fixture, root, update } = render(CircularMeterTestHost);
        const fill = present(root.querySelector('.duc-circular-meter__fill'), 'fill');
        await fixture.whenStable();
        fixture.detectChanges();
        expect(drawn(root)).toBe('0.4');
        expect(fill.classList).not.toContain('duc-circular-meter__fill--empty');
        update(host => {
            host.min.set(20);
            host.max.set(80);
            host.value.set(65);
        });
        expect(drawn(root)).toBe('0.75');
        update(host => host.value.set(0));
        expect(fill.classList).toContain('duc-circular-meter__fill--empty');
    });

    it('starts empty, before it first appears', () => {
        TestBed.resetTestingModule();
        const fixture = TestBed.createComponent(CircularMeterTestHost);
        // Bindings only: render hooks haven't run yet.
        fixture.componentRef.changeDetectorRef.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        expect(drawn(root)).toBe('0');
        expect(root.querySelector('.duc-circular-meter__fill')?.classList).toContain(
            'duc-circular-meter__fill--empty'
        );
    });

    it('judges the value, fills in its band, and writes the band after the value', () => {
        const { root, update } = render(CircularMeterTestHost);
        const meter = meterOf(root);
        expect(meter.className).toBe('duc-circular-meter duc-circular-meter--medium');
        expect(text(root, 'caption')).toBeUndefined();
        update(host => {
            host.low.set(20);
            host.high.set(50);
            host.optimum.set(100);
            host.value.set(64);
        });
        expect(meter.classList).toContain('duc-circular-meter--optimum');
        expect(text(root, 'value')).toBe('64');
        expect(text(root, 'caption')).toBe('good');
        expect(meter.getAttribute('aria-valuetext')).toBe('64, good');
        update(host => host.value.set(35));
        expect(meter.classList).toContain('duc-circular-meter--caution');
        expect(text(root, 'caption')).toBe('fair');
        update(host => host.value.set(12));
        expect(meter.classList).toContain('duc-circular-meter--critical');
        expect(text(root, 'caption')).toBe('poor');
    });

    it('says its own value text, and draws only the value and its band', () => {
        const { root, update } = render(CircularMeterTestHost);
        update(host => {
            host.value.set(3);
            host.max.set(5);
            host.low.set(2);
            host.optimum.set(5);
            host.valueText.set('3 of 5 tasks');
        });
        expect(meterOf(root).getAttribute('aria-valuetext')).toBe('3 of 5 tasks');
        expect(text(root, 'value')).toBe('3');
        expect(text(root, 'caption')).toBe('good');
        // Without a band there is no caption, so the number is never written twice.
        update(host => {
            host.low.set(undefined);
            host.optimum.set(undefined);
        });
        expect(text(root, 'text')).toBe('3');
    });

    it('cuts low and high across the band, where given and inside the range', () => {
        const { root, update } = render(CircularMeterTestHost);
        const cuts = () =>
            Array.from(root.querySelectorAll<HTMLElement>('.duc-circular-meter__threshold')).map(
                cut => cut.style.getPropertyValue('--_at')
            );
        expect(cuts()).toEqual([]);
        update(host => {
            host.low.set(25);
            host.high.set(75);
        });
        expect(cuts()).toEqual(['0.25', '0.75']);
        update(host => host.low.set(0));
        expect(cuts()).toEqual(['0.75']);
        update(host => host.showThresholds.set(false));
        // The cuts are off, and the value is still judged.
        expect(cuts()).toEqual([]);
        expect(meterOf(root).classList).toContain('duc-circular-meter--optimum');
    });

    it('takes a size, and writes the label beside a small ring', () => {
        const { root, update } = render(CircularMeterTestHost);
        const meter = meterOf(root);
        update(host => host.size.set('large'));
        expect(meter.className).toBe('duc-circular-meter duc-circular-meter--large');
        update(host => host.size.set('small'));
        expect(meter.className).toBe('duc-circular-meter duc-circular-meter--small');
        const middle = present(root.querySelector('.duc-circular-meter__text'), 'text');
        expect(middle.querySelector('.duc-circular-meter__value')?.textContent.trim()).toBe('40');
        expect(middle.querySelector('.duc-circular-meter__label')).toBeNull();
        expect(root.querySelectorAll('.duc-circular-meter__label').length).toBe(1);
        // A small ring has no room for the label inside, so it stays beside it.
        update(host => host.labelPosition.set('inside'));
        expect(meter.className).toBe('duc-circular-meter duc-circular-meter--small');
    });

    it('draws an icon in the ring, and writes the value with the label outside it', () => {
        @Component({
            selector: 'durusu-circular-meter-test-icon',
            imports: [CircularMeterModule],
            template: `
                <durusu-circular-meter
                    label="Phone"
                    labelPosition="inside"
                    low="20"
                    optimum="100"
                    [value]="value()"
                >
                    @if (icon()) {
                        <ng-template circularMeterIcon let-value let-state="state"
                            ><i class="icon">{{ value + ' ' + state }}</i></ng-template
                        >
                    }
                </durusu-circular-meter>
            `
        })
        class CircularMeterTestIcon {
            readonly icon = signal(true);
            readonly value = signal(82);
        }
        const { root, update } = render(CircularMeterTestIcon);
        const meter = meterOf(root);
        const icon = () => root.querySelector('.duc-circular-meter__ring .icon')?.textContent;
        expect(icon()).toBe('82 optimum');
        expect(meter.classList).toContain('duc-circular-meter--with-icon');
        expect(meter.classList).not.toContain('duc-circular-meter--label-inside');
        const label = present(
            root.querySelector('.duc-circular-meter__text .duc-circular-meter__label'),
            'label'
        );
        expect(meter.getAttribute('aria-labelledby')).toBe(label.id);
        expect(meter.getAttribute('aria-valuetext')).toBe('82, good');
        expect(text(root, 'value')).toBe('82');
        update(host => host.value.set(12));
        expect(icon()).toMatch(/^12 /);
        expect(icon()).not.toContain('optimum');
        // Without the icon the value is back in the ring, with the label as its position says.
        update(host => host.icon.set(false));
        expect(icon()).toBeUndefined();
        expect(meter.classList).not.toContain('duc-circular-meter--with-icon');
        expect(meter.classList).toContain('duc-circular-meter--label-inside');
    });

    it('drops a size it does not have, with a warning', () => {
        const warnings = captureWarnings();
        const { root, update } = render(CircularMeterTestHost);
        update(host => host.size.set('huge' as Size));
        expect(meterOf(root).className).toBe('duc-circular-meter duc-circular-meter--medium');
        expect(warnings().some(warning => warning.includes('huge'))).toBe(true);
    });

    it('puts the label inside the ring, under the value', () => {
        const { root, update } = render(CircularMeterTestHost);
        update(host => host.labelPosition.set('inside'));
        const meter = meterOf(root);
        expect(meter.classList).toContain('duc-circular-meter--label-inside');
        const middle = present(root.querySelector('.duc-circular-meter__text'), 'text');
        const label = present(middle.querySelector('.duc-circular-meter__label'), 'label');
        expect(meter.getAttribute('aria-labelledby')).toBe(label.id);
        expect(root.querySelectorAll('.duc-circular-meter__label').length).toBe(1);
    });

    it('writes the value in the app’s locale', () => {
        registerLocaleData(localeDe);
        @Component({
            selector: 'durusu-circular-meter-test-locale',
            imports: [CircularMeter],
            template: '<durusu-circular-meter label="Anteil" value="1234.5" max="5000" />'
        })
        class CircularMeterTestLocale {}
        const { root } = render(CircularMeterTestLocale, [
            { provide: LOCALE_ID, useValue: 'de-DE' }
        ]);
        expect(text(root, 'value')).toBe('1.234,5');
    });

    it('writes a percentage as the share of the range, and takes a function', () => {
        const { root, update } = render(CircularMeterTestHost);
        update(host => {
            host.value.set(0.87);
            host.max.set(1);
            host.format.set({ style: 'percent' });
        });
        expect(text(root, 'value')).toBe('87%');
        update(host => host.format.set((value, range) => `${value}/${range.max}`));
        expect(text(root, 'value')).toBe('0.87/1');
    });

    it('falls back to the config', () => {
        @Component({
            selector: 'durusu-circular-meter-test-config',
            imports: [CircularMeter],
            template:
                '<durusu-circular-meter label="Score" value="0.5" max="1" low="0.2" high="0.4" />'
        })
        class CircularMeterTestConfig {}
        const { root } = render(CircularMeterTestConfig, [
            provideCircularMeterConfig({
                size: 'large',
                labelPosition: 'inside',
                showThresholds: false,
                format: { style: 'percent' }
            })
        ]);
        const meter = meterOf(root);
        expect([...meter.classList].sort()).toEqual([
            'duc-circular-meter',
            'duc-circular-meter--label-inside',
            'duc-circular-meter--large',
            'duc-circular-meter--optimum'
        ]);
        expect(text(root, 'value')).toBe('50%');
        expect(root.querySelector('.duc-circular-meter__threshold')).toBeNull();
    });

    it('says and shows the band in the labels’ words', () => {
        const { root, update } = render(CircularMeterTestHost, [
            provideMeterLabels({
                optimum: 'bon',
                valueText: (value, state) => `${value} (${state})`
            })
        ]);
        update(host => {
            host.low.set(20);
            host.high.set(50);
            host.optimum.set(100);
            host.value.set(80);
        });
        expect(text(root, 'caption')).toBe('bon');
        expect(meterOf(root).getAttribute('aria-valuetext')).toBe('80 (bon)');
    });

    it('exposes its state and scale', () => {
        @Component({
            selector: 'durusu-circular-meter-test-api',
            imports: [CircularMeter],
            template:
                '<durusu-circular-meter aria-label="Heat" value="95" low="70" high="90" optimum="0" />'
        })
        class CircularMeterTestApi {}
        const { fixture } = render(CircularMeterTestApi);
        const meter = present(
            fixture.debugElement.children[0]?.componentInstance as CircularMeter | undefined,
            'instance'
        );
        expect(meter.state()).toBe('critical');
        expect(meter.scale()).toMatchObject({ value: 95, low: 70, high: 90 });
    });

    it('warns of no name, and of a max below min', async () => {
        const warnings = captureWarnings();
        const { fixture, update } = render(CircularMeterTestHost);
        update(host => {
            host.label.set(undefined);
            host.min.set(50);
            host.max.set(10);
        });
        await fixture.whenStable();
        expect(
            warnings().some(warning =>
                warning.includes('[durusu-circular-meter] `max` (10) is below `min` (50)')
            )
        ).toBe(true);
        TestBed.resetTestingModule();
        const bare = TestBed.createComponent(CircularMeterTestBare);
        bare.detectChanges();
        await bare.whenStable();
        expect(
            warnings().some(warning =>
                warning.includes('[durusu-circular-meter] The meter has no accessible name')
            )
        ).toBe(true);
    });
});

@Component({
    selector: 'durusu-circular-meter-test-bare',
    imports: [CircularMeter],
    template: '<durusu-circular-meter value="3" />'
})
class CircularMeterTestBare {}

describe('CircularMeterModule', () => {
    @Component({
        selector: 'durusu-circular-meter-test-module',
        imports: [CircularMeterModule],
        template: '<durusu-circular-meter value="3" aria-label="A" />'
    })
    class CircularMeterTestModule {}

    it('brings the circular meter', () => {
        const { root } = render(CircularMeterTestModule);
        expect(root.querySelector('durusu-circular-meter')?.getAttribute('aria-valuenow')).toBe(
            '3'
        );
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the circular meter stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./circular-meter.scss'), {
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
        expect(css).toContain('[data-durusu-motion=disabled] .duc-circular-meter__drawing circle');
    });

    it('lays its images over the track and the fill, and drops them in forced colours', () => {
        expect(css).toContain('background-image: var(--duc-circular-meter-track-image, none)');
        expect(css).toContain('background-image: var(--duc-circular-meter-fill-image, none)');
        expect(css.slice(css.indexOf('forced-colors: active'))).toMatch(
            /\.duc-circular-meter__images \{\s*display: none;/
        );
    });

    it('fills each band through its token, and sets each size', () => {
        for (const band of ['optimum', 'caution', 'critical']) {
            expect(css).toContain(`.duc-circular-meter--${band}`);
            expect(css).toContain(`--duc-circular-meter-${band}-fill-color`);
        }
        for (const [size, width] of [
            ['small', '4rem'],
            ['medium', '6rem'],
            ['large', '9rem']
        ]) {
            expect(css).toContain(`--duc-circular-meter-${size}-size, ${width}`);
        }
    });

    it('reads the spec’s system tokens', () => {
        for (const token of [
            'surface-strong',
            'primary',
            'success',
            'warning',
            'danger',
            'surface',
            'on-surface',
            'on-surface-muted',
            'title-medium-font-size',
            'title-large-font-size',
            'label-medium-font-size'
        ]) {
            expect(css, token).toContain(`--durusu-sys-${token})`);
        }
        // Stroke widths hold still under `spacing-scale`.
        for (const width of ['6px', '8px']) {
            expect(css, width).toContain(`-stroke-width, ${width})`);
        }
        expect(css).toContain('var(--duc-circular-meter-stroke-linecap, round)');
    });
});

describe('circular meter overrides', () => {
    const themed = (body: string) =>
        compileString(`@use 'circular-meter/circular-meter-theme' as rm;\n${body}`, sassOptions)
            .css;

    it('writes a known token as its property', () => {
        expect(themed(`.t { @include rm.overrides((large-size: 12rem)); }`)).toContain(
            '--duc-circular-meter-large-size: 12rem'
        );
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of ['arc-color', 'medium-width', 'suboptimal-fill-color', 'thickness']) {
            expect(
                () => themed(`.t { @include rm.overrides((${unknown}: 0)); }`),
                unknown
            ).toThrow();
        }
    });
});
