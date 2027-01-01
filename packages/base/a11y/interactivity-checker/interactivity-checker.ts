import { Service, inject } from '@angular/core';
import { Platform } from '@durusu/base/platform';

/** Object that can be used to configure a call to `InteractivityChecker.isFocusable`. */
export interface IsFocusableOptions {
    /** Whether to count an element as focusable even when it is not rendered. */
    ignoreVisibility?: boolean;
}

/** Service that tells whether an element can take focus, and whether Tab can reach it. */
@Service()
export class InteractivityChecker {
    private readonly _platform = inject(Platform);

    /** Whether an element is disabled. */
    isDisabled(element: HTMLElement): boolean {
        return element.hasAttribute('disabled') || element.matches(':disabled');
    }

    /** Whether an element is visible enough to interact with. */
    isVisible(element: HTMLElement): boolean {
        if (!this._platform.isBrowser) return false;
        // We ask the element's own window, since an element inside a frame is not styled by ours.
        return (
            _hasGeometry(element) &&
            _getWindow(element).getComputedStyle(element).visibility === 'visible'
        );
    }

    /** Whether Tab can reach an element. */
    isTabbable(element: HTMLElement): boolean {
        if (!this._platform.isBrowser) return false;

        const frameElement = _getFrameElement(_getWindow(element));
        if (frameElement) {
            // A frame's `tabindex` applies to everything inside it,
            // and no browser tabs into a frame that is not visible.
            if (isNegative(_getTabIndexAttribute(frameElement))) return false;
            if (!this.isVisible(frameElement)) return false;
        }

        const nodeName = element.nodeName.toLowerCase();
        const tabIndexValue = _getTabIndexAttribute(element);

        if (_isContentEditable(element)) return !isNegative(tabIndexValue);

        // A frame's contents may well be tabbable, but there is no reliable way to inspect them,
        // so the frame itself never counts.
        if (nodeName === 'iframe' || nodeName === 'object') return false;

        // iOS Safari puts only a few control types in the tab order unless
        // Full Keyboard Access is switched on, which cannot be detected.
        if (this._platform.isIos && this._platform.isWebKit && !_isPotentiallyTabbableIos(element))
            return false;

        if (nodeName === 'audio') {
            // Without controls, an audio element is never tabbable, whatever its `tabindex` says.
            if (!element.hasAttribute('controls')) return false;
            return !isNegative(tabIndexValue);
        }

        if (nodeName === 'video') {
            // A `tabindex` attribute decides either way, because several engines report the
            // `tabIndex` property of a video as -1 even when the attribute says otherwise.
            if (isNegative(tabIndexValue)) return false;
            if (tabIndexValue !== null) return true;
            // With no `tabindex`, a video is tabbable when it has controls,
            // except in Gecko, which always tabs to a video.
            return this._platform.isGecko || element.hasAttribute('controls');
        }

        return element.tabIndex >= 0;
    }

    /** Whether an element can take focus at all. */
    isFocusable(element: HTMLElement, options?: IsFocusableOptions): boolean {
        // The cheapest check comes first.
        return (
            _isPotentiallyFocusable(element) &&
            !this.isDisabled(element) &&
            (options?.ignoreVisibility || this.isVisible(element))
        );
    }

    /** Gets the descendants of an element that Tab can reach, in document order. */
    tabbables(root: HTMLElement): HTMLElement[] {
        // Sorted, since some DOMs, jsdom among them, list a selector list's matches one selector at a time.
        return this._candidates(root).filter(this._reaches(root)).sort(inDocumentOrder);
    }

    /** Whether an element has a descendant that Tab can reach. Stops at the first it finds. */
    holdsTabbable(root: HTMLElement): boolean {
        return this._candidates(root).some(this._reaches(root));
    }

    /** Gets the descendants that may be tabbable. */
    private _candidates(root: HTMLElement): HTMLElement[] {
        return Array.from(root.querySelectorAll<HTMLElement>(TABBABLE_CANDIDATE_SELECTOR));
    }

    /** Returns a check of whether Tab can reach a candidate inside an element. */
    private _reaches(root: HTMLElement): (candidate: HTMLElement) => boolean {
        // An environment without layout, such as a unit test, renders no boxes,
        // so the visibility check would rule out everything.
        const page = root.ownerDocument.documentElement;
        const hasLayout =
            typeof page.getClientRects === 'function' && page.getClientRects().length > 0;
        return candidate =>
            !isInertWithin(candidate, root) &&
            this.isFocusable(candidate, { ignoreVisibility: !hasLayout }) &&
            this.isTabbable(candidate);
    }
}

/** Selector for the elements that may be tabbable, before the checker decides. */
const TABBABLE_CANDIDATE_SELECTOR = [
    'a[href]',
    'area[href]',
    'button',
    'input',
    'select',
    'textarea',
    'audio[controls]',
    'video[controls]',
    '[contenteditable]:not([contenteditable="false"])',
    'iframe',
    'object',
    'details > summary:first-of-type',
    '[tabindex]'
].join(', ');

/** `Node.DOCUMENT_POSITION_FOLLOWING`, written out so that no global `Node` is needed. */
const DOCUMENT_POSITION_FOLLOWING = 4;

