// @vitest-environment jsdom

import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FrameControl, installFrameMock, required, uninstallFrameMock } from '@durusu/base/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProgressBase } from './progress-base';
import {
    ProgressAnimationEnd,
    ProgressDefaults,
    ProgressIndicator,
    ProgressMode
} from './progress-types';

/** The config the test indicator reads, which a test swaps. */
const config: ProgressDefaults = { valueText: undefined };

@Component({
    selector: 'durusu-test-progress',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template:
        '<i class="indicator"></i><i class="other"></i>' + '<b class="moving">{{ _moving() }}</b>',
    host: { '[attr.aria-label]': 'ariaLabel() || null' }
})
class TestProgress extends ProgressBase {
    protected readonly _config = config;
    protected readonly _indicator: ProgressIndicator = {
        className: 'indicator',
        property: 'width'
    };

    protected _unnamedWarning(): string {
        return 'unnamed';
    }
}

@Component({
    selector: 'durusu-host',
    imports: [TestProgress],
    template: `
        <durusu-test-progress
            [value]="value()"
            [mode]="mode()"
            [valueText]="valueText()"
            [aria-label]="label()"
            (animationEnd)="ends.push($event)"
        />
    `
})
class Host {
    readonly value = signal<number | string | null | undefined>(40);
    readonly mode = signal<ProgressMode | undefined>(undefined);
    readonly valueText = signal<string | undefined>(undefined);
    readonly label = signal<string | undefined>('Uploading report');
    readonly ends: ProgressAnimationEnd[] = [];
}

let fixture: ComponentFixture<Host>;
let frames: FrameControl;

function create(): Host {
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return fixture.componentInstance;
}

const render = () => {
    fixture.detectChanges();
};
const progress = () =>
    required(
        (fixture.nativeElement as HTMLElement).querySelector('durusu-test-progress'),
        'the indicator'
    );
const part = (name: string) => required(progress().querySelector(`.${name}`), name);
const moving = () => part('moving').textContent;

/** Sends a transition event for a property from a part. */
function transition(type: string, target: Element, propertyName = 'width'): void {
    const event = new Event(type, { bubbles: true });
    Object.defineProperty(event, 'propertyName', { value: propertyName });
    target.dispatchEvent(event);
}

beforeEach(() => {
    frames = installFrameMock();
});

afterEach(() => {
    uninstallFrameMock();
    config.valueText = undefined;
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
});

describe('value and mode', () => {
    it('is a progress bar that fills to its value, held between 0 and 100', () => {
        const host = create();
        expect(progress().getAttribute('role')).toBe('progressbar');
        expect(progress().getAttribute('aria-valuenow')).toBe('40');
        for (const [value, now] of [
            [-5, '0'],
            [250, '100'],
            ['12.5', '12.5'],
            [0, '0']
        ] as const) {
            host.value.set(value);
            render();
            expect(progress().getAttribute('aria-valuenow')).toBe(now);
        }
    });

    it('is indeterminate with no value or one that is no number, and says no value', () => {
        const host = create();
        for (const value of [undefined, null, '', 'half', Number.NaN, Number.POSITIVE_INFINITY]) {
            host.value.set(value);
            render();
            expect(progress().hasAttribute('aria-valuenow')).toBe(false);
        }
    });

    it('takes a mode over the value’s, and drops one it does not know', () => {
        const host = create();
        host.mode.set('indeterminate');
        render();
        expect(progress().hasAttribute('aria-valuenow')).toBe(false);
        host.value.set(undefined);
        host.mode.set('determinate');
        render();
        expect(progress().getAttribute('aria-valuenow')).toBe('0');
        host.mode.set('sideways' as ProgressMode);
        render();
        expect(progress().hasAttribute('aria-valuenow')).toBe(false);
    });
});

describe('value text', () => {
    it('speaks yours, then the config’s for a determinate value, then none', () => {
        create();
        expect(progress().hasAttribute('aria-valuetext')).toBe(false);
        config.valueText = value => `${String(value)} of 100`;
        const host = create();
        host.value.set(30);
        render();
        expect(progress().getAttribute('aria-valuetext')).toBe('30 of 100');
        host.valueText.set('3 of 10 files');
        render();
        expect(progress().getAttribute('aria-valuetext')).toBe('3 of 10 files');
    });

    it('speaks yours while indeterminate, but not the config’s', () => {
        config.valueText = value => `${String(value)} of 100`;
        const host = create();
        host.value.set(undefined);
        render();
        expect(progress().hasAttribute('aria-valuetext')).toBe(false);
        host.valueText.set('Connecting');
        render();
        expect(progress().getAttribute('aria-valuetext')).toBe('Connecting');
    });

    // An empty one would be spoken in place of the percentage.
    it('writes no empty value text', () => {
        config.valueText = () => '';
        const host = create();
        host.valueText.set('  ');
        render();
        expect(progress().hasAttribute('aria-valuetext')).toBe(false);
    });
});

