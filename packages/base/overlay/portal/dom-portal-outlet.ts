import {
    ApplicationRef,
    ComponentRef,
    createComponent,
    EmbeddedViewRef,
    EnvironmentInjector,
    Injector
} from '@angular/core';
import { ComponentPortal, Portal, PortalOutlet, TemplatePortal } from './portal';

/** An outlet that renders portals into an element of the page. */
export class DomPortalOutlet implements PortalOutlet {
    /** Portal attached to the outlet, or `null`. */
    private _attached: Portal<unknown> | null = null;

    /** Function that destroys the attached content, or `null` when nothing is attached. */
    private _disposeFn: (() => void) | null = null;

    /** Whether the outlet has been disposed, after which it attaches nothing. */
    private _isDisposed = false;

    /** Creates an outlet in an element. */
    constructor(
        /** Element the content is rendered in. */
        public outletElement: Element,
        private readonly _appRef: ApplicationRef,
        private readonly _environmentInjector: EnvironmentInjector
    ) {}

    /** Renders a component portal in the outlet. */
    attach<T>(portal: ComponentPortal<T>): ComponentRef<T>;
    /** Renders a template portal in the outlet. */
    attach<C>(portal: TemplatePortal<C>): EmbeddedViewRef<C>;
    /** Renders a portal in the outlet, and returns what it created. */
    attach(portal: Portal<unknown>): unknown;
    attach(portal: Portal<unknown>): unknown {
        if (portal == null) throw Error('Must provide a portal to attach');
        if (this.hasAttached()) throw Error('Host already has a portal attached');
        if (this._isDisposed) throw Error('This PortalOutlet has already been disposed');
        // `Portal.attach` records this outlet before calling here.
        const current = portal.getAttachedHost();
        if (current != null && current !== this) {
            throw Error('Portal is already attached to another host');
        }
        if (portal instanceof ComponentPortal) return this._attachComponent(portal);
        if (portal instanceof TemplatePortal) return this._attachTemplate(portal);
        throw Error(
            'Attempting to attach an unknown Portal type. DomPortalOutlet accepts either ' +
                'a ComponentPortal or a TemplatePortal.'
        );
    }

    /** Destroys the attached content, and leaves the outlet empty for the next portal. */
    detach(): void {
        this._attached?.setAttachedHost(null);
        this._attached = null;
        this._disposeFn?.();
        this._disposeFn = null;
    }

    /** Destroys the attached content and removes `outletElement` from the page, for good. */
    dispose(): void {
        if (this.hasAttached()) this.detach();
        this.outletElement.remove();
        this._isDisposed = true;
    }

    /** Whether a portal is attached to the outlet. */
    hasAttached(): boolean {
        return this._attached !== null;
    }

    /** Creates a portal's component, and moves its host element into the outlet. */
    private _attachComponent<T>(portal: ComponentPortal<T>): ComponentRef<T> {
        let componentRef: ComponentRef<T>;
        if (portal.viewContainerRef) {
            componentRef = portal.viewContainerRef.createComponent(portal.component, {
                injector: portal.injector ?? portal.viewContainerRef.injector
            });
            this._disposeFn = () => componentRef.destroy();
        } else {
            // We take the environment from the portal's own injector, so that the component still
            // sees providers from a lazily loaded route or another child environment injector.
            const elementInjector = portal.injector ?? Injector.NULL;
            const environmentInjector = elementInjector.get(
                EnvironmentInjector,
                this._environmentInjector
            );

            componentRef = createComponent(portal.component, {
                elementInjector,
                environmentInjector
            });
            this._appRef.attachView(componentRef.hostView);
            this._disposeFn = () => {
                // A destroyed application has already torn the view down.
                if (!this._appRef.destroyed) {
                    this._appRef.detachView(componentRef.hostView);
                }
                componentRef.destroy();
            };
        }
        const hostElement: Element = componentRef.location.nativeElement;
        this.outletElement.appendChild(hostElement);
        // The teardown of a parent view removes only its own host element, so a component moved
        // here would outlive it.
        componentRef.onDestroy(() => hostElement.remove());
        // We don't run change detection here.
        this._setAttached(portal);
        return componentRef;
    }

    /** Creates a portal's embedded view, and moves its nodes into the outlet. */
    private _attachTemplate<C>(portal: TemplatePortal<C>): EmbeddedViewRef<C> {
        const viewContainer = portal.viewContainerRef;
        const viewRef = viewContainer.createEmbeddedView(
            portal.templateRef,
            portal.context,
            portal.injector ? { injector: portal.injector } : {}
        );
        // We move the nodes before change detection runs, so that a directive that reads 
        // the DOM in a lifecycle hook sees where it finally sits.
        for (const node of viewRef.rootNodes) this.outletElement.appendChild(node);
        // As with a component, nodes moved here would outlive the teardown of the view container
        // that owns them.
        viewRef.onDestroy(() => this._removeFromOutlet(viewRef.rootNodes));
        viewRef.detectChanges();
        this._disposeFn = () => {
            const index = viewContainer.indexOf(viewRef);
            if (index !== -1) viewContainer.remove(index);
        };
        this._setAttached(portal);
        return viewRef;
    }

    /** Removes the nodes that are still in the outlet, and leaves any moved elsewhere. */
    private _removeFromOutlet(nodes: readonly Node[]): void {
        for (const node of nodes) {
            if (node.parentNode === this.outletElement) node.parentNode.removeChild(node);
        }
    }

    /** Records a portal as attached, on the outlet and on the portal. */
    private _setAttached(portal: Portal<unknown>): void {
        portal.setAttachedHost(this);
        this._attached = portal;
    }
}
