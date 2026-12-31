import {
    afterNextRender,
    ComponentRef,
    effect,
    Injector,
    Signal,
    TemplateRef,
    Type,
    untracked,
    ViewContainerRef
} from '@angular/core';
import { containsPierceShadowDom, getEventTarget, Platform } from '@durusu/base/platform';
import { MotionService, TransitionPhase } from '@durusu/base/motion';
import { OverlayAnimationConfig, OverlayAnimationController } from '../overlay-animation';
import { PANEL_LEAVING_CLASS } from '../core/top-layer';
import { createCachedPanel, CachedPanel } from './create-panel';
import { PanelConfig, PanelRef } from './panel-config';

/** Returns the error for opening a connected panel that has been disposed. */
export function getConnectedPanelDisposedError(): Error {
    return Error(
        '[durusu-connected-panel] Cannot open a panel that has been disposed. Create a new ' +
            '`ConnectedPanel` for it.'
    );
}

/** Object that can be used to configure how a `ConnectedPanel` is dismissed. */
export interface LightDismissConfig {
    /** Whether a click on the backdrop dismisses the panel, when it has one. */
    backdrop?: boolean;
    /** Whether a press outside the panel dismisses it. Defaults to `false`. */
    outsidePointer?: boolean;
    /**
     * Elements whose presses never dismiss the panel,
     * such as the field it is connected to, or a toggle.
     */
    exclude?: () => Iterable<HTMLElement | null | undefined>;
    /** Closes the panel, as its host does. */
    onDismiss: () => void;
}

/** Possible contents of a panel, a template rendered at each open, or a component. */
export type PanelContent =
    | { template: () => TemplateRef<unknown>; viewContainer: ViewContainerRef }
    | { component: () => Type<unknown>; injector?: Injector; viewContainer?: ViewContainerRef };

/** Object that can be used to configure a `ConnectedPanel`. */
export interface ConnectedPanelConfig extends Pick<
    OverlayAnimationConfig,
    'transitionProperty' | 'enterFallbackDuration' | 'exitFallbackDuration' | 'onEnter' | 'onOpened'
> {
    /** The injector the panel, and the render callback of its entry, come from. */
    injector: Injector;
    /** Whether the panel runs in a browser. Defaults to what the platform says. */
    isBrowser?: boolean | undefined;
    /** Whether motion is off so each phase ends at once. Defaults to the page's motion state. */
    animationsDisabled?: (() => boolean) | undefined;
    /** Selector of the animated element inside the panel. */
    panelSelector: string;
    /** What the panel renders. */
    content: PanelContent;
    /** Builds the panel's config when the panel is created, or created again. */
    buildConfig: () => PanelConfig;
    /** How the panel is dismissed. */
    lightDismiss?: LightDismissConfig | undefined;
    /**
     * Called right after the content attaches, before the entry is scheduled,
     * with the component's reference, or `null` for a template.
     */
    onAttach?: ((componentRef: ComponentRef<unknown> | null) => void) | undefined;
    /**
     * Whether the kept panel must be created again at the next open,
     * besides when a `responsive` has flipped.
     */
    isStale?: (() => boolean) | undefined;
    /**
     * Input of the component content that receives the animation phase, for the panel's lifetime.
     */
    phaseInput?: string | undefined;
    /** Called once each time the panel is created. */
    onCreate?:
        ((panelRef: PanelRef, onCurrentStop: (stop: () => void) => void) => void) | undefined;
    /** Called once the exit has finished and the content is detached. */
    onClosed?: (() => void) | undefined;
    /** Whether the panel is created again at each open, as menus at the pointer need. */
    recreateOnOpen?: boolean | undefined;
}

/** One animated panel connected to its host. */
export class ConnectedPanel {
    private _cachedPanel: CachedPanel | null = null;
    private _componentRef: ComponentRef<unknown> | null = null;
    private _disposed = false;
    /** Stops for the current panel, run before it is created again or disposed. */
    private _currentStops: (() => void)[] = [];
    /** Stops for the current open, run each time the cycle finishes. */
    private _contentStops: (() => void)[] = [];
    private readonly _animation: OverlayAnimationController;
    private readonly _isBrowser: boolean;
    private readonly _motionOff: () => boolean;
    private _isOpen = false;
    /** Number of the current open, which tells stale render callbacks apart. */
    private _openCycle = 0;

