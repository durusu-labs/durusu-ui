import { isPlatformBrowser } from '@angular/common';
import { inject, InjectionToken, PLATFORM_ID, Service } from '@angular/core';

/** Facts about the browser the page runs in, its rendering engine and its operating system. */
export interface PlatformFlags {
    /** Whether the page runs in a browser, rather than on a server. */
    readonly isBrowser: boolean;

    /** Whether the browser uses Blink, as Chrome, Edge and other Chromium browsers do. */
    readonly isBlink: boolean;

    /** Whether the browser uses WebKit, as Safari and every browser on iOS do. */
    readonly isWebKit: boolean;

    /** Whether the browser uses Gecko, as Firefox does outside iOS. */
    readonly isGecko: boolean;

    /** Whether the operating system is iOS or iPadOS. */
    readonly isIos: boolean;

    /** Whether the operating system is Android. */
    readonly isAndroid: boolean;
}

/** Values read from the browser that `detectPlatform` classifies. */
export interface PlatformProbe {
    /** The browser's user agent string. */
    readonly userAgent: string;

    /** Number of touch points the device supports at once. */
    readonly maxTouchPoints: number;

    /** Brands from `navigator.userAgentData`, in browsers that have it. */
    readonly brands?: readonly { readonly brand: string }[];
}

/** Injection token that overrides platform flags, for tests and other controlled environments. */
export const PLATFORM_FLAGS = new InjectionToken<Partial<PlatformFlags> & { hasHover?: boolean }>(
    'PLATFORM_FLAGS'
);

/** Flags for an environment that is not a browser. */
const NON_BROWSER: Omit<PlatformFlags, 'isBrowser'> = {
    isBlink: false,
    isWebKit: false,
    isGecko: false,
    isIos: false,
    isAndroid: false
};

/** Classifies a browser from the values read from it. */
export function detectPlatform(probe: PlatformProbe | null): Omit<PlatformFlags, 'isBrowser'> {
    if (!probe) {
        return { ...NON_BROWSER };
    }

    const { userAgent, maxTouchPoints, brands } = probe;

    // iPadOS can identify itself as a Mac.
    const isIos =
        /iP(hone|ad|od)/.test(userAgent) ||
        (/Macintosh/.test(userAgent) && maxTouchPoints > 1 && /AppleWebKit/.test(userAgent));

    // A recognised brand identifies Blink.
    const brandedBlink =
        brands?.some(entry => /Chromium|Google Chrome|Microsoft Edge/.test(entry.brand)) ?? false;
    const isBlink =
        brandedBlink || (!isIos && (/Chrom(e|ium)\//.test(userAgent) || /Edg\//.test(userAgent)));

    // Engines exclude each other, so a string that names two is read as the first.
    const isGecko =
        !isIos && !isBlink && /Gecko\/\d/.test(userAgent) && /Firefox\//.test(userAgent);

    return {
        isBlink,
        isWebKit: !isBlink && !isGecko && /AppleWebKit/.test(userAgent),
        isGecko,
        isIos,
        isAndroid: /Android/.test(userAgent)
    };
}

/** Reads the values to classify from the browser, or gives `null` outside one. */
function readProbe(): PlatformProbe | null {
    if (typeof navigator === 'undefined' || !navigator) {
        return null;
    }

    const brands = (
        navigator as Navigator & {
            userAgentData?: { brands?: readonly { readonly brand: string }[] };
        }
    ).userAgentData?.brands;

    return {
        userAgent: navigator.userAgent,
        maxTouchPoints: navigator.maxTouchPoints ?? 0,
        ...(brands && { brands })
    };
}

/** Service that tells the browser the page runs in, for code that must work around one. */
@Service()
export class Platform implements PlatformFlags {
    /** Flags given through `PLATFORM_FLAGS`, which replace the detected ones. */
    private readonly _overrides = inject(PLATFORM_FLAGS, { optional: true }) ?? {};

    /** Whether the page runs in a browser, rather than on a server. */
    readonly isBrowser: boolean;

    /** Whether the browser uses Blink, as Chrome, Edge and other Chromium browsers do. */
    readonly isBlink: boolean;

    /** Whether the browser uses WebKit, as Safari and every browser on iOS do. */
    readonly isWebKit: boolean;

    /** Whether the browser uses Gecko, as Firefox does outside iOS. */
    readonly isGecko: boolean;

    /** Whether the operating system is iOS or iPadOS. */
    readonly isIos: boolean;

    /** Whether the operating system is Android. */
    readonly isAndroid: boolean;

    constructor() {
        const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
        const detected = detectPlatform(isBrowser ? readProbe() : null);
        const overrides = this._overrides;

        this.isBrowser = overrides.isBrowser ?? isBrowser;
        this.isBlink = overrides.isBlink ?? detected.isBlink;
        this.isWebKit = overrides.isWebKit ?? detected.isWebKit;
        this.isGecko = overrides.isGecko ?? detected.isGecko;
        this.isIos = overrides.isIos ?? detected.isIos;
        this.isAndroid = overrides.isAndroid ?? detected.isAndroid;
    }

    /** Whether the primary pointer can hover, as a mouse can and a finger cannot. */
    get hasHover(): boolean {
        if (this._overrides.hasHover !== undefined) {
            return this._overrides.hasHover;
        }

        if (!this.isBrowser || typeof document === 'undefined') {
            return false;
        }

        const view = document.defaultView;

        if (!view) {
            return false;
        }

        // Without `matchMedia`, we take a device with no touch points to have a mouse.
        const query = view.matchMedia?.('(hover: hover)');

        return query ? query.matches : (view.navigator?.maxTouchPoints ?? 0) === 0;
    }
}
