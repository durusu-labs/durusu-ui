import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    forwardRef,
    inject,
    input,
    output,
    signal,
    TemplateRef,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import { sameValue } from '@durusu/base/collections';
import { normalizeClasses, optionalBooleanAttribute, textOr, valueOr } from '@durusu/base/utils';
import { AnyOption, DURUSU_OPTION_PARENT, ListOption, OptionParent } from '@durusu/ui/option';
import { injectAutocompleteConfig } from './autocomplete-config';
import { AutocompleteTrigger } from './autocomplete-trigger';
import {
    AutocompleteCloseReason,
    AutocompleteCompareFn,
    AutocompleteDisplayFn,
    AutocompleteSelectedEvent
} from './autocomplete-types';

/** Panel state used while no input owns the panel. */
const SINGLE = signal(false).asReadonly();

/** Free-text suggestions for an input with `[autocompleteTriggerFor]`. */
@Component({
    selector: 'durusu-autocomplete',
    exportAs: 'durusuAutocomplete',
    templateUrl: './autocomplete.html',
    styleUrl: './autocomplete.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [
        {
            provide: DURUSU_OPTION_PARENT,
            useExisting: forwardRef(() => Autocomplete)
        }
    ]
})
export class Autocomplete implements OptionParent {
    private readonly _config = injectAutocompleteConfig();

    private readonly _generatedId = inject(IdGenerator).nextId('duc-autocomplete');

    /** ID of the listbox. Generated when not set. */
    readonly id = input(this._generatedId, { transform: textOr(this._generatedId) });

    /** Function that gets a selected value's text. Defaults to the value as text. */
    readonly displayWith = input<AutocompleteDisplayFn | null>(null);

    /** Function that compares two values to find the selected suggestion. Defaults to `===`. */
    readonly compareWith = input(sameValue, {
        transform: valueOr<AutocompleteCompareFn>(sameValue)
    });

    /** Whether arrowing to a suggestion writes its text into the input. Defaults to the config. */
    readonly autoSelectActiveOption = input<
        boolean | undefined,
        boolean | string | null | undefined
    >(undefined, { transform: optionalBooleanAttribute });

    /** Whether clicking the input opens the suggestions. Defaults to the config's value. */
    readonly openOnClick = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Whether suggestions are loading. Shows a spinner in place of the addons after the input. */
    readonly loading = input(false, { transform: booleanAttribute });

    /** Width of the panel in pixels. Never narrower than the field. */
    readonly panelWidth = input<number | undefined>(undefined);

    /** Classes added to the overlay pane. Defaults to the config's value. */
    readonly panelClass = input<string | readonly string[] | undefined>(undefined);

    /** Accessible label of the listbox. Defaults to the field's label. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** IDs of the elements that label the listbox. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Emits when the user selects a suggestion. */
    readonly optionSelected = output<AutocompleteSelectedEvent>();

    /** Emits the typed text once typing pauses. */
    readonly queryChange = output<string>();

    /** Emits when the panel has finished opening. */
    readonly opened = output<void>();

    /** Emits when the panel has finished closing, with the reason. */
    readonly closed = output<AutocompleteCloseReason>();

    /** All suggestions in order, including grouped ones. */
    readonly options = contentChildren(ListOption, { descendants: true });

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    readonly multiple = SINGLE;

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    readonly useActiveDescendant = true;

    /**
     * Input that currently owns the panel.
     * @docs-private
     */
    readonly _trigger = signal<AutocompleteTrigger | null>(null);

    /** Text typed in the owning input. Empty while it shows a selection. */
    readonly query = computed(() => this._trigger()?._query() ?? '');

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    readonly activeOption = computed(() => this._trigger()?._active() ?? null);

    /** Template of the panel, rendered in the overlay by the trigger. */
    private readonly _template = viewChild.required<TemplateRef<unknown>>('panel');

    /** Animation phase of the panel. */
    protected readonly _phase = computed(() => this._trigger()?._phase() ?? 'closed');

    /** Side of the field that the panel opened on. */
    protected readonly _placement = computed(() => this._trigger()?._placement() ?? 'below');

    /** IDs that label the listbox. `aria-label` takes precedence. */
    protected readonly _labelledBy = computed(() =>
        this.ariaLabel() ? null : this.ariaLabelledby() || this._trigger()?._fieldLabelId() || null
    );

    /**
     * Whether the arrows write the active suggestion's text into the input.
     * @docs-private
     */
    readonly _autoSelectActive = computed(
        () => this.autoSelectActiveOption() ?? this._config.autoSelectActiveOption
    );

    /**
     * Whether a click in the input opens the suggestions.
     * @docs-private
     */
    readonly _openOnClick = computed(() => this.openOnClick() ?? this._config.openOnClick);

    /**
     * Classes of the pane, as a single string.
     * @docs-private
     */
    readonly _panelClasses = computed(() =>
        normalizeClasses(this.panelClass() ?? this._config.panelClass).join(' ')
    );

    /**
     * Template of the panel.
     * @docs-private
     */
    _panelTemplate(): TemplateRef<unknown> {
        return this._template();
    }

    /**
     * Gets the display text of a value.
     * @docs-private
     */
    _display(value: unknown): string {
        const display = this.displayWith();
        if (display) return display(value);
        return value === null || value === undefined ? '' : String(value);
    }

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    _isSelected(option: AnyOption): boolean {
        const trigger = this._trigger();
        if (!trigger) return false;
        const chosen = trigger._chosenValue();
        return (
            chosen !== null && chosen !== undefined && this.compareWith()(option.value(), chosen)
        );
    }

    /**
     * Implemented as part of `OptionParent`.
     * @docs-private
     */
    _optionPicked(option: AnyOption): void {
        this._trigger()?._pick(option);
    }
}
