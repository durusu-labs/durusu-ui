// @vitest-environment jsdom

import { fileURLToPath } from 'node:url';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { required } from '@durusu/base/testing';
import { compile } from 'sass';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RadialSliderModule } from './radial-slider-module';

@Component({
    selector: 'durusu-track-host',
    imports: [RadialSliderModule],
    template: `
        <durusu-radial-slider
            aria-label="Test"
            min="-50"
            max="50"
            origin="0"
            [disabled]="disabled()"
            [errorState]="invalid()"
            [(value)]="value"
        >
            @if (custom()) {
                <ng-template radialSliderTrack let-track
                    ><i class="drawing">{{
                        track.start + ' ' + track.end + ' ' + track.disabled + ' ' + track.invalid
                    }}</i></ng-template
                >
            }
        </durusu-radial-slider>
    `
})
class TrackHost {
    readonly custom = signal(true);
    readonly value = signal(-20);
    readonly disabled = signal(false);
    readonly invalid = signal(false);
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
            required(
                root.querySelector<HTMLElement>('.duc-radial-slider__custom-track'),
                'custom track'
            ),
        drawn: () => required(root.querySelector('.drawing'), 'drawing').textContent
    };
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('custom track', () => {
    it('is given the ends of the fill and the state', () => {
        const page = render();
        expect(page.drawn()).toBe('30 50 false false');
        page.host.value.set(25);
        page.host.invalid.set(true);
        page.update();
        expect(page.drawn()).toBe('50 75 false true');
        page.host.disabled.set(true);
        page.update();
        expect(page.drawn()).toMatch(/^50 75 true/);
    });

    it('keeps the thumb and the value, and drops the image layers', () => {
        const page = render();
        expect(page.root.querySelector('.duc-radial-slider__thumb')).not.toBeNull();
        expect(page.root.querySelector('.duc-radial-slider__value')).not.toBeNull();
        expect(page.root.querySelector('.duc-radial-slider__image')).toBeNull();
    });

    it('draws the built-in track again once the template goes', () => {
        const page = render();
        expect(page.root.querySelector('.duc-radial-slider__fill')).toBeNull();
        page.host.custom.set(false);
        page.update();
        expect(page.root.querySelector('.duc-radial-slider__fill')).not.toBeNull();
        expect(page.root.querySelector('.duc-radial-slider__custom-track')).toBeNull();
    });
});

describe('the box of a custom track', () => {
    const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
    const css = compile(here('./radial-slider.scss'), {
        loadPaths: [here('../../../node_modules'), here('..')]
    }).css;

    it('puts its edge on the path of the thumb at every size', () => {
        for (const size of ['small', 'medium', 'large'])
            expect(css).toMatch(
                new RegExp(
                    `__custom-track \\{\\s*inset: min\\(max\\(var\\(--duc-radial-slider-${size}-thumb-size`
                )
            );
    });

    it('holds the angles of the sweep and the fill', () => {
        for (const angle of ['start', 'sweep', 'fill-start', 'fill-end'])
            expect(css).toMatch(
                new RegExp(
                    `--duc-radial-slider-${angle}-angle: calc\\([^;$]*--duc-radial-slider-sweep[^;$]*1deg\\s*\\);`
                )
            );
    });
});
