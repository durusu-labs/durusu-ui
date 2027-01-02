import { ChangeDetectionStrategy, Component, LOCALE_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { snapToStep } from '@durusu/base/utils';
import { Size } from '@durusu/ui/common';
import { RadialSlider } from './radial-slider';
import { provideRadialSliderConfig } from './radial-slider-config';
import { RadialSliderModule } from './radial-slider-module';
import { RadialSliderDisplayFn, RadialSliderUnitFn } from './radial-slider-types';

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
    selector: 'durusu-radial-slider-test-host',
    imports: [RadialSlider],
    template: `
        <durusu-radial-slider
            #slider="durusuRadialSlider"
            [(value)]="value"
            [min]="min()"
            [max]="max()"
            [step]="step()"
            [origin]="origin()"
            [displayWith]="displayWith()"
            [unit]="unit()"
            [valueText]="valueText()"
            [label]="label()"
            [aria-label]="ariaLabel()"
            [aria-labelledby]="ariaLabelledby()"
            [aria-describedby]="ariaDescribedby()"
            [size]="size()"
            [wheel]="wheel()"
            [disabled]="disabled()"
            [readonly]="readonly()"
            [errorState]="errorState()"
            (valueCommit)="commits.push($event)"
        />
    `
})
class RadialSliderTestHost {
    readonly value = signal(40);
    readonly min = signal(0);
    readonly max = signal(100);
    readonly step = signal(1);
    readonly origin = signal<number | undefined>(undefined);
    readonly displayWith = signal<RadialSliderDisplayFn | null>(null);
    readonly unit = signal<string | RadialSliderUnitFn | null>(null);
    readonly valueText = signal<string | undefined>(undefined);
    readonly label = signal<string | undefined>('Volume');
    readonly ariaLabel = signal<string | undefined>(undefined);
    readonly ariaLabelledby = signal<string | undefined>(undefined);
    readonly ariaDescribedby = signal<string | undefined>(undefined);
    readonly size = signal<Size | undefined>(undefined);
    readonly wheel = signal<boolean | undefined>(undefined);
    readonly disabled = signal(false);
    readonly readonly = signal(false);
    readonly errorState = signal<boolean | undefined>(undefined);
    readonly commits: number[] = [];
}

/** Renders a host and settles it. */
function render<T>(type: new () => T, providers: unknown[] = []) {
    TestBed.configureTestingModule({ providers: providers as never[] });
    const fixture = TestBed.createComponent(type);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    return { fixture, root, host: fixture.componentInstance };
}

function setup(providers: unknown[] = []) {
    const rendered = render(RadialSliderTestHost, providers);
    const { fixture, root } = rendered;
    const element = present(
        root.querySelector<HTMLElement>('durusu-radial-slider'),
        'the radial slider'
    );
    const dial = present(element.querySelector<HTMLElement>('[role="slider"]'), 'the dial');
    const update = () => {
        fixture.detectChanges();
    };
    const key = (name: string, init: KeyboardEventInit = {}) => {
        const event = new KeyboardEvent('keydown', {
            key: name,
            bubbles: true,
            cancelable: true,
            ...init
        });
        dial.dispatchEvent(event);
        update();
        return event;
    };
    return { ...rendered, element, dial, update, key };
}

/** Dispatches a pointer event as a MouseEvent, since jsdom has no PointerEvent. */
function pointer(
    target: HTMLElement,
    type: string,
    clientX: number,
    clientY: number,
    pointerId = 1
): Event {
    const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX,
        clientY,
        button: 0
    });
    Object.defineProperty(event, 'pointerId', { value: pointerId });
    target.dispatchEvent(event);
    return event;
}

describe('snapToStep', () => {
    it('holds a value on a step from min, inside the range', () => {
        expect(snapToStep(42.4, 0, 100, 5)).toBe(40);
        expect(snapToStep(43, 0, 100, 5)).toBe(45);
        expect(snapToStep(-20, 0, 100, 5)).toBe(0);
        expect(snapToStep(140, 0, 100, 5)).toBe(100);
        expect(snapToStep(7, 3, 100, 2)).toBe(7);
    });

    it('writes a decimal step to its own decimals', () => {
        expect(snapToStep(0.1 + 0.2, 0, 1, 0.1)).toBe(0.3);
        expect(snapToStep(-0.75, -1.5, 1.5, 0.25)).toBe(-0.75);
    });

    it('stops at the last whole step under a max no step lands on, as a native input', () => {
        expect(snapToStep(100, 0, 100, 30)).toBe(90);
    });

    it('takes min for a value that is not a number, or an empty range', () => {
        expect(snapToStep(Number.NaN, 10, 20, 1)).toBe(10);
        expect(snapToStep(15, 10, 10, 1)).toBe(10);
    });
});