/** Compares two nodes by document order, for sorting. */
function inDocumentOrder(first: Node, second: Node): number {
    if (first === second) return 0;
    return first.compareDocumentPosition(second) & DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

/** Whether something between an element and the root holding it is inert. The root may be. */
function isInertWithin(element: HTMLElement, root: HTMLElement): boolean {
    const inert = element.closest('[inert]');
    return inert !== null && inert !== root && root.contains(inert);
}

/** Whether a `tabindex` takes an element out of the tab order, as any negative one does. */
function isNegative(tabIndex: number | null): boolean {
    return tabIndex !== null && tabIndex < 0;
}

/** Gets the frame a window is in, or `null`. */
function _getFrameElement(window: Window): HTMLElement | null {
    try {
        return window.frameElement as HTMLElement | null;
    } catch {
        return null;
    }
}

/** Gets the window a node belongs to, or the global window. */
function _getWindow(node: HTMLElement): Window {
    // `ownerDocument` is `null` when the node is itself a document.
    return node.ownerDocument?.defaultView ?? window;
}

/** Whether an element renders any boxes at all. */
function _hasGeometry(element: HTMLElement): boolean {
    return !!(
        element.offsetWidth ||
        element.offsetHeight ||
        (typeof element.getClientRects === 'function' && element.getClientRects().length)
    );
}

/** Whether an element is a native form control. */
function _isNativeFormElement(element: Element): boolean {
    const nodeName = element.nodeName.toLowerCase();
    return (
        nodeName === 'input' ||
        nodeName === 'select' ||
        nodeName === 'button' ||
        nodeName === 'textarea'
    );
}

/** Whether an element is an `<input>`. */
function _isInputElement(element: HTMLElement): element is HTMLInputElement {
    return element.nodeName.toLowerCase() === 'input';
}

/** Whether an element is an `<a>`. */
function _isAnchorElement(element: HTMLElement): element is HTMLAnchorElement {
    return element.nodeName.toLowerCase() === 'a';
}

/** Whether an element is an `<input type="hidden">`, which renders nothing and takes no focus. */
function _isHiddenInput(element: HTMLElement): boolean {
    return _isInputElement(element) && element.type === 'hidden';
}

/** Whether an element is a link, an `<a>` with an `href`. */
function _isAnchorWithHref(element: HTMLElement): boolean {
    return _isAnchorElement(element) && element.hasAttribute('href');
}

/** Whether an element is itself editable. */
function _isContentEditable(element: HTMLElement): boolean {
    const value = element.getAttribute('contenteditable');
    return value !== null && value.toLowerCase() !== 'false';
}

/** Whether an element is the first `<summary>` of a `<details>`, the only interactive one. */
function _isDetailsSummary(element: HTMLElement): boolean {
    const parent = element.parentElement;
    if (
        element.nodeName.toLowerCase() !== 'summary' ||
        parent?.nodeName.toLowerCase() !== 'details'
    ) {
        return false;
    }
    for (const child of Array.from(parent.children)) {
        if (child.nodeName.toLowerCase() === 'summary') return child === element;
    }
    return false;
}

/** Whether an element is media or an embed the browser makes focusable without `tabindex`. */
function _isFocusableEmbedOrMedia(element: HTMLElement): boolean {
    const nodeName = element.nodeName.toLowerCase();
    if (nodeName === 'audio' || nodeName === 'video') return element.hasAttribute('controls');
    if (nodeName === 'area') return element.hasAttribute('href');
    return nodeName === 'iframe' || nodeName === 'object';
}

/** Whether an element has a `tabindex` attribute that is a number. */
function _hasValidTabIndex(element: HTMLElement): boolean {
    if (!element.hasAttribute('tabindex')) return false;
    const tabIndex = element.getAttribute('tabindex');
    return !!(tabIndex && !isNaN(parseInt(tabIndex, 10)));
}

/** Gets the `tabindex` attribute as written, or `null` when there is none. */
function _getTabIndexAttribute(element: HTMLElement): number | null {
    if (!_hasValidTabIndex(element)) return null;
    const tabIndex = parseInt(element.getAttribute('tabindex') ?? '', 10);
    return isNaN(tabIndex) ? -1 : tabIndex;
}

/** Whether an element is of a kind iOS tabs to without Full Keyboard Access. */
function _isPotentiallyTabbableIos(element: HTMLElement): boolean {
    const nodeName = element.nodeName.toLowerCase();
    const inputType = nodeName === 'input' && (element as HTMLInputElement).type;
    return (
        inputType === 'text' ||
        inputType === 'password' ||
        nodeName === 'select' ||
        nodeName === 'textarea'
    );
}

/**
 * Whether an element is of a kind that can take focus, whether or not it is visible or disabled.
 */
function _isPotentiallyFocusable(element: HTMLElement): boolean {
    if (_isHiddenInput(element)) return false;
    return (
        _isNativeFormElement(element) ||
        _isAnchorWithHref(element) ||
        _isContentEditable(element) ||
        _isDetailsSummary(element) ||
        _isFocusableEmbedOrMedia(element) ||
        _hasValidTabIndex(element)
    );
}
