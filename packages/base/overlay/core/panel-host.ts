import {
    afterNextRender,
    AfterRenderRef,
    ApplicationRef,
    ComponentRef,
    DOCUMENT,
    EmbeddedViewRef,
    EnvironmentInjector,
    Injector
} from '@angular/core';
import { Location } from '@angular/common';
import { IdGenerator } from '@durusu/base/a11y';
import { Direction, getDirection } from '@durusu/base/bidi';
import { Listeners, normalizeClasses } from '@durusu/base/utils';
import { DomPortalOutlet } from '../portal/dom-portal-outlet';
import { ComponentPortal, Portal, TemplatePortal } from '../portal/portal';
import { OverlaySizeConfig, Placement, PlacementHost, toCssLength } from '../position/placement';
import { ScrollPolicy } from '../scroll/scroll-policy';
import { BackdropRef } from './backdrop-ref';
import {
    KeydownScope,
    OverlayKeyboardDispatcher,
    OverlayOutsidePointerDispatcher
} from './dispatchers';
import { TopLayer } from './top-layer';

/** Returns the error for attaching content to a panel that has been disposed. */
export function getPanelDisposedError(): Error {
    return Error(
        '[durusu-panel-host] Cannot attach content to a panel that has been disposed. Create a ' +
            'new `PanelHost` for it.'
    );
}

/** Returns the error for attaching content to a panel that already has some. */
export function getPanelAlreadyAttachedError(): Error {
    return Error(
        '[durusu-panel-host] Cannot attach content to a panel that already has content. Detach ' +
            'it first.'
    );
}

/** Object that can be used to configure a `PanelHost`. */
export interface PanelHostOptions {
    /** Where the panel goes, and how it follows its anchor. */
    placement?: Placement | undefined;
    /** Classes on the panel while content is attached. */
    panelClass?: string | readonly string[] | undefined;
    /** Classes on the backdrop. Without any, the panel has no backdrop. */
    backdropClass?: readonly string[] | undefined;
    /** CSS custom properties on the panel and its backdrop while content is attached. */
    properties?: Readonly<Record<string, string>> | undefined;
    /** Whether motion is off, read each time the backdrop shows or leaves. */
    animationsDisabled?: (() => boolean) | undefined;
    /** Sizes of the panel. */
    size?: OverlaySizeConfig | undefined;
    /** Direction of the panel, fixed or read each time it is placed. Defaults to its anchor's. */
    direction?: Direction | (() => Direction) | undefined;
    /** Whether the page and the panels beneath go out of reach while content is attached. */
    modal?: boolean | undefined;
    /** Where the keys the panel receives come from. Defaults to `'page'`. */
    keydownScope?: KeydownScope | undefined;
    /** Whether the panel is disposed when the user goes to another page of the application. */
    disposeOnNavigation?: boolean | undefined;
    /** What the panel does about the page scrolling while content is attached. */
    scroll?: ScrollPolicy | undefined;
    /** The element the panel is anchored to, read at each attach. */
    anchor?: (() => Element | null) | undefined;
}

/** One panel, a single element in the top layer while content is attached. */
export class PanelHost implements PlacementHost {
    /** The panel element. */
    readonly element: HTMLElement;
    /** Listeners for clicks on the backdrop. */
    readonly backdropClicks = new Listeners<MouseEvent>();
    /** Listeners called once content has been detached. */
    readonly detachments = new Listeners<void>();
    /** Listeners for the keys pressed while this panel is the topmost one that listens. */
    readonly keydownEvents = new Listeners<KeyboardEvent>();
    /** Listeners for the presses that land outside this panel. */
    readonly outsidePointerEvents = new Listeners<MouseEvent>();

    private readonly _outlet: DomPortalOutlet;
    private readonly _topLayer: TopLayer;
    private readonly _keyboard: OverlayKeyboardDispatcher;
    private readonly _pointer: OverlayOutsidePointerDispatcher;
    private readonly _document: Document;
    private readonly _location: Location | null;
    private readonly _injector: Injector;
    private readonly _placement: Placement | undefined;
    private _size: OverlaySizeConfig;
    private readonly _direction: Direction | (() => Direction);
    private _backdrop: BackdropRef | null = null;
    /** Stops watching for the navigations that dispose the panel. */
    private _unwatchNavigation: (() => void) | undefined;
    /** The render callback that places the panel once its content has rendered. */
    private _afterRender: AfterRenderRef | undefined;
    /** Watches the detached panel, to take it out of the page once its content has gone. */
    private _emptied: MutationObserver | undefined;
    private _disposed = false;

