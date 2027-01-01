import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    forwardRef,
    inject,
    Injector,
    input,
    model,
    output,
    signal,
    TemplateRef,
    untracked,
    viewChild,
    viewChildren,
    ViewContainerRef,
    ViewEncapsulation
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { hasModifierKey, IdGenerator, isEscapeDismissal, isHeldPress } from '@durusu/base/a11y';
import { ValueSelection, sameValue } from '@durusu/base/collections';
import { ConnectedPanel, connectedFlipChain, PanelConfig, PanelRef } from '@durusu/base/overlay';
import { valueOr } from '@durusu/base/utils';
import { Button } from '@durusu/ui/button';
import { Color } from '@durusu/ui/common';
import {
    AnyOption,
    DURUSU_OPTION_PARENT,
    ListOption,
    OptionAccessor,
    OptionCursor,
    OptionParent,
    toOptionRows
} from '@durusu/ui/option';
import { Chip } from './chip';
import { ChipIcon } from './chip-slots';
import { injectChipsLabels } from './chips-config';
import { ChipAppearance, ChipCompareFn, DURUSU_CHIP_CONTAINER } from './chips-types';

/** Component for a filter chip that opens a list of choices, like a select. */
@Component({
    selector: 'durusu-chip-filter',
    exportAs: 'durusuChipFilter',
    imports: [Chip, ChipIcon, ListOption, Button],
    template: `
        <button
            #trigger
            durusuChip
            type="button"
            class="duc-chip-filter__trigger"
            [class.duc-chip--selected]="_chosen()"
            [appearance]="appearance()"
            [color]="color()"
            [disabled]="_disabled()"
            aria-haspopup="listbox"
            [attr.aria-expanded]="_open()"
            [attr.aria-controls]="_open() ? _listId : null"
            (click)="toggle()"
            (keydown)="_onTriggerKeydown($event)"
            (blur)="_onTriggerBlur()"
        >
            <span class="duc-chip-filter__label">{{ label() }}</span>
            @if (_chosen()) {
                <span class="duc-chip-filter__value">: {{ _valueText() }}</span>
            }
            <svg
                chipIcon="end"
                class="duc-chip-filter__chevron"
                viewBox="0 0 24 24"
                focusable="false"
            >
                <path d="M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z" />
            </svg>
        </button>

        <!-- Select-style panel, rendered in the overlay on each open. -->
        <ng-template #panel>
            <!-- Keys bubble here from the focused row and the Clear button. -->
            <!-- eslint-disable-next-line @angular-eslint/template/interactive-supports-focus -->
            <div
                class="duc-chip-filter__panel"
                [class.duc-chip-filter__panel--open]="_phase() === 'opening' || _phase() === 'open'"
                [class.duc-chip-filter__panel--leaving]="_phase() === 'closing'"
                [class.duc-chip-filter__panel--above]="_placement() === 'above'"
                (keydown)="_onPanelKeydown($event)"
            >
                <div class="duc-chip-filter__surface">
                    <div
                        class="duc-chip-filter__list"
                        role="listbox"
                        [id]="_listId"
                        [attr.aria-label]="label()"
                        [attr.aria-multiselectable]="multiple()"
                    >
                        @for (row of _rows(); track row.key) {
                            <durusu-option [value]="row.value" [disabled]="row.disabled">{{
                                row.label
                            }}</durusu-option>
                        }
                    </div>
                    @if (_chosen()) {
                        <!-- Outside the listbox, whose children must be options. -->
                        <div class="duc-chip-filter__footer">
                            <button
                                durusuButton="text"
                                size="small"
                                type="button"
                                class="duc-chip-filter__clear"
                                (click)="_clear()"
                            >
                                {{ _labels.clear }}
                            </button>
                        </div>
                    }
                </div>
            </div>
        </ng-template>
    `,
    styleUrl: './chip-filter.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ChipFilter), multi: true },
        { provide: DURUSU_OPTION_PARENT, useExisting: forwardRef(() => ChipFilter) },
        // Its chip stands alone, a tab stop of its own, even inside a chip set.
        { provide: DURUSU_CHIP_CONTAINER, useValue: null }
    ],
    host: {
        class: 'duc-chip-filter',
        '[class.duc-chip-filter--open]': '_open()'
    }
})
export class ChipFilter<V = unknown, T = unknown> implements ControlValueAccessor, OptionParent {
    protected readonly _labels = injectChipsLabels();
    private readonly _injector = inject(Injector);

