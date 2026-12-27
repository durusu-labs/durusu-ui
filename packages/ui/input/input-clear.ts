import { Directive, input } from '@angular/core';
import { TextInput } from './input';
import { injectInputConfig } from './input-config';

/** Directive that makes a button empty an input and focus it again. */
@Directive({
    selector: 'button[inputClear]',
    exportAs: 'inputClear',
    host: {
        type: 'button',
        '[attr.aria-label]': 'ariaLabel() ?? _config.clearLabel',
        '[attr.aria-controls]': 'inputClear().id()',
        // `hidden` alone loses to the button's own `display`.
        '[attr.hidden]': '_hidden() || null',
        '[style.display]': '_hidden() ? "none" : null',
        // A press leaves focus in the input, so clearing doesn't blur it first.
        '(mousedown)': '$event.preventDefault()',
        '(click)': 'inputClear().clear()'
    }
})
export class InputClear {
    protected readonly _config = injectInputConfig();

    /** The input the button empties. */
    readonly inputClear = input.required<TextInput>();

    /** Name of the button. Defaults to the config's `clearLabel`. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** Whether the button is hidden, when there's nothing to clear or it can't be cleared. */
    protected _hidden(): boolean {
        const textInput = this.inputClear();
        return textInput.empty() || textInput.disabled() || textInput.readonly();
    }
}