    constructor(
        injector: Injector,
        private readonly _options: PanelHostOptions = {}
    ) {
        this._injector = injector;
        this._topLayer = injector.get(TopLayer);
        this._keyboard = injector.get(OverlayKeyboardDispatcher);
        this._pointer = injector.get(OverlayOutsidePointerDispatcher);
        this._document = injector.get(DOCUMENT);
        this._location = injector.get(Location, null, { optional: true });
        this._placement = _options.placement;
        this._size = { ..._options.size };
        this._direction =
            _options.direction ?? (() => getDirection(_options.anchor?.() ?? this._document.body));
        this.element = this._topLayer.createPanel(injector.get(IdGenerator).nextId('dub-overlay'));
        this._outlet = new DomPortalOutlet(
            this.element,
            injector.get(ApplicationRef),
            injector.get(EnvironmentInjector)
        );
    }

    /** Where the keys the panel receives come from. */
    get keydownScope(): KeydownScope | undefined {
        return this._options.keydownScope;
    }

    /** The configured sizes. */
    get size(): OverlaySizeConfig {
        return this._size;
    }

    /** The backdrop element, while there is one. */
    get backdropElement(): HTMLElement | null {
        return this._backdrop?.element ?? null;
    }

    /** Attaches a component, and shows the panel. */
    attach<T>(portal: ComponentPortal<T>): ComponentRef<T>;
    /** Attaches a template, and shows the panel. */
    attach<C>(portal: TemplatePortal<C>): EmbeddedViewRef<C>;
    /** Attaches a portal, and shows the panel. */
    attach(portal: Portal<unknown>): unknown;
    attach(portal: Portal<unknown>): unknown {
        // We throw rather than return nothing, to keep the declared return types true.
        if (this._disposed) throw getPanelDisposedError();
        // Refused before anything changes, so a second attach cannot replace the backdrop of the first.
        if (this.hasAttached()) throw getPanelAlreadyAttachedError();
        this._emptied?.disconnect();

        // The panel is mounted and classed before the content renders,
        // since a panel class that sets the panel's resting state must be there for its first style.
        const anchor = this._options.anchor?.() ?? null;
        this._toggleClasses(this.element, this._options.panelClass, true);
        this._writeProperties(this.element, true);
        this._writeSize();
        this._writeDirection();
        // The backdrop goes first, so that the panel mounts and shows over it.
        if (this._options.backdropClass?.length) this._attachBackdrop(anchor);
        this._topLayer.mount(this.element, anchor);

        let result: unknown;
        try {
            result = this._outlet.attach(portal as ComponentPortal<unknown>);
        } catch (error) {
            // Content that fails as it is created must not leave a backdrop over the page.
            this._backdrop?.dispose();
            this._backdrop = null;
            this._toggleClasses(this.element, this._options.panelClass, false);
            this._writeProperties(this.element, false);
            this._topLayer.hide(this.element);
            this.element.remove();
            throw error;
        }
        this.element.style.removeProperty('pointer-events');
        this._topLayer.show(this.element);
        this._placement?.attach(this);
        this._options.scroll?.enable(this);

        // Placed once its content has rendered, since where it goes depends on its size.
        this._afterRender?.destroy();
        this._afterRender = afterNextRender(
            () => {
                if (this.hasAttached()) this.updatePosition();
            },
            { injector: this._injector }
        );

        this._keyboard.add(this);
        this._pointer.add(this);
        if (this._options.modal) this._topLayer.acquire(this.element);
        if (this._options.disposeOnNavigation && this._location) {
            this._unwatchNavigation = watchNavigation(this._location, () => this.dispose());
        }

        // Content in a view container outside the panel can be destroyed without this class.
        const view = result as { onDestroy?: (callback: () => void) => void } | null;
        if (typeof view?.onDestroy === 'function') {
            view.onDestroy(() => {
                if (this.hasAttached()) void Promise.resolve().then(() => this.detach());
            });
        }

        return result;
    }

    /** Detaches the content, and hides the panel. */
    detach(): void {
        if (!this.hasAttached()) return;
        this._unregister();
        this.detachBackdrop();
        // On its way out the panel takes no pointer input.
        this.element.style.setProperty('pointer-events', 'none');
        this._placement?.detach();
        this._outlet.detach();
        this._removeWhenEmpty();
        // Last, so that a listener that attaches again at once keeps the registration it makes.
        this.detachments.emit();
    }

    /** Removes the panel, its backdrop and its listeners for good. */
    dispose(): void {
        if (this._disposed) return;
        const wasAttached = this.hasAttached();
        this._unregister();
        this._placement?.dispose();
        this._backdrop?.dispose();
        this._backdrop = null;
        this._afterRender?.destroy();
        this._emptied?.disconnect();
        this._topLayer.hide(this.element);
        // Removes the element too.
        this._outlet.dispose();
        if (wasAttached) this.detachments.emit();
        this.backdropClicks.clear();
        this.detachments.clear();
        this.keydownEvents.clear();
        this.outsidePointerEvents.clear();
        this._disposed = true;
    }

