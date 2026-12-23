import {
    ANIMATION_MODULE_TYPE,
    computed,
    DestroyRef,
    DOCUMENT,
    effect,
    EnvironmentProviders,
    inject,
    makeEnvironmentProviders,
    PLATFORM_ID,
    provideEnvironmentInitializer,
    Service,
    signal
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ConfigOverrides, defineConfig } from '@durusu/base/config';

/** Object that can be used to configure the motion of every component. */
export interface MotionConfig {
    /** Whether every animation is off whatever the user prefers. */
    animationsDisabled: boolean;
}

/** The motion options with their defaults. */
const motionConfig = defineConfig<MotionConfig>('MotionConfig', {
    animationsDisabled: false
});

/** Possible states of the page's motion. */
export type MotionState = 'enabled' | 'reduced' | 'disabled';

/** Attribute on the root element that carries the motion state for the theme to read. */
export const MOTION_STATE_ATTRIBUTE = 'data-durusu-motion';

/** Service that resolves the page's motion state and writes it on the root element. */
@Service()
export class MotionService {
    private readonly _document = inject(DOCUMENT);
    private readonly _config = motionConfig.inject();
    private readonly _moduleType = inject(ANIMATION_MODULE_TYPE, { optional: true });
    private readonly _prefersReducedMotion = signal(false);

    /** The page's motion state. */
    readonly state = computed<MotionState>(() => {
        if (this._config.animationsDisabled || this._moduleType === 'NoopAnimations') {
            return 'disabled';
        }
        return this._prefersReducedMotion() ? 'reduced' : 'enabled';
    });

    /** Whether motion runs at its full length. */
    readonly animate = computed(() => this.state() === 'enabled');

    /** Whether motion is off, so an element ends each phase at once. */
    readonly disabled = computed(() => this.state() === 'disabled');

    constructor() {
        if (isPlatformBrowser(inject(PLATFORM_ID))) {
            this._watchPreference();
            effect(() => this._markDocument(this.state()));
        } else if (this.state() === 'disabled') {
            this._markDocument('disabled');
        }
    }

    /** Gets the scroll behaviour that matches the motion state, instant when motion is not full. */
    scrollBehavior(requested: ScrollBehavior = 'smooth'): ScrollBehavior {
        return this.animate() ? requested : 'instant';
    }

    private _markDocument(state: MotionState): void {
        this._document.documentElement.setAttribute(MOTION_STATE_ATTRIBUTE, state);
    }

    private _watchPreference(): void {
        const query = this._document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
        if (!query) return;
        const listener = (event: MediaQueryListEvent) =>
            this._prefersReducedMotion.set(event.matches);
        this._prefersReducedMotion.set(query.matches);
        query.addEventListener('change', listener);
        inject(DestroyRef).onDestroy(() => query.removeEventListener('change', listener));
    }
}

/** Configures the motion of every component and marks the page before the first render. */
export function provideMotionConfig(
    config: ConfigOverrides<MotionConfig> = {}
): EnvironmentProviders {
    return makeEnvironmentProviders([
        motionConfig.provide(config),
        provideEnvironmentInitializer(() => inject(MotionService))
    ]);
}
