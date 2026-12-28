// @vitest-environment jsdom

import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { createPointerEvent, required } from '@durusu/base/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SliderModule } from './slider-module';
import { SliderRange } from './slider-types';

@Component({
    selector: 'durusu-track-host',
    imports: [SliderModule],
    template: `
        <durusu-slider
            aria-label="Test"
            range
            draggableRange
            [disabled]="disabled()"
            startLabel="From"
            endLabel="To"
            [(value)]="value"
        >
            @if (custom()) {
                <ng-template sliderTrack let-track
                    ><i class="drawing">{{
                        track.start +
                            ' ' +
                            track.end +
                            ' ' +
                            track.vertical +
                            ' ' +
                            track.disabled +
                            ' ' +
                            track.invalid
                    }}</i></ng-template
                >
            }
        </durusu-slider>
    `
})
class TrackHost {
    readonly custom = signal(true);
    readonly value = signal<SliderRange>([20, 60]);
    readonly disabled = signal(false);
}

function render() {
    const fixture = TestBed.createComponent(TrackHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    return {
        host: fixture.componentInstance,
        root,
        update: () => {
            fixture.detectChanges();
        },
        track: () =>
            required(root.querySelector<HTMLElement>('.duc-slider__custom-track'), 'custom track'),
        drawn: () => required(root.querySelector('.drawing'), 'drawing').textContent
    };
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('custom track', () => {
    it('is given the ends of the fill and the state', () => {
        const page = render();
        expect(page.drawn()).toBe('20 60 false false false');
        page.host.value.set([30, 90]);
        page.host.disabled.set(true);
        page.update();
        expect(page.drawn()).toBe('30 90 false true false');
        expect(page.track().getAttribute('aria-hidden')).toBe('true');
    });

    it('draws the built-in track again once the template goes', () => {
        const page = render();
        expect(page.root.querySelector('.duc-slider__track')).toBeNull();
        page.host.custom.set(false);
        page.update();
        expect(page.root.querySelector('.duc-slider__track')).not.toBeNull();
        expect(page.root.querySelector('.duc-slider__custom-track')).toBeNull();
    });

    it('still drags a range by its fill', () => {
        const page = render();
        const grip = required(
            page.root.querySelector('.duc-slider__fill .duc-slider__grip'),
            'grip'
        );
        const rail = required(page.root.querySelector('.duc-slider__rail'), 'rail');
        vi.spyOn(rail, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 20));
        const init = { pointerId: 1, button: 0, buttons: 1 };
        grip.dispatchEvent(createPointerEvent('pointerdown', 80, 10, init));
        grip.dispatchEvent(createPointerEvent('pointermove', 100, 10, init));
        page.update();
        expect(page.host.value()).toEqual([30, 70]);
        expect(page.drawn()).toBe('30 70 false false false');
    });
});
