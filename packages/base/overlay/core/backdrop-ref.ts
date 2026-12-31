import { requestFrame } from '@durusu/base/utils';
import { TransitionEndWatcher } from '@durusu/base/motion';

/** Class on every backdrop. Its modifiers choose the tint. */
export const BACKDROP_CLASS = 'dub-overlay__backdrop';

/** Class of a backdrop that dims the page. */
export const BACKDROP_DIM_CLASS = `${BACKDROP_CLASS}--dim`;

/** Class of a backdrop that only takes clicks, and shows nothing. */
export const BACKDROP_TRANSPARENT_CLASS = `${BACKDROP_CLASS}--transparent`;

/** Class of a backdrop under a modal panel's own, which fades out so that tints don't stack. */
export const BACKDROP_COVERED_CLASS = `${BACKDROP_CLASS}--covered`;

/** Class added a frame after the backdrop is created, so that its fade in runs. */
const BACKDROP_VISIBLE_CLASS = `${BACKDROP_CLASS}--visible`;

/** Time in milliseconds after which a fading backdrop is removed when its fade cannot be read. */
const FADE_FALLBACK_DURATION = 500;

/** The backdrop element of one overlay, and its fade out. */
export class BackdropRef {
    /** The backdrop element. */
    readonly element: HTMLElement;
    /** Removes the click and press listeners. */
    private _cleanupClick: (() => void) | undefined;
    /** Removes the backdrop when its fade out ends. */
    private readonly _fadeOut = new TransitionEndWatcher();
    private _detaching = false;
    private _disposed = false;

    constructor(
        private readonly _document: Document,
        onPress: (event: MouseEvent) => void
    ) {
        this.element = _document.createElement('div');
        this.element.classList.add(BACKDROP_CLASS);
        // The second click of a double click belongs to what opened the panel,
        // or already pressed the backdrop.
        const onClick = (event: MouseEvent) => {
            if (event.detail < 2) onPress(event);
        };
        this.element.addEventListener('click', onClick);
        // A press on the backdrop would move focus to the page,
        // out of an overlay that may well stay open.
        const keepFocus = (event: MouseEvent) => event.preventDefault();
        this.element.addEventListener('mousedown', keepFocus);
        this._cleanupClick = () => {
            this.element.removeEventListener('click', onClick);
            this.element.removeEventListener('mousedown', keepFocus);
        };
    }

    /** Shows the backdrop. */
    show(animate: boolean): void {
        const frame =
            animate &&
            requestFrame(this._document.defaultView, () => {
                // A detach in the meantime would otherwise be undone.
                if (!this._detaching && !this._disposed) {
                    this.element.classList.add(BACKDROP_VISIBLE_CLASS);
                }
            });
        // Without a frame, as on the server, the backdrop shows at once.
        if (!frame) this.element.classList.add(BACKDROP_VISIBLE_CLASS);
    }

    /**
     * Fades the backdrop out, and removes it when the fade ends, or at once when it does not fade.
     */
    detach(): void {
        if (this._disposed || this._detaching) return;
        this._detaching = true;

        this.element.style.pointerEvents = 'none';
        this.element.classList.remove(BACKDROP_VISIBLE_CLASS);
        this._fadeOut.watch(this.element, this.dispose, { fallback: FADE_FALLBACK_DURATION });
    }

    /** Removes the backdrop at once, with its listeners. */
    readonly dispose = (): void => {
        if (this._disposed) return;
        this._disposed = true;
        this._fadeOut.cancel();
        this._cleanupClick?.();
        this._cleanupClick = undefined;
        this.element.remove();
    };
}
