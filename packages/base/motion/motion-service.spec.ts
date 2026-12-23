import { EnvironmentInjector, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { MotionService, MOTION_STATE_ATTRIBUTE, provideMotionConfig } from './motion-service';

/** A `prefers-reduced-motion` query the test can change. */
function fakeReducedMotionQuery(matches: boolean) {
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    const query = {
        matches,
        addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) =>
            listeners.add(listener),
        removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) =>
            listeners.delete(listener)
    };
    const change = (next: boolean) => {
        query.matches = next;
        for (const listener of listeners) listener({ matches: next } as MediaQueryListEvent);
    };
    return { matcher: { matchMedia: () => query }, change };
}

/** Puts a fake `matchMedia` on the window for one test and provides nothing. */
function stubMatchMedia(matcher: { matchMedia: () => unknown }): never[] {
    (window as { matchMedia?: unknown }).matchMedia = matcher.matchMedia;
    return [];
}

const motionAttribute = () => document.documentElement.getAttribute(MOTION_STATE_ATTRIBUTE);

afterEach(() => {
    document.documentElement.removeAttribute(MOTION_STATE_ATTRIBUTE);
    delete (window as { matchMedia?: unknown }).matchMedia;
    TestBed.resetTestingModule();
});

describe('the motion state on the document', () => {
    it('is enabled when nothing turns motion down', () => {
        const { matcher } = fakeReducedMotionQuery(false);
        TestBed.configureTestingModule({
            providers: [stubMatchMedia(matcher)]
        });
        const service = TestBed.inject(MotionService);
        TestBed.tick();
        expect(motionAttribute()).toBe('enabled');
        expect(service.animate()).toBe(true);
    });

    it("follows the user's preference, also when it changes while the page is open", () => {
        const { matcher, change } = fakeReducedMotionQuery(true);
        TestBed.configureTestingModule({
            providers: [stubMatchMedia(matcher)]
        });
        const service = TestBed.inject(MotionService);
        TestBed.tick();
        expect(motionAttribute()).toBe('reduced');
        expect(service.animate()).toBe(false);

        change(false);
        TestBed.tick();
        expect(motionAttribute()).toBe('enabled');
    });

    it('is disabled when the config turns animations off, whatever the preference', () => {
        const { matcher } = fakeReducedMotionQuery(true);
        TestBed.configureTestingModule({
            providers: [stubMatchMedia(matcher), provideMotionConfig({ animationsDisabled: true })]
        });
        TestBed.inject(MotionService);
        TestBed.tick();
        expect(motionAttribute()).toBe('disabled');
    });

    it('is written on the server only when the config disables motion', () => {
        const { matcher } = fakeReducedMotionQuery(false);
        TestBed.configureTestingModule({
            providers: [
                { provide: PLATFORM_ID, useValue: 'server' },
                stubMatchMedia(matcher),
                provideMotionConfig({ animationsDisabled: true })
            ]
        });
        TestBed.inject(MotionService);
        expect(motionAttribute()).toBe('disabled');
    });

    it('is left unwritten on the server otherwise, for the stylesheet to decide', () => {
        const { matcher } = fakeReducedMotionQuery(false);
        TestBed.configureTestingModule({
            providers: [{ provide: PLATFORM_ID, useValue: 'server' }, stubMatchMedia(matcher)]
        });
        TestBed.inject(MotionService);
        TestBed.tick();
        expect(motionAttribute()).toBeNull();
    });
});

describe('provideMotionConfig', () => {
    it('creates the service at startup, leaving motion to the user with no options', () => {
        const { matcher } = fakeReducedMotionQuery(true);
        TestBed.configureTestingModule({
            providers: [stubMatchMedia(matcher), provideMotionConfig()]
        });
        TestBed.inject(EnvironmentInjector);
        TestBed.tick();
        expect(motionAttribute()).toBe('reduced');
    });

    it('creates the service at startup with the options given', () => {
        const { matcher } = fakeReducedMotionQuery(false);
        TestBed.configureTestingModule({
            providers: [stubMatchMedia(matcher), provideMotionConfig({ animationsDisabled: true })]
        });
        TestBed.inject(EnvironmentInjector);
        TestBed.tick();
        expect(motionAttribute()).toBe('disabled');
    });
});

describe('scrollBehavior', () => {
    it('keeps the requested behaviour at full motion and scrolls at once otherwise', () => {
        const { matcher, change } = fakeReducedMotionQuery(false);
        TestBed.configureTestingModule({ providers: [stubMatchMedia(matcher)] });
        const motion = TestBed.inject(MotionService);
        expect(motion.scrollBehavior()).toBe('smooth');
        expect(motion.scrollBehavior('auto')).toBe('auto');

        change(true);
        expect(motion.scrollBehavior()).toBe('instant');
    });
});
