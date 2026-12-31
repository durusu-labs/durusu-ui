import {
    afterEveryRender,
    afterNextRender,
    booleanAttribute,
    computed,
    contentChildren,
    DestroyRef,
    Directive,
    DOCUMENT,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    model,
    PLATFORM_ID,
    Signal,
    signal
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { hasModifierKey, IdGenerator, KeyManager } from '@durusu/base/a11y';
import { Color, classMap } from '@durusu/ui/common';
import { optionalNumberAttribute } from '@durusu/base/utils';
import { Chip } from './chip';
import { injectChipsConfig, injectChipsLabels } from './chips-config';
import { ChipAppearance, ChipContainer, ChipContainerType } from './chips-types';
import { getDirection } from '@durusu/base/bidi';

/**
 * Base of the chip set, listbox and grid: shared inputs, keyboard and overflow.
 * @docs-private
 */
@Directive()
export abstract class ChipContainerBase implements ChipContainer {
    protected readonly _host: HTMLElement =
        inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    protected readonly _injector = inject(Injector);
    protected readonly _document = inject(DOCUMENT);
    private readonly _isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
    protected readonly _config = injectChipsConfig();
    protected readonly _labels = injectChipsLabels();

    abstract readonly type: ChipContainerType;

    /** Whether every chip is disabled. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly disabledInput = input(false, { alias: 'disabled', transform: booleanAttribute });

    abstract readonly disabled: Signal<boolean>;

    /** Appearance of chips that set none. Defaults to the config's value. */
    readonly appearance = input<ChipAppearance>();

    /** Colour role of chips that set none. Defaults to the config's value. */
    readonly color = input<Color>();

    /** Maximum number of chips shown; a button reveals the rest. */
    readonly maxVisible = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalNumberAttribute
    });

    /** Maximum number of lines of chips shown; a button on the last line reveals the rest. */
    readonly maxRows = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalNumberAttribute
    });

    /** Whether the chips past the limits show. Supports two-way binding. */
    readonly expanded = model(false);

    /** Projected chips, in page order. */
    private readonly _projected = contentChildren(Chip, { descendants: true });

    /** Projected chips, then those made from data. */
    protected readonly _chips = computed(() => [...this._projected(), ...this._ownChips()]);

    /**
     * ID of the chips' element, for the button's `aria-controls`.
     * @docs-private
     */
    readonly _listId = inject(IdGenerator).nextId('duc-chip-list');

    /** Chips hidden by `maxVisible` or `maxRows`. */
    protected readonly _hidden = signal<ReadonlySet<Chip>>(new Set());

    /**
     * Number of hidden chips.
     * @docs-private
     */
    readonly _hiddenCount = computed(() => this._hidden().size);

    /**
     * Whether the overflow button shows.
     * @docs-private
     */
    readonly _collapsible = computed(
        () =>
            this._hiddenCount() > 0 ||
            (this.expanded() && (this._limitedByCount() || this.maxRows() !== undefined))
    );

    /**
     * Classes of the overflow button, an outlined chip.
     * @docs-private
     */
    readonly _moreClasses = computed(() => {
        return classMap({
            block: 'duc-chip',
            modifiers: ['interactive', 'more', this.type === 'grid' && 'in-field']
        });
    });

    /** Chips the arrow keys reach. */
    private readonly _reachable = computed(() =>
        this._chips().filter(
            chip => !chip._disabled() && !this._hidden().has(chip) && this._takesFocus(chip)
        )
    );

    private _keys: KeyManager<Chip> | null = null;

    /** Created on first use, since the subclass decides wrapping and typeahead. */
    protected get _keyManager(): KeyManager<Chip> {
        this._keys ??= new KeyManager<Chip>({
            items: this._chips,
            onActivate: chip => chip.focus(),
            skip: chip => chip._disabled() || this._hidden().has(chip) || !this._takesFocus(chip),
            orientation: 'horizontal',
            direction: () => this._direction(),
            homeAndEnd: true,
            wrap: this.type !== 'grid',
            // In a grid, typing belongs to the input.
            ...(this.type === 'grid' ? {} : { label: (chip: Chip) => chip._text() })
        });
        return this._keys;
    }

    /** Chip that Tab reaches: the last focused, else the subclass's choice, else the first. */
    private readonly _tabStop = computed(() => {
        const reachable = this._reachable();
        const active = this._keyManager.activeItem();
        if (active && reachable.includes(active)) return active;
        return this._preferredTabStop(reachable) ?? reachable[0] ?? null;
    });

    constructor() {
        const destroyRef = inject(DestroyRef);
        destroyRef.onDestroy(() => this._keys?.destroy());

        // Lays out after render and as the width changes, for `maxRows`.
        afterEveryRender({ mixedReadWrite: () => this._applyOverflow() });
        // No render hook runs on the server, where `maxVisible` still holds chips back.
        if (!this._isBrowser) effect(() => this._applyOverflow());
        const view = this._document.defaultView;
        if (view && 'ResizeObserver' in view) {
            let width = -1;
            const observer = new view.ResizeObserver(entries => {
                const next = entries[0]?.contentRect.width ?? 0;
                if (next === width) return;
                width = next;
                if (this.maxRows() !== undefined) this._applyOverflow();
            });
            observer.observe(this._host);
            destroyRef.onDestroy(() => observer.disconnect());
        }
        // A chip that has finished leaving gives its room to one kept back, with no render after.
        if (view && 'MutationObserver' in view) {
            const observer = new view.MutationObserver(records => {
                if (this.maxRows() === undefined) return;
                const left = records.some(record =>
                    Array.from(record.removedNodes).some(
                        node => node instanceof view.Element && node.classList.contains('duc-chip')
                    )
                );
                if (left) this._applyOverflow();
            });
            observer.observe(this._host, { childList: true, subtree: true });
            destroyRef.onDestroy(() => observer.disconnect());
        }
    }

    /**
     * Toggles the hidden chips.
     * @docs-private
     */
    _toggleExpanded(): void {
        const expanding = !this.expanded();
        this.expanded.set(expanding);
        if (!expanding) return;
        // Focuses the first revealed chip that takes focus.
        const first = this._chips().find(
            chip => this._hidden().has(chip) && !chip._disabled() && this._takesFocus(chip)
        );
        if (first) afterNextRender(() => first.focus(), { injector: this._injector });
    }

    /** Chips made from data, in the container's own view. */
    protected _ownChips(): readonly Chip[] {
        return [];
    }

    private _limitedByCount(): boolean {
        const max = this.maxVisible();
        return max !== undefined && this._chips().length > max;
    }

    /** Hides chips past `maxVisible` or `maxRows`, leaving room for the button. */
    private _applyOverflow(): void {
        const chips = this._chips();
        const max = this.maxVisible();
        const rows = this.maxRows();
        const before = this._hidden();
        // No limit and nothing hidden: there is nothing to lay out.
        if (max === undefined && rows === undefined && before.size === 0) return;
        const collapsing = !this.expanded() && (max !== undefined || rows !== undefined);
        const hidden = new Set<Chip>();
        for (const chip of chips) chip._host.hidden = false;
        if (collapsing) {
            if (max !== undefined) {
                chips.slice(Math.max(0, max)).forEach(chip => hidden.add(chip));
            }
            // Lines need layout, which the server has none of.
            if (rows !== undefined && this._isBrowser) this._hideRows(chips, rows, hidden);
        }
        for (const chip of chips) chip._host.hidden = hidden.has(chip);
        const same = before.size === hidden.size && [...hidden].every(chip => before.has(chip));
        if (!same) this._hidden.set(hidden);
    }

    /** Adds the chips on lines past `rows` to `hidden`, plus enough to fit the button. */
    private _hideRows(chips: readonly Chip[], rows: number, hidden: Set<Chip>): void {
        const shown = () => chips.filter(chip => !hidden.has(chip));
        for (const chip of chips) chip._host.hidden = false;
        // Laid-out tops, which a chip's entrance or exit does not move as it scales. Tops within
        // a pixel or so are one line.
        const tops: number[] = [];
        for (const chip of chips) {
            const top = chip._host.offsetTop;
            if (!tops.some(each => Math.abs(each - top) < 2)) tops.push(top);
        }
        tops.sort((first, second) => first - second);
        if (tops.length <= rows) return;
        const lastTop = tops[rows - 1];
        for (const chip of chips) {
            if (lastTop === undefined || chip._host.offsetTop > lastTop + 1) hidden.add(chip);
        }
        // Hides chips from the end of the last line until the button fits.
        const button = this._host.querySelector<HTMLElement>('.duc-chip--more');
        if (!button || lastTop === undefined) return;
        for (const chip of chips) chip._host.hidden = hidden.has(chip);
        let guard = chips.length;
        while (guard-- > 0 && button.offsetTop > lastTop + 1) {
            const last = shown().slice(-1)[0];
            if (!last) break;
            hidden.add(last);
            last._host.hidden = true;
        }
    }

    /**
     * Role of each chip; a set's are list items.
     * @docs-private
     */
    abstract _chipRole(chip: Chip): string | null;

    /** @docs-private */
    _tabIndex(chip: Chip): number | null {
        if (!this._takesFocus(chip)) return null;
        return chip === this._tabStop() ? 0 : -1;
    }

    /**
     * Whether a chip is selected; only a listbox's are.
     * @docs-private
     */
    _isSelected(_chip: Chip): boolean {
        return false;
    }

    /**
     * Whether the container disables a chip; a listbox does at its limit.
     * @docs-private
     */
    _isChipDisabled(_chip: Chip): boolean {
        return false;
    }

    /**
     * Whether selected chips show a checkmark; only a listbox's do.
     * @docs-private
     */
    _showsCheckmark(): boolean {
        return false;
    }

    /**
     * Handles a press on a chip; the listbox selects it.
     * @docs-private
     */
    _chipClicked(_chip: Chip): void {
        // A set's and a grid's chips do nothing when pressed.
    }

    /** @docs-private */
    _chipFocused(chip: Chip): void {
        this._keyManager.updateActiveItem(chip);
    }

    /**
     * Handles keys on a focused chip, other than removal keys.
     * @docs-private
     */
    _chipKeydown(chip: Chip, event: KeyboardEvent): void {
        if (this._onChipKey(chip, event)) return;
        // Chips wrap, so up and down step back and forward like left and right.
        if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && !hasModifierKey(event)) {
            event.preventDefault();
            if (event.key === 'ArrowDown') this._keyManager.setNextItemActive();
            else this._keyManager.setPreviousItemActive();
            return;
        }
        this._keyManager.onKeydown(event);
    }

    /** @docs-private */
    _chipRemoving(chip: Chip, key: 'Delete' | 'Backspace' | null): void {
        const index = this._chips().indexOf(chip);
        const hadFocus = chip._host.contains(this._document.activeElement);
        this._removed(chip);
        if (!hadFocus || index < 0) return;
        // Once the chip has gone, or stayed, since a `removed` handler may keep it.
        afterNextRender(() => this._refocus(chip, index, key), { injector: this._injector });
    }

    /** Whether a chip takes focus; a set's only when it does something. */
    protected abstract _takesFocus(chip: Chip): boolean;

    /** Tab stop when no chip was focused, or `undefined` for the first. */
    protected _preferredTabStop(_reachable: readonly Chip[]): Chip | undefined {
        return undefined;
    }

    /** Handles a key before the arrow keys, Home and End; returns `true` when handled. */
    protected _onChipKey(_chip: Chip, _event: KeyboardEvent): boolean {
        return false;
    }

    /** Called when a chip is removed; the grid removes its entry. */
    protected _removed(_chip: Chip): void {
        // A set holds no value, and a listbox's chips are never removable.
    }

    /** Focuses the fallback when no chip is left: the grid's input. */
    protected _focusFallback(): void {
        // A set has nowhere else to send it.
    }

    /**
     * Focuses the last reachable chip, for Backspace in a grid's input.
     * @docs-private
     */
    _focusLastChip(): boolean {
        const last = this._reachable().slice(-1)[0];
        if (!last) return false;
        this._keyManager.setActiveItem(last);
        return true;
    }

    protected _direction(): 'ltr' | 'rtl' {
        return getDirection(this._host) === 'rtl' ? 'rtl' : 'ltr';
    }

    private _refocus(chip: Chip, index: number, key: 'Delete' | 'Backspace' | null): void {
        const chips = this._chips();
        if (chips.includes(chip)) {
            chip.focus();
            return;
        }
        const reachable = (each: Chip | undefined): each is Chip =>
            !!each && !each._disabled() && !this._hidden().has(each) && this._takesFocus(each);
        // Delete moves to the chip now in its place; Backspace moves back.
        const after = chips.slice(index);
        const before = chips.slice(0, index).reverse();
        const order = key === 'Backspace' ? [...before, ...after] : [...after, ...before];
        const next = order.find(reachable);
        if (next) this._keyManager.setActiveItem(next);
        else this._focusFallback();
    }
}
