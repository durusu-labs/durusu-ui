/** Sets the document's direction for one test and provides nothing, for a `providers` array. */
export function provideDocumentDirection(direction: 'ltr' | 'rtl'): never[] {
    document.documentElement.setAttribute('dir', direction);
    return [];
}

/** Waits long enough for an animation frame to have run. */
export function nextFrame(): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, 20));
}

/**
 * Gives jsdom the browser's `inert`, which reflects the property to its attribute 
 * and keeps focus out of inert content. It is installed only where it is missing.
 * @returns A function that removes it again.
 */
export function emulateInert(): () => void {
    const prototype = HTMLElement.prototype;
    if (Reflect.has(prototype, 'inert')) return () => undefined;
    const focus = prototype.focus;
    Object.defineProperty(prototype, 'inert', {
        configurable: true,
        get(this: HTMLElement) {
            return this.hasAttribute('inert');
        },
        set(this: HTMLElement, value: boolean) {
            this.toggleAttribute('inert', !!value);
        }
    });
    prototype.focus = function (this: HTMLElement, options?: FocusOptions) {
        if (!this.closest('[inert]')) focus.call(this, options);
    };
    return () => {
        delete (prototype as { inert?: boolean }).inert;
        prototype.focus = focus;
    };
}

/**
 * Gets a CSS value as this DOM writes it back. DOMs differ on details such as `0` against `0px`,
 * so a spec compares against this rather than a literal.
 */
export function cssValue(property: string, value: string): string {
    const style = document.createElement('div').style;
    style.setProperty(property, value);
    return style.getPropertyValue(property);
}

/**
 * Makes `CSS.supports()` answer by `test`, which gets each condition as `property: value`, 
 * so a spec does not depend on what the DOM it runs in supports. Returns the undo.
 */
export function emulateCssSupports(test: (condition: string) => boolean): () => void {
    interface CssNamespace {
        escape(value: string): string;
        supports(condition: string, value?: string): boolean;
    }
    const view = window as unknown as { CSS: CssNamespace | undefined };
    const prior = view.CSS;
    view.CSS = {
        escape: prior ? value => prior.escape(value) : value => value,
        supports: (condition, value) =>
            test(value === undefined ? condition : `${condition}: ${value}`)
    };
    return () => {
        view.CSS = prior;
    };
}

/**
 * What `emulatePopover()` gives a spec, the elements in the order they were shown, and the undo.
 */
export interface PopoverEmulation {
    /** Every element shown, in order, as the top layer stacks them. */
    readonly shown: HTMLElement[];
    /** Whether an element is showing now. */
    isOpen(element: HTMLElement): boolean;
    /** Removes the emulation. */
    restore(): void;
}

/**
 * Gives jsdom what a browser has of the Popover API, `showPopover`, `hidePopover` and
 * `:popover-open`, so that panels go through their top layer path. Returns the undo.
 */
export function emulatePopover(): PopoverEmulation {
    const prototype = HTMLElement.prototype as unknown as {
        showPopover?: () => void;
        hidePopover?: () => void;
        matches: (selector: string) => boolean;
    };
    const priorShow = prototype.showPopover;
    const priorHide = prototype.hidePopover;
    const matches = prototype.matches;
    const shown: HTMLElement[] = [];
    const open = new WeakSet<HTMLElement>();
    prototype.showPopover = function (this: HTMLElement) {
        // A browser refuses to show what is not in the page, or already showing.
        if (!this.isConnected || open.has(this))
            throw new DOMException('Invalid state', 'InvalidStateError');
        open.add(this);
        shown.push(this);
    };
    prototype.hidePopover = function (this: HTMLElement) {
        open.delete(this);
    };
    prototype.matches = function (this: HTMLElement, selector: string) {
        return selector === ':popover-open' ? open.has(this) : matches.call(this, selector);
    };
    return {
        shown,
        isOpen: element => open.has(element),
        restore: () => {
            if (priorShow) prototype.showPopover = priorShow;
            else delete prototype.showPopover;
            if (priorHide) prototype.hidePopover = priorHide;
            else delete prototype.hidePopover;
            prototype.matches = matches;
        }
    };
}
