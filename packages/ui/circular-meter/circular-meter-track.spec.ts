// @vitest-environment jsdom

import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { required } from '@durusu/base/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CircularMeterModule } from './circular-meter-module';

@Component({
    selector: 'durusu-track-host',
    imports: [CircularMeterModule],
    template: `
        <durusu-circular-meter
            aria-label="Test"
            [value]="value()"
            min="10"
            max="60"
            low="20"
            high="40"
            optimum="60"
            showThresholds
        >
            @if (custom()) {
                <ng-template circularMeterTrack let-track
                    ><i class="drawing">{{
                        track.fill + ' ' + track.value + ' ' + track.state
                    }}</i></ng-template
                >
            }
        </durusu-circular-meter>
    `
})
class TrackHost {
    readonly custom = signal(true);
    readonly value = signal(45);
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
                root.querySelector<HTMLElement>('.duc-circular-meter__custom-track'),
                'custom track'
            ),
        drawn: () => required(root.querySelector('.drawing'), 'drawing').textContent
    };
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('custom track', () => {
    it('is given the share, the value and the band, and holds the share as a property', () => {
        const page = render();
        TestBed.tick();
        page.update();
        expect(page.drawn()).toBe('70 45 optimum');
        expect(
            parseFloat(page.track().style.getPropertyValue('--duc-circular-meter-fill'))
        ).toBeCloseTo(70);
        page.host.value.set(12);
        page.update();
        expect(page.drawn()).toBe('4 12 critical');
    });

    it('leaves the thresholds to the template', () => {
        expect(render().root.querySelector('.duc-circular-meter__threshold')).toBeNull();
    });

    it('draws the built-in track again once the template goes', () => {
        const page = render();
        expect(page.root.querySelector('.duc-circular-meter__fill')).toBeNull();
        page.host.custom.set(false);
        page.update();
        expect(page.root.querySelector('.duc-circular-meter__fill')).not.toBeNull();
        expect(page.root.querySelector('.duc-circular-meter__custom-track')).toBeNull();
    });
});