    constructor(private readonly _config: ConnectedPanelConfig) {
        const motion = _config.injector.get(MotionService);
        this._isBrowser = _config.isBrowser ?? _config.injector.get(Platform).isBrowser;
        this._motionOff = _config.animationsDisabled ?? (() => motion.disabled());
        this._animation = new OverlayAnimationController({
            host: () =>
                (this.panelElement?.querySelector(_config.panelSelector) as HTMLElement | null) ??
                null,
            isBrowser: this._isBrowser,
            animationsDisabled: this._motionOff,
            transitionProperty: _config.transitionProperty,
            enterFallbackDuration: _config.enterFallbackDuration,
            exitFallbackDuration: _config.exitFallbackDuration,
            onEnter: _config.onEnter,
            onOpened: _config.onOpened,
            onClosed: () => this._finalize()
        });
    }

    /** The animation phase, to bind the host's classes and ARIA state to. */
    get animationState(): Signal<TransitionPhase> {
        return this._animation.state;
    }

    /** The panel element, to query the attached content. */
    get panelElement(): HTMLElement | null {
        return this._cachedPanel?.panelRef.panelElement ?? null;
    }

    /** The live handle to the panel, or `null` before the first open and after dispose. */
    get panelRef(): PanelRef | null {
        return this._cachedPanel?.panelRef ?? null;
    }

    /** The attached component, or `null` for template content. */
    get componentRef(): ComponentRef<unknown> | null {
        return this._componentRef;
    }

    /** Whether the panel is open, with its content attached and its cycle has not finished. */
    get isOpen(): boolean {
        return this._isOpen;
    }

    /**
     * Opens the panel, or rewinds its exit while it closes. Untracked,
     * since an effect may be what opens it, and rendering the content creates effects of its own.
     */
    open(options?: { width?: number; afterRender?: () => void }): void {
        untracked(() => this._open(options));
    }

    private _open(options?: { width?: number; afterRender?: () => void }): void {
        if (this._isOpen) {
            if (this._animation.state() !== 'closing') return;
            if (!this._config.recreateOnOpen) {
                // The panel is kept and its content has not changed, so we rewind the exit.
                this._animation.cancelClose();
                this.panelElement?.classList.remove(PANEL_LEAVING_CLASS);
                return;
            }
            // A panel created again at each open finishes the exit, so that the new cycle starts clean.
            this._finalize();
        }

        // Created again before it is marked open,
        // so that a detach while the old one is torn down  the panel closed.
        if (this._config.recreateOnOpen) this._dropPanel();
        this._isOpen = true;
        const cycle = ++this._openCycle;

        // Reset before the content attaches,
        // so that it mounts in its closed state from the first paint.
        this._animation.reset();
        try {
            const panel = this._ensurePanel();
            if (options?.width != null) panel.updateWidth(options.width);
            this._attachContent(panel);
        } catch (error) {
            // A failed open leaves the panel closed, so that the next open can try again.
            this._isOpen = false;
            this._animation.forceClose();
            for (const stop of this._contentStops) stop();
            this._contentStops = [];
            this._componentRef = null;
            throw error;
        }
        afterNextRender(
            () => {
                // A cycle that closed or was replaced before this render has nothing to enter.
                if (cycle !== this._openCycle || !this._isOpen) return;
                this._animation.enter();
                options?.afterRender?.();
            },
            { injector: this._config.injector }
        );
    }

    /** Starts the exit. */
    close(): void {
        if (!this._isOpen) return;
        this._animation.startClose();
        // On its way out the panel takes no pointer input,
        // since a click on it would act on content is leaving.
        if (this._animation.state() === 'closing') {
            this.panelElement?.classList.add(PANEL_LEAVING_CLASS);
        }
    }

    /** Tears the panel down for good. Call it from the host's `ngOnDestroy`. */
    dispose(): void {
        this._disposed = true;
        this._animation.destroy();
        this._dropPanel();
    }

