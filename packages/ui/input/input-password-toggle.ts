import { Directive, effect, input, isDevMode, signal } from '@angular/core';
import { devWarning } from '@durusu/base/utils';
import { TextInput } from './input';
import { injectInputConfig } from './input-config';
import { notAPasswordWarning } from './input-errors';

/** Directive that makes a toggle button show and hide a password input's text. */
@Directive({
    selector: 'button[inputPasswordToggle]',
    exportAs: 'inputPasswordToggle',
    host: {
        type: 'button',
        '[attr.aria-label]': 'ariaLabel() ?? _config.showPasswordLabel',
        '[attr.aria-pressed]': 'revealed()',
        '[attr.aria-controls]': 'inputPasswordToggle().id()',
        '[attr.disabled]': 'inputPasswordToggle().disabled() || null',
        // A press leaves focus, and so the caret, in the input.
        '(mousedown)': '$event.preventDefault()',
        '(click)': 'toggle()'
    }
})
export class InputPasswordToggle {
    protected readonly _config = injectInputConfig();

    /** The password input the button shows and hides. */
    readonly inputPasswordToggle = input.required<TextInput>();

    /** Accessible name of the button. Defaults to the config's `showPasswordLabel`. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    private readonly _revealed = signal(false);

    /** Whether the password shows as text. */
    readonly revealed = this._revealed.asReadonly();

    constructor() {
        if (isDevMode()) {
            effect(() => {
                const type = this.inputPasswordToggle().element.getAttribute('type') ?? 'text';
                if (type !== 'password' && !this._revealed()) {
                    devWarning(notAPasswordWarning(type));
                }
            });
        }
    }

    /** Shows or hides the password, keeping the caret of a focused input. */
    toggle(): void {
        const revealed = !this._revealed();
        this._revealed.set(revealed);
        const textInput = this.inputPasswordToggle();
        const element = textInput.element;
        // Changing `type` can lose the caret.
        const start = element.selectionStart;
        const end = element.selectionEnd;
        textInput._setType(revealed ? 'text' : 'password');
        if (textInput.focused() && start !== null && end !== null) {
            element.setSelectionRange(start, end);
        }
    }
}