    /** What the chip filters, such as "Status". */
    readonly label = input.required<string>();

    /** Items to choose from. */
    readonly options = input<readonly T[] | null>(null);

    /** Key or function that gives an item's label. Defaults to the item as text. */
    readonly optionLabel = input<OptionAccessor<string> | null>(null);

    /** Key or function that gives an item's value. Defaults to the item. */
    readonly optionValue = input<OptionAccessor<unknown> | null>(null);

    /** Key or function that gives whether an item is disabled. */
    readonly optionDisabled = input<OptionAccessor<boolean> | null>(null);

    /** Whether several items can be chosen. Set once, since the value changes shape. */
    readonly multiple = input(false, { transform: booleanAttribute });

    /** Chosen value, or `null`; with `multiple`, the chosen values in list order. Two-way. */
    readonly value = model<V>(null as V);

    /** Function that compares two values. Defaults to `===`. */
    readonly compareWith = input(sameValue, { transform: valueOr<ChipCompareFn>(sameValue) });

    /** Whether the chip is disabled. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Appearance of the chip. Defaults to the config's value. */
    readonly appearance = input<ChipAppearance>();

    /** Colour role of the chip. Defaults to the config's value. */
    readonly color = input<Color>();

    /** Emits the value when the user chooses or clears. */
    readonly selectionChange = output<V>();

    /**
     * Implemented as part of `OptionParent`. Rows take focus, as in a select.
     * @docs-private
     */
    readonly useActiveDescendant = false;

    /** ID of the panel's listbox. */
    protected readonly _listId = inject(IdGenerator).nextId('duc-chip-filter-list');

    private readonly _formDisabled = signal(false);
    protected readonly _disabled = computed(() => this.disabled() || this._formDisabled());

    protected readonly _open = signal(false);

    /** Side of the chip the panel opened on. */
    protected readonly _placement = signal<'below' | 'above'>('below');

    protected readonly _rows = computed(() =>
        toOptionRows(
            this.options() ?? [],
            this.optionLabel(),
            this.optionValue(),
            this.optionDisabled()
        )
    );

    private readonly _trigger = viewChild.required<string, ElementRef<HTMLButtonElement>>(
        'trigger',
        {
            read: ElementRef
        }
    );
    private readonly _panelTemplate = viewChild.required<TemplateRef<unknown>>('panel');
    private readonly _options = viewChildren(ListOption);

    private readonly _selection = new ValueSelection({
        value: this.value,
        multiple: this.multiple,
        compareWith: this.compareWith,
        listed: computed(() => this._options().map(option => option.value())),
        commit: value => this._commit(value as V)
    });

    /** Moves focus through the rows and the button under them. */
    private readonly _cursor = new OptionCursor({
        options: this._options,
        shown: this._open,
        focus: 'rows',
        wrap: false,
        homeAndEnd: true
    });

    /**
     * Implemented as part of `OptionParent`. Row the keys are on.
     * @docs-private
     */
    readonly activeOption = this._cursor.rowActive;

    /** Whether anything is chosen. */
    protected readonly _chosen = computed(() => !this._selection.empty());

    /** Labels of the chosen items, shown on the chip. */
    protected readonly _valueText = computed(() => {
        const rows = this._rows();
        const compare = this.compareWith();
        const labels = this._selection
            .values()
            .map(value => rows.find(row => compare(row.value, value))?.label ?? String(value));
        return this._labels.filterValue(labels);
    });

    private readonly _panel = new ConnectedPanel({
        injector: this._injector,
        // Reduced motion keeps the fade and drops the rise.
        panelSelector: '.duc-chip-filter__panel',
        content: { template: () => this._panelTemplate(), viewContainer: inject(ViewContainerRef) },
        buildConfig: () => this._buildPanelConfig(),
        lightDismiss: {
            outsidePointer: true,
            exclude: () => [this._trigger().nativeElement],
            onDismiss: () => this.close()
        },
        onCreate: (panelRef, onStop) => this._onPanelCreated(panelRef, onStop),
        onClosed: () => {
            // The overlay may close the panel itself, as when the chip scrolls away.
            if (this._open()) {
                this._open.set(false);
                this._cursor.mark(null);
            }
        }
    });

    /** Animation phase of the panel. */
    protected readonly _phase = this._panel.animationState;

    private _onChange: (value: V) => void = () => undefined;
    private _onTouched: () => void = () => undefined;

    constructor() {
        effect(() => {
            if (this._disabled()) untracked(() => this.close());
        });
        inject(DestroyRef).onDestroy(() => {
            this._cursor.destroy();
            this._panel.dispose();
        });
    }

