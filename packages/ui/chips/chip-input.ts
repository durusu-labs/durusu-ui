import {
    DestroyRef,
    Directive,
    ElementRef,
    forwardRef,
    inject,
    input,
    output,
    signal
} from '@angular/core';
import { IdGenerator, isComposingEvent } from '@durusu/base/a11y';
import { optionalBooleanAttribute, textOr } from '@durusu/base/utils';
import { getDirection } from '@durusu/base/bidi';
import { OptionAccessor, OptionFilter } from '@durusu/ui/option';
import { injectChipsConfig } from './chips-config';
import { missingChipGridError } from './chips-errors';
import { ChipInputEnd, ChipRefusal, DURUSU_CHIP_GRID, DURUSU_CHIP_INPUT } from './chips-types';

/** Matches characters a pattern must escape. */
const PATTERN_CHARACTERS = /[.*+?^${}()|[\]\\]/g;

/** Directive for the input of a `durusu-chip-grid` that adds typed text as entries. */
@Directive({
    selector: 'input[chipInput]',
    exportAs: 'chipInput',
    providers: [{ provide: DURUSU_CHIP_INPUT, useExisting: forwardRef(() => ChipInput) }],
    host: {
        // The field's input styles.
        class: 'duc-input duc-chip-grid__input',
        '[id]': 'id()',
        '[disabled]': '_grid.disabled()',
        '[attr.aria-describedby]': '_grid._describedBy()',
        '[attr.aria-invalid]': '_grid.errorState() || null',
        '[attr.aria-required]': '_grid.required() || null',
        // A combobox when it has suggestions.
        '[attr.role]': '_grid._suggesting() ? "combobox" : null',
        '[attr.aria-autocomplete]': '_grid._suggesting() ? "list" : null',
        '[attr.aria-expanded]': '_grid._suggesting() ? _grid._suggestionsOpen() : null',
        '[attr.aria-controls]': '_grid._suggestionsOpen() ? _grid._suggestionsId : null',
        '[attr.aria-activedescendant]':
            '_grid._suggestionsOpen() ? _grid._activeSuggestionId() : null',
        '[attr.autocomplete]': '_grid._suggesting() ? "off" : null',
        '(input)': '_onInput()',
        '(keydown)': '_onKeydown($event)',
        '(blur)': '_onBlur()',
        '(paste)': '_onPaste($event)'
    }
})
export class ChipInput {
    private readonly _config = injectChipsConfig();

    /** @docs-private */
    protected readonly _element: HTMLInputElement =
        inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;

    /** @docs-private */
    protected readonly _grid = (() => {
        const grid = inject(DURUSU_CHIP_GRID, { optional: true });
        if (!grid) throw missingChipGridError();
        return grid;
    })();

    private readonly _generatedId = inject(IdGenerator).nextId('duc-chip-input');

    /** ID of the input, which the field's label is `for`. Generated when not given. */
    readonly id = input(this._generatedId, { transform: textOr(this._generatedId) });

    /** `KeyboardEvent.key` values that end an entry. Single characters also split pasted text. */
    readonly separators = input<readonly string[]>();

    /** Whether leftover text becomes an entry on blur. Defaults to the config's value. */
    readonly addOnBlur = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Function that makes an entry from the typed text; `null` rejects it. */
    readonly parse = input<((text: string) => unknown) | null>(null);

    /** Entries to suggest while typing. */
    readonly suggestions = input<readonly unknown[] | null>(null);

    /** Key or function that gives a suggestion's text. Defaults to the suggestion as text. */
    readonly suggestionLabel = input<OptionAccessor<string> | null>(null);

    /** Key or function that gives the entry a suggestion adds. Defaults to the suggestion. */
    readonly suggestionValue = input<OptionAccessor<unknown> | null>(null);

    /** How suggestions match the typed text. Defaults to the config's value. */
    readonly suggestionFilter = input<OptionFilter | undefined>(undefined);

    /** Emits for each typed, pasted or picked entry, with whether it was added. */
    readonly chipEnd = output<ChipInputEnd>();

