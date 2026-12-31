import { DestroyRef, DOCUMENT, inject, Service } from '@angular/core';
import { Platform } from '@durusu/base/platform';
import { StylesRegistry } from '@durusu/base/utils';
import { BACKDROP_CLASS, BACKDROP_COVERED_CLASS } from './backdrop-ref';
import { _OverlayStylesLoader } from './overlay-styles-loader';

/** Class on every panel the overlay creates. */
export const PANEL_CLASS = 'dub-overlay__panel';

/** Class on a panel while its exit runs. It takes no pointer input meanwhile. */
export const PANEL_LEAVING_CLASS = `${PANEL_CLASS}--leaving`;

/**
 * Attribute that marks a layer outside the overlays which stays usable while a modal panel is open,
 * as a stack of notifications does.
 */
export const MODELESS_ATTRIBUTE = 'data-dub-modeless';

/** Whether a node is in a layer that stays usable above every panel. */
export function isInModelessLayer(node: Node | null): boolean {
    const element = isHTMLElement(node) ? node : (node?.parentElement ?? null);
    return !!element?.closest(`[${MODELESS_ATTRIBUTE}]`);
}

/**
 * Attribute on a panel or backdrop created while rendering on the server, which the browser
 * removes.
 */
const SERVER_ATTRIBUTE = 'data-dub-server';

/**
 * Service that says where panels live, and makes the page out of reach while one of them is modal.
 */
@Service()
export class TopLayer {
    private readonly _document = inject(DOCUMENT);
    private readonly _platform = inject(Platform);
    private readonly _styles = inject(StylesRegistry);
    /** The modal panels, oldest first. Only the last one is usable. */
    private readonly _modals: HTMLElement[] = [];
    /** The elements this service made inert, so that it gives back exactly those. */
    private _inerted: HTMLElement[] = [];
    /** The backdrops this service faded out under the top modal panel's own. */
    private _covered: HTMLElement[] = [];
    /** The layers kept above every panel. */
    private readonly _onTop = new Set<HTMLElement>();
    /** Every element mounted, a fading backdrop too, so that the app's end takes them all out. */
    private readonly _mounted = new Set<HTMLElement>();
    /** Whether the panels a server render left behind have been removed. */
    private _cleanedServerPanels = false;

    constructor() {
        // Panels and backdrops a server render left in the page would otherwise stay until the
        // first panel opens.
        if (this._platform.isBrowser) this._sweepServerLeftovers();
        // An element made fullscreen covers what was already in the top layer.
        const onFullscreen = () => this._raiseOnTop();
        this._document.addEventListener('fullscreenchange', onFullscreen);
        inject(DestroyRef).onDestroy(() => {
            this._document.removeEventListener('fullscreenchange', onFullscreen);
            this._modals.length = 0;
            this._onTop.clear();
            this._restore();
            for (const element of this._mounted) {
                this.hide(element);
                element.remove();
            }
            this._mounted.clear();
        });
    }

    /** Whether panels are shown in the top layer, which needs the Popover API. */
    get supported(): boolean {
        const element = this._document.defaultView?.HTMLElement?.prototype as
            (HTMLElement & { showPopover?: unknown }) | undefined;
        return this._platform.isBrowser && typeof element?.showPopover === 'function';
    }

    /** Creates a panel element, mounted nowhere yet. */
    createPanel(id: string): HTMLElement {
        this._styles.register(_OverlayStylesLoader);
        this._removeServerPanels();
        const panel = this._document.createElement('div');
        panel.id = id;
        panel.classList.add(PANEL_CLASS);
        if (!this._platform.isBrowser) panel.setAttribute(SERVER_ATTRIBUTE, '');
        return panel;
    }

    /** Mounts a panel, or a backdrop, last in its parent. */
    mount(element: HTMLElement, anchor?: Element | null): void {
        const parent = (anchor && openModalDialog(anchor)) || this._document.body;
        if (!this._platform.isBrowser) element.setAttribute(SERVER_ATTRIBUTE, '');
        if (element.parentNode !== parent || element.nextSibling) parent.appendChild(element);
        for (const mounted of this._mounted) {
            if (!mounted.isConnected) this._mounted.delete(mounted);
        }
        this._mounted.add(element);
    }

    /** Shows an element in the top layer as a manual popover, which only the overlay dismisses. */
    show(element: HTMLElement): void {
        if (!this.supported) return;
        this._raise(element);
        this._raiseOnTop(element);
    }

    /**
     * Keeps an element above every panel, in the top layer,
     * and returns the function that lets it go.
     */
    keepOnTop(element: HTMLElement): () => void {
        this._onTop.add(element);
        if (this.supported) this._raise(element);
        return () => {
            this._onTop.delete(element);
            this.hide(element);
            element.removeAttribute('popover');
        };
    }

    /** Takes an element out of the top layer. */
    hide(element: HTMLElement): void {
        const popover = element as HTMLElement & { hidePopover?: () => void };
        if (typeof popover.hidePopover !== 'function' || !popover.hasAttribute('popover')) return;
        try {
            popover.hidePopover();
        } catch {
            // Already hidden, or no longer in the page.
        }
    }

