import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { createPointerEvent, required } from '@durusu/base/testing';
import { fractionOf, snapToStep } from '@durusu/base/utils';
import { Slider } from './slider';
import { provideSliderConfig } from './slider-config';
import { SliderMark, SliderRange, SliderValue } from './slider-types';
import { normalizeValue } from './slider-utils';
import { SliderModule } from './slider-module';

afterEach(() => {
    vi.restoreAllMocks();
});

/** Box of the rail: 200px from 0, so a hundredth is 2px. */
const RAIL = 200;

function render<T>(component: Type<T>) {
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const slider = (index = 0) =>
        required(root.querySelectorAll<HTMLElement>('durusu-slider')[index], 'slider');
    const inputs = (index = 0) => [
        ...slider(index).querySelectorAll<HTMLInputElement>('input[type=range]')
    ];
    const thumbs = (index = 0) => [
        ...slider(index).querySelectorAll<HTMLElement>('.duc-slider__thumb')
    ];
    const set = (update: (host: T) => void) => {
        update(fixture.componentInstance);
        fixture.detectChanges();
    };
    /** Types a key into a thumb, moving its input's value as the browser would. */
    const key = (input: HTMLInputElement | undefined, value: number) => {
        if (!input) throw new Error('No thumb.');
        input.value = String(value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        fixture.detectChanges();
    };
    /** Presses a key on a thumb without typing, such as Page Up. */
    const press = (input: HTMLInputElement | undefined, init: KeyboardEventInit) => {
        const event = new KeyboardEvent('keydown', { cancelable: true, bubbles: true, ...init });
        input?.dispatchEvent(event);
        fixture.detectChanges();
        return event;
    };
    /** Fires a pointer event at a fraction of the rail. */
    const pointer = (type: string, fraction: number, index = 0) => {
        const host = slider(index);
        const rail = host.querySelector<HTMLElement>('.duc-slider__rail');
        if (!rail) throw new Error('No rail.');
        vi.spyOn(rail, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, RAIL, 20));
        host.dispatchEvent(
            createPointerEvent(type, fraction * RAIL, 10, { pointerId: 1, button: 0, buttons: 1 })
        );
        fixture.detectChanges();
    };
    return { fixture, root, slider, inputs, thumbs, set, key, press, pointer };
}

