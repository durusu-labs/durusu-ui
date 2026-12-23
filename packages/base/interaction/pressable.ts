import {
    afterNextRender,
    DestroyRef,
    Directive,
    ElementRef,
    inject,
    isDevMode
} from '@angular/core';
import { FocusOrigin, focusVia } from '@durusu/base/a11y';
import { isElement } from '@durusu/base/platform';
import { devWarning } from '@durusu/base/utils';

/** `Node.TEXT_NODE`, written out so that no global `Node` is needed. */
const TEXT_NODE = 3;

/**
 * Returns whether an element has a name for assistive technology,
 * from its attributes or its visible text.
 */
export function hasAccessibleName(element: Element): boolean {
    for (const attribute of ['aria-label', 'aria-labelledby', 'title']) {
        if (element.getAttribute(attribute)?.trim()) return true;
    }
    const text = (node: Node): string => {
        if (node.nodeType === TEXT_NODE) return node.textContent ?? '';
        if (!isElement(node) || node.getAttribute('aria-hidden') === 'true') return '';
        if (node.getAttribute('aria-label')?.trim()) return 'named';
        return Array.from(node.childNodes, text).join('');
    };
    return Array.from(element.childNodes, text).join('').trim() !== '';
}

/**
 * Returns whether an element says, in its own attributes, that pressing it does nothing right now,
 * through `disabled`, `aria-disabled="true"` or `aria-busy="true"` while it works.
 */
export function isBlocked(element: Element): boolean {
    return (
        element.matches(':disabled') ||
        element.getAttribute('aria-disabled') === 'true' ||
        element.getAttribute('aria-busy') === 'true'
    );
}

/**
 * Directive that gives a native `<button>` or `<a>` the behaviour the platform leaves out,
 * drawing nothing and taking no inputs.
 */
@Directive({
    selector: '[durusuPressable]',
    exportAs: 'durusuPressable'
})
export class Pressable {
    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    constructor() {
        const swallow = (event: Event) => {
            if (!isBlocked(this._host)) return;
            event.preventDefault();
            event.stopImmediatePropagation();
        };
        // `auxclick` is handled too, since a middle click would otherwise
        // open a blocked link in a new tab.
        for (const type of ['click', 'auxclick']) {
            this._host.addEventListener(type, swallow, { capture: true });
        }
        inject(DestroyRef).onDestroy(() => {
            for (const type of ['click', 'auxclick']) {
                this._host.removeEventListener(type, swallow, { capture: true });
            }
        });

        if (isDevMode()) {
            // After render, so that the content and a bound name have landed.
            afterNextRender({ read: () => this._warn() });
        }
    }

    /** Focuses the element; with an `origin`, as if by keyboard, mouse or touch. */
    focus(options?: FocusOptions, origin?: FocusOrigin): void {
        if (origin) focusVia(this._host, origin, options);
        else this._host.focus(options);
    }

    private _warn(): void {
        const host = this._host;
        if (!hasAccessibleName(host)) {
            devWarning(
                '[pressable] This control has no name for assistive technology. Give it ' +
                    'text, or aria-label when it is icon-only.',
                host
            );
        }
        if (host.tagName === 'A' && host.hasAttribute('disabled')) {
            devWarning(
                '[pressable] A link has no disabled state. Remove its href to disable it, ' +
                    'or set aria-disabled="true" to keep it focusable.',
                host
            );
        }
    }
}