describe('a move', () => {
    it('starts at a new value and ends with the indicator’s transition', () => {
        const host = create();
        expect(moving()).toBe('false');
        host.value.set(70);
        render();
        expect(moving()).toBe('true');
        frames.run();
        transition('transitionrun', part('indicator'));
        frames.run();
        expect(host.ends).toEqual([]);
        transition('transitionend', part('indicator'));
        render();
        expect(host.ends).toEqual([{ value: 70 }]);
        expect(moving()).toBe('false');
    });

    // Animations off, a zero duration, or an indicator that is not rendered.
    it('ends two frames on when no transition starts', () => {
        const host = create();
        host.value.set(70);
        render();
        frames.run();
        expect(host.ends).toEqual([]);
        frames.run();
        render();
        expect(host.ends).toEqual([{ value: 70 }]);
        expect(moving()).toBe('false');
        expect(frames.pending()).toBe(0);
    });

    it('reports nothing at first, and nothing for a value set again', () => {
        const host = create();
        frames.run(2);
        host.value.set(40);
        render();
        host.value.set('40');
        render();
        frames.run(2);
        expect(host.ends).toEqual([]);
    });

    it('reports the last value when a newer transition takes over', () => {
        const host = create();
        host.value.set(70);
        render();
        transition('transitionrun', part('indicator'));
        host.value.set(20);
        render();
        // The browser cancels the old transition and runs the new one, in either order.
        transition('transitionrun', part('indicator'));
        transition('transitioncancel', part('indicator'));
        frames.run(2);
        expect(host.ends).toEqual([]);
        transition('transitionend', part('indicator'));
        expect(host.ends).toEqual([{ value: 20 }]);
    });

    // As when the indicator is hidden midway.
    it('ends two frames after a transition is cut short with none to follow', () => {
        const host = create();
        host.value.set(70);
        render();
        transition('transitionrun', part('indicator'));
        frames.run(2);
        transition('transitioncancel', part('indicator'));
        expect(host.ends).toEqual([]);
        frames.run(2);
        expect(host.ends).toEqual([{ value: 70 }]);
    });

    it('ends on leaving indeterminate, whether the value moved or not', () => {
        const host = create();
        host.mode.set('indeterminate');
        render();
        host.value.set(70);
        render();
        frames.run(2);
        expect(host.ends).toEqual([]);
        host.mode.set(undefined);
        render();
        expect(moving()).toBe('true');
        frames.run(2);
        expect(host.ends).toEqual([{ value: 70 }]);
    });

    it('is dropped, with nothing reported, on turning indeterminate', () => {
        const host = create();
        host.value.set(70);
        render();
        transition('transitionrun', part('indicator'));
        host.value.set(undefined);
        render();
        expect(moving()).toBe('false');
        transition('transitionend', part('indicator'));
        frames.run(2);
        expect(host.ends).toEqual([]);
    });

    it('ignores other properties and other parts', () => {
        const host = create();
        host.value.set(70);
        render();
        transition('transitionrun', part('indicator'));
        transition('transitionend', part('indicator'), 'opacity');
        transition('transitionend', part('other'));
        frames.run(2);
        expect(host.ends).toEqual([]);
        expect(moving()).toBe('true');
    });

    it('reports nothing once destroyed', () => {
        const host = create();
        host.value.set(70);
        render();
        fixture.destroy();
        frames.run(2);
        expect(host.ends).toEqual([]);
        expect(frames.pending()).toBe(0);
    });

    it('ends at once where there are no frames, as on the server', () => {
        uninstallFrameMock();
        const view = window as { requestAnimationFrame?: unknown };
        const own = view.requestAnimationFrame;
        view.requestAnimationFrame = undefined;
        try {
            const host = create();
            host.value.set(70);
            render();
            expect(host.ends).toEqual([{ value: 70 }]);
        } finally {
            view.requestAnimationFrame = own;
        }
    });
});

describe('name', () => {
    const warnings = () => {
        const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        return () => spy.mock.calls.map(call => String(call[0]));
    };

    it('warns in development of an indicator with no name', async () => {
        const warned = warnings();
        fixture = TestBed.createComponent(Host);
        fixture.componentInstance.label.set(undefined);
        fixture.detectChanges();
        await fixture.whenStable();
        expect(warned()).toEqual([expect.stringContaining('unnamed')]);
    });

    it('does not warn of one with a name, or one hidden from assistive technology', async () => {
        const warned = warnings();
        create();
        await fixture.whenStable();
        fixture = TestBed.createComponent(Host);
        fixture.componentInstance.label.set(undefined);
        progress().setAttribute('aria-hidden', 'true');
        fixture.detectChanges();
        await fixture.whenStable();
        expect(warned()).toEqual([]);
    });
});