@Component({
    imports: [Slider],
    template: `
        <durusu-slider
            aria-label="Volume"
            aria-describedby="volume-hint"
            min="0"
            max="200"
            step="10"
            [disabled]="disabled()"
            [readonly]="readonly()"
            [errorState]="invalid()"
            [(value)]="volume"
            (valueCommit)="commits.push($event)"
        />
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Single {
    readonly volume = signal(40);
    readonly disabled = signal(false);
    readonly readonly = signal(false);
    readonly invalid = signal<boolean | undefined>(undefined);
    readonly commits: number[] = [];
}

@Component({
    imports: [Slider],
    template: `
        <durusu-slider
            range
            startLabel="Minimum"
            endLabel="Maximum"
            min="0"
            max="500"
            step="10"
            [minRange]="minRange()"
            [draggableRange]="draggable()"
            [(value)]="price"
            (valueCommit)="commits.push($event)"
        />
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class RangeHost {
    readonly price = signal<SliderRange>([100, 300]);
    readonly minRange = signal(0);
    readonly draggable = signal(false);
    readonly commits: SliderRange[] = [];
}

describe('the value arithmetic', () => {
    it('snaps one value into its bounds, and unset is the least', () => {
        expect(normalizeValue(43, false, 0, 100, 5, 0)).toEqual([45]);
        expect(normalizeValue(140, false, 0, 100, 5, 0)).toEqual([100]);
        expect(normalizeValue(null, false, 10, 100, 5, 0)).toEqual([10]);
    });

    it('orders a range, keeps it apart, and fills one unset as the whole track', () => {
        expect(normalizeValue([80, 20], true, 0, 100, 1, 0)).toEqual([20, 80]);
        expect(normalizeValue([50, 52], true, 0, 100, 1, 10)).toEqual([50, 60]);
        expect(normalizeValue([98, 100], true, 0, 100, 1, 10)).toEqual([90, 100]);
        expect(normalizeValue(undefined, true, 0, 100, 1, 0)).toEqual([0, 100]);
    });

    it('keeps a step’s decimals exact, and stops short of a max off the step grid', () => {
        expect(snapToStep(0.30000000000000004, 0, 1, 0.1)).toBe(0.3);
        expect(snapToStep(10, 0, 10, 3)).toBe(9);
        expect(fractionOf(150, 100, 200)).toBe(0.5);
    });
});

describe('a slider', () => {
    it('draws a native range input for its thumb, with its bounds, step and value', async () => {
        const { fixture, slider, inputs, thumbs } = render(Single);
        await fixture.whenStable();
        const [input] = inputs();
        expect(slider().classList).toContain('duc-slider--horizontal');
        expect([input?.min, input?.max, input?.step, input?.value]).toEqual([
            '0',
            '200',
            '10',
            '40'
        ]);
        expect(thumbs()[0]?.style.getPropertyValue('--_slider-position')).toBe('0.2');
        expect(slider().style.getPropertyValue('--_slider-start')).toBe('0');
        expect(slider().style.getPropertyValue('--_slider-end')).toBe('0.2');
        expect(slider().classList).toContain('duc-slider--from-edge');
    });

    it('draws the track, the fill and the thumb as shapes, hidden from assistive technology', () => {
        const { slider, thumbs } = render(Single);
        const drawing = slider().querySelector('svg.duc-slider__drawing');
        expect(drawing?.getAttribute('aria-hidden')).toBe('true');
        expect(drawing?.querySelector('.duc-slider__track .duc-slider__paint')).not.toBeNull();
        expect(drawing?.querySelector('.duc-slider__fill .duc-slider__paint')).not.toBeNull();
        const thumb = thumbs()[0];
        expect(
            thumb?.querySelector('svg.duc-slider__thumb-drawing')?.getAttribute('aria-hidden')
        ).toBe('true');
        expect(
            [...(thumb?.querySelectorAll('svg rect') ?? [])].map(shape =>
                shape.getAttribute('class')
            )
        ).toEqual(['duc-slider__knob', 'duc-slider__focus-ring']);
        expect(thumb?.querySelector('.duc-slider__shadow')?.getAttribute('aria-hidden')).toBe(
            'true'
        );
        expect(thumb?.querySelector('.duc-slider__value-label')?.getAttribute('aria-hidden')).toBe(
            'true'
        );
    });

    it('renders no ripple: the thumb takes the state layer instead', () => {
        const { slider } = render(Single);
        expect(slider().querySelector('[data-duc-ripple], .duc-ripple-layer')).toBeNull();
    });

    it('names its thumb, not itself, and describes it', () => {
        const { slider, inputs } = render(Single);
        expect(inputs()[0]?.getAttribute('aria-label')).toBe('Volume');
        expect(inputs()[0]?.getAttribute('aria-describedby')).toBe('volume-hint');
        expect(slider().hasAttribute('aria-label')).toBe(false);
        expect(slider().hasAttribute('aria-describedby')).toBe(false);
        expect(slider().hasAttribute('role')).toBe(false);
    });

    it('writes a keyed value back, two-way, and commits it', () => {
        const { fixture, inputs, key } = render(Single);
        key(inputs()[0], 120);
        expect(fixture.componentInstance.volume()).toBe(120);
        expect(fixture.componentInstance.commits).toEqual([120]);
    });

    it('moves ten steps on Page Up and Page Down, within the bounds, and commits each', () => {
        const { fixture, inputs, press } = render(Single);
        expect(press(inputs()[0], { key: 'PageUp' }).defaultPrevented).toBe(true);
        expect(fixture.componentInstance.volume()).toBe(140);
        press(inputs()[0], { key: 'PageUp' });
        expect(fixture.componentInstance.volume()).toBe(200);
        press(inputs()[0], { key: 'PageDown' });
        expect(fixture.componentInstance.volume()).toBe(100);
        expect(fixture.componentInstance.commits).toEqual([140, 200, 100]);
    });

    it('leaves the arrows, Home and End to the native input', () => {
        const { inputs, press } = render(Single);
        for (const key of ['ArrowRight', 'ArrowUp', 'Home', 'End']) {
            expect(press(inputs()[0], { key }).defaultPrevented, key).toBe(false);
        }
    });

    it('takes a value from outside, snapped and within bounds', () => {
        const { inputs, set } = render(Single);
        set(host => host.volume.set(333));
        expect(inputs()[0]?.value).toBe('200');
    });

    it('moves the thumb to a press off it, follows the drag, and commits once on release', () => {
        const { fixture, pointer } = render(Single);
        pointer('pointerdown', 0.75);
        expect(fixture.componentInstance.volume()).toBe(150);
        pointer('pointermove', 0.5);
        pointer('pointermove', 0.3);
        expect(fixture.componentInstance.volume()).toBe(60);
        expect(fixture.componentInstance.commits).toEqual([]);
        pointer('pointerup', 0.3);
        expect(fixture.componentInstance.commits).toEqual([60]);
    });

    it('keeps where a thumb was grabbed: a press on it does not jump', () => {
        const { fixture, pointer } = render(Single);
        // 40 is at 0.2; pressed 3px past it.
        pointer('pointerdown', 0.215);
        expect(fixture.componentInstance.volume()).toBe(40);
        pointer('pointermove', 0.415);
        expect(fixture.componentInstance.volume()).toBe(80);
    });

    it('marks the drag, for transitions off, and the pressed thumb, for the drag halo', () => {
        const { slider, thumbs, pointer } = render(Single);
        pointer('pointerdown', 0.6);
        expect(thumbs()[0]?.classList).toContain('duc-slider__thumb--pressed');
        expect(slider().classList).not.toContain('duc-slider--dragging');
        pointer('pointermove', 0.7);
        expect(slider().classList).toContain('duc-slider--dragging');
        pointer('pointerup', 0.7);
        expect(slider().classList).not.toContain('duc-slider--dragging');
        expect(thumbs()[0]?.classList).not.toContain('duc-slider__thumb--pressed');
    });

    it('marks a thumb hovered by a mouse, for the hover halo, but not by a finger', () => {
        const { fixture, slider, thumbs, set } = render(Single);
        const handle = () => slider().querySelector<HTMLElement>('.duc-slider__handle');
        handle()?.dispatchEvent(createPointerEvent('pointerenter', 0, 0, { pointerType: 'touch' }));
        fixture.detectChanges();
        expect(thumbs()[0]?.classList).not.toContain('duc-slider__thumb--hovered');
        handle()?.dispatchEvent(createPointerEvent('pointerenter', 0, 0, { pointerType: 'mouse' }));
        fixture.detectChanges();
        expect(thumbs()[0]?.classList).toContain('duc-slider__thumb--hovered');
        set(host => host.disabled.set(true));
        expect(thumbs()[0]?.classList).not.toContain('duc-slider__thumb--hovered');
        set(host => host.disabled.set(false));
        handle()?.dispatchEvent(createPointerEvent('pointerleave', 0, 0, { pointerType: 'mouse' }));
        fixture.detectChanges();
        expect(thumbs()[0]?.classList).not.toContain('duc-slider__thumb--hovered');
    });

    it('disabled, takes no press and no focus', () => {
        const { fixture, slider, inputs, set, pointer } = render(Single);
        set(host => host.disabled.set(true));
        expect(inputs()[0]?.disabled).toBe(true);
        expect(slider().classList).toContain('duc-slider--disabled');
        pointer('pointerdown', 0.9);
        expect(fixture.componentInstance.volume()).toBe(40);
    });

    it('read-only, is focused and read, but moved by neither a press nor a key', () => {
        const { fixture, inputs, thumbs, set, pointer, press } = render(Single);
        set(host => host.readonly.set(true));
        const [input] = inputs();
        expect(input?.getAttribute('aria-readonly')).toBe('true');
        expect(input?.disabled).toBe(false);
        pointer('pointerdown', 0.9);
        expect(fixture.componentInstance.volume()).toBe(40);
        expect(thumbs()[0]?.classList).not.toContain('duc-slider__thumb--pressed');
        expect(document.activeElement).toBe(input);
        expect(press(input, { key: 'ArrowRight' }).defaultPrevented).toBe(true);
        expect(press(input, { key: 'PageUp' }).defaultPrevented).toBe(true);
        expect(fixture.componentInstance.volume()).toBe(40);
        expect(press(input, { key: 'Tab' }).defaultPrevented).toBe(false);
    });

    it('shows as invalid by its errorState, on each thumb’s input too', () => {
        const { slider, inputs, set } = render(Single);
        expect(slider().classList).not.toContain('duc-slider--invalid');
        set(host => host.invalid.set(true));
        expect(slider().classList).toContain('duc-slider--invalid');
        expect(inputs()[0]?.getAttribute('aria-invalid')).toBe('true');
    });

    it('rings a thumb focused by a key, not by a press', () => {
        const { inputs, thumbs, pointer, press } = render(Single);
        pointer('pointerdown', 0.5);
        pointer('pointerup', 0.5);
        expect(thumbs()[0]?.classList).not.toContain('duc-slider__thumb--focus-visible');
        press(inputs()[0], { key: 'ArrowRight' });
        expect(thumbs()[0]?.classList).toContain('duc-slider__thumb--focus-visible');
    });

    it('rings neither of a range’s thumbs as a press moves focus from one to the other', () => {
        const { fixture, inputs, thumbs, pointer, press } = render(RangeHost);
        pointer('pointerdown', 0.2);
        pointer('pointerup', 0.2);
        expect(document.activeElement).toBe(inputs()[0]);
        pointer('pointerdown', 0.6);
        pointer('pointerup', 0.6);
        expect(document.activeElement).toBe(inputs()[1]);
        expect(thumbs()[1]?.classList).not.toContain('duc-slider__thumb--focus-visible');
        expect(thumbs()[0]?.classList).not.toContain('duc-slider__thumb--focus-visible');
        // Tab, a key, to the other thumb: ringed.
        press(inputs()[1], { key: 'Tab', shiftKey: true });
        inputs()[0]?.focus();
        fixture.detectChanges();
        expect(thumbs()[0]?.classList).toContain('duc-slider__thumb--focus-visible');
    });

    it('keeps a press’s focus through a modifier key or a shortcut: no ring', () => {
        const { inputs, thumbs, pointer, press } = render(Single);
        pointer('pointerdown', 0.5);
        pointer('pointerup', 0.5);
        for (const init of [
            { key: 'Shift' },
            { key: 'Alt' },
            { key: 'Meta' },
            { key: 'Tab', altKey: true }
        ]) {
            press(inputs()[0], init);
        }
        expect(thumbs()[0]?.classList).not.toContain('duc-slider__thumb--focus-visible');
    });

    it('keeps a press’s focus through a window blur, so that no ring comes on return', () => {
        const { fixture, inputs, thumbs, pointer } = render(Single);
        pointer('pointerdown', 0.5);
        pointer('pointerup', 0.5);
        vi.spyOn(document, 'hasFocus').mockReturnValue(false);
        inputs()[0]?.dispatchEvent(new FocusEvent('blur'));
        inputs()[0]?.dispatchEvent(new FocusEvent('focus'));
        fixture.detectChanges();
        expect(thumbs()[0]?.classList).not.toContain('duc-slider__thumb--focus-visible');
    });

    it('focuses its thumb by focus()', () => {
        const { fixture, slider, inputs } = render(Single);
        (fixture.debugElement.children[0]?.componentInstance as Slider).focus();
        expect(document.activeElement).toBe(inputs()[0]);
        expect(slider().contains(document.activeElement)).toBe(true);
    });
});

describe('a range', () => {
    it('draws two thumbs, each named, each stopping at the other', () => {
        const { slider, inputs } = render(RangeHost);
        const [start, end] = inputs();
        expect([start?.getAttribute('aria-label'), end?.getAttribute('aria-label')]).toEqual([
            'Minimum',
            'Maximum'
        ]);
        expect([start?.min, start?.max, start?.value]).toEqual(['0', '300', '100']);
        expect([end?.min, end?.max, end?.value]).toEqual(['100', '500', '300']);
        expect(slider().classList).toContain('duc-slider--range');
        expect(slider().classList).not.toContain('duc-slider--from-edge');
        expect(slider().style.getPropertyValue('--_slider-start')).toBe('0.2');
        expect(slider().style.getPropertyValue('--_slider-end')).toBe('0.6');
    });

    it('keeps a minimum gap, in each input’s bounds and in a value given', () => {
        const { inputs, set } = render(RangeHost);
        set(host => host.minRange.set(45));
        const [start, end] = inputs();
        // A step multiple: 45 is kept as 50.
        expect([start?.max, end?.min]).toEqual(['250', '150']);
        set(host => host.price.set([200, 210]));
        expect([start?.value, end?.value]).toEqual(['200', '250']);
    });

    it('stops a key at the other thumb, Page Up included', () => {
        const { fixture, inputs, key, press } = render(RangeHost);
        key(inputs()[0], 400);
        expect(fixture.componentInstance.price()).toEqual([300, 300]);
        fixture.componentInstance.price.set([100, 300]);
        fixture.detectChanges();
        press(inputs()[0], { key: 'PageUp' });
        press(inputs()[0], { key: 'PageUp' });
        press(inputs()[0], { key: 'PageUp' });
        expect(fixture.componentInstance.price()).toEqual([300, 300]);
    });

    it('moves the nearer thumb to a press, and either past its own end', () => {
        const { fixture, pointer } = render(RangeHost);
        pointer('pointerdown', 0.9);
        pointer('pointerup', 0.9);
        expect(fixture.componentInstance.price()).toEqual([100, 450]);
        pointer('pointerdown', 0.3);
        pointer('pointerup', 0.3);
        expect(fixture.componentInstance.price()).toEqual([150, 450]);
        expect(fixture.componentInstance.commits).toEqual([
            [100, 450],
            [150, 450]
        ]);
    });

    it('drags a thumb no further than the other: range thumbs cannot cross', () => {
        const { fixture, pointer } = render(RangeHost);
        pointer('pointerdown', 0.2);
        pointer('pointermove', 0.95);
        pointer('pointerup', 0.95);
        expect(fixture.componentInstance.price()).toEqual([300, 300]);
    });

    it('lets the first move say which of two thumbs at one value is pressed', () => {
        const { fixture, set, pointer } = render(RangeHost);
        set(host => host.price.set([200, 200]));
        pointer('pointerdown', 0.4);
        expect(fixture.componentInstance.price()).toEqual([200, 200]);
        pointer('pointermove', 0.3);
        pointer('pointerup', 0.3);
        expect(fixture.componentInstance.price()).toEqual([150, 200]);
        set(host => host.price.set([200, 200]));
        pointer('pointerdown', 0.4);
        pointer('pointermove', 0.5);
        pointer('pointerup', 0.5);
        expect(fixture.componentInstance.price()).toEqual([200, 250]);
    });

    it('with draggableRange, drags both by the fill, keeping their span, stopped at an end', () => {
        const { fixture, slider, set, pointer } = render(RangeHost);
        set(host => host.draggable.set(true));
        expect(slider().classList).toContain('duc-slider--draggable-range');
        pointer('pointerdown', 0.4);
        expect(slider().classList).toContain('duc-slider--fill-pressed');
        expect(fixture.componentInstance.price()).toEqual([100, 300]);
        pointer('pointermove', 0.5);
        expect(fixture.componentInstance.price()).toEqual([150, 350]);
        pointer('pointermove', 1);
        pointer('pointerup', 1);
        expect(fixture.componentInstance.price()).toEqual([300, 500]);
        expect(fixture.componentInstance.commits).toEqual([[300, 500]]);
    });

    it('without it, a press inside the fill moves the nearer thumb', () => {
        const { fixture, pointer } = render(RangeHost);
        pointer('pointerdown', 0.3);
        pointer('pointerup', 0.3);
        expect(fixture.componentInstance.price()).toEqual([150, 300]);
    });

    it('raises the thumb last used', () => {
        const { inputs, thumbs, fixture } = render(RangeHost);
        expect(thumbs()[1]?.classList).toContain('duc-slider__thumb--raised');
        inputs()[0]?.dispatchEvent(new FocusEvent('focus'));
        fixture.detectChanges();
        expect(thumbs()[0]?.classList).toContain('duc-slider__thumb--raised');
        expect(thumbs()[1]?.classList).not.toContain('duc-slider__thumb--raised');
    });
});

@Component({
    imports: [Slider],
    template: `
        <durusu-slider
            aria-label="Balance"
            min="-50"
            max="50"
            [origin]="origin()"
            [marks]="marks"
            [displayWith]="format()"
            [value]="value()"
        />
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class OriginHost {
    readonly origin = signal<number | undefined>(0);
    readonly value = signal(-20);
    readonly format = signal<((value: number) => string) | undefined>(undefined);
    readonly marks: SliderMark[] = [
        { value: -50, label: 'Left' },
        { value: 0, label: 'Centre' },
        { value: 50, label: 'Right' },
        { value: 25 },
        { value: 90, label: 'Off the track' }
    ];
}

describe('an origin and marks', () => {
    it('fills from the origin to the value, either way', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { slider, set } = render(OriginHost);
        const fill = () => [
            slider().style.getPropertyValue('--_slider-start'),
            slider().style.getPropertyValue('--_slider-end')
        ];
        expect(fill()).toEqual(['0.3', '0.5']);
        set(host => host.value.set(30));
        expect(fill()).toEqual(['0.5', '0.8']);
        expect(slider().classList).not.toContain('duc-slider--from-edge');
        set(host => host.origin.set(undefined));
        expect(slider().classList).toContain('duc-slider--from-edge');
    });

    it('draws a dot for every mark on the track, and words for the labelled ones', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { slider } = render(OriginHost);
        const dots = [...slider().querySelectorAll<SVGElement>('rect.duc-slider__mark')];
        expect(dots.map(dot => dot.style.getPropertyValue('--_fraction'))).toEqual([
            '0',
            '0.5',
            '1',
            '0.75'
        ]);
        const words = [...slider().querySelectorAll<HTMLElement>('.duc-slider__mark-label')];
        expect(words.map(word => word.textContent.trim())).toEqual(['Left', 'Centre', 'Right']);
        expect(words.every(word => word.getAttribute('aria-hidden') === 'true')).toBe(true);
        expect(words[0]?.classList).toContain('duc-slider__mark-label--first');
        expect(words[2]?.classList).toContain('duc-slider__mark-label--last');
        expect(slider().classList).toContain('duc-slider--marked');
    });

    it('reads a thumb on a mark by its words, else by the formatter, else as itself', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { inputs, set } = render(OriginHost);
        const text = () => inputs()[0]?.getAttribute('aria-valuetext');
        expect(text()).toBeNull();
        set(host => host.format.set(value => `${String(value)}%`));
        expect(text()).toBe('-20%');
        set(host => host.value.set(0));
        expect(text()).toBe('Centre');
        expect(
            inputs()[0]?.closest('.duc-slider__thumb')?.querySelector('.duc-slider__value-label')
                ?.textContent
        ).toBe('0%');
    });
});

@Component({
    imports: [Slider],
    template: `<durusu-slider
        aria-label="Rating"
        showTicks
        [min]="0"
        [max]="max()"
        [step]="step()"
    />`,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Ticks {
    readonly max = signal(10);
    readonly step = signal(1);
}

describe('ticks', () => {
    it('draws a line at every step from min, as fractions of the track', () => {
        const { slider } = render(Ticks);
        const ticks = [...slider().querySelectorAll<SVGElement>('rect.duc-slider__tick')];
        expect(ticks).toHaveLength(11);
        expect(ticks[3]?.style.getPropertyValue('--_fraction')).toBe('0.3');
        expect(slider().classList).toContain('duc-slider--ticks');
    });

    it('stops at the last step that does not pass max', () => {
        const { slider, set } = render(Ticks);
        set(host => host.step.set(3));
        const ticks = [...slider().querySelectorAll<SVGElement>('rect.duc-slider__tick')];
        expect(ticks.map(tick => tick.style.getPropertyValue('--_fraction'))).toEqual([
            '0',
            '0.3',
            '0.6',
            '0.9'
        ]);
    });

    it('draws none when they would be too close to read', () => {
        const { slider, set } = render(Ticks);
        set(host => host.max.set(1000));
        expect(slider().querySelectorAll('.duc-slider__tick')).toHaveLength(0);
        expect(slider().classList).not.toContain('duc-slider--ticks');
    });
});

@Component({
    imports: [ReactiveFormsModule, FormsModule, Slider],
    template: `
        <durusu-slider aria-label="Guests" min="1" max="8" [formControl]="guests" />
        <durusu-slider range startLabel="From" endLabel="To" [formControl]="budget" />
        <durusu-slider aria-label="Model" [(ngModel)]="model" />
        <form>
            <durusu-slider
                name="age"
                range
                startLabel="Youngest"
                endLabel="Oldest"
                [value]="[20, 40]"
            />
            <durusu-slider name="volume" aria-label="Volume" [value]="35" />
        </form>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Forms {
    readonly guests = new FormControl(3, { nonNullable: true });
    readonly budget = new FormControl<SliderRange>([20, 60], { nonNullable: true });
    model = 10;
}

describe('in a form', () => {
    it('takes a control’s value, and gives it back', () => {
        const { fixture, inputs, key } = render(Forms);
        expect(inputs(0)[0]?.value).toBe('3');
        expect(inputs(1).map(input => input.value)).toEqual(['20', '60']);
        key(inputs(0)[0], 6);
        expect(fixture.componentInstance.guests.value).toBe(6);
        key(inputs(1)[1], 80);
        expect(fixture.componentInstance.budget.value).toEqual([20, 80]);
        fixture.componentInstance.budget.setValue([10, 30]);
        fixture.detectChanges();
        expect(inputs(1).map(input => input.value)).toEqual(['10', '30']);
    });

    it('is disabled by its control, and touched as focus leaves it', () => {
        const { fixture, slider, inputs } = render(Forms);
        fixture.componentInstance.budget.disable();
        fixture.detectChanges();
        expect(inputs(1).every(input => input.disabled)).toBe(true);
        expect(slider(1).classList).toContain('duc-slider--disabled');
        const [start, end] = inputs(1);
        fixture.componentInstance.budget.enable();
        fixture.detectChanges();
        start?.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: end }));
        expect(fixture.componentInstance.budget.touched).toBe(false);
        end?.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
        expect(fixture.componentInstance.budget.touched).toBe(true);
    });

    it('shows its control’s errors once touched', () => {
        const { fixture, slider, inputs } = render(Forms);
        fixture.componentInstance.guests.setErrors({ tooFew: true });
        fixture.detectChanges();
        expect(slider(0).classList).not.toContain('duc-slider--invalid');
        inputs(0)[0]?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        fixture.detectChanges();
        TestBed.tick();
        expect(slider(0).classList).toContain('duc-slider--invalid');
    });

    it('binds with ngModel', async () => {
        const { fixture, inputs, key } = render(Forms);
        await fixture.whenStable();
        fixture.detectChanges();
        expect(inputs(2)[0]?.value).toBe('10');
        key(inputs(2)[0], 70);
        expect(fixture.componentInstance.model).toBe(70);
    });

    it('names its inputs in a plain form, a range’s by its ends', () => {
        const { root } = render(Forms);
        const form = root.querySelector('form');
        if (!form) throw new Error('No form.');
        expect([...new FormData(form).entries()]).toEqual([
            ['age-start', '20'],
            ['age-end', '40'],
            ['volume', '35']
        ]);
    });
});

@Component({
    imports: [Slider],
    template: `
        <durusu-slider aria-label="One" />
        <durusu-slider
            aria-label="Two"
            orientation="horizontal"
            color="primary"
            [showValue]="false"
        />
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [
        provideSliderConfig({
            orientation: 'vertical',
            showValue: true,
            showTicks: true,
            color: 'success'
        })
    ]
})
class Configured {}

describe('hardening', () => {
    it('keeps its value through a native form reset, as the input’s default is the value', () => {
        const { inputs, key } = render(Single);
        expect(inputs()[0]?.getAttribute('value')).toBe('40');
        key(inputs()[0], 90);
        // A reset returns an input to its `value` attribute, which follows the slider.
        expect(inputs()[0]?.getAttribute('value')).toBe('90');
    });

    it('leaves a page key held with Alt, Ctrl or Meta to the browser', () => {
        const { fixture, inputs, press } = render(Single);
        expect(press(inputs()[0], { key: 'PageUp', altKey: true }).defaultPrevented).toBe(false);
        expect(press(inputs()[0], { key: 'PageDown', ctrlKey: true }).defaultPrevented).toBe(false);
        expect(fixture.componentInstance.volume()).toBe(40);
        expect(press(inputs()[0], { key: 'PageUp' }).defaultPrevented).toBe(true);
        expect(fixture.componentInstance.volume()).toBe(140);
    });

    it('lets go of a press when disabled or made read-only under it', () => {
        for (const state of ['disabled', 'readonly'] as const) {
            const { fixture, slider, thumbs, pointer, set } = render(Single);
            pointer('pointerdown', 0.5);
            expect(thumbs()[0]?.classList).toContain('duc-slider__thumb--pressed');
            set(host => host[state].set(true));
            TestBed.tick();
            fixture.detectChanges();
            expect(thumbs()[0]?.classList).not.toContain('duc-slider__thumb--pressed');
            expect(slider().classList).not.toContain('duc-slider--dragging');
            // What the press had changed is committed, and no later move is followed.
            expect(fixture.componentInstance.commits).toEqual([100]);
            pointer('pointermove', 0.9);
            expect(fixture.componentInstance.volume()).toBe(100);
            fixture.destroy();
        }
    });

    it('follows a track that scrolls under the pointer during a drag', () => {
        const { fixture, slider } = render(Single);
        const rail = required(slider().querySelector<HTMLElement>('.duc-slider__rail'), 'rail');
        const rect = vi
            .spyOn(rail, 'getBoundingClientRect')
            .mockReturnValue(new DOMRect(0, 0, RAIL, 20));
        const at = (type: string, x: number) => {
            slider().dispatchEvent(
                createPointerEvent(type, x, 10, { pointerId: 1, button: 0, buttons: 1 })
            );
            fixture.detectChanges();
        };
        at('pointerdown', 100);
        at('pointermove', 110);
        expect(fixture.componentInstance.volume()).toBe(110);
        // The layout is read once per press, not at every move.
        expect(rect).toHaveBeenCalledTimes(1);
        // The page scrolls 50 pixels sideways: the same pointer is now further along the track.
        rect.mockReturnValue(new DOMRect(-50, 0, RAIL, 20));
        document.dispatchEvent(new Event('scroll'));
        at('pointermove', 110);
        expect(fixture.componentInstance.volume()).toBe(160);
        expect(rect).toHaveBeenCalledTimes(2);
        at('pointerup', 110);
    });

    it('reads a bound that is no number as its default', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [Slider],
            template: `<durusu-slider aria-label="x" min="none" max="much" step="big" />`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Unreadable {}
        const { inputs } = render(Unreadable);
        const input = inputs()[0];
        expect([input?.min, input?.max, input?.step]).toEqual(['0', '100', '1']);
    });

    it('stops listening to the page when destroyed under a press', () => {
        const { fixture, pointer } = render(Single);
        const removed = vi.spyOn(window, 'removeEventListener');
        pointer('pointerdown', 0.5);
        fixture.destroy();
        expect(removed.mock.calls.map(call => call[0])).toEqual(
            expect.arrayContaining(['scroll', 'resize'])
        );
        // Nothing is committed from a slider that is gone.
        expect(fixture.componentInstance.commits).toEqual([]);
    });
});

describe('a custom thumb', () => {
    @Component({
        imports: [SliderModule],
        template: `
            <durusu-slider
                [range]="range()"
                aria-label="Mood"
                startLabel="From"
                endLabel="To"
                [(value)]="value"
            >
                @if (custom()) {
                    <ng-template sliderThumb let-value let-key="key" let-pressed="pressed"
                        ><span class="face" [attr.data-key]="key" [attr.data-pressed]="pressed">{{
                            value < 50 ? '🙁' : '😀'
                        }}</span></ng-template
                    >
                }
                @if (icon()) {
                    <ng-template sliderThumbIcon let-value
                        ><i class="glyph">{{ value }}</i></ng-template
                    >
                }
            </durusu-slider>
        `,
        changeDetection: ChangeDetectionStrategy.OnPush
    })
    class Custom {
        readonly value = signal<SliderValue>(20);
        readonly range = signal(false);
        readonly custom = signal(true);
        readonly icon = signal(false);
    }

    it('draws the page’s thumb in place of the disc, with its value', () => {
        const { slider, thumbs, inputs, set, pointer } = render(Custom);
        expect(slider().classList).toContain('duc-slider--custom-thumb');
        const thumb = thumbs()[0];
        expect(thumb?.querySelector('.duc-slider__knob')).toBeNull();
        const content = thumb?.querySelector('.duc-slider__thumb-content');
        // The input names and reads the thumb; the drawing is hidden.
        expect(content?.getAttribute('aria-hidden')).toBe('true');
        expect(content?.textContent.trim()).toBe('🙁');
        expect(content?.querySelector('.face')?.getAttribute('data-key')).toBe('single');
        // The ring, the input and the measured shadow stay.
        expect(thumb?.querySelector('.duc-slider__focus-ring')).not.toBeNull();
        expect(thumb?.querySelector('.duc-slider__shadow')).not.toBeNull();
        expect(inputs()).toHaveLength(1);
        set(host => host.value.set(80));
        expect(thumbs()[0]?.querySelector('.face')?.textContent.trim()).toBe('😀');
        pointer('pointerdown', 0.8);
        expect(thumbs()[0]?.querySelector('.face')?.getAttribute('data-pressed')).toBe('true');
        pointer('pointerup', 0.8);
        expect(thumbs()[0]?.querySelector('.face')?.getAttribute('data-pressed')).toBe('false');
    });

    it('draws it once per thumb of a range, each told which it is', () => {
        const { thumbs, set } = render(Custom);
        set(host => {
            host.range.set(true);
            host.value.set([20, 80]);
        });
        const faces = thumbs().map(thumb => thumb.querySelector('.face'));
        expect(faces.map(face => face?.getAttribute('data-key'))).toEqual(['start', 'end']);
        expect(faces.map(face => face?.textContent.trim())).toEqual(['🙁', '😀']);
    });

    it('draws an icon on the disc, which stays', () => {
        const { slider, thumbs, set } = render(Custom);
        set(host => {
            host.custom.set(false);
            host.icon.set(true);
        });
        expect(slider().classList).not.toContain('duc-slider--custom-thumb');
        const thumb = thumbs()[0];
        expect(thumb?.querySelector('.duc-slider__knob')).not.toBeNull();
        const icon = thumb?.querySelector('.duc-slider__thumb-icon');
        expect(icon?.getAttribute('aria-hidden')).toBe('true');
        expect(icon?.querySelector('.glyph')?.textContent).toBe('20');
        // The page's own thumb wins over an icon.
        set(host => host.custom.set(true));
        expect(thumbs()[0]?.querySelector('.duc-slider__thumb-icon')).toBeNull();
        expect(thumbs()[0]?.querySelector('.face')).not.toBeNull();
    });
});

describe('the config', () => {
    it('sets each slider below, and an input sets one over it', () => {
        const { slider } = render(Configured);
        expect(slider(0).className).toContain('duc-slider--vertical');
        expect(slider(0).className).toContain('duc-slider--show-value');
        expect(slider(0).className).toContain('duc-slider--ticks');
        expect(slider(0).className).toContain('duc-slider--success');
        expect(slider(1).className).toContain('duc-slider--horizontal');
        expect(slider(1).className).not.toContain('duc-slider--show-value');
        expect(slider(1).className).toContain('duc-slider--primary');
        expect(slider(1).className).not.toContain('duc-slider--success');
    });

    it('marks a vertical thumb’s input upright', () => {
        const { inputs } = render(Configured);
        expect(inputs(0)[0]?.getAttribute('aria-orientation')).toBe('vertical');
        expect(inputs(1)[0]?.hasAttribute('aria-orientation')).toBe(false);
    });
});

describe('in development', () => {
    it('warns of a thumb with no name', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [Slider],
            template: `<durusu-slider /><durusu-slider range startLabel="From" />`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Unnamed {}
        render(Unnamed);
        TestBed.tick();
        const messages = warn.mock.calls.map(call => String(call[0]));
        expect(messages.some(message => message.includes('A slider needs a name'))).toBe(true);
        expect(messages.some(message => message.includes('startLabel and endLabel'))).toBe(true);
    });

    it('warns of marks off the track, which are not drawn', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render(OriginHost);
        const messages = warn.mock.calls.map(call => String(call[0]));
        expect(messages).toContain(
            '[durusu-slider] A mark is off the track and not drawn: 90. Give marks from -50 to 50.'
        );
    });

    it('warns of bounds the wrong way round and of a step of 0, and still renders', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const warned = (text: string) =>
            warn.mock.calls.some(call => String(call[0]).includes(text));
        @Component({
            imports: [Slider],
            template: `<durusu-slider aria-label="x" [min]="min()" [max]="10" [step]="step()" />`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Wrong {
            readonly min = signal(20);
            readonly step = signal(1);
        }
        const wrong = render(Wrong);
        expect(warned('min="20" and max="10" leave no range')).toBe(true);
        // No range: the thumb holds the start.
        expect(wrong.thumbs()[0]?.style.getPropertyValue('--_slider-position')).toBe('0');
        @Component({
            imports: [Slider],
            template: `<durusu-slider aria-label="x" [step]="0" />`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Still {}
        const still = render(Still);
        expect(warned('step="0" never moves, so 1 is used')).toBe(true);
        expect(still.inputs()[0]?.step).toBe('1');
    });

    it('warns of a minRange wider than the whole range, and uses the whole range', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [Slider],
            template: `<durusu-slider
                range
                startLabel="From"
                endLabel="To"
                [max]="10"
                [minRange]="20"
            />`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class TooWide {}
        const { inputs } = render(TooWide);
        expect(
            warn.mock.calls.some(call =>
                String(call[0]).includes('minRange="20" is wider than the whole range, 10')
            )
        ).toBe(true);
        expect(inputs().map(input => input.value)).toEqual(['0', '10']);
    });
});

describe('SliderModule', () => {
    it('brings the slider', () => {
        @Component({
            imports: [SliderModule],
            template: `<durusu-slider aria-label="Volume" [value]="value" />`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class ModuleHost {
            readonly value: SliderValue = 30;
        }
        const { slider, inputs } = render(ModuleHost);
        expect(slider().classList).toContain('duc-slider');
        expect(inputs()[0]?.value).toBe('30');
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./slider.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    /** Declarations of the first rule whose whole selector is `selector`. */
    const rule = (selector: string) => {
        const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\n/g, '\\s*');
        const match = new RegExp(`[{}]\\s*${escaped} \\{`).exec(css);
        expect(match, selector).not.toBeNull();
        const start = match?.index ?? 0;
        return css.slice(start, css.indexOf('}', start + 1 + selector.length));
    };

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    // A slot whose name is no token has no fallback: the property silently drops.
    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-slider-[a-z0-9-]+\)/);
    });

    it('follows the spec: a 4px track, a 20px thumb with a 2px edge, an 8px halo', () => {
        for (const reference of [
            'var(--duc-slider-track-height, 4px)',
            'var(--duc-slider-track-border-radius, var(--durusu-sys-radius-full))',
            'var(--duc-slider-track-color, var(--durusu-sys-surface-strong))',
            'var(--duc-slider-fill-color, var(--durusu-sys-primary))',
            'var(--duc-slider-thumb-size, 20px)',
            'var(--duc-slider-thumb-border-radius, var(--durusu-sys-radius-full))',
            'var(--duc-slider-thumb-color, var(--durusu-sys-primary))',
            'var(--duc-slider-thumb-border-color, var(--durusu-sys-surface))',
            'var(--duc-slider-thumb-border-width, 0px)',
            'var(--duc-slider-thumb-elevation-shadow, var(--durusu-sys-elevation-1))',
            'var(--duc-slider-halo-size, 8px)',
            'var(--duc-slider-tick-size, 2px)',
            'var(--duc-slider-tick-color, var(--durusu-sys-outline))',
            'var(--duc-slider-tick-active-color, var(--durusu-sys-on-primary))',
            'var(--duc-slider-touch-target-size, 1.5rem)',
            'var(--duc-slider-coarse-touch-target-size, 2.75rem)',
            'var(--duc-focus-ring-width, 2px)',
            'var(--duc-focus-ring-color, var(--durusu-sys-primary))',
            'var(--duc-slider-track-invalid-color, var(--durusu-sys-danger-container))',
            'var(--duc-slider-invalid-fill-color, var(--durusu-sys-danger))',
            'var(--duc-slider-invalid-thumb-color, var(--durusu-sys-danger))',
            'var(--duc-slider-invalid-content-color, var(--durusu-sys-on-danger))',
            'var(--duc-slider-transition-duration, var(--durusu-sys-duration-250))',
            'var(--duc-slider-transition-easing, var(--durusu-sys-easing-move))',
            'var(--duc-slider-mark-label-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-slider-mark-label-active-color, var(--durusu-sys-on-surface))',
            'var(--duc-slider-mark-label-font-size, var(--durusu-sys-body-small-font-size))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('washes the thumb in its content colour on hover and a drag, and grows nothing', () => {
        expect(rule('.duc-slider__thumb--hovered .duc-slider__knob')).toContain(
            'fill: color-mix(in srgb, var(--duc-slider-thumb-color, var(--durusu-sys-primary)), var(--duc-slider-thumb-overlay-color, var(--durusu-sys-on-primary)) calc(var(--durusu-sys-opacity-hover) * 100%))'
        );
        expect(rule('.duc-slider__thumb--pressed .duc-slider__knob')).toContain(
            'calc(var(--durusu-sys-opacity-press) * 100%)'
        );
        expect(css).not.toContain('duc-slider__halo');
        expect(css).not.toMatch(/scale: 1\.(15|25)/);
    });

    it('rings the top thumb in the surface colour while a range’s thumbs overlap', () => {
        expect(
            rule('.duc-slider__thumb--overlap.duc-slider__thumb--raised .duc-slider__knob')
        ).toContain('stroke: var(--duc-slider-thumb-border-color, var(--durusu-sys-surface))');
    });

    it('rings keyboard focus alone', () => {
        expect(css).not.toMatch(/focus-visible[^{]*\.duc-slider__halo/);
        expect(rule('.duc-slider__thumb--focus-visible .duc-slider__focus-ring')).toContain(
            'opacity: 1'
        );
    });

    it('is the tooltip’s surface for the value label, shown on hover, a drag or keyboard focus', () => {
        for (const reference of [
            'var(--duc-slider-value-label-background-color, var(--durusu-sys-surface-inverse))',
            'var(--duc-slider-value-label-text-color, var(--durusu-sys-on-surface-inverse))',
            'var(--duc-slider-value-label-border-radius, var(--durusu-sys-radius-md))',
            'var(--duc-slider-value-label-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-label-small-font-size)/var(--durusu-sys-label-small-line-height) var(--durusu-sys-font-family))'
        ]) {
            expect(css, reference).toContain(reference);
        }
        expect(css).toContain(
            '.duc-slider--show-value .duc-slider__thumb--hovered .duc-slider__value-label,\n' +
                '  .duc-slider--show-value .duc-slider__thumb--pressed .duc-slider__value-label,\n' +
                '  .duc-slider--show-value .duc-slider__thumb--focus-visible .duc-slider__value-label,\n' +
                '  .duc-slider--show-value.duc-slider--fill-pressed .duc-slider__thumb .duc-slider__value-label'
        );
        // The thumb is the only part with a shadow: its own, none while disabled, and none under
        // a thumb the page draws.
        expect(css.match(/box-shadow:/g)).toHaveLength(3);
    });

    it('takes its disabled colours from on-surface at the disabled opacities', () => {
        for (const [token, opacity] of [
            ['disabled-track-color', 'opacity-disabled-container'],
            ['disabled-fill-color', 'opacity-disabled-content'],
            ['disabled-thumb-color', 'opacity-disabled-content'],
            ['disabled-mark-label-text-color', 'opacity-disabled-content']
        ] as const) {
            const start = css.indexOf(`var(--duc-slider-${token}, color-mix(`);
            expect(start, token).toBeGreaterThan(-1);
            const reference = css.slice(start, css.indexOf(';', start));
            expect(reference, token).toContain('var(--durusu-sys-on-surface)');
            expect(reference, token).toContain(`var(--durusu-sys-${opacity})`);
        }
        // Opaque, so that the track never shows through the thumb.
        expect(css).toContain(
            'var(--duc-slider-disabled-thumb-color, color-mix(in oklch, var(--durusu-sys-on-surface) calc(var(--durusu-sys-opacity-disabled-content) * 100%), var(--durusu-sys-surface)))'
        );
    });

    it('uses only system tokens that exist', () => {
        expect(css).not.toMatch(
            /--durusu-sys-(text|fill-|border|overlay-|disabled-text-opacity|spacing-48)/
        );
    });

    it('turns the track, the fill and the thumb danger when invalid', () => {
        const invalid = ':where(.duc-slider--invalid:not(.duc-slider--disabled))';
        for (const [part, property, token] of [
            ['.duc-slider__track .duc-slider__paint', 'background-color', 'track-invalid-color'],
            ['.duc-slider__fill .duc-slider__paint', 'background-color', 'invalid-fill-color'],
            ['.duc-slider__knob', 'fill', 'invalid-thumb-color'],
            ['.duc-slider__thumb-icon', 'color', 'invalid-content-color']
        ]) {
            expect(rule(`${invalid} ${part}`), part).toContain(
                `${property}: var(--duc-slider-${token}`
            );
        }
        expect(css).not.toMatch(/--invalid[^{]*__(value-label|mark-label)/);
    });

    // Laid-out boxes snap to the pixel grid one by one; shapes in one drawing cannot drift.
    it('places the track, the thumb and the ticks from the centre line, never by a laid-out offset', () => {
        expect(css).toMatch(
            /\.duc-slider--horizontal \.duc-slider__track \{\s*clip-path: inset\(calc\(50% - var\(--duc-slider-track-height/
        );
        // Inside the drawing, so the track and the fill share its sub-pixel place.
        expect(css).not.toMatch(/\.duc-slider__(track|fill) \{[^}]*position: absolute/);
        expect(css).toMatch(
            /\.duc-slider--horizontal \.duc-slider__knob \{\s*x: calc\(min\(var\(--duc-slider-thumb-size[^;]*var\(--_slider-position\)[^;]*;\s*y: calc\(50% - /
        );
        expect(css).toMatch(
            /\.duc-slider--horizontal \.duc-slider__tick \{\s*x: calc\([^;]*var\(--_fraction\)[^;]*;\s*y: calc\(50% - /
        );
    });

    it('draws a tick as a line half the track high, which on the default track is a dot', () => {
        const length =
            'max(var(--duc-slider-tick-size, 2px), var(--duc-slider-track-height, 4px) / 2)';
        expect(css).toContain(`height: ${length}`);
        // Turned on its side on a vertical slider.
        expect(css).toContain(`width: ${length}`);
        expect(css).toContain(
            'rx: min(var(--duc-slider-tick-border-radius, var(--durusu-sys-radius-xs)), var(--duc-slider-tick-size, 2px) / 2)'
        );
        expect(rule('.duc-slider__drawing,\n.duc-slider__thumb-drawing')).toContain('inset: 0');
    });

    it('animates the thumbs and the fill by registered numbers, and not during a drag', () => {
        expect(css).toMatch(
            /@property --_slider-position \{\s*syntax: "<number>";\s*inherits: true;/
        );
        expect(css).toContain('@property --_slider-start');
        expect(css).toContain('@property --_slider-end');
        expect(rule('.duc-slider__thumb')).toContain('transition: --_slider-position');
        expect(rule('.duc-slider--dragging,\n.duc-slider--dragging .duc-slider__thumb')).toContain(
            'transition: none'
        );
    });

    it('widens the hit area on a touch screen, and is at least the target tall', () => {
        const coarse = css.indexOf('@media (pointer: coarse)');
        expect(coarse).toBeGreaterThan(-1);
        expect(css.slice(coarse, css.indexOf('}', coarse))).toContain(
            'var(--duc-slider-coarse-touch-target-size'
        );
        expect(rule('.duc-slider--horizontal')).toContain(
            'block-size: max(var(--duc-slider-touch-target-size, 1.5rem), var(--duc-slider-thumb-size'
        );
    });

    it('recolours by role, from the primary family', () => {
        expect(rule('.duc-slider.duc-slider--success')).toContain(
            '--duc-slider-fill-color: var(--durusu-sys-success)'
        );
        expect(rule('.duc-slider.duc-slider--success')).toContain(
            '--duc-slider-tick-active-color: var(--durusu-sys-on-success)'
        );
        expect(css).toMatch(/\.duc-slider\.duc-slider--danger \{/);
    });

    it('paints an image over the track’s and the fill’s colours, none by default', () => {
        expect(rule('.duc-slider__track .duc-slider__paint')).toContain(
            'background-image: var(--duc-slider-track-image, none)'
        );
        expect(rule('.duc-slider__fill .duc-slider__paint')).toContain(
            'background-image: var(--duc-slider-fill-image, none)'
        );
        // As long as the track, so the fill uncovers its image rather than squeezing it.
        expect(rule('.duc-slider--horizontal .duc-slider__paint')).toContain(
            'background-size: 100% var(--duc-slider-track-height, 4px)'
        );
        // A disabled or invalid slider shows its state's colour, not the image.
        expect(rule('.duc-slider--disabled .duc-slider__fill .duc-slider__paint')).toContain(
            'background-image: none'
        );
        for (const part of ['track', 'fill']) {
            expect(
                rule(
                    `:where(.duc-slider--invalid:not(.duc-slider--disabled)) .duc-slider__${part} .duc-slider__paint`
                )
            ).toContain('background-image: none');
        }
    });

    it('centres the page’s thumb on the thumb’s place, an emoji as tall as the thumb', () => {
        const content = rule('.duc-slider__thumb-content');
        expect(content).toContain('font-size: var(--duc-slider-thumb-size, 20px)');
        expect(content).toContain('pointer-events: none');
        // One cell as large as the thumb: what is larger, as a wide emoji is, overhangs it evenly,
        // and what is as wide as its box fills it.
        expect(content).toContain('grid-template: 100%/100%');
        expect(content).toContain('letter-spacing: normal');
        expect(rule('.duc-slider__thumb-icon')).toContain(
            'color: var(--duc-slider-thumb-icon-color, var(--durusu-sys-on-primary))'
        );
        expect(rule('.duc-slider.duc-slider--success')).toContain(
            '--duc-slider-thumb-icon-color: var(--durusu-sys-on-success)'
        );
    });

    it('keeps a thumb longer than its slider in the middle', () => {
        const inset = 'min(var(--duc-slider-thumb-size, 20px) / 2, 50%)';
        expect(rule('.duc-slider--horizontal .duc-slider__rail')).toContain(
            `inset-inline: ${inset}`
        );
        expect(rule('.duc-slider--vertical .duc-slider__rail')).toContain(`inset-block: ${inset}`);
        expect(css).toContain(
            `inset-inline-start: calc(${inset} + var(--_slider-position) * (100% - 2 * ${inset}))`
        );
    });

    it('keeps system colours in forced colours', () => {
        const forced = css.slice(css.indexOf('@media (forced-colors: active)'));
        expect(forced).toMatch(
            /\.duc-slider__track \.duc-slider__paint \{\s*background-color: GrayText/
        );
        expect(forced).toMatch(
            /\.duc-slider__fill \.duc-slider__paint \{\s*background-color: Highlight/
        );
        expect(forced).toMatch(/\.duc-slider__knob \{\s*fill: Highlight/);
        // A gradient would hide the system colours.
        expect(forced).toMatch(/\.duc-slider \.duc-slider__paint \{\s*background-image: none/);
        expect(forced).toContain('forced-color-adjust: none');
    });
});

describe('slider overrides', () => {
    const themed = (body: string) =>
        compileString(`@use 'index' as durusu;\n${body}`, sassOptions).css;

    it('writes a known token as its hook', () => {
        expect(
            themed(`.t { @include durusu.slider-overrides((mark-label-text-color: red)); }`)
        ).toContain('--duc-slider-mark-label-text-color: red');
    });

    it('fails the build on an unknown token', () => {
        expect(() =>
            themed(`.t { @include durusu.slider-overrides((knob-color: red)); }`)
        ).toThrow();
    });
});
