import { OverlayAnimationConfig, OverlayAnimationController } from './overlay-animation';

/** The computed transition the controller samples, or `null` for none. */
let transition: { property: string; duration: string; delay?: string } | null = null;

/** Calls made to the config's callbacks, in order. */
let calls: string[] = [];

function controller(
    host: HTMLElement,
    config: Partial<OverlayAnimationConfig> = {}
): OverlayAnimationController {
    return new OverlayAnimationController({
        host: () => host,
        isBrowser: true,
        animationsDisabled: () => false,
        onEnter: () => calls.push('enter'),
        onOpened: () => calls.push('opened'),
        onClosed: () => calls.push('closed'),
        ...config
    });
}

/** Fires a bubbling `transitionend` for a property on an element. */
function endTransition(target: HTMLElement, propertyName = 'opacity'): void {
    const event = new Event('transitionend', { bubbles: true }) as TransitionEvent;
    Object.defineProperty(event, 'propertyName', { value: propertyName });
    target.dispatchEvent(event);
}

describe('OverlayAnimationController', () => {
    let host: HTMLElement;

    beforeEach(() => {
        calls = [];
        transition = null;
        host = document.body.appendChild(document.createElement('div'));
        // jsdom computes no transitions,
        // so each test says what the element's style holds.
        vi.spyOn(globalThis, 'getComputedStyle').mockImplementation(
            () =>
                ({
                    transitionProperty: transition?.property ?? 'all',
                    transitionDuration: transition?.duration ?? '0s',
                    transitionDelay: transition?.delay ?? '0s'
                }) as CSSStyleDeclaration
        );
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
        host.remove();
    });

    it('starts closed', () => {
        expect(controller(host).state()).toBe('closed');
    });

    describe('entering', () => {
        it('opens at once when animations are disabled', () => {
            const animation = controller(host, { animationsDisabled: () => true });

            animation.enter();

            expect(animation.state()).toBe('open');
            expect(calls).toEqual(['enter', 'opened']);
        });

        it('opens at once outside a browser', () => {
            const animation = controller(host, { isBrowser: false });

            animation.enter();

            expect(calls).toEqual(['enter', 'opened']);
        });

        it('finishes at once when nothing animates', () => {
            const animation = controller(host);

            animation.enter();

            expect(calls).toEqual(['enter', 'opened']);
        });

        it('finishes on the transition that runs longest', () => {
            transition = { property: 'opacity, transform', duration: '0.1s, 200ms' };
            const animation = controller(host);

            animation.enter();
            expect(animation.state()).toBe('opening');
            expect(calls).toEqual(['enter']);

            endTransition(host, 'opacity');
            expect(calls).toEqual(['enter']);

            endTransition(host, 'transform');
            expect(animation.state()).toBe('open');
            expect(calls).toEqual(['enter', 'opened']);
        });

        it('ignores a transition that bubbles from a child', () => {
            transition = { property: 'opacity', duration: '0.2s' };
            const animation = controller(host);
            animation.enter();

            endTransition(host.appendChild(document.createElement('span')));

            expect(animation.state()).toBe('opening');
            expect(calls).toEqual(['enter']);
        });

        it('waits for the property it is given', () => {
            transition = { property: 'opacity, transform', duration: '0.1s, 0.2s' };
            const animation = controller(host, { transitionProperty: 'opacity' });
            animation.enter();

            endTransition(host, 'opacity');

            expect(calls).toEqual(['enter', 'opened']);
        });

        it('counts the entry as finished when no transition ends', () => {
            vi.useFakeTimers();
            transition = { property: 'opacity', duration: '0.2s', delay: '0.05s' };
            const animation = controller(host);
            animation.enter();

            // The duration, the delay, and some grace.
            vi.advanceTimersByTime(349);
            expect(calls).toEqual(['enter']);
            vi.advanceTimersByTime(1);
            expect(calls).toEqual(['enter', 'opened']);
        });

        it('waits at least the fallback it is given', () => {
            vi.useFakeTimers();
            transition = { property: 'opacity', duration: '0.1s' };
            const animation = controller(host, { enterFallbackDuration: 500 });
            animation.enter();

            vi.advanceTimersByTime(499);
            expect(calls).toEqual(['enter']);
            vi.advanceTimersByTime(1);
            expect(calls).toEqual(['enter', 'opened']);
        });

        it('does nothing while open', () => {
            const animation = controller(host);
            animation.enter();

            animation.enter();

            expect(calls).toEqual(['enter', 'opened']);
        });

        it('opens no cycle that its enter callback has closed', () => {
            const animation: OverlayAnimationController = controller(host, {
                onEnter: () => animation.forceClose()
            });

            animation.enter();

            expect(animation.state()).toBe('closed');
            expect(calls).toEqual(['closed']);
        });
    });

    describe('closing', () => {
        it('closes at once when nothing animates', () => {
            const animation = controller(host);
            animation.enter();

            animation.startClose();

            expect(animation.state()).toBe('closed');
            expect(calls).toEqual(['enter', 'opened', 'closed']);
        });

        it('closes when its transition ends, once', () => {
            transition = { property: 'opacity', duration: '0.2s' };
            const animation = controller(host);
            animation.enter();
            endTransition(host);
            expect(animation.state()).toBe('open');

            animation.startClose();
            expect(animation.state()).toBe('closing');

            endTransition(host);
            endTransition(host);
            expect(animation.state()).toBe('closed');
            expect(calls.filter(call => call === 'closed')).toEqual(['closed']);
        });

        it('closes after the fallback when no transition ends', () => {
            vi.useFakeTimers();
            transition = { property: 'opacity', duration: '0.2s' };
            const animation = controller(host);
            animation.enter();
            animation.startClose();

            vi.advanceTimersByTime(300);

            expect(animation.state()).toBe('closed');
        });

        it('rewinds an exit, without closing', () => {
            transition = { property: 'opacity', duration: '0.2s' };
            const animation = controller(host);
            animation.enter();
            animation.startClose();

            animation.cancelClose();
            endTransition(host);

            expect(animation.state()).toBe('open');
            expect(calls).not.toContain('closed');
        });

        it('announces an entry that the rewound exit cut short, once', () => {
            transition = { property: 'opacity', duration: '0.2s' };
            const animation = controller(host);
            animation.enter();
            animation.startClose();
            expect(calls).toEqual(['enter']);

            animation.cancelClose();
            expect(animation.state()).toBe('open');
            expect(calls).toEqual(['enter', 'opened']);

            animation.startClose();
            animation.cancelClose();
            expect(calls).toEqual(['enter', 'opened']);
        });

        it('animates out an entry that is still running', () => {
            transition = { property: 'opacity', duration: '0.2s' };
            const animation = controller(host);
            animation.enter();

            animation.startClose();
            expect(animation.state()).toBe('closing');
            endTransition(host);

            expect(animation.state()).toBe('closed');
            expect(calls).toEqual(['enter', 'closed']);
        });

        it('finishes at once a cycle that has not entered', () => {
            transition = { property: 'opacity', duration: '0.2s' };
            const animation = controller(host);
            animation.reset();

            animation.startClose();

            expect(animation.state()).toBe('closed');
            expect(calls).toEqual(['closed']);
        });

        it('finishes at once when forced', () => {
            transition = { property: 'opacity', duration: '0.2s' };
            const animation = controller(host);
            animation.enter();
            animation.startClose();

            animation.forceClose();
            animation.forceClose();

            expect(animation.state()).toBe('closed');
            expect(calls.filter(call => call === 'closed')).toEqual(['closed']);
        });
    });

    describe('reuse', () => {
        it('resets to closed, for the next cycle', () => {
            const animation = controller(host);
            animation.enter();
            animation.startClose();

            animation.reset();
            expect(animation.state()).toBe('closed');
            animation.enter();

            expect(animation.state()).toBe('open');
            expect(calls).toEqual(['enter', 'opened', 'closed', 'enter', 'opened']);
        });

        it('warns of a reset in the middle of a cycle', () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            const animation = controller(host);
            animation.enter();

            animation.reset();

            expect(warn).toHaveBeenCalledWith(
                expect.stringContaining('[durusu-overlay-animation-controller]')
            );
        });

        it('does nothing once destroyed', () => {
            const animation = controller(host);

            animation.destroy();
            animation.enter();

            expect(animation.state()).toBe('closed');
            expect(calls).toEqual([]);
        });
    });
});