    /** Makes a panel the modal one, which puts the rest of the page out of reach. */
    acquire(panel: HTMLElement): void {
        if (!this._platform.isBrowser) return;
        if (!this._modals.includes(panel)) this._modals.push(panel);
        this._apply();
    }

    /** Releases a modal panel, which gives back the one beneath it, or the page. */
    release(panel: HTMLElement): void {
        if (!this._platform.isBrowser) return;
        const index = this._modals.indexOf(panel);
        if (index === -1) return;
        this._modals.splice(index, 1);
        this._apply();
    }

    /** Puts the layers kept on top back above what was just shown. */
    private _raiseOnTop(shown?: HTMLElement): void {
        if (!this.supported) return;
        for (const layer of this._onTop) {
            if (layer !== shown && layer.isConnected) this._raise(layer);
        }
    }

    /** Shows an element in the top layer again, on top, since the top layer stacks by showing. */
    private _raise(element: HTMLElement): void {
        const popover = element as HTMLElement & { showPopover(): void; hidePopover(): void };
        const focused = this._document.activeElement;
        if (!popover.hasAttribute('popover')) popover.setAttribute('popover', 'manual');
        try {
            if (popover.matches(':popover-open')) popover.hidePopover();
        } catch {
            // Not showing.
        }
        try {
            popover.showPopover();
        } catch {
            // No longer in the page, so there is nothing to show.
        }
        // Showing again loses the focus inside, so it is put back.
        if (isHTMLElement(focused) && element.contains(focused)) {
            focused.focus({ preventScroll: true });
        }
    }

    /** Works out again what is out of reach under the top modal panel. */
    private _apply(): void {
        this._restore();
        const top = this._modals.slice(-1)[0];
        if (!top) return;
        const parent = top.parentElement;
        if (!parent) return;
        const children = Array.from(parent.children);
        // The top panel's own backdrop is the last one before it.
        // Those under it fade out, so that a stack of modal panels dims the page once.
        const index = children.indexOf(top);
        const own = children
            .slice(0, index)
            .reverse()
            .find(child => child.classList.contains(BACKDROP_CLASS));
        for (const child of children.slice(0, own ? children.indexOf(own) : 0)) {
            if (!isHTMLElement(child) || !child.classList.contains(BACKDROP_CLASS)) continue;
            child.classList.add(BACKDROP_COVERED_CLASS);
            this._covered.push(child);
        }
        let afterTop = false;
        for (const child of children) {
            if (child === top) {
                afterTop = true;
                continue;
            }
            if (!isHTMLElement(child) || child.inert) continue;
            // A panel after the top one was opened from it, and stays usable.
            if (afterTop && child.classList.contains(PANEL_CLASS)) continue;
            // Backdrops only take clicks, and the top one covers the rest.
            if (child.classList.contains(BACKDROP_CLASS)) continue;
            if (
                child.nodeName === 'SCRIPT' ||
                child.nodeName === 'STYLE' ||
                child.hasAttribute('aria-live') ||
                child.hasAttribute(MODELESS_ATTRIBUTE)
            ) {
                continue;
            }
            child.inert = true;
            this._inerted.push(child);
        }
        // Browsers only move focus out of content that turned inert at the next rendering update.
        const active = this._document.activeElement;
        if (isHTMLElement(active) && active.closest('[inert]')) active.blur();
    }

    /** Gives back what this service made inert, and the backdrops it faded out. */
    private _restore(): void {
        for (const element of this._inerted) element.inert = false;
        this._inerted = [];
        for (const backdrop of this._covered) backdrop.classList.remove(BACKDROP_COVERED_CLASS);
        this._covered = [];
    }

    /** Removes the panels a server render left behind, once. */
    private _removeServerPanels(): void {
        if (this._cleanedServerPanels || !this._platform.isBrowser) return;
        this._cleanedServerPanels = true;
        this._sweepServerLeftovers();
    }

    /** Removes every panel and backdrop marked as made on the server. */
    private _sweepServerLeftovers(): void {
        for (const stale of Array.from(
            this._document.querySelectorAll(
                `.${PANEL_CLASS}[${SERVER_ATTRIBUTE}], .${BACKDROP_CLASS}[${SERVER_ATTRIBUTE}]`
            )
        )) {
            stale.remove();
        }
    }
}

/** Whether a node is an HTML element. */
function isHTMLElement(node: unknown): node is HTMLElement {
    return !!node && (node as Node).nodeType === 1;
}

/** Gets the open native modal `<dialog>` an element sits in. */
function openModalDialog(element: Element): HTMLElement | null {
    const dialog = element.closest('dialog');
    if (!dialog || !(dialog as HTMLDialogElement).open) return null;
    try {
        return dialog.matches(':modal') ? (dialog as HTMLElement) : null;
    } catch {
        // A browser that does not know `:modal` has no native modality to escape.
        return null;
    }
}