    /**
     * Text typed in the input.
     * @docs-private
     */
    readonly _text = signal('');

    constructor() {
        this._grid._registerInput(this);
        inject(DestroyRef).onDestroy(() => this._grid._unregisterInput(this));
    }

    /** Focuses the input. */
    focus(options?: FocusOptions): void {
        this._element.focus(options);
    }

    /** Clears the input. */
    clear(): void {
        this._element.value = '';
        this._text.set('');
        this._grid._typed('');
    }

    /**
     * Returns the entry the text makes, or `null` when rejected.
     * @docs-private
     */
    _parse(text: string): unknown {
        const parse = this.parse();
        return parse ? parse(text) : text;
    }

    /**
     * Adds a picked suggestion as an entry and clears the input.
     * @docs-private
     */
    _addSuggestion(value: unknown, label: string): void {
        const reason = this._grid._add(value, label);
        this.chipEnd.emit({ text: label, value, added: reason === null, reason, input: this });
        if (reason === null) this.clear();
    }

    protected _onInput(): void {
        this._text.set(this._element.value);
        this._grid._typed(this._element.value);
    }

    protected _onKeydown(event: KeyboardEvent): void {
        if (isComposingEvent(event)) return;
        if (this._grid._suggestionKey(event)) return;
        if (this._movesIntoChips(event)) {
            event.preventDefault();
            return;
        }
        if (!this._separators().includes(event.key)) return;
        if (event.defaultPrevented) return;
        const text = this._element.value.trim();
        if (!text) {
            // Enter with nothing typed submits the form; other separators type nothing.
            if (event.key !== 'Enter') event.preventDefault();
            return;
        }
        event.preventDefault();
        if (this._endChip(text)) this.clear();
    }

    protected _onBlur(): void {
        this._grid._inputBlurred();
        if (!(this.addOnBlur() ?? this._config.addOnBlur)) return;
        const text = this._element.value.trim();
        if (text && this._endChip(text)) this.clear();
    }

    /** Adds each entry of the text as it reads once pasted, leaving rejected ones typed. */
    protected _onPaste(event: ClipboardEvent): void {
        const element = this._element;
        const start = element.selectionStart ?? element.value.length;
        const end = element.selectionEnd ?? start;
        // What was typed around the caret joins the pasted entries beside it.
        const pasted =
            element.value.slice(0, start) +
            (event.clipboardData?.getData('text/plain') ?? '') +
            element.value.slice(end);
        const characters = this._separators().filter(key => key.length === 1);
        const pattern = new RegExp(
            [
                '\\r?\\n',
                '\\t',
                ...characters.map(each => each.replace(PATTERN_CHARACTERS, '\\$&'))
            ].join('|')
        );
        const entries = pasted
            .split(pattern)
            .map(entry => entry.trim())
            .filter(Boolean);
        if (entries.length < 2) return;
        event.preventDefault();
        const refused = entries.filter(entry => !this._endChip(entry));
        const joiner = characters[0] ? `${characters[0]} ` : ' ';
        element.value = refused.join(joiner);
        this._text.set(element.value);
        this._grid._typed(element.value);
    }

    /** Handles Backspace with nothing typed, or the back arrow at the start. */
    private _movesIntoChips(event: KeyboardEvent): boolean {
        if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
            return false;
        }
        const element = this._element;
        const atStart = element.selectionStart === 0 && element.selectionEnd === 0;
        const back = getDirection(element) === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
        const leavesInput =
            (event.key === 'Backspace' && element.value === '') || (event.key === back && atStart);
        return leavesInput && this._grid._focusLastChip();
    }

    private _endChip(text: string): boolean {
        const value = this._parse(text);
        const reason: ChipRefusal | null =
            value === null || value === undefined ? 'parse' : this._grid._add(value, text);
        const added = reason === null;
        this.chipEnd.emit({ text, value: value ?? null, added, reason, input: this });
        return added;
    }

    private _separators(): readonly string[] {
        return this.separators() ?? this._config.separators;
    }
}