describe('RadialSlider', () => {
    describe('the dial', () => {
        it('is a slider with its numbers, its value text and its name', () => {
            const { dial, element } = setup();
            expect(dial.getAttribute('aria-valuenow')).toBe('40');
            expect(dial.getAttribute('aria-valuemin')).toBe('0');
            expect(dial.getAttribute('aria-valuemax')).toBe('100');
            expect(dial.getAttribute('aria-valuetext')).toBe('40');
            expect(dial.getAttribute('tabindex')).toBe('0');
            const label = present(element.querySelector('.duc-radial-slider__label'), 'the label');
            expect(label.textContent?.trim()).toBe('Volume');
            expect(dial.getAttribute('aria-labelledby')).toBe(label.id);
            // Read once, as the dial's name.
            expect(label.getAttribute('aria-hidden')).toBe('true');
        });

        it('carries the host’s name and tab stop itself', () => {
            const { host, element, dial, update } = setup();
            host.label.set(undefined);
            host.ariaLabel.set('Gain');
            host.ariaDescribedby.set('gain-hint');
            update();
            expect(dial.getAttribute('aria-label')).toBe('Gain');
            expect(dial.getAttribute('aria-labelledby')).toBeNull();
            expect(dial.getAttribute('aria-describedby')).toBe('gain-hint');
            expect(element.getAttribute('aria-label')).toBeNull();
            expect(element.getAttribute('tabindex')).toBeNull();
            host.ariaLabelledby.set('heading');
            update();
            expect(dial.getAttribute('aria-labelledby')).toBe('heading');
        });

        it('always writes the value in the middle, and its unit after it', () => {
            const { host, element, dial, update } = setup();
            expect(element.querySelector('.duc-radial-slider__value')?.textContent?.trim()).toBe(
                '40'
            );
            expect(element.querySelector('.duc-radial-slider__unit')).toBeNull();
            host.unit.set('dB');
            update();
            expect(element.querySelector('.duc-radial-slider__unit')?.textContent?.trim()).toBe(
                'dB'
            );
            expect(dial.getAttribute('aria-valuetext')).toBe('40 dB');
            expect(
                element.querySelector('.duc-radial-slider__text .duc-radial-slider__unit')
            ).not.toBeNull();
            // A small dial's unit stays on the line.
            host.size.set('small');
            update();
            expect(
                element.querySelector('.duc-radial-slider__text .duc-radial-slider__unit')
            ).not.toBeNull();
            host.size.set(undefined);
            update();
            host.valueText.set('Loud');
            update();
            expect(dial.getAttribute('aria-valuetext')).toBe('Loud');
            expect(element.querySelector('.duc-radial-slider__value')?.textContent?.trim()).toBe(
                '40'
            );
        });

        it('gives a unit function the value it shows, on its step', () => {
            const { host, element, update, key } = setup();
            host.step.set(10);
            host.value.set(43);
            host.unit.set(value => (value < 50 ? `${String(value)} low` : 'high'));
            update();
            expect(element.querySelector('.duc-radial-slider__unit')?.textContent?.trim()).toBe(
                '40 low'
            );
            key('ArrowUp');
            expect(element.querySelector('.duc-radial-slider__unit')?.textContent?.trim()).toBe(
                'high'
            );
            host.unit.set(() => '');
            update();
            expect(element.querySelector('.duc-radial-slider__unit')).toBeNull();
        });

        it('draws an icon in the dial, and writes the value under it', () => {
            @Component({
                imports: [RadialSliderModule],
                template: `
                    <durusu-radial-slider label="Light" [value]="40" [unit]="unit">
                        @if (icon()) {
                            <ng-template radialSliderIcon let-value
                                ><i class="icon">{{ value }}</i></ng-template
                            >
                        }
                    </durusu-radial-slider>
                `
            })
            class RadialSliderIconHost {
                readonly icon = signal(true);
                readonly unit = '%';
            }
            const { root, host, fixture } = (() => {
                const made = TestBed.createComponent(RadialSliderIconHost);
                made.detectChanges();
                return {
                    fixture: made,
                    host: made.componentInstance,
                    root: made.nativeElement as HTMLElement
                };
            })();
            const dial = present(root.querySelector('[role=slider]'), 'dial');
            const written = () => root.querySelectorAll('.duc-radial-slider__text');
            expect(dial.querySelector('.duc-radial-slider__icon .icon')?.textContent).toBe('40');
            expect(written()).toHaveLength(1);
            expect(dial.contains(present(written()[0], 'text'))).toBe(false);
            expect(written()[0]?.getAttribute('aria-hidden')).toBe('true');
            expect(dial.getAttribute('aria-valuetext')).toBe('40 %');
            dial.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
            fixture.detectChanges();
            expect(dial.querySelector('.icon')?.textContent).toBe('41');
            // Without the icon the value is back in the dial.
            host.icon.set(false);
            fixture.detectChanges();
            expect(dial.querySelector('.duc-radial-slider__icon')).toBeNull();
            expect(written()).toHaveLength(1);
            expect(dial.contains(present(written()[0], 'text'))).toBe(true);
        });

        it('hides the drawing and the written value from assistive technology', () => {
            const { element } = setup();
            expect(
                element.querySelector('.duc-radial-slider__ring')?.getAttribute('aria-hidden')
            ).toBe('true');
            expect(element.querySelector('svg')?.getAttribute('focusable')).toBe('false');
        });

        it('writes the number in the app’s locale, or the text displayWith returns', () => {
            registerLocaleData(localeDe);
            TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'de' }] });
            const { host, dial, element, update } = setup();
            host.step.set(0.5);
            host.value.set(2.5);
            update();
            expect(element.querySelector('.duc-radial-slider__value')?.textContent?.trim()).toBe(
                '2,5'
            );
            expect(dial.getAttribute('aria-valuetext')).toBe('2,5');
            host.displayWith.set(value => `${String(value)} of 100`);
            update();
            expect(dial.getAttribute('aria-valuetext')).toBe('2.5 of 100');
        });
    });

    describe('the value', () => {
        it('shows a value off a step or the range on the nearest step, and writes nothing back', () => {
            const { host, dial, update } = setup();
            host.step.set(10);
            host.value.set(43);
            update();
            expect(dial.getAttribute('aria-valuenow')).toBe('40');
            expect(host.value()).toBe(43);
            host.value.set(400);
            update();
            expect(dial.getAttribute('aria-valuenow')).toBe('100');
        });

        it('raises a max below min to it, with a warning', () => {
            const warnings = captureWarnings();
            const { host, dial, update } = setup();
            host.min.set(50);
            host.max.set(10);
            update();
            expect(dial.getAttribute('aria-valuemax')).toBe('50');
            expect(dial.getAttribute('aria-valuenow')).toBe('50');
            expect(
                warnings().some(warning => warning.includes('min="50" and max="10" leave no range'))
            ).toBe(true);
        });

        it('takes a step of 1 for one that never moves, with a warning', () => {
            const warnings = captureWarnings();
            const { host, key, update } = setup();
            host.step.set(0);
            update();
            key('ArrowUp');
            expect(host.value()).toBe(41);
            expect(warnings().some(warning => warning.includes('step="0" never moves'))).toBe(true);
        });

        it('warns in development when it has no name', () => {
            const warnings = captureWarnings();
            TestBed.configureTestingModule({});
            const fixture = TestBed.createComponent(RadialSliderTestHost);
            fixture.componentInstance.label.set(undefined);
            fixture.detectChanges();
            expect(
                warnings().some(warning => warning.includes('A radial slider needs a name'))
            ).toBe(true);
        });
    });

    describe('the keyboard', () => {
        it('steps with the arrows, ten steps with Page Up and Down, and goes to the ends', () => {
            const { host, key } = setup();
            expect(key('ArrowUp').defaultPrevented).toBe(true);
            expect(host.value()).toBe(41);
            key('ArrowRight');
            expect(host.value()).toBe(42);
            key('ArrowDown');
            key('ArrowLeft');
            expect(host.value()).toBe(40);
            key('PageUp');
            expect(host.value()).toBe(50);
            key('PageDown');
            key('PageDown');
            expect(host.value()).toBe(30);
            key('End');
            expect(host.value()).toBe(100);
            key('ArrowUp');
            expect(host.value()).toBe(100);
            key('Home');
            expect(host.value()).toBe(0);
        });

        it('commits each step, but not a key that moves nothing', () => {
            const { host, key } = setup();
            key('ArrowUp');
            key('PageUp');
            expect(host.commits).toEqual([41, 51]);
            key('End');
            key('End');
            expect(host.commits).toEqual([41, 51, 100]);
            expect(key('a').defaultPrevented).toBe(false);
        });

        it('moves by the step’s decimals', () => {
            const { host, key, update } = setup();
            host.step.set(0.1);
            host.max.set(1);
            host.value.set(0.2);
            update();
            key('ArrowUp');
            expect(host.value()).toBe(0.3);
        });

        it('raises with → in right to left too: a dial does not mirror', () => {
            const { host, key, element } = setup();
            element.setAttribute('dir', 'rtl');
            key('ArrowRight');
            expect(host.value()).toBe(41);
        });

        it('does not turn when read-only, but keeps the page still', () => {
            const { host, key, dial, update } = setup();
            host.readonly.set(true);
            update();
            expect(dial.getAttribute('aria-readonly')).toBe('true');
            expect(dial.getAttribute('tabindex')).toBe('0');
            expect(key('ArrowUp').defaultPrevented).toBe(true);
            expect(host.value()).toBe(40);
            expect(host.commits).toEqual([]);
        });
    });

    describe('the pointer', () => {
        // jsdom has no layout: the centre is at 0, 0 and the sweep the default 270°.
        it('moves the thumb to a press, then follows the pointer’s angle round the dial', () => {
            const { host, dial, element, update } = setup();
            pointer(dial, 'pointerdown', 0, -10);
            update();
            expect(host.value()).toBe(50);
            expect(element.classList).toContain('duc-radial-slider--pressed');
            expect(element.classList).not.toContain('duc-radial-slider--dragging');
            expect(document.activeElement).toBe(dial);
            pointer(dial, 'pointermove', 10, 0);
            update();
            expect(element.classList).toContain('duc-radial-slider--dragging');
            expect(host.value()).toBe(83);
            // Back over the top.
            pointer(dial, 'pointermove', 0, -10);
            pointer(dial, 'pointermove', -10, 0);
            update();
            expect(host.value()).toBe(17);
            pointer(dial, 'pointerup', -10, 0);
            update();
            expect(element.classList).not.toContain('duc-radial-slider--pressed');
            expect(element.classList).not.toContain('duc-radial-slider--dragging');
        });

        it('raises the value with a drag down the right side, as the thumb turns clockwise', () => {
            const { host, dial, update } = setup();
            pointer(dial, 'pointerdown', 10, -10);
            update();
            expect(host.value()).toBe(67);
            pointer(dial, 'pointermove', 10, 0);
            update();
            expect(host.value()).toBe(83);
            pointer(dial, 'pointermove', 10, 5);
            update();
            expect(host.value()).toBe(93);
            // And lowers it with a drag down the left side.
            pointer(dial, 'pointermove', 0, -10);
            pointer(dial, 'pointermove', -10, -5);
            update();
            pointer(dial, 'pointermove', -10, 5);
            update();
            expect(host.value()).toBe(7);
        });

        it('takes the nearer end in the gap, and holds it as the pointer crosses to the other', () => {
            const { host, dial, update } = setup();
            pointer(dial, 'pointerdown', 10, 0);
            pointer(dial, 'pointermove', 1, 10);
            update();
            expect(host.value()).toBe(100);
            pointer(dial, 'pointermove', -1, 10);
            pointer(dial, 'pointermove', -10, 0);
            update();
            expect(host.value()).toBe(100);
            // Back round onto the arc near the end it holds: it follows again.
            pointer(dial, 'pointermove', 10, 0);
            update();
            expect(host.value()).toBe(83);
        });

        it('keeps where the thumb was grabbed, with no jump', () => {
            const { host, dial, element, update } = setup();
            const thumb = present(
                element.querySelector<HTMLElement>('.duc-radial-slider__shadow'),
                'thumb'
            );
            vi.spyOn(thumb, 'getBoundingClientRect').mockReturnValue(
                new DOMRect(-100, -100, 200, 200)
            );
            pointer(dial, 'pointerdown', 0, -10);
            update();
            expect(host.value()).toBe(40);
            pointer(dial, 'pointermove', 10, -10);
            update();
            expect(host.value()).toBe(57);
        });

        it('commits once, on release, a press that moved the value', () => {
            const { host, dial, update } = setup();
            pointer(dial, 'pointerdown', 0, -10);
            pointer(dial, 'pointermove', 10, -10);
            pointer(dial, 'pointerup', 10, -10);
            update();
            expect(host.value()).toBe(67);
            expect(host.commits).toEqual([67]);
        });

        it('reads no angle at the centre, and leaves the value', () => {
            const { host, dial, update } = setup();
            pointer(dial, 'pointerdown', 0, 0);
            pointer(dial, 'pointermove', 1, 1);
            pointer(dial, 'pointerup', 1, 1);
            update();
            expect(host.value()).toBe(40);
            expect(host.commits).toEqual([]);
        });

        it('follows only the pointer that pressed', () => {
            const { host, dial, update } = setup();
            pointer(dial, 'pointerdown', 0, 0, 1);
            pointer(dial, 'pointermove', 0, -10, 2);
            update();
            expect(host.value()).toBe(40);
        });

        it('hides the ring after a press, until a key other than a modifier', () => {
            const { element, dial, key, update } = setup();
            pointer(dial, 'pointerdown', 0, 0);
            pointer(dial, 'pointerup', 0, 0);
            update();
            expect(element.classList).toContain('duc-radial-slider--pointer-focus');
            key('Shift');
            expect(element.classList).toContain('duc-radial-slider--pointer-focus');
            key('ArrowUp');
            expect(element.classList).not.toContain('duc-radial-slider--pointer-focus');
        });

        it('does not turn when disabled or read-only', () => {
            const { host, dial, update } = setup();
            host.readonly.set(true);
            update();
            pointer(dial, 'pointerdown', 0, 0);
            pointer(dial, 'pointermove', 0, -10);
            update();
            expect(host.value()).toBe(40);
            host.readonly.set(false);
            host.disabled.set(true);
            update();
            pointer(dial, 'pointerdown', 0, 0);
            pointer(dial, 'pointermove', 0, -10);
            update();
            expect(host.value()).toBe(40);
        });
    });

    describe('hardening', () => {
        it('leaves a shortcut such as Alt and Left to the browser', () => {
            const { host, key } = setup();
            expect(key('ArrowLeft', { altKey: true }).defaultPrevented).toBe(false);
            expect(key('ArrowRight', { ctrlKey: true }).defaultPrevented).toBe(false);
            expect(key('Home', { metaKey: true }).defaultPrevented).toBe(false);
            expect(host.value()).toBe(40);
            expect(key('ArrowLeft', { shiftKey: true }).defaultPrevented).toBe(true);
            expect(host.value()).toBe(39);
        });

        it.each(['disabled', 'readonly'] as const)('lets go of a press when %s under it', state => {
            const { host, dial, element, update } = setup();
            pointer(dial, 'pointerdown', 0, -10);
            update();
            expect(element.classList).toContain('duc-radial-slider--pressed');
            host[state].set(true);
            update();
            TestBed.tick();
            update();
            expect(element.classList).not.toContain('duc-radial-slider--pressed');
            expect(element.classList).not.toContain('duc-radial-slider--dragging');
            expect(host.commits).toEqual([50]);
            pointer(dial, 'pointermove', 10, 0);
            update();
            expect(host.value()).toBe(50);
        });

        it('follows a dial that scrolls under the pointer during a drag', () => {
            const { host, dial, update } = setup();
            const rect = vi
                .spyOn(dial, 'getBoundingClientRect')
                .mockReturnValue(new DOMRect(-48, -48, 96, 96));
            pointer(dial, 'pointerdown', 0, -40);
            pointer(dial, 'pointermove', 0, -40);
            update();
            expect(host.value()).toBe(50);
            expect(rect).toHaveBeenCalledTimes(1);
            // The page scrolls, and the dial's centre is now up and to the left of the pointer's
            // old place: the same pointer is at three o'clock.
            rect.mockReturnValue(new DOMRect(-88, -88, 96, 96));
            document.dispatchEvent(new Event('scroll'));
            pointer(dial, 'pointermove', 0, -40);
            update();
            expect(host.value()).toBe(83);
            pointer(dial, 'pointerup', 0, -40);
        });
    });

    describe('a custom thumb', () => {
        @Component({
            imports: [RadialSliderModule],
            template: `
                <durusu-radial-slider label="Brightness" [(value)]="value">
                    @if (custom()) {
                        <ng-template radialSliderThumb let-value let-pressed="pressed"
                            ><span class="face" [attr.data-pressed]="pressed">{{
                                value < 50 ? '🌙' : '☀️'
                            }}</span></ng-template
                        >
                    }
                    @if (icon()) {
                        <ng-template radialSliderThumbIcon let-value
                            ><i class="glyph">{{ value }}</i></ng-template
                        >
                    }
                </durusu-radial-slider>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Custom {
            readonly value = signal(20);
            readonly custom = signal(true);
            readonly icon = signal(false);
        }

        function render() {
            const fixture = TestBed.createComponent(Custom);
            fixture.detectChanges();
            const element = present(
                (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
                    'durusu-radial-slider'
                ),
                'the radial slider'
            );
            return { fixture, element, host: fixture.componentInstance };
        }

        it('draws the page’s thumb in place of the disc, with its value', () => {
            const { fixture, element, host } = render();
            expect(element.classList).toContain('duc-radial-slider--custom-thumb');
            expect(element.querySelector('.duc-radial-slider__thumb')).toBeNull();
            expect(element.querySelector('.duc-radial-slider__focus-ring')).not.toBeNull();
            const face = () => element.querySelector('.duc-radial-slider__thumb-content .face');
            expect(face()?.textContent.trim()).toBe('🌙');
            // Inside the hidden drawing: the dial alone is read.
            expect(face()?.closest('[aria-hidden="true"]')).not.toBeNull();
            host.value.set(70);
            fixture.detectChanges();
            expect(face()?.textContent.trim()).toBe('☀️');
            const dial = present(element.querySelector<HTMLElement>('[role="slider"]'), 'dial');
            pointer(dial, 'pointerdown', 0, -10);
            fixture.detectChanges();
            expect(face()?.getAttribute('data-pressed')).toBe('true');
            pointer(dial, 'pointerup', 0, -10);
            fixture.detectChanges();
            expect(face()?.getAttribute('data-pressed')).toBe('false');
        });

        it('draws an icon on the disc, which stays', () => {
            const { fixture, element, host } = render();
            host.custom.set(false);
            host.icon.set(true);
            fixture.detectChanges();
            expect(element.classList).not.toContain('duc-radial-slider--custom-thumb');
            expect(element.querySelector('.duc-radial-slider__thumb')).not.toBeNull();
            expect(
                element.querySelector('.duc-radial-slider__thumb-icon .glyph')?.textContent
            ).toBe('20');
            // The page's own thumb wins over an icon.
            host.custom.set(true);
            fixture.detectChanges();
            expect(element.querySelector('.duc-radial-slider__thumb-icon')).toBeNull();
        });
    });

    describe('the wheel', () => {
        const wheel = (dial: HTMLElement, deltaY: number) => {
            const event = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true });
            dial.dispatchEvent(event);
            return event;
        };

        it('is off by default, so that the page scrolls', async () => {
            const { host, dial, fixture } = setup();
            await fixture.whenStable();
            dial.focus();
            expect(wheel(dial, -10).defaultPrevented).toBe(false);
            expect(host.value()).toBe(40);
        });

        it('steps a focused radial slider when on, and commits each step', async () => {
            const { host, dial, update, fixture } = setup();
            host.wheel.set(true);
            update();
            await fixture.whenStable();
            expect(wheel(dial, -10).defaultPrevented).toBe(false);
            dial.focus();
            expect(wheel(dial, -10).defaultPrevented).toBe(true);
            wheel(dial, -100);
            wheel(dial, 100);
            expect(host.value()).toBe(41);
            expect(host.commits).toEqual([41, 42, 41]);
        });

        it('adds a trackpad’s small moves up to a step, rather than a step each', async () => {
            const { host, dial, update, fixture } = setup();
            host.wheel.set(true);
            update();
            await fixture.whenStable();
            dial.focus();
            // The first event of a gesture steps at once; the rest add up to a notch's distance.
            for (let index = 0; index < 20; index++) {
                expect(wheel(dial, -4).defaultPrevented).toBe(true);
            }
            expect(host.value()).toBe(41);
            for (let index = 0; index < 10; index++) wheel(dial, -4);
            expect(host.value()).toBe(42);
        });

        it('takes its default from the config', async () => {
            const { host, dial, fixture } = setup([provideRadialSliderConfig({ wheel: true })]);
            await fixture.whenStable();
            dial.focus();
            wheel(dial, -10);
            expect(host.value()).toBe(41);
        });
    });

    describe('the drawing', () => {
        it('sets the fill’s ends and the thumb’s place on the host, from min to the value', () => {
            const { host, element, update } = setup();
            expect(element.style.getPropertyValue('--_radial-slider-from')).toBe('0');
            expect(element.style.getPropertyValue('--_radial-slider-to')).toBe('0.4');
            expect(element.style.getPropertyValue('--_radial-slider-at')).toBe('0.4');
            expect(element.classList).toContain('duc-radial-slider--from-start');
            host.value.set(100);
            update();
            expect(element.classList).toContain('duc-radial-slider--to-end');
            host.value.set(0);
            update();
            expect(element.classList).toContain('duc-radial-slider--empty');
        });

        it('fills from the origin either way', () => {
            const { host, element, update } = setup();
            host.min.set(-12);
            host.max.set(12);
            host.origin.set(0);
            host.value.set(-6);
            update();
            expect(element.style.getPropertyValue('--_radial-slider-from')).toBe('0.25');
            expect(element.style.getPropertyValue('--_radial-slider-to')).toBe('0.5');
            // The thumb is at the value, the fill's start.
            expect(element.style.getPropertyValue('--_radial-slider-at')).toBe('0.25');
            expect(element.classList).not.toContain('duc-radial-slider--from-start');
            host.value.set(6);
            update();
            expect(element.style.getPropertyValue('--_radial-slider-from')).toBe('0.5');
            expect(element.style.getPropertyValue('--_radial-slider-to')).toBe('0.75');
            host.value.set(0);
            update();
            expect(element.classList).toContain('duc-radial-slider--empty');
        });

        it('draws the track before the fill, the track after it, the fill, then the thumb', () => {
            const { element } = setup();
            const circles = Array.from(element.querySelectorAll('circle'), circle =>
                circle.getAttribute('class')
            );
            expect(circles).toEqual([
                'duc-radial-slider__track duc-radial-slider__track--before',
                'duc-radial-slider__track duc-radial-slider__track--after',
                'duc-radial-slider__fill',
                'duc-radial-slider__thumb',
                'duc-radial-slider__focus-ring'
            ]);
        });

        it('takes its size from the input, else the config', () => {
            const { host, element, update } = setup([provideRadialSliderConfig({ size: 'small' })]);
            expect(element.classList).toContain('duc-radial-slider--small');
            host.size.set('large');
            update();
            expect(element.classList).toContain('duc-radial-slider--large');
            host.size.set('medium');
            update();
            expect(
                Array.from(element.classList)
                    .filter(name => name.startsWith('duc-radial-slider--'))
                    .sort()
            ).toEqual(['duc-radial-slider--from-start', 'duc-radial-slider--medium']);
        });
    });

    describe('states', () => {
        it('leaves the tab order when disabled', () => {
            const { host, element, dial, update } = setup();
            host.disabled.set(true);
            update();
            expect(element.classList).toContain('duc-radial-slider--disabled');
            expect(dial.getAttribute('tabindex')).toBeNull();
            expect(dial.getAttribute('aria-disabled')).toBe('true');
        });

        it('shows the invalid state you set', () => {
            const { host, element, dial, update } = setup();
            host.errorState.set(true);
            update();
            expect(element.classList).toContain('duc-radial-slider--invalid');
            expect(dial.getAttribute('aria-invalid')).toBe('true');
        });

        it('focuses the dial', () => {
            const { fixture, dial } = setup();
            const slider = fixture.debugElement.children[0]?.componentInstance as RadialSlider;
            slider.focus();
            expect(document.activeElement).toBe(dial);
        });
    });
});

describe('RadialSlider in forms', () => {
    @Component({
        selector: 'durusu-radial-slider-reactive-host',
        imports: [RadialSlider, ReactiveFormsModule],
        template: `<durusu-radial-slider label="Gain" [formControl]="control" step="5" />`
    })
    class RadialSliderReactiveHost {
        readonly control = new FormControl<number | null>(20);
    }

    @Component({
        selector: 'durusu-radial-slider-model-host',
        imports: [RadialSlider, FormsModule],
        template: `<durusu-radial-slider label="Gain" [(ngModel)]="gain" />`
    })
    class RadialSliderModelHost {
        gain = 30;
    }

    it('takes the form’s value, writes each change back, and is touched on blur', () => {
        const { fixture, root, host } = render(RadialSliderReactiveHost);
        const dial = present(root.querySelector<HTMLElement>('[role="slider"]'), 'the dial');
        expect(dial.getAttribute('aria-valuenow')).toBe('20');
        dial.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
        fixture.detectChanges();
        expect(host.control.value).toBe(25);
        expect(host.control.dirty).toBe(true);
        dial.dispatchEvent(new FocusEvent('blur'));
        expect(host.control.touched).toBe(true);
        host.control.setValue(null);
        fixture.detectChanges();
        expect(dial.getAttribute('aria-valuenow')).toBe('0');
    });

    it('is disabled by the form', () => {
        const { fixture, root, host } = render(RadialSliderReactiveHost);
        host.control.disable();
        fixture.detectChanges();
        const element = present(root.querySelector('durusu-radial-slider'), 'the radial slider');
        expect(element.classList).toContain('duc-radial-slider--disabled');
    });

    it('works with ngModel', async () => {
        const { fixture, root, host } = render(RadialSliderModelHost);
        await fixture.whenStable();
        fixture.detectChanges();
        const dial = present(root.querySelector<HTMLElement>('[role="slider"]'), 'the dial');
        expect(dial.getAttribute('aria-valuenow')).toBe('30');
        dial.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true }));
        expect(host.gain).toBe(40);
    });
});

describe('RadialSliderModule', () => {
    @Component({
        selector: 'durusu-radial-slider-test-module',
        imports: [RadialSliderModule],
        template: `<durusu-radial-slider aria-label="Pan" [value]="3" max="10" />`
    })
    class RadialSliderTestModule {}

    it('brings the radial slider', () => {
        const { root } = render(RadialSliderTestModule);
        expect(root.querySelector('[role="slider"]')?.getAttribute('aria-valuenow')).toBe('3');
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the radial slider stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./radial-slider.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('moves the page’s thumb to the arc by a transform, never by a rounded position', () => {
        const contents = [...css.matchAll(/__thumb-content \{([^}]*)\}/g)].map(match => match[1]);
        expect(contents.filter(rule => rule?.includes('transform: translate('))).toHaveLength(3);
        expect(contents.some(rule => /(?:top|left): calc/.test(rule ?? ''))).toBe(false);
        // One cell as large as the thumb: what is larger, as a wide emoji is, overhangs it evenly,
        // and what is as wide as its box fills it.
        expect(contents.some(rule => rule?.includes('grid-template: 100%/100%'))).toBe(true);
    });

    it('paints an image over the track’s and the fill’s arcs, none by default', () => {
        expect(css).toMatch(
            /\.duc-radial-slider__image--track \{[^}]*background-image: var\(--duc-radial-slider-track-image, none\)/
        );
        expect(css).toMatch(
            /\.duc-radial-slider__image--fill \{[^}]*background-image: var\(--duc-radial-slider-fill-image, none\)/
        );
        // Cut to an arc: a ring, kept between two angles, with a disc at either end. The mask is
        // written once, and each layer names the two shares its arc runs between.
        expect(css).toMatch(
            /\.duc-radial-slider__image \{[^}]*mask-image: radial-gradient\([^;]*var\(--_radial-slider-mask-from\)[^;]*conic-gradient\([^;]*closest-side[^;]*;\s*mask-composite: add, add, intersect/
        );
        expect(css.match(/mask-image:/g)).toHaveLength(1);
        expect(css).toMatch(
            /\.duc-radial-slider__image--track \{\s*--_radial-slider-mask-from: 0;\s*--_radial-slider-mask-to: 1;/
        );
        expect(css).toMatch(
            /\.duc-radial-slider__image--fill \{\s*--_radial-slider-mask-from: var\(--_radial-slider-from\);\s*--_radial-slider-mask-to: var\(--_radial-slider-to\);/
        );
        // Each size says where its arc runs and how wide it is.
        expect(css).toMatch(
            /\.duc-radial-slider--small\)? \.duc-radial-slider__image \{\s*--_radial-slider-mask-inset: [^;]+;\s*--_radial-slider-mask-half: calc\([^;]+ \/ 2 \+ 0\.5px\);/
        );
        // A disabled, invalid or forced-colours dial shows its state's colour, not the image.
        expect(css).toMatch(
            /\.duc-radial-slider--invalid \.duc-radial-slider__image,\s*\.duc-radial-slider--empty \.duc-radial-slider__image--fill,\s*\.duc-radial-slider--disabled \.duc-radial-slider__image \{\s*display: none/
        );
        const forced = css.slice(css.indexOf('@media (forced-colors: active)'));
        expect(forced).toMatch(/\.duc-radial-slider__image \{\s*display: none/);
    });

    it('takes the pointer on the dial’s circle alone, not on the turned drawing’s corners', () => {
        expect(css).toMatch(/\.duc-radial-slider__ring \{[^}]*pointer-events: none/);
        expect(css).toMatch(/\.duc-radial-slider__dial \{[^}]*border-radius: 50%/);
    });

    it('holds up in forced colours, and with motion off', () => {
        expect(css).toContain('forced-colors: active');
        expect(css).toContain('[data-durusu-motion=reduced] .duc-radial-slider__drawing circle');
        expect(css).toContain('prefers-reduced-motion: reduce');
        // Thumb and fill move together on registered numbers.
        expect(css).toContain('@property --_radial-slider-at');
    });

    it('sets each size', () => {
        for (const [size, width] of [
            ['small', '4rem'],
            ['medium', '6rem'],
            ['large', '9rem']
        ]) {
            expect(css).toContain(`--duc-radial-slider-${size}-size, ${width}`);
        }
    });

    it('reads the spec’s system tokens', () => {
        for (const token of [
            '--duc-radial-slider-sweep, 270',
            '--duc-radial-slider-stroke-linecap, round',
            '--duc-radial-slider-medium-stroke-width, 6px',
            '--duc-radial-slider-track-color, var(--durusu-sys-surface-strong)',
            '--duc-radial-slider-fill-color, var(--durusu-sys-primary)',
            'var(--durusu-sys-opacity-hover)',
            'var(--durusu-sys-opacity-press)',
            '--duc-radial-slider-medium-value-font, var(--durusu-sys-font-weight-semibold) var(--durusu-sys-title-medium-font-size)/var(--durusu-sys-title-medium-line-height) var(--durusu-sys-font-family)',
            '--duc-radial-slider-large-value-font, var(--durusu-sys-font-weight-semibold) var(--durusu-sys-title-large-font-size)/var(--durusu-sys-title-large-line-height) var(--durusu-sys-font-family)',
            '--duc-radial-slider-value-text-color, var(--durusu-sys-on-surface)',
            // Every part at its size's step: the words and the label grow with the dial.
            '--duc-radial-slider-small-unit-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-small-font-size)/var(--durusu-sys-body-small-line-height) var(--durusu-sys-font-family)',
            '--duc-radial-slider-medium-unit-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family)',
            '--duc-radial-slider-large-unit-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-large-font-size)/var(--durusu-sys-body-large-line-height) var(--durusu-sys-font-family)',
            '--duc-radial-slider-small-label-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-label-small-font-size)/var(--durusu-sys-label-small-line-height) var(--durusu-sys-font-family)',
            '--duc-radial-slider-medium-label-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-label-medium-font-size)/var(--durusu-sys-label-medium-line-height) var(--durusu-sys-font-family)',
            '--duc-radial-slider-large-label-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-label-large-font-size)/var(--durusu-sys-label-large-line-height) var(--durusu-sys-font-family)',
            '--duc-radial-slider-small-value-font, var(--durusu-sys-font-weight-semibold) var(--durusu-sys-title-small-font-size)/var(--durusu-sys-title-small-line-height) var(--durusu-sys-font-family)',
            '--duc-radial-slider-unit-text-color, var(--durusu-sys-on-surface-muted)',
            '--duc-radial-slider-medium-thumb-size, 20px',
            '--duc-radial-slider-small-thumb-size, 12px',
            '--duc-radial-slider-thumb-color, var(--durusu-sys-primary)',
            '--duc-radial-slider-thumb-elevation-shadow, var(--durusu-sys-elevation-1)',
            '--duc-radial-slider-invalid-track-color, var(--durusu-sys-danger-container)',
            '--duc-radial-slider-invalid-fill-color, var(--durusu-sys-danger)',
            '--duc-radial-slider-invalid-thumb-color, var(--durusu-sys-danger)',
            '--duc-radial-slider-invalid-content-color, var(--durusu-sys-on-danger)',
            '--duc-radial-slider-transition-duration, var(--durusu-sys-duration-250)',
            '--duc-radial-slider-transition-easing, var(--durusu-sys-easing-move)'
        ]) {
            expect(css, token).toContain(token);
        }
    });
});

describe('radial slider overrides', () => {
    const themed = (body: string) =>
        compileString(
            `@use 'radial-slider/radial-slider-theme' as radial-slider;\n${body}`,
            sassOptions
        ).css;

    it('writes a known token as its property', () => {
        expect(
            themed(`.t { @include radial-slider.overrides((fill-color: #f5a524, sweep: 300)); }`)
        ).toContain('--duc-radial-slider-fill-color: #f5a524');
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of [
            'thickness',
            'halo-size',
            'medium-width',
            'tick-color',
            'center-text-color'
        ]) {
            expect(
                () => themed(`.t { @include radial-slider.overrides((${unknown}: 0)); }`),
                unknown
            ).toThrow();
        }
    });
});
