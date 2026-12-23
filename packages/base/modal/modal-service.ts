import { DOCUMENT, ElementRef, inject, Injector, Service, TemplateRef, Type } from '@angular/core';
import { getDirection } from '@durusu/base/bidi';
import { IdGenerator, isEscapeDismissal, isFocusStranded } from '@durusu/base/a11y';
import {
    ConnectedPanel,
    PANEL_CLASS,
    PANEL_LEAVING_CLASS,
    PanelConfig
} from '@durusu/base/overlay';
import { isHtmlElement, isNode, Platform } from '@durusu/base/platform';
import { MODAL_SETTINGS, ModalContainer, ModalSettings } from './modal-container';
import { ModalCanDismiss, ModalRef, provideModalData } from './modal-ref';

/** A kind of modal, the container it renders in, and the panel it sits in. */
export interface ModalSurface {
    /** Prefix of its modals' IDs. */
    readonly name: string;
    /** The component its content renders in, which extends `ModalContainer`. */
    readonly container: Type<ModalContainer>;
    /** Selector, inside the container, of the element whose transition ends each phase. */
    readonly animated: string;
    /** The config of the panel the modal sits in, such as `modalPanel()`. */
    readonly pane: PanelConfig;
    /** Whether motion is off so each phase ends at once. Defaults to the page's motion state. */
    readonly animationsDisabled?: (() => boolean) | undefined;
}

/** Object that can be used to configure one modal, whatever its surface. */
export interface ModalOptions extends ModalSettings {
    /** Whether focus goes back to where it was at open, when the modal leaves it stranded. */
    restoreFocus: boolean;
    /** Whether Escape or a backdrop click may close the modal. Defaults to `true`. */
    canDismiss?: ModalCanDismiss | undefined;
    /**
     * Whether a backdrop click closes the modal, as Escape does. Defaults to `true`. With `false`
     * the click is refused, so that the modal is only ever closed on purpose.
     */
    closeOnBackdropClick?: boolean | undefined;
    /** Data for the content, `injectModalData()` in a component, `$implicit` in a template. */
    data?: unknown;
    /** Parent of the content's injector. */
    injector?: Injector | undefined;
}

/** Service that opens modals on any surface. */
@Service()
export class ModalService {
    private readonly _injector = inject(Injector);
    private readonly _document = inject(DOCUMENT);
    private readonly _isBrowser = inject(Platform).isBrowser;
    private readonly _ids = inject(IdGenerator);
    /**
     * The open modals, oldest first, each with the elements focus can go back to when it closes.
     */
    private readonly _open = new Map<{ readonly id: string; close(): void }, HTMLElement[]>();