    /** Opens the list, focusing the chosen or first item. */
    open(): void {
        untracked(() => {
            if (this._open() || this._disabled()) return;
            this._open.set(true);
            this._panel.open({
                width: this._trigger().nativeElement.getBoundingClientRect().width,
                afterRender: () => {
                    const chosen = this._options().find(option => option.selected());
                    if (chosen) this._cursor.moveTo(chosen);
                    else this._cursor.moveToFirst();
                }
            });
        });
    }

    /** Closes the list, returning focus to the chip if it was in the list. */
    close(): void {
        if (!this._open()) return;
        const pane = this._panel.panelElement;
        const hadFocus = !!pane?.contains(pane.ownerDocument.activeElement);
        this._cursor.mark(null);
        this._open.set(false);
        this._panel.close();
        this._onTouched();
        if (hadFocus) this.focus();
    }

    /** Toggles the list. */
    toggle(): void {
        if (this._open()) this.close();
        else this.open();
    }

    /** Focuses the chip. */
    focus(options?: FocusOptions): void {
        this._trigger().nativeElement.focus(options);
    }

    /** Implemented as part of `ControlValueAccessor`. */
    writeValue(value: V): void {
        this.value.set(value);
    }

    /** Implemented as part of `ControlValueAccessor`. */
    registerOnChange(callback: (value: V) => void): void {
        this._onChange = callback;
    }

    /** Implemented as part of `ControlValueAccessor`. */
    registerOnTouched(callback: () => void): void {
        this._onTouched = callback;
    }

    /** Implemented as part of `ControlValueAccessor`. */
    setDisabledState(disabled: boolean): void {
        this._formDisabled.set(disabled);
    }

    /** @docs-private */
    _isSelected(option: AnyOption): boolean {
        return this._selection.has(option.value());
    }

    /** @docs-private */
    _optionPicked(option: AnyOption): void {
        this._selection.pick(option.value());
        if (!this.multiple()) this.close();
    }

    /** Down opens the list; Up opens it on the last item. */
    protected _onTriggerKeydown(event: KeyboardEvent): void {
        if (hasModifierKey(event)) return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const last = event.key === 'ArrowUp';
            this.open();
            if (last) {
                afterNextRender(() => this._cursor.moveToLast(), { injector: this._injector });
            }
        }
    }

    /** Marks the control touched when focus leaves the chip for anything but its list. */
    protected _onTriggerBlur(): void {
        if (!this._open()) this._onTouched();
    }

    /** Handles keys in the list. Escape and Tab close it. */
    protected _onPanelKeydown(event: KeyboardEvent): void {
        if (isEscapeDismissal(event)) {
            event.preventDefault();
            event.stopPropagation();
            this.close();
            return;
        }
        if (event.key === 'Tab') {
            event.preventDefault();
            this.close();
            return;
        }
        // The Clear button keeps its own keys.
        if (event.target instanceof Element && event.target.closest('.duc-chip-filter__clear')) {
            return;
        }
        if ((event.key === 'Enter' || event.key === ' ') && !hasModifierKey(event)) {
            const active = this._cursor.active();
            if (active) {
                event.preventDefault();
                // Held down, it would choose and clear in turn.
                if (!isHeldPress(event)) this._optionPicked(active);
            }
            return;
        }
        if (this._cursor.onKeydown(event)) event.preventDefault();
    }

    /** Clears the choice, closes the list and focuses the chip. */
    protected _clear(): void {
        this._selection.clear();
        this.close();
        this.focus();
    }

    private _commit(value: V): void {
        this.value.set(value);
        this._onChange(value);
        this.selectionChange.emit(value);
    }

    private _buildPanelConfig(): PanelConfig {
        return {
            positioning: {
                connectedTo: this._trigger().nativeElement,
                positions: connectedFlipChain({
                    originX: 'start',
                    overlayX: 'start',
                    originY: 'bottom',
                    overlayY: 'top'
                }),
                shrinkToFit: true
            },
            scroll: 'reposition',
            closeWhenAnchorHidden: true,
            panelClass: []
        };
    }

    /** Sets up a newly created pane. */
    private _onPanelCreated(panelRef: PanelRef, onStop: (stop: () => void) => void): void {
        onStop(
            panelRef.positionChanges.listen(position =>
                this._placement.set(position.overlayY === 'bottom' ? 'above' : 'below')
            )
        );
    }
}