    /** Whether content is attached. */
    hasAttached(): boolean {
        return this._outlet.hasAttached();
    }

    /** Places the panel again, from where its anchor is now. */
    updatePosition(): void {
        this._placement?.apply();
    }

    /** Changes the panel's sizes. Sizes left out keep their values. */
    updateSize(size: OverlaySizeConfig): void {
        this._size = { ...this._size, ...size };
        this._writeSize();
    }

    /** Gets the panel's direction. */
    getDirection(): Direction {
        const direction = this._direction;
        return typeof direction === 'string' ? direction : direction();
    }

    /** Fades the backdrop out ahead of the panel, for an exit in stages. */
    detachBackdrop(): void {
        const backdrop = this._backdrop;
        // Cleared either way, since a fading backdrop removes itself.
        this._backdrop = null;
        if (this._motionOff()) backdrop?.dispose();
        else backdrop?.detach();
    }

    /**
     * Gives the page back as the exit starts, so that a click or a key during the exit reaches the page,
     * or the modal panel beneath. The scroll stays locked until the panel has gone,
     * so that nothing shifts under it. For an exit that is not rewound.
     */
    releasePage(): void {
        if (this._options.modal) this._topLayer.release(this.element);
        this._keyboard.remove(this);
        this._pointer.remove(this);
    }

    /** Whether motion is off for the backdrop. */
    private _motionOff(): boolean {
        return this._options.animationsDisabled?.() ?? false;
    }

    /** Gives the page back, stops the scroll policy, and stops routing events to the panel. */
    private _unregister(): void {
        if (this._options.modal) this._topLayer.release(this.element);
        this._options.scroll?.disable();
        this._keyboard.remove(this);
        this._pointer.remove(this);
        this._unwatchNavigation?.();
        this._unwatchNavigation = undefined;
    }

    private _attachBackdrop(anchor: Element | null): void {
        this._backdrop?.dispose();
        const backdrop = new BackdropRef(this._document, event => this.backdropClicks.emit(event));
        this._backdrop = backdrop;
        this._toggleClasses(backdrop.element, this._options.backdropClass, true);
        this._writeProperties(backdrop.element, true);
        this._topLayer.mount(backdrop.element, anchor);
        this._topLayer.show(backdrop.element);
        backdrop.show(!this._motionOff());
    }

    /** Takes the panel out of the top layer and the page once its content has gone. */
    private _removeWhenEmpty(): void {
        const remove = () => {
            if (this.hasAttached() || this.element.children.length > 0) return;
            this._emptied?.disconnect();
            this._toggleClasses(this.element, this._options.panelClass, false);
            this._writeProperties(this.element, false);
            this._topLayer.hide(this.element);
            this.element.remove();
        };
        remove();
        if (this.element.isConnected && typeof MutationObserver !== 'undefined') {
            this._emptied ??= new MutationObserver(remove);
            this._emptied.observe(this.element, { childList: true });
        }
    }

    private _writeDirection(): void {
        this.element.setAttribute('dir', this.getDirection());
    }

    private _writeSize(): void {
        const style = this.element.style;
        const size = this._size;
        const write = (property: string, value: number | string | undefined) => {
            const css = toCssLength(value);
            if (css) style.setProperty(property, css);
            else style.removeProperty(property);
        };
        write('width', size.width);
        write('height', size.height);
        write('min-width', size.minWidth);
        write('min-height', size.minHeight);
        write('max-width', size.maxWidth);
        write('max-height', size.maxHeight);
    }

    /** Writes the configured custom properties on an element, or removes them. */
    private _writeProperties(element: HTMLElement, write: boolean): void {
        for (const [name, value] of Object.entries(this._options.properties ?? {})) {
            if (write) element.style.setProperty(name, value);
            else element.style.removeProperty(name);
        }
    }

    private _toggleClasses(
        element: HTMLElement,
        classes: string | readonly string[] | undefined,
        add: boolean
    ): void {
        const list = normalizeClasses(classes);
        if (!list.length) return;
        if (add) element.classList.add(...list);
        else element.classList.remove(...list);
    }
}

/**
 * Calls a function when the user goes through the browser's history, or a router takes them to
 * another path. A change of the query or the fragment alone stays on the page.
 */
function watchNavigation(location: Location, navigated: () => void): () => void {
    const path = () => location.path().replace(/\?.*$/, '');
    const opened = path();
    const history = location.subscribe(navigated);
    const stopUrl = location.onUrlChange(() => {
        if (path() !== opened) navigated();
    });
    return () => {
        history.unsubscribe();
        stopUrl();
    };
}
