import { ManagedTimeout, StylesRegistry } from '@durusu/base/utils';
import { DOCUMENT, inject, InjectionToken, OnDestroy, PLATFORM_ID, Service } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { defineConfig } from '@durusu/base/config';
import { _A11yStylesLoader } from '../a11y-styles-loader';
import { IdGenerator } from '../id-generator/id-generator';
import { addAriaReferencedId, removeAriaReferencedId } from '../aria-describer/aria-reference';

/** Possible values of `aria-live`, which say how urgently a screen reader reads a change. */
export type AriaLivePoliteness = 'off' | 'polite' | 'assertive';

/**
 * Injection token that provides an element for the live announcer to announce through, in place of
 * the one it creates.
 */
export const LIVE_ANNOUNCER_ELEMENT = new InjectionToken<HTMLElement | null>(
    'LIVE_ANNOUNCER_ELEMENT',
    { providedIn: 'root', factory: () => null }
);

/** Object that can be used to configure the defaults of the live announcer. */
export interface LiveAnnouncerConfig {
    /** Default politeness of announcements. Defaults to `'polite'`. */
    politeness: AriaLivePoliteness;

    /** Default time in milliseconds after which an announcement is cleared. */
    duration: number | undefined;
}

/** The configuration of the live announcer, with its defaults. */
const liveAnnouncerConfig = defineConfig<LiveAnnouncerConfig>('LiveAnnouncerConfig', {
    politeness: 'polite',
    duration: undefined
});

/** Configures the defaults of the live announcer in this injector and below. */
export const provideLiveAnnouncerConfig = liveAnnouncerConfig.provide;

/**
 * Gets the defaults of the live announcer for the current injection context.
 * @docs-private
 */
export const injectLiveAnnouncerConfig = liveAnnouncerConfig.inject;

/** Class of the live region the announcer creates, and the prefix of its ID. */
const ELEMENT_CLASS = 'dub-live-announcer';

/** Delay in milliseconds before a message is written to the live region. */
const ANNOUNCE_DELAY_DURATION = 100;

/** Service that announces messages to screen readers through a hidden live region. */
@Service()
export class LiveAnnouncer implements OnDestroy {
    private readonly _document = inject(DOCUMENT);
    private readonly _isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly _idGenerator = inject(IdGenerator);
    private readonly _config = injectLiveAnnouncerConfig();

    /** Whether the announcer created its live region, and so may remove it. */
    private readonly _ownsElement: boolean;

    /** Timer that clears the current announcement once its duration has passed. */
    private readonly _clearTimeout = new ManagedTimeout();

    /** Live region the announcer writes to, or `null` once it is destroyed. */
    private _element: HTMLElement | null;

    /** Resolves the promise that the pending announcement's callers wait on. */
    private _pendingResolve: (() => void) | undefined;

    /** Timer that writes the pending announcement. */
    private readonly _writeTimeout = new ManagedTimeout();

    /** Promise every caller of a pending announcement shares. */
    private _pendingPromise: Promise<void> | undefined;

    /** Modals whose `aria-owns` references the live region. */
    private readonly _owningModals = new Set<Element>();

    constructor() {
        inject(StylesRegistry).register(_A11yStylesLoader);
        const supplied = inject(LIVE_ANNOUNCER_ELEMENT, { optional: true });
        this._ownsElement = !supplied;
        // A modal reaches the live region through `aria-owns`, which needs an ID.
        if (supplied && !supplied.id) supplied.id = this._idGenerator.nextId(ELEMENT_CLASS);
        this._element = supplied ?? this._createElement();
    }

    /** Announces a message to screen readers. */
    announce(message: string, politeness?: AriaLivePoliteness, duration?: number): Promise<void>;
    /** Announces a message to screen readers, with the configured politeness. */
    announce(message: string, duration?: number): Promise<void>;
    announce(
        message: string,
        politenessOrDuration?: AriaLivePoliteness | number,
        maybeDuration?: number
    ): Promise<void> {
        const politeness =
            typeof politenessOrDuration === 'string'
                ? politenessOrDuration
                : this._config.politeness;
        const duration =
            typeof politenessOrDuration === 'number'
                ? politenessOrDuration
                : (maybeDuration ?? this._config.duration);

        this.clear();
        this._writeTimeout.cancel();
        this._clearTimeout.cancel();

        const element = this._element;
        if (!element) return Promise.resolve();

        element.setAttribute('aria-live', politeness);
        if (element.id) this._exposeToModals(element.id);

        this._pendingPromise ??= new Promise(resolve => (this._pendingResolve = resolve));
        this._writeTimeout.schedule(() => {
            element.textContent = message;
            if (typeof duration === 'number') {
                this._clearTimeout.schedule(() => this.clear(), duration);
            }
            this._pendingResolve?.();
            this._pendingPromise = this._pendingResolve = undefined;
        }, ANNOUNCE_DELAY_DURATION);
        return this._pendingPromise;
    }

    /** Empties the live region. */
    clear(): void {
        if (this._element) this._element.textContent = '';
    }

    ngOnDestroy(): void {
        this._writeTimeout.cancel();
        this._clearTimeout.cancel();
        // Modals must not keep references to an element that is gone.
        const id = this._element?.id;
        if (id) {
            for (const modal of this._owningModals) {
                if (modal.isConnected) removeAriaReferencedId(modal, 'aria-owns', id);
            }
        }
        this._owningModals.clear();
        if (this._ownsElement) this._element?.remove();
        else this.clear();
        this._element = null;
        // We resolve the pending promise, so that nothing waits for an announcement that will never
        // be made.
        this._pendingResolve?.();
        this._pendingPromise = this._pendingResolve = undefined;
    }

    /** Creates the hidden live region at the end of the body. */
    private _createElement(): HTMLElement {
        // We remove live regions rendered on the server, which nothing references, but leave those
        // of other applications in the page.
        for (const stale of Array.from(
            this._document.querySelectorAll(`.${ELEMENT_CLASS}[data-server]`)
        )) {
            stale.remove();
        }

        const element = this._document.createElement('div');
        element.classList.add(ELEMENT_CLASS, 'dub-assistive-only');
        element.setAttribute('aria-atomic', 'true');
        element.setAttribute('aria-live', 'polite');
        element.id = this._idGenerator.nextId(ELEMENT_CLASS);
        if (!this._isBrowser) element.setAttribute('data-server', '');
        this._document.body.appendChild(element);
        return element;
    }

    /** Makes the live region part of every open modal, through `aria-owns`. */
    private _exposeToModals(id: string): void {
        // We first forget modals that have closed.
        for (const modal of this._owningModals) {
            if (!modal.isConnected) this._owningModals.delete(modal);
        }

        for (const modal of Array.from(this._document.querySelectorAll('[aria-modal="true"]'))) {
            // We skip a modal that already references the region without reading its attribute,
            // since announcements are frequent.
            if (this._owningModals.has(modal)) continue;
            addAriaReferencedId(modal, 'aria-owns', id);
            this._owningModals.add(modal);
        }
    }
}
