import { DOCUMENT, DestroyRef, Service, inject } from '@angular/core';
import { containsPierceShadowDom, Platform, getEventTarget } from '@durusu/base/platform';
import { Listeners } from '@durusu/base/utils';
import { isInModelessLayer } from './top-layer';

/** Property of the colour a browser flashes over a tapped element. */
const TAP_HIGHLIGHT = '-webkit-tap-highlight-color';

/** Possible places the keys a panel receives come from: the whole page, or the panel alone. */
export type KeydownScope = 'page' | 'panel';

/** A panel the dispatchers route to, with the listeners for its keys and its outside presses. */
export interface DispatchTarget {
    /** The panel element. */
    readonly element: HTMLElement;
    /** Listeners for the keys the panel receives. */
    readonly keydownEvents: Listeners<KeyboardEvent>;
    /** Where the keys the panel receives come from. Defaults to `'page'`. */
    readonly keydownScope?: KeydownScope | undefined;
    /** Listeners for the presses that land outside the panel. */
    readonly outsidePointerEvents: Listeners<MouseEvent>;
    /** Whether the panel has content attached. */
    hasAttached(): boolean;
}

/** What the dispatchers of global events have in common, a stack of panels, oldest first. */
@Service({ autoProvided: false })
abstract class OverlayDispatcher {
    protected readonly _document = inject(DOCUMENT);
    protected readonly _platform = inject(Platform);
    /** The panels to dispatch to, oldest first. */
    protected _stack: DispatchTarget[] = [];
    /** Whether the global listeners are attached. */
    protected _isAttached = false;

    constructor() {
        inject(DestroyRef).onDestroy(() => this._detach());
    }

    /** Adds a panel at the top of the stack, or moves it there. */
    add(target: DispatchTarget): void {
        // We remove a panel that is already there in place, rather than through `remove`,
        // which would take the global listeners down with the last panel.
        const index = this._stack.indexOf(target);
        if (index > -1) this._stack.splice(index, 1);
        this._stack.push(target);
    }

    /** Removes a panel, and the global listeners with the last one. */
    remove(target: DispatchTarget): void {
        const index = this._stack.indexOf(target);
        if (index > -1) this._stack.splice(index, 1);
        if (this._stack.length === 0) this._detach();
    }

    /** Removes the global listeners. */
    protected abstract _detach(): void;
}

/** Service that routes the keys pressed in the page to the topmost panel that listens for them. */
@Service()
export class OverlayKeyboardDispatcher extends OverlayDispatcher {
    private _cleanup: (() => void) | undefined;

    /** Adds a panel at the top of the stack, or moves it there. */
    override add(target: DispatchTarget): void {
        super.add(target);
        if (!this._isAttached) {
            const body = this._document.body;
            body.addEventListener('keydown', this._onKeydown);
            this._cleanup = () => body.removeEventListener('keydown', this._onKeydown);
            this._isAttached = true;
        }
    }

    protected _detach(): void {
        this._cleanup?.();
        this._cleanup = undefined;
        this._isAttached = false;
    }

    private readonly _onKeydown = (event: KeyboardEvent) => {
        // The topmost panel that listens gets the key, since a trigger such as a select's keeps
        // focus while its panel is open.
        const target = getEventTarget<Node>(event);
        for (let index = this._stack.length - 1; index > -1; index--) {
            const panel = this._stack[index];
            if (!panel || !panel.keydownEvents.hasListeners) continue;
            if (panel.keydownScope === 'panel' && !containsPierceShadowDom(panel.element, target)) {
                continue;
            }
            panel.keydownEvents.emit(event);
            break;
        }
    };
}

/** Service that routes the presses landing outside panels to those panels. */
@Service()
export class OverlayOutsidePointerDispatcher extends OverlayDispatcher {
    /** The target of the press that started the current gesture. */
    private _pointerDownTarget: Node | null = null;
    private _cleanups: (() => void)[] | undefined;
    /** The body's cursor and tap highlight colour before the dispatcher changed them. */
    private _previousBodyStyle: { cursor: string; tapHighlight: string } | undefined;

    /** Adds a panel at the top of the stack, or moves it there. */
    override add(target: DispatchTarget): void {
        super.add(target);
        if (!this._isAttached) {
            const body = this._document.body;
            const options = { capture: true } as const;
            const listen = (type: string, handler: (event: Event) => void) => {
                body.addEventListener(type, handler, options);
                return () => body.removeEventListener(type, handler, options);
            };
            this._cleanups = [
                listen('pointerdown', this._onPointerDown as (event: Event) => void),
                // A cancelled press, such as a touch that became a scroll, fires no click, so it
                // must not judge a later one.
                listen('pointercancel', this._onPointerCancel),
                listen('click', this._onClick as (event: Event) => void),
                listen('auxclick', this._onClick as (event: Event) => void),
                listen('contextmenu', this._onClick as (event: Event) => void)
            ];
            // Mobile Safari fires no click on an element that is not interactive,
            // and a pointer cursor makes the page count as clickable. Only there:
            // a browser flashes its tap highlight over the largest element with a pointer cursor,
            // which would be the whole page on every tap, so the highlight goes with it.
            // Not on the server, where the style would be written into the page and stay on desktops.
            if (
                this._platform.isBrowser &&
                this._platform.isIos &&
                this._previousBodyStyle === undefined
            ) {
                this._previousBodyStyle = {
                    cursor: body.style.cursor,
                    tapHighlight: body.style.getPropertyValue(TAP_HIGHLIGHT)
                };
                body.style.cursor = 'pointer';
                body.style.setProperty(TAP_HIGHLIGHT, 'transparent');
            }
            this._isAttached = true;
        }
    }

    protected _detach(): void {
        this._cleanups?.forEach(cleanup => cleanup());
        this._cleanups = undefined;
        if (this._previousBodyStyle !== undefined) {
            const style = this._document.body.style;
            style.cursor = this._previousBodyStyle.cursor;
            style.setProperty(TAP_HIGHLIGHT, this._previousBodyStyle.tapHighlight);
            this._previousBodyStyle = undefined;
        }
        this._isAttached = false;
        this._pointerDownTarget = null;
    }

    private readonly _onPointerDown = (event: PointerEvent) => {
        this._pointerDownTarget = getEventTarget<Node>(event);
    };

    private readonly _onPointerCancel = () => {
        this._pointerDownTarget = null;
    };

    private readonly _onClick = (event: MouseEvent) => {
        // A right click is reported by its `contextmenu`, and its `auxclick` is the same gesture.
        if (event.type === 'auxclick' && event.button === 2) return;

        const target = getEventTarget<Node>(event);
        // A click is judged by where its press started, not where it was released,
        // so a drag that starts inside the panel and ends outside it is not an outside click.
        const origin =
            event.type === 'click' && this._pointerDownTarget ? this._pointerDownTarget : target;
        this._pointerDownTarget = null;
        // A press on a layer above every panel, such as a notification, is outside none of them.
        if (isInModelessLayer(origin)) return;

        // A copy, since listeners may detach panels while we dispatch.
        const stack = this._stack.slice();
        for (let index = stack.length - 1; index > -1; index--) {
            const panel = stack[index];
            if (!panel || !panel.hasAttached() || !panel.outsidePointerEvents.hasListeners) {
                continue;
            }
            // A press inside this panel keeps it and every panel beneath it open.
            if (
                containsPierceShadowDom(panel.element, target) ||
                containsPierceShadowDom(panel.element, origin)
            ) {
                break;
            }
            panel.outsidePointerEvents.emit(event);
        }
    };
}
