import {
    ComponentRef,
    ElementRef,
    EmbeddedViewRef,
    Injector,
    TemplateRef,
    Type,
    ViewContainerRef
} from '@angular/core';

/** A place a portal's content can be rendered into. */
export interface PortalOutlet {
    /** Renders a portal's content in the outlet, and returns what it created. */
    attach(portal: Portal<unknown>): unknown;

    /** Removes the content of the attached portal. */
    detach(): void;

    /** Removes the attached content, and the outlet with it, for good. */
    dispose(): void;

    /** Whether a portal is attached to the outlet. */
    hasAttached(): boolean;
}

/** A piece of UI that can be rendered somewhere other than where it is declared. */
export abstract class Portal<T> {
    /** Outlet the portal is attached to, or `null`. */
    private _attachedHost: PortalOutlet | null = null;

    /** Attaches the portal to an outlet, and returns what the outlet created. */
    attach(host: PortalOutlet): T {
        if (host == null) throw Error('Attempting to attach a portal to a null PortalOutlet');
        if (this.isAttached) throw Error('Portal is already attached to a host');
        if (host.hasAttached()) throw Error('Host already has a portal attached');

        this._attachedHost = host;

        try {
            return host.attach(this) as T;
        } catch (error) {
            // A failed attach would otherwise leave the portal reporting 
            // that it is attached to an outlet that holds nothing.
            this._attachedHost = null;
            throw error;
        }
    }

    /** Detaches the portal from its outlet. */
    detach(): void {
        const host = this._attachedHost;
        if (host == null) {
            throw Error('Attempting to detach a portal that is not attached to a host');
        }
        this._attachedHost = null;
        host.detach();
    }

    /** Whether the portal is attached to an outlet. */
    get isAttached(): boolean {
        return this._attachedHost != null;
    }

    /**
     * Records the outlet the portal is attached to, for an outlet that attaches it directly.
     * @docs-private
     */
    setAttachedHost(host: PortalOutlet | null): void {
        this._attachedHost = host;
    }

    /**
     * Gets the outlet the portal is attached to, so that another outlet can refuse it.
     * @docs-private
     */
    getAttachedHost(): PortalOutlet | null {
        return this._attachedHost;
    }
}

/** A portal that renders a component. */
export class ComponentPortal<T> extends Portal<ComponentRef<T>> {
    constructor(
        /** Component to render. */
        public component: Type<T>,

        /** View whose change detection the component joins. */
        public viewContainerRef?: ViewContainerRef | null,

        /** Element injector for the component. */
        public injector?: Injector | null
    ) {
        super();
    }
}

/** A portal that renders an embedded view from a template. */
export class TemplatePortal<C = unknown> extends Portal<EmbeddedViewRef<C>> {
    constructor(
        /** Template to render. */
        public templateRef: TemplateRef<C>,

        /** View container that creates and destroys the embedded view. */
        public viewContainerRef: ViewContainerRef,

        /** Context the template is rendered with. */
        public context?: C,

        /** Injector for the embedded view. */
        public injector?: Injector
    ) {
        super();
    }

    /** Element the template is declared on, for positioning content relative to it. */
    get origin(): ElementRef {
        return this.templateRef.elementRef;
    }
}
