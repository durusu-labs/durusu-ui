// @vitest-environment jsdom

import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FrameControl, installFrameMock, required, uninstallFrameMock } from '@durusu/base/testing';
import { CircularProgressModule } from './circular-progress-module';

@Component({
    selector: 'durusu-track-host',
    imports: [CircularProgressModule],
    template: `
        <durusu-circular-progress
            aria-label="Test"
            [value]="value()"
            (animationEnd)="ends.push($event.value)"
        >
            @if (custom()) {
                <ng-template circularProgressTrack let-track
                    ><i class="drawing">{{
                        track.fill + ' ' + track.indeterminate
                    }}</i></ng-template
                >
            }
        </durusu-circular-progress>
    `
})
class TrackHost {
    readonly custom = signal(true);
    readonly value = signal<number | undefined>(40);
    readonly ends: number[] = [];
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
                root.querySelector<HTMLElement>('.duc-circular-progress__custom-track'),
                'custom track'
            ),
        drawn: () => required(root.querySelector('.drawing'), 'drawing').textContent
    };
}

afterEach(() => {
    vi.restoreAllMocks();
});

@Component({
    selector: 'durusu-nested-track-host',
    imports: [CircularProgressModule],
    template: `
        <durusu-circular-progress class="outer" aria-label="Outer" [value]="40">
            <durusu-circular-progress class="inner" aria-label="Inner" [value]="60">
                <ng-template circularProgressTrack><i class="drawing"></i></ng-template>
            </durusu-circular-progress>
        </durusu-circular-progress>
    `
})
class NestedTrackHost {}

describe('custom track', () => {
    it('leaves the template of a ring inside it to that ring', () => {
        const fixture = TestBed.createComponent(NestedTrackHost);
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        expect(root.querySelectorAll('.drawing')).toHaveLength(1);
        expect(root.querySelector('.inner .drawing')).not.toBeNull();
        expect(root.querySelector('.outer > .duc-circular-progress__graphic')).not.toBeNull();
    });

    let frames: FrameControl;

    beforeEach(() => {
        frames = installFrameMock();
    });

    afterEach(() => {
        uninstallFrameMock();
    });

    const send = (type: string, target: Element, propertyName: string) => {
        const event = new Event(type, { bubbles: true });
        Object.defineProperty(event, 'propertyName', { value: propertyName });
        target.dispatchEvent(event);
    };

    it('is given the fill, and holds it as a property', () => {
        const page = render();
        expect(page.drawn()).toBe('40 false');
        expect(page.track().style.getPropertyValue('--duc-circular-progress-fill')).toBe('40%');
        expect(page.track().getAttribute('aria-hidden')).toBe('true');
        page.host.value.set(undefined);
        page.update();
        expect(page.drawn()).toBe('0 true');
    });

    it('draws the built-in track again once the template goes', () => {
        const page = render();
        expect(page.root.querySelector('.duc-circular-progress__arc')).toBeNull();
        page.host.custom.set(false);
        page.update();
        expect(page.root.querySelector('.duc-circular-progress__arc')).not.toBeNull();
        expect(page.root.querySelector('.duc-circular-progress__custom-track')).toBeNull();
    });

    it('ends a move with the property, not with a transition of the drawing', () => {
        const page = render();
        page.host.value.set(70);
        page.update();
        send('transitionrun', page.track(), '--duc-circular-progress-fill');
        frames.run(2);
        send('transitionend', required(page.root.querySelector('.drawing'), 'drawing'), 'opacity');
        expect(page.host.ends).toEqual([]);
        send('transitionend', page.track(), '--duc-circular-progress-fill');
        expect(page.host.ends).toEqual([70]);
    });
});
