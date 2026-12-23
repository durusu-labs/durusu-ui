import { afterNextRender, DOCUMENT, inject, Injector, Service } from '@angular/core';
import { InteractivityChecker } from '../interactivity-checker/interactivity-checker';

/** Keeps Tab inside an element, wrapping from the last tabbable element to the first and back. */
export class FocusTrap {
    /** Whether the trap still handles Tab. It stops for good once destroyed. */
    private _enabled = true;

    /** Creates a trap on an element. */
    constructor(
        private readonly _element: HTMLElement,
        private readonly _document: Document,
        private readonly _checker: InteractivityChecker,
        private readonly _injector: Injector
    ) {
        this._element.addEventListener('keydown', this._onKeydown);
    }

    /** Focuses the first element Tab can reach inside the trap, once Angular has rendered. */
    focusInitialElementWhenReady(options?: FocusOptions): Promise<boolean> {
        return new Promise(resolve => {
            // We wait for rendering rather than a microtask.
            afterNextRender(
                () => {
                    if (!this._enabled) {
                        resolve(false);
                        return;
                    }
                    const first = this._checker.tabbables(this._element)[0];
                    if (!first) {
                        resolve(false);
                        return;
                    }
                    first.focus(options);
                    resolve(this._document.activeElement === first);
                },
                { injector: this._injector }
            );
        });
    }

    /** Stops the trap and removes its listener. Calling it again does nothing. */
    destroy(): void {
        this._enabled = false;
        this._element.removeEventListener('keydown', this._onKeydown);
    }

    /** Wraps Tab at the first and last elements Tab can reach. */
    private readonly _onKeydown = (event: KeyboardEvent): void => {
        if (!this._enabled || event.key !== 'Tab' || event.defaultPrevented) return;
        const tabbables = this._checker.tabbables(this._element);
        const first = tabbables[0];
        const last = tabbables[tabbables.length - 1];
        if (!first || !last) {
            // With nothing to move to, we keep focus where it is rather than let Tab leave.
            event.preventDefault();
            return;
        }
        const active = this._document.activeElement;
        // Focus can rest on an element Tab does not reach, such as a heading with `tabindex="-1"`,
        // so the wrap depends on what lies past it.
        if (
            event.shiftKey &&
            (active === first || !tabbables.some(each => precedes(each, active)))
        ) {
            event.preventDefault();
            last.focus();
        } else if (
            !event.shiftKey &&
            (active === last || !tabbables.some(each => precedes(active, each)))
        ) {
            event.preventDefault();
            first.focus();
        }
    };
}

/** `Node.DOCUMENT_POSITION_PRECEDING`, written out so that no global `Node` is needed. */
const DOCUMENT_POSITION_PRECEDING = 2;

/** Whether a node comes before another in document order. */
function precedes(node: Node | null, other: Node | null): boolean {
    if (!node || !other || node === other) return false;
    return (
        (other.compareDocumentPosition(node) & DOCUMENT_POSITION_PRECEDING) !== 0 &&
        !node.contains(other)
    );
}

/** Service that creates focus traps. */
@Service()
export class FocusTrapFactory {
    private readonly _document = inject(DOCUMENT);
    private readonly _checker = inject(InteractivityChecker);
    private readonly _injector = inject(Injector);

    /** Creates a trap that keeps Tab inside an element, until the trap is destroyed. */
    create(element: HTMLElement): FocusTrap {
        return new FocusTrap(element, this._document, this._checker, this._injector);
    }
}
