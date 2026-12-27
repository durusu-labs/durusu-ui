import { computed, effect, Signal, signal, untracked } from '@angular/core';
import { KeyManager, KeyManagerOptions } from '@durusu/base/a11y';
import { AnyOption } from './option-parent';

/** Object that can be used to configure an {@link OptionCursor}. */
export interface OptionCursorOptions<T extends AnyOption> {
    /** The rows, in order. */
    readonly options: Signal<readonly T[]>;

    /** Whether the rows are shown. While hidden, no row is active, but the keys still move. */
    readonly shown?: Signal<boolean>;

    /** Where focus is while the keys move: on the active row, or in an input. */
    readonly focus: 'rows' | 'input';

    /** Function that reveals the active row. Defaults to scrolling it into view and focusing it. */
    readonly reveal?: (option: T) => void;

    /** Whether typing finds a row by its label. Defaults to `true`. */
    readonly typeahead?: boolean;

    /** Function that says which rows the keys skip besides hidden ones. Defaults to disabled. */
    readonly skip?: (option: T) => boolean;

    /** Whether the keys wrap from one end of the list to the other. Defaults to `false`. */
    readonly wrap?: boolean;

    /** Whether Home and End move to the first and last rows. Defaults to `false`. */
    readonly homeAndEnd?: boolean;

    /** Modifier keys that may be held while the arrows move. Defaults to none. */
    readonly allowedModifiers?: KeyManagerOptions<T>['allowedModifiers'];

    /** Function called on Tab, so the parent can react to focus leaving the list. */
    readonly onTabOut?: () => void;
}

/** Tracks the row the keys are on in any list of `durusu-option`s, and reveals it. */
export class OptionCursor<T extends AnyOption = AnyOption> {
    /** The key manager that moves the cursor: arrows, Home and End, and typeahead. */
    readonly keys: KeyManager<T>;

    /** The active row while the rows are on show, or `null`. */
    readonly active: Signal<T | null>;

    /** ID of the active row, for `aria-activedescendant`, or `null` when there is none. */
    readonly activeId: Signal<string | null>;

    /**
     * The active row in a signal of its own, for a parent's `activeOption`.
     * Rows reading `active` would all be checked again whenever a row comes or goes,
     * which is slow for large lists.
     */
    readonly rowActive: Signal<T | null>;

    private readonly _rowActive = signal<T | null>(null);

    constructor(private readonly _options: OptionCursorOptions<T>) {
        const shown = _options.shown;
        const skip = _options.skip ?? ((option: T) => option.disabled());
        this.keys = new KeyManager<T>({
            items: _options.options,
            wrap: _options.wrap ?? false,
            homeAndEnd: _options.homeAndEnd ?? false,
            allowedModifiers: _options.allowedModifiers ?? [],
            // A row a filter hid isn't drawn, so the keys never land on it.
            skip: option => option._hidden() || skip(option),
            ...(_options.typeahead === false ? {} : { label: (option: T) => option.viewValue }),
            ...(_options.onTabOut ? { onTabOut: _options.onTabOut } : {}),
            onActivate: option => {
                if (!shown || shown()) this._reveal(option);
            }
        });
        this.active = computed(() => (!shown || shown() ? this.keys.activeItem() : null));
        this.activeId = computed(() => this.active()?.id() ?? null);
        this.rowActive = this._rowActive.asReadonly();
        // The rows changed, or the parent moved the keys itself.
        effect(() => {
            const active = this.active();
            untracked(() => this._rowActive.set(active));
        });
    }

    /** Moves to a row, by reference or by index, and reveals it. `null` or `-1` clears it. */
    moveTo(target: T | number | null): void {
        if (target === null || target === -1) this.keys.updateActiveItem(-1);
        else this.keys.setActiveItem(target);
        this._syncRow();
    }

    /** Makes a row active without revealing it. `null` or `-1` clears it. */
    mark(target: T | number | null): void {
        this.keys.updateActiveItem(target ?? -1);
        this._syncRow();
    }

    /** Moves to the first row the keys can reach. */
    moveToFirst(): void {
        this.keys.setFirstItemActive();
        this._syncRow();
    }

    /** Moves to the last row the keys can reach. */
    moveToLast(): void {
        this.keys.setLastItemActive();
        this._syncRow();
    }

    /**
     * Handles a key that moves the cursor.
     * @returns Whether the key was handled.
     */
    onKeydown(event: KeyboardEvent): boolean {
        const handled = this.keys.onKeydown(event);
        this._syncRow();
        return handled;
    }

    /** Whether typeahead is collecting characters, so Space types rather than picks. */
    isTyping(): boolean {
        return this.keys.isTyping();
    }

    /** Ends the typeahead timer. Call it when the parent is destroyed. */
    destroy(): void {
        this.keys.destroy();
    }

    /** Sets the active row at once, without waiting for the next render. */
    private _syncRow(): void {
        this._rowActive.set(untracked(this.active));
    }

    /** Reveals a row, by the parent's `reveal` or by focus and scrolling. */
    private _reveal(option: T): void {
        if (this._options.reveal) {
            this._options.reveal(option);
            return;
        }
        if (this._options.focus === 'rows') option.focus({ preventScroll: true });
        option.scrollIntoView();
    }
}
