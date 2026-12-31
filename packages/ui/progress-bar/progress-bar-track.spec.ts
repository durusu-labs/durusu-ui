// @vitest-environment jsdom

import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FrameControl, installFrameMock, required, uninstallFrameMock } from '@durusu/base/testing';
import { ProgressBarModule } from './progress-bar-module';

@Component({
    selector: 'durusu-track-host',
    imports: [ProgressBarModule],
    template: `
        <durusu-progress-bar
            aria-label="Test"
            bufferValue="60"
            [value]="value()"
            (animationEnd)="ends.push($event.value)"
        >
            @if (custom()) {
                <ng-template progressBarTrack let-track
                    ><i class="drawing">{{
                        track.fill +
                            ' ' +
                            track.buffer +
                            ' ' +
                            track.indeterminate +
                            ' ' +
                            track.disabled
                    }}</i></ng-template
                >
            }
        </durusu-progress-bar>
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
                root.querySelector<HTMLElement>('.duc-progress-bar__custom-track'),
                'custom track'
            ),
        drawn: () => required(root.querySelector('.drawing'), 'drawing').textContent
    };
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('custom track', () => {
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
        expect(page.drawn()).toBe('40 60 false false');
        expect(page.track().style.getPropertyValue('--duc-progress-bar-fill')).toBe('40%');
        expect(page.track().getAttribute('aria-hidden')).toBe('true');
        page.host.value.set(undefined);
        page.update();
        expect(page.drawn()).toBe('0 undefined true false');
    });

    it('draws the built-in track again once the template goes', () => {
        const page = render();
        expect(page.root.querySelector('.duc-progress-bar__fill')).toBeNull();
        page.host.custom.set(false);
        page.update();
        expect(page.root.querySelector('.duc-progress-bar__fill')).not.toBeNull();
        expect(page.root.querySelector('.duc-progress-bar__custom-track')).toBeNull();
    });

    it('ends a move with the property, not with a transition of the drawing', () => {
        const page = render();
        page.host.value.set(70);
        page.update();
        send('transitionrun', page.track(), '--duc-progress-bar-fill');
        frames.run(2);
        send('transitionend', required(page.root.querySelector('.drawing'), 'drawing'), 'opacity');
        expect(page.host.ends).toEqual([]);
        send('transitionend', page.track(), '--duc-progress-bar-fill');
        expect(page.host.ends).toEqual([70]);
    });
});