    /** Opens content on a surface, and returns the modal's ref. */
    open<Result = unknown>(
        content: Type<unknown> | TemplateRef<unknown>,
        surface: ModalSurface,
        options: ModalOptions
    ): ModalRef<Result> {
        const parent = options.injector ?? this._injector;
        // Read before anything renders, since it is where the user was when they opened it. The
        // chains of the modals already open follow, so that focus still finds the page when this
        // one outlives the modal it opened from.
        const returnTo = this._isBrowser
            ? unique([
                  ...focusReturnChain(this._document),
                  ...[...this._open.values()].reverse().flat()
              ])
            : [];
        // The panel takes the direction of the element it opened from.
        const origin: Element =
            parent.get(ElementRef, null)?.nativeElement ??
            this._document.activeElement ??
            this._document.body;

        const ref = new ModalRef<Result>(
            this._ids.nextId(surface.name),
            options.canDismiss ?? true,
            () => {
                // The backdrop fades with the surface, not after it, and the page is usable
                // while they leave.
                panel.panelRef?.detachBackdrop();
                panel.panelRef?.releasePage();
                panel.close();
            }
        );

        ref._onRefused = () => containerOf(panel)?._refuse();

        const panel: ConnectedPanel = new ConnectedPanel({
            // The caller's injector, so that the panel takes the direction of where it opened.
            injector: parent,
            isBrowser: this._isBrowser,
            ...(surface.animationsDisabled
                ? { animationsDisabled: surface.animationsDisabled }
                : {}),
            panelSelector: surface.animated,
            content: {
                component: () => surface.container,
                injector: Injector.create({
                    parent,
                    providers: [
                        { provide: ModalRef, useValue: ref },
                        { provide: MODAL_SETTINGS, useValue: options },
                        provideModalData(options.data)
                    ]
                })
            },
            phaseInput: 'phase',
            buildConfig: () => ({ ...surface.pane, direction: () => getDirection(origin) }),
            lightDismiss: {
                onDismiss: () => {
                    if (options.closeOnBackdropClick === false) ref._onRefused?.();
                    else ref.dismiss();
                }
            },
            onCreate: (panelRef, onStop) =>
                onStop(
                    panelRef.keydowns.listen(event => {
                        if (!isEscapeDismissal(event)) return;
                        // The page stays in use beside a surface that is not modal, so Escape there
                        // is the page's, unless focus is inside.
                        if (options.modal === false && !isInside(panelRef.panelElement, event)) {
                            return;
                        }
                        event.preventDefault();
                        ref.dismiss();
                    })
                ),
            onAttach: componentRef => {
                componentRef?.setInput('content', content);
                componentRef?.setInput('settings', options);
            },
            onEnter: () => {
                ref._entered();
                containerOf(panel)?._focusInitial();
            },
            onOpened: () => ref._settled(),
            onClosed: () => {
                this._open.delete(ref);
                // Focus left in the modal that has gone is stranded.
                if (options.restoreFocus && isFocusStranded(this._document)) {
                    // We skip what has gone, or is going with a menu still fading out, and fall
                    // back to the modal now on top.
                    const target = returnTo.find(
                        element =>
                            element.isConnected &&
                            !element.closest(`.${PANEL_LEAVING_CLASS}`) &&
                            !element.closest('[inert]')
                    );
                    (target ?? this._top())?.focus();
                }
                // Out of the overlay's own teardown, which this may be inside.
                queueMicrotask(() => panel.dispose());
                ref._closed();
            }
        });

        this._open.set(ref, returnTo);
        try {
            panel.open();
        } catch (error) {
            // A modal that failed to open is not one to close later.
            this._open.delete(ref);
            panel.dispose();
            throw error;
        }
        return ref;
    }

    /** Closes every open modal, on every surface, as on signing out. */
    closeAll(): void {
        // Newest first, so that each one gives focus back to the one beneath it, as Escape would.
        for (const ref of [...this._open.keys()].reverse()) ref.close();
    }

    /** Gets the element of the modal on top. */
    private _top(): HTMLElement | null {
        const top = [...this._open.keys()].slice(-1)[0];
        return top ? this._document.getElementById(top.id) : null;
    }
}

/** Whether a key event came from inside an element. */
function isInside(element: HTMLElement, event: Event): boolean {
    const target = event.target;
    return isNode(target) && element.contains(target);
}

/** Gets the container a panel's content rendered in. */
function containerOf(panel: ConnectedPanel): ModalContainer | null {
    const instance = panel.componentRef?.instance;
    return instance instanceof ModalContainer ? instance : null;
}

/** Gets the elements focus can go back to, in order of preference. */
function focusReturnChain(document: Document): HTMLElement[] {
    const chain: HTMLElement[] = [];
    let current = document.activeElement;
    // Focus on the body is no place to go back to, and would stop the fallbacks after it.
    while (isHtmlElement(current) && current !== document.body && !chain.includes(current)) {
        chain.push(current);
        const popup = current.closest(`.${PANEL_CLASS} > [id]`);
        current = popup ? controlling(document, popup.id) : null;
    }
    return chain;
}

/** Gets a list without its repeats, keeping the first of each. */
function unique<T>(list: readonly T[]): T[] {
    return [...new Set(list)];
}

/** Gets the element whose `aria-controls` names an ID. */
function controlling(document: Document, id: string): Element | null {
    for (const element of Array.from(document.querySelectorAll('[aria-controls]'))) {
        if (element.getAttribute('aria-controls')?.split(/\s+/).includes(id)) return element;
    }
    return null;
}
