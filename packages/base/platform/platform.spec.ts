import '@angular/compiler';
import { PLATFORM_ID, runInInjectionContext, Injector } from '@angular/core';
import { PLATFORM_FLAGS, Platform, PlatformProbe, detectPlatform } from './platform';

/** Real user agents, copied exactly, so that each test can be checked by eye. */
const AGENTS = {
    safariMac:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
    safariIphone:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    safariIpad:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
    chromeIos:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.0.0 Mobile/15E148 Safari/604.1',
    firefoxIos:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/121.0 Mobile/15E148 Safari/605.1.15',
    chromeMac:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    edgeWindows:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
    chromeAndroid:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    firefoxMac:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:121.0) Gecko/20100101 Firefox/121.0',
    firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:121.0) Gecko/121.0 Firefox/121.0'
} as const;

function probe(userAgent: string, maxTouchPoints = 0): PlatformProbe {
    return { userAgent, maxTouchPoints };
}

describe('detectPlatform', () => {
    describe('WebKit', () => {
        it('classifies Safari on macOS', () => {
            const flags = detectPlatform(probe(AGENTS.safariMac));

            expect(flags.isWebKit).toBe(true);
            expect(flags.isBlink).toBe(false);
            expect(flags.isGecko).toBe(false);
            expect(flags.isIos).toBe(false);
        });

        it('classifies Safari on iPhone', () => {
            const flags = detectPlatform(probe(AGENTS.safariIphone, 5));

            expect(flags.isWebKit).toBe(true);
            expect(flags.isIos).toBe(true);
        });

        it('classifies an iPad reporting a desktop user agent', () => {
            const flags = detectPlatform(probe(AGENTS.safariIpad, 5));

            expect(flags.isIos).toBe(true);
            expect(flags.isWebKit).toBe(true);
        });

        it('does not mistake a real Mac for an iPad', () => {
            expect(detectPlatform(probe(AGENTS.safariMac, 0)).isIos).toBe(false);
        });

        // Every browser on iOS is WebKit underneath, whatever it calls itself.
        it('classifies Chrome on iOS as WebKit, not Blink', () => {
            const flags = detectPlatform(probe(AGENTS.chromeIos, 5));

            expect(flags.isWebKit).toBe(true);
            expect(flags.isBlink).toBe(false);
            expect(flags.isIos).toBe(true);
        });

        it('classifies Firefox on iOS as WebKit, not Gecko', () => {
            const flags = detectPlatform(probe(AGENTS.firefoxIos, 5));

            expect(flags.isWebKit).toBe(true);
            expect(flags.isGecko).toBe(false);
        });
    });

    describe('Blink', () => {
        it('classifies Chrome on macOS', () => {
            const flags = detectPlatform(probe(AGENTS.chromeMac));

            expect(flags.isBlink).toBe(true);
            expect(flags.isWebKit).toBe(false);
        });

        it('classifies Edge as Blink', () => {
            const flags = detectPlatform(probe(AGENTS.edgeWindows));

            expect(flags.isBlink).toBe(true);
            expect(flags.isWebKit).toBe(false);
        });

        it('classifies Chrome on Android', () => {
            const flags = detectPlatform(probe(AGENTS.chromeAndroid, 5));

            expect(flags.isBlink).toBe(true);
            expect(flags.isAndroid).toBe(true);
            expect(flags.isIos).toBe(false);
        });

        it('prefers userAgentData brands when present', () => {
            const flags = detectPlatform({
                userAgent: AGENTS.safariMac,
                maxTouchPoints: 0,
                brands: [{ brand: 'Chromium' }, { brand: 'Not_A Brand' }]
            });

            expect(flags.isBlink).toBe(true);
        });

        // Other engines are now allowed on iOS, so a brand outranks the assumption that an iOS
        // user agent means WebKit.
        it('trusts Chromium brands even on an iOS user agent', () => {
            const flags = detectPlatform({
                userAgent: AGENTS.safariIphone,
                maxTouchPoints: 5,
                brands: [{ brand: 'Chromium' }]
            });

            expect(flags.isBlink).toBe(true);
            expect(flags.isWebKit).toBe(false);
            expect(flags.isIos).toBe(true);
        });

        // Brands only ever confirm Blink. An unrecognised list must not skip the user agent
        // check, which would take a Chromium browser for WebKit.
        it('still reads the user agent when the brand list is unrecognised', () => {
            const flags = detectPlatform({
                userAgent: AGENTS.chromeMac,
                maxTouchPoints: 0,
                brands: [{ brand: 'Not_A Brand' }, { brand: 'Some Fork' }]
            });

            expect(flags.isBlink).toBe(true);
            expect(flags.isWebKit).toBe(false);
        });

        it('ignores a placeholder-only brand list', () => {
            const flags = detectPlatform({
                userAgent: AGENTS.safariMac,
                maxTouchPoints: 0,
                brands: [{ brand: 'Not_A Brand' }]
            });

            expect(flags.isBlink).toBe(false);
            expect(flags.isWebKit).toBe(true);
        });
    });

    describe('Gecko', () => {
        it('classifies Firefox on macOS', () => {
            const flags = detectPlatform(probe(AGENTS.firefoxMac));

            expect(flags.isGecko).toBe(true);
            expect(flags.isWebKit).toBe(false);
            expect(flags.isBlink).toBe(false);
        });

        it('classifies Firefox on Android', () => {
            const flags = detectPlatform(probe(AGENTS.firefoxAndroid, 5));

            expect(flags.isGecko).toBe(true);
            expect(flags.isAndroid).toBe(true);
        });

        // "like Gecko" appears in almost every WebKit and Blink user agent.
        it('is not fooled by the "like Gecko" token', () => {
            expect(detectPlatform(probe(AGENTS.chromeMac)).isGecko).toBe(false);
            expect(detectPlatform(probe(AGENTS.safariMac)).isGecko).toBe(false);
        });
    });

    describe('exclusivity', () => {
        it('never reports two engines at once', () => {
            for (const userAgent of Object.values(AGENTS)) {
                const flags = detectPlatform(probe(userAgent, 5));
                const engines = [flags.isBlink, flags.isWebKit, flags.isGecko].filter(Boolean);

                expect(engines.length).toBe(1);
            }
        });
    });

    describe('absent probe', () => {
        it('reports nothing when there is no navigator', () => {
            const flags = detectPlatform(null);

            expect(flags).toEqual({
                isBlink: false,
                isWebKit: false,
                isGecko: false,
                isIos: false,
                isAndroid: false
            });
        });

        it('reports nothing for an empty user agent', () => {
            const flags = detectPlatform(probe(''));

            expect(flags.isBlink).toBe(false);
            expect(flags.isWebKit).toBe(false);
            expect(flags.isGecko).toBe(false);
        });
    });
});