    /** Attaches the configured content, and keeps the component's reference when there is one. */
    private _attachContent(panel: CachedPanel): void {
        const content = this._config.content;
        if ('template' in content) {
            panel.attachTemplate(content.template(), content.viewContainer);
        } else {
            this._componentRef = panel.attachComponent(content.component(), {
                injector: content.injector ?? null,
                viewContainerRef: content.viewContainer ?? null
            });
        }
        this._config.onAttach?.(this._componentRef);
        this._wirePhaseInput();
    }

    /** Passes the animation phase to the component content for this open. */
    private _wirePhaseInput(): void {
        const name = this._config.phaseInput;
        const ref = this._componentRef;
        if (!name || !ref) return;
        const phase = effect(() => ref.setInput(name, this._animation.state()), {
            injector: this._config.injector
        });
        this._contentStops.push(() => phase.destroy());
    }

    /** Gets the kept panel, creating it the first time it is needed with its listeners. */
    private _ensurePanel(): CachedPanel {
        if (this._disposed) throw getConnectedPanelDisposedError();
        // A `responsive` breakpoint that flipped,
        // or a change the caller reports that the kept panel was not built for, needs a new panel.
        if (this._cachedPanel && (this._cachedPanel.modeStale() || this._config.isStale?.())) {
            this._dropPanel();
        }
        if (this._cachedPanel) return this._cachedPanel;
        const cachedPanel = createCachedPanel(
            this._config.injector,
            this._isBrowser,
            this._config.buildConfig(),
            // The backdrop shows and leaves with the panel, and at once with motion off.
            this._motionOff
        );
        this._cachedPanel = cachedPanel;
        const panelRef = cachedPanel.panelRef;
        const onCurrentStop = (stop: () => void) => this._currentStops.push(stop);

        // A detach from outside, such as closing on scroll, finishes the cycle once.
        onCurrentStop(panelRef.detachments.listen(() => this._finalize()));
        this._wireLightDismiss(panelRef, onCurrentStop);
        this._config.onCreate?.(panelRef, onCurrentStop);
        return cachedPanel;
    }

    /** Runs the current panel's stops, and disposes it. */
    private _dropPanel(): void {
        for (const stop of this._contentStops) stop();
        this._contentStops = [];
        for (const stop of this._currentStops) stop();
        this._currentStops = [];
        this._cachedPanel?.dispose();
        this._cachedPanel = null;
        this._componentRef = null;
    }

    /** Listens for the backdrop clicks and outside presses that dismiss the panel. */
    private _wireLightDismiss(panelRef: PanelRef, onCurrentStop: (stop: () => void) => void): void {
        const dismiss = this._config.lightDismiss;
        if (!dismiss) return;
        if (dismiss.backdrop !== false) {
            onCurrentStop(panelRef.backdropClicks.listen(() => dismiss.onDismiss()));
        }
        if (dismiss.outsidePointer) {
            onCurrentStop(
                panelRef.outsidePointerEvents.listen(event => {
                    // Shadow roots are pierced both ways,
                    // since the excluded element may sit inside
                    // a shadow root, or own one the press landed in.
                    const target = getEventTarget<Node>(event);
                    if (target) {
                        for (const excluded of dismiss.exclude?.() ?? []) {
                            if (excluded && containsPierceShadowDom(excluded, target)) return;
                        }
                    }
                    dismiss.onDismiss();
                })
            );
        }
    }

    /** Finishes the cycle, which detaches the content and calls `onClosed`, once. */
    private _finalize(): void {
        // Runs from the end of the exit and from a detach, and only the first counts.
        if (!this._isOpen) return;
        // Cleared before `forceClose`, which calls `onClosed`,
        // which comes back here, and the guard above is what ends that.
        this._isOpen = false;
        // A detach from outside skips the exit, so the phase is forced closed.
        this._animation.forceClose();
        for (const stop of this._contentStops) stop();
        this._contentStops = [];
        // The panel element is reused by the next open.
        this.panelElement?.classList.remove(PANEL_LEAVING_CLASS);
        this._cachedPanel?.detach();
        this._componentRef = null;
        this._config.onClosed?.();
    }
}
