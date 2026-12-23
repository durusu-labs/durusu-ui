import {
    dispatchEventOn,
    dispatchFakeEvent,
    dispatchKeyboardEvent,
    dispatchMouseEvent,
    typeInElement
} from './dispatch-events';
import { ModifierKeys, createFakeEvent, defineEventProperty } from './event-objects';

/** An element, as a harness sees it. */
export interface TestElement {
    /** Clicks the element, a mouse down, a mouse up, then a click, with modifier keys if given. */
    click(modifiers?: ModifierKeys): Promise<void>;

    /** Focuses the element. */
    focus(): Promise<void>;

    /** Blurs the element. */
    blur(): Promise<void>;

    /** Moves the mouse onto the element. */
    hover(): Promise<void>;

    /** Moves the mouse off the element. */
    mouseAway(): Promise<void>;

    /** Types text into the element, one key at a time, after what it already holds. */
    sendKeys(text: string, modifiers?: ModifierKeys): Promise<void>;

    /** Presses one key on the element, down then up. */
    pressKey(key: string, modifiers?: ModifierKeys): Promise<void>;

    /** Gets the element's visible text, trimmed and with runs of whitespace collapsed. */
    text(options?: { exclude?: string }): Promise<string>;

    /** Replaces the value of an input or a textarea, and reports the change. */
    setValue(value: string): Promise<void>;

    /** Gets an attribute, or null when the element does not have it. */
    getAttribute(name: string): Promise<string | null>;

    /** Gets a property, or undefined when the element has no such property. */
    getProperty<T = unknown>(name: string): Promise<T | undefined>;

    /** Whether the element has a class. */
    hasClass(name: string): Promise<boolean>;

    /** Gets the element's size and position. */
    getDimensions(): Promise<DOMRect>;

    /** Gets the computed value of one style property. */
    getCssValue(property: string): Promise<string>;

    /** Whether the element has focus. */
    isFocused(): Promise<boolean>;

    /** Sends an event of a type, for what the other methods do not cover. */
    dispatchEvent(name: string, data?: Record<string, unknown>): Promise<void>;

    /** Whether the element matches a selector. */
    matchesSelector(selector: string): Promise<boolean>;
}

/**
 * Gets the text a person would see in an element, 
 * trimmed and with runs of whitespace collapsed.
 */
export function visibleText(element: Element, exclude?: string): string {
    const hidden = '[hidden], [aria-hidden="true"]';
    const copy = element.cloneNode(true) as Element;
    for (const node of copy.querySelectorAll(exclude ? `${hidden}, ${exclude}` : hidden)) {
        node.remove();
    }
    return (copy.textContent ?? '').trim().replace(/\s+/g, ' ');
}

/** A `TestElement` for an element in the DOM. */
export class UnitTestElement implements TestElement {
    constructor(
        /** The element in the DOM. */
        readonly element: Element,
        private readonly _settle: () => Promise<void>
    ) {}

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async click(modifiers: ModifierKeys = {}): Promise<void> {
        dispatchMouseEvent(this.element, 'mousedown', 0, 0, 0, modifiers);
        dispatchMouseEvent(this.element, 'mouseup', 0, 0, 0, modifiers);
        dispatchMouseEvent(this.element, 'click', 0, 0, 0, modifiers);
        await this._settle();
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async focus(): Promise<void> {
        (this.element as HTMLElement).focus();
        await this._settle();
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async blur(): Promise<void> {
        (this.element as HTMLElement).blur();
        await this._settle();
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async hover(): Promise<void> {
        dispatchMouseEvent(this.element, 'mouseenter');
        dispatchMouseEvent(this.element, 'mouseover');
        await this._settle();
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async mouseAway(): Promise<void> {
        dispatchMouseEvent(this.element, 'mouseout');
        dispatchMouseEvent(this.element, 'mouseleave');
        await this._settle();
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async sendKeys(text: string, modifiers: ModifierKeys = {}): Promise<void> {
        typeInElement(this.element as HTMLInputElement, text, modifiers);
        await this._settle();
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async pressKey(key: string, modifiers: ModifierKeys = {}): Promise<void> {
        dispatchKeyboardEvent(this.element, 'keydown', key, undefined, modifiers);
        dispatchKeyboardEvent(this.element, 'keyup', key, undefined, modifiers);
        await this._settle();
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async text(options: { exclude?: string } = {}): Promise<string> {
        await this._settle();
        return visibleText(this.element, options.exclude);
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async setValue(value: string): Promise<void> {
        const input = this.element as HTMLInputElement;
        input.value = value;
        dispatchFakeEvent(input, 'input');
        await this._settle();
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async getAttribute(name: string): Promise<string | null> {
        await this._settle();
        return this.element.getAttribute(name);
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async getProperty<T = unknown>(name: string): Promise<T | undefined> {
        await this._settle();
        return (this.element as unknown as Record<string, T | undefined>)[name];
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async hasClass(name: string): Promise<boolean> {
        await this._settle();
        return this.element.classList.contains(name);
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async getDimensions(): Promise<DOMRect> {
        await this._settle();
        return this.element.getBoundingClientRect();
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async getCssValue(property: string): Promise<string> {
        await this._settle();
        return getComputedStyle(this.element).getPropertyValue(property);
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async isFocused(): Promise<boolean> {
        await this._settle();
        return document.activeElement === this.element;
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async dispatchEvent(name: string, data: Record<string, unknown> = {}): Promise<void> {
        const event = createFakeEvent(name);
        // The data is set before the event is sent, so that listeners can read it.
        for (const [property, value] of Object.entries(data)) {
            defineEventProperty(event, property, value);
        }
        dispatchEventOn(this.element, event);
        await this._settle();
    }

    /**
     * Implemented as part of `TestElement`.
     * @docs-private
     */
    async matchesSelector(selector: string): Promise<boolean> {
        await this._settle();
        return this.element.matches(selector);
    }
}