describe('Platform', () => {
    function create(providers: { provide: unknown; useValue: unknown }[] = []): Platform {
        const injector = Injector.create({
            providers: [{ provide: PLATFORM_ID, useValue: 'browser' }, ...providers] as never
        });

        return runInInjectionContext(injector, () => new Platform());
    }

    it('reports a browser platform', () => {
        expect(create().isBrowser).toBe(true);
    });

    it('reports a non-browser platform', () => {
        const injector = Injector.create({
            providers: [{ provide: PLATFORM_ID, useValue: 'server' }]
        });
        const platform = runInInjectionContext(injector, () => new Platform());

        expect(platform.isBrowser).toBe(false);
        expect(platform.isWebKit).toBe(false);
        expect(platform.isBlink).toBe(false);
        expect(platform.hasHover).toBe(false);
    });

    it('applies forced flags', () => {
        const platform = create([
            { provide: PLATFORM_FLAGS, useValue: { isWebKit: true, isIos: true } }
        ]);

        expect(platform.isWebKit).toBe(true);
        expect(platform.isIos).toBe(true);
    });

    it('leaves unforced flags detected', () => {
        const platform = create([{ provide: PLATFORM_FLAGS, useValue: { isIos: true } }]);

        expect(platform.isIos).toBe(true);
        expect(platform.isGecko).toBe(false);
    });

    // This is deliberate. The overrides are applied over flags already detected, so forcing
    // `isBrowser` does not detect the others again.
    it('does not recompute the other flags when isBrowser is forced', () => {
        const injector = Injector.create({
            providers: [
                { provide: PLATFORM_ID, useValue: 'server' },
                { provide: PLATFORM_FLAGS, useValue: { isBrowser: true } }
            ] as never
        });
        const platform = runInInjectionContext(injector, () => new Platform());

        expect(platform.isBrowser).toBe(true);
        expect(platform.isBlink).toBe(false);
        expect(platform.isWebKit).toBe(false);
        expect(platform.isGecko).toBe(false);
    });

    it('forces hasHover when told to', () => {
        expect(create([{ provide: PLATFORM_FLAGS, useValue: { hasHover: false } }]).hasHover).toBe(
            false
        );
        expect(create([{ provide: PLATFORM_FLAGS, useValue: { hasHover: true } }]).hasHover).toBe(
            true
        );
    });

    describe('hasHover', () => {
        const realMatchMedia = window.matchMedia;

        afterEach(() => {
            if (realMatchMedia) {
                window.matchMedia = realMatchMedia;
            } else {
                delete (window as { matchMedia?: unknown }).matchMedia;
            }
        });

        function stubHover(matches: boolean): void {
            (window as { matchMedia?: unknown }).matchMedia = (query: string) => ({
                matches: query === '(hover: hover)' ? matches : false,
                media: query
            });
        }

        it('reports the media query result', () => {
            stubHover(true);

            expect(create().hasHover).toBe(true);
        });

        it('reports no hover when the query does not match', () => {
            stubHover(false);

            expect(create().hasHover).toBe(false);
        });

        // The media query is read on every access rather than once.
        it('re-reads the query on every access', () => {
            stubHover(false);
            const platform = create();

            expect(platform.hasHover).toBe(false);

            stubHover(true);

            expect(platform.hasHover).toBe(true);
        });

        it('reports no hover for a document with no view', () => {
            expect(document.implementation.createHTMLDocument('detached').defaultView).toBe(null);

            const platform = create();
            const original = Object.getOwnPropertyDescriptor(Document.prototype, 'defaultView');

            Object.defineProperty(document, 'defaultView', { value: null, configurable: true });

            try {
                expect(platform.hasHover).toBe(false);
            } finally {
                if (original) {
                    Object.defineProperty(document, 'defaultView', original);
                } else {
                    delete (document as { defaultView?: unknown }).defaultView;
                }
            }
        });

        it('falls back to touch points when matchMedia is unavailable', () => {
            delete (window as { matchMedia?: unknown }).matchMedia;

            expect(create().hasHover).toBe(true);
        });
    });
});
