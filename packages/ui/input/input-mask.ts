import {
    afterEveryRender,
    computed,
    DestroyRef,
    Directive,
    ElementRef,
    HostAttributeToken,
    inject,
    input,
    isDevMode,
    signal
} from '@angular/core';
import { FormBinding } from '@durusu/base/forms';
import { devWarning } from '@durusu/base/utils';
import { maskWithoutSlotsWarning, unmaskableTypeError } from './input-errors';
import {
    caretOffset,
    editMasked,
    Mask,
    MaskedText,
    parseMask,
    readMasked,
    renderMasked,
    takesDigitsOnly
} from './input-mask-pattern';

/** Input types whose caret a script can place, which a mask needs. */
const MASKABLE_TYPES = new Set(['text', 'tel', 'search', 'url', 'password']);

const NO_TEXT: MaskedText = { value: '', chars: [], starts: [] };

/** Directive that keeps an input's text in a mask's shape as the user types, such as a phone number's. */
@Directive({
    selector: 'input[inputMask]',
    exportAs: 'inputMask',
    host: {
        '[attr.inputmode]': '_inputMode()'
    }
})
export class InputMask {
    private readonly _element = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
    private readonly _authoredInputMode = inject(new HostAttributeToken('inputmode'), {
        optional: true
    });

    /**
     * The mask: `0` takes a digit, `a` a letter, `A` a letter written in upper case and `*`
     * either. Any other character is the mask's own, as is one after a backslash. Empty, the
     * input isn't masked.
     */
    readonly inputMask = input.required<string | null | undefined>();

    private readonly _mask = computed(() => parseMask(this.inputMask() ?? ''));

    /** The input's form, heard so that text it writes is masked at once. */
    private readonly _form = new FormBinding(
        this._element,
        () => undefined,
        () => {
            this._reconcile();
        }
    );

    /** The mask the element's text was last put through. */
    private _appliedMask: Mask | null = null;

    /** The element's text as last put through the mask. */
    private _text = NO_TEXT;

    private readonly _unmaskedValue = signal('');
    private readonly _complete = signal(false);

    /** The typed characters, without the mask's own. */
    readonly unmaskedValue = this._unmaskedValue.asReadonly();

    /** Whether every slot of the mask is filled. */
    readonly complete = this._complete.asReadonly();

    /** A mask of digits alone asks for a number pad, unless the element says otherwise. */
    protected readonly _inputMode = computed(
        () => this._authoredInputMode ?? (takesDigitsOnly(this._mask()) ? 'numeric' : null)
    );

    /** Whether text is being composed, as by an input method. It is masked when it's done. */
    private _composing = false;

    /** Whether the directive is sending its own `input` event. */
    private _announcing = false;

    /** The last mask warned about, so each is warned about once. */
    private _warnedMask: string | undefined;

    constructor() {
        const element = this._element;
        if (isDevMode() && !MASKABLE_TYPES.has(element.type)) {
            throw unmaskableTypeError(element.type);
        }

        // Heard while capturing, so the text is masked before a form reads it.
        const listeners: Readonly<Record<string, (event: Event) => void>> = {
            // A form or a script may have written the element since the last render.
            beforeinput: () => {
                this._adopt();
            },
            input: event => {
                this._onInput(event);
            },
            compositionstart: () => {
                this._composing = true;
            },
            compositionend: () => {
                this._composing = false;
                this._onCompositionEnd();
            }
        };
        for (const [type, listener] of Object.entries(listeners)) {
            element.addEventListener(type, listener, true);
        }
        inject(DestroyRef).onDestroy(() => {
            for (const [type, listener] of Object.entries(listeners)) {
                element.removeEventListener(type, listener, true);
            }
        });

        afterEveryRender({
            write: () => {
                this._reconcile();
            },
            read: () => {
                this._form.sync();
                this._warnAboutMask();
            }
        });
    }

    /** Warns once about a mask that takes no typed character. */
    private _warnAboutMask(): void {
        const mask = this.inputMask();
        if (!isDevMode() || !mask || mask === this._warnedMask) return;
        this._warnedMask = mask;
        if (this._mask().slots.length === 0) devWarning(maskWithoutSlotsWarning(mask));
    }

    /** Masks what the user typed, pasted or deleted, and keeps the caret with it. */
    private _onInput(event: Event): void {
        if (this._announcing || this._composing) return;
        const element = this._element;
        const mask = this._mask();
        if (mask.slots.length === 0) {
            this._adopt();
            return;
        }
        const caret = element.selectionStart ?? element.value.length;
        // Text shaped by another mask is read whole.
        const before = this._appliedMask === mask ? this._text : NO_TEXT;
        const forward = event instanceof InputEvent && event.inputType.endsWith('Forward');
        const { text, caretChars } = editMasked(mask, before, element.value, caret, forward);
        this._show(mask, text, caretChars);
    }

    /** Masks composed text, and tells the form, which heard it unmasked. */
    private _onCompositionEnd(): void {
        const element = this._element;
        const mask = this._mask();
        if (mask.slots.length === 0) return;
        const composed = element.value;
        const caret = element.selectionStart ?? composed.length;
        const text = renderMasked(mask, readMasked(mask, composed));
        this._show(mask, text, readMasked(mask, composed.slice(0, caret)).length);
        if (text.value !== composed) this._announce();
    }

    /** After a render, masks text a form or a script wrote, and fits the text to a changed mask. */
    private _reconcile(): void {
        if (this._composing || this._adopt()) return;
        const mask = this._mask();
        const previous = this._appliedMask;
        if (previous === null || previous === mask) return;
        if (mask.slots.length === 0) {
            this._appliedMask = mask;
            this._complete.set(true);
            this._unmaskedValue.set(this._text.value);
            return;
        }
        // The typed characters move to the new mask, and the form hears its text change.
        const typed =
            previous.slots.length > 0 ? this._text.chars : readMasked(mask, this._text.value);
        const shown = this._element.value;
        this._show(mask, renderMasked(mask, typed), null);
        if (this._element.value !== shown) this._announce();
    }

    /**
     * Masks text in the element that the mask didn't write. Its form isn't told, so it keeps
     * what it wrote until the user edits the text.
     * @returns Whether there was such text.
     */
    private _adopt(): boolean {
        const value = this._element.value;
        if (this._appliedMask !== null && value === this._text.value) return false;
        const mask = this._mask();
        if (mask.slots.length > 0) {
            this._show(mask, renderMasked(mask, readMasked(mask, value)), null);
        } else {
            this._appliedMask = mask;
            this._text = { value, chars: [], starts: [] };
            this._unmaskedValue.set(value);
            this._complete.set(true);
        }
        return true;
    }

    /**
     * Writes masked text to the element.
     * @param caretChars Number of typed characters the caret follows, or `null` to leave it.
     */
    private _show(mask: Mask, text: MaskedText, caretChars: number | null): void {
        const element = this._element;
        if (element.value !== text.value) element.value = text.value;
        this._appliedMask = mask;
        this._text = text;
        this._unmaskedValue.set(text.chars.join(''));
        this._complete.set(text.chars.length === mask.slots.length);
        // Placing the caret of an input without focus can focus it.
        if (caretChars !== null && element.matches(':focus')) {
            const offset = caretOffset(text, caretChars);
            element.setSelectionRange(offset, offset);
        }
    }

    /** Tells the form that the text changed, as typing would. */
    private _announce(): void {
        this._announcing = true;
        this._element.dispatchEvent(new Event('input', { bubbles: true }));
        this._announcing = false;
    }
}
