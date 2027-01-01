import { computed, linkedSignal, Signal } from '@angular/core';
import { ManagedTimeout } from '@durusu/base/utils';
import { hasModifierKey, hasOnlyModifierKeys, isComposingEvent, ModifierKey } from './key-events';

/** Default time in milliseconds for which typed characters build one search. */
const DEFAULT_TYPEAHEAD_DEBOUNCE_TIME = 200;

/** Reads an option given either as a value or as a function, such as a signal, that gives it. */
function read<T>(option: T | (() => T)): T {
    return typeof option === 'function' ? (option as () => T)() : option;
}

/**
 * Object that can be used to configure a `KeyManager`. `wrap`, `orientation`
 * and `homeAndEnd` take a value, or a function such as a signal that is read on each key.
 */
export interface KeyManagerOptions<T> {
    /** Items to navigate. */
    items: Signal<readonly T[]>;

    /** Function called when navigation or typeahead makes an item active. */
    onActivate: (item: T, index: number) => void;

    /** Function called on Tab, so that the consumer can react to focus leaving the list. */
    onTabOut?: () => void;

    /** Function that says which items navigation skips. */
    skip?: (item: T) => boolean;

    /** Whether navigation wraps from one end of the list to the other. Defaults to `false`. */
    wrap?: boolean | (() => boolean);

    /** Axis the arrow keys move along. Defaults to `'vertical'`. */
    orientation?: 'vertical' | 'horizontal' | (() => 'vertical' | 'horizontal');

    /** Function that gives the layout direction. */
    direction?: () => 'ltr' | 'rtl';

    /** Whether Home and End make the first and last items active. Defaults to `false`. */
    homeAndEnd?: boolean | (() => boolean);

    /** Modifier keys that may be held while navigating. Defaults to none. */
    allowedModifiers?: readonly ModifierKey[];

    /** Function that gives an item's label. Typeahead works only when this is given. */
    label?: (item: T) => string;

    /** Time in milliseconds for which typed characters build one search. Defaults to 200. */
    typeaheadDebounceTime?: number;
}

/** Keyboard navigation for a list of items, such as a menu or a listbox. */
export class KeyManager<T> {
    private readonly _options: KeyManagerOptions<T>;

    /** Function that says which items navigation skips. */
    private readonly _skip: (item: T) => boolean;

    /** Characters typed so far in the current search, in upper case. */
    private _buffer = '';

    /** Timer that clears the search once typing pauses. */
    private readonly _typeaheadTimer = new ManagedTimeout();

    /** Index of the active item, or -1 when there is none. */
    private readonly _activeIndex = linkedSignal<readonly T[], number>({
        source: () => this._options.items(),
        computation: (items, previous) => {
            if (!previous || previous.value < 0) return previous?.value ?? -1;
            // Bounds rather than truthiness, since `undefined` can be an item too.
            if (previous.value >= previous.source.length) return -1;
            return items.indexOf(previous.source[previous.value] as T);
        }
    });

    /** Index of the active item, or -1 when there is none. */
    readonly activeIndex: Signal<number> = this._activeIndex.asReadonly();

    /** The active item, or `null` when there is none. */
    readonly activeItem: Signal<T | null> = computed(
        () => this._options.items()[this._activeIndex()] ?? null
    );

    constructor(options: KeyManagerOptions<T>) {
        this._options = options;
        this._skip =
            options.skip ??
            (item => (item as { disabled?: boolean } | null | undefined)?.disabled === true);
    }

    /** Handles a keydown, and calls `preventDefault` on it if it was handled. */
    onKeydown(event: KeyboardEvent): boolean {
        if (isComposingEvent(event)) return false;
        const options = this._options;
        const modifiersAllowed = this._modifiersAllowed(event);
        const horizontal = read(options.orientation) === 'horizontal';
        const rtl = () => options.direction?.() === 'rtl';

        switch (event.key) {
            case 'Tab':
                options.onTabOut?.();
                return false;
            case 'ArrowDown':
                if (horizontal || !modifiersAllowed) return false;
                this.setNextItemActive();
                break;
            case 'ArrowUp':
                if (horizontal || !modifiersAllowed) return false;
                this.setPreviousItemActive();
                break;
            case 'ArrowRight':
                if (!horizontal || !modifiersAllowed) return false;
                if (rtl()) this.setPreviousItemActive();
                else this.setNextItemActive();
                break;
            case 'ArrowLeft':
                if (!horizontal || !modifiersAllowed) return false;
                if (rtl()) this.setNextItemActive();
                else this.setPreviousItemActive();
                break;
            case 'Home':
                if (!read(options.homeAndEnd) || !modifiersAllowed) return false;
                this.setFirstItemActive();
                break;
            case 'End':
                if (!read(options.homeAndEnd) || !modifiersAllowed) return false;
                this.setLastItemActive();
                break;
            default:
                // A character typeahead took is reported as handled, so that its default is
                // prevented.
                if (this._handleTypeahead(event)) {
                    event.preventDefault();
                    return true;
                }
                return false;
        }

        this.cancelTypeahead();
        event.preventDefault();
        return true;
    }

    /** Makes an item active, by index or by reference, and always calls `onActivate`. */
    setActiveItem(itemOrIndex: T | number): void {
        this.updateActiveItem(itemOrIndex);
        const items = this._options.items();
        const index = this._activeIndex();
        if (this._inRange(index, items.length)) this._options.onActivate(items[index] as T, index);
    }

    /** Makes an item active, by index or by reference, without calling `onActivate`. */
    updateActiveItem(itemOrIndex: T | number): void {
        const items = this._options.items();
        const index =
            typeof itemOrIndex === 'number' ? itemOrIndex : items.indexOf(itemOrIndex as T);
        this._activeIndex.set(index);
    }

    /** Makes the first item that is not skipped active. */
    setFirstItemActive(): void {
        this._activateFromIndex(0, 1);
    }

    /** Makes the last item that is not skipped active. */
    setLastItemActive(): void {
        this._activateFromIndex(this._options.items().length - 1, -1);
    }

    /** Makes the next item that is not skipped active, or the first when none is active. */
    setNextItemActive(): void {
        if (this._activeIndex() < 0) this.setFirstItemActive();
        else this._activateByDelta(1);
    }

    /** Makes the previous item that is not skipped active. */
    setPreviousItemActive(): void {
        if (this._activeIndex() < 0 && read(this._options.wrap)) this.setLastItemActive();
        else this._activateByDelta(-1);
    }

    /** Whether a typeahead search is in progress. */
    isTyping(): boolean {
        return this._buffer.length > 0;
    }

    /** Ends the typeahead search in progress, if there is one. */
    cancelTypeahead(): void {
        this._typeaheadTimer.cancel();
        this._buffer = '';
    }

    /** Ends the typeahead search and its timer. Call it when the list is destroyed. */
    destroy(): void {
        this.cancelTypeahead();
    }

    /** Whether the modifiers held allow a navigation key to be handled. */
    private _modifiersAllowed(event: KeyboardEvent): boolean {
        return hasOnlyModifierKeys(event, this._options.allowedModifiers ?? []);
    }

    /** Whether an index falls within the list. */
    private _inRange(index: number, length: number): boolean {
        // We test the bounds rather than whether the item is truthy, because `T` is unconstrained,
        // so `''`, `0`, `null` and `false` are all real items.
        return Number.isInteger(index) && index >= 0 && index < length;
    }

    /** Makes the next or previous item that is not skipped active, wrapping if the list wraps. */
    private _activateByDelta(delta: -1 | 1): void {
        const items = this._options.items();
        if (items.length === 0) return;

        if (read(this._options.wrap)) {
            for (let step = 1; step <= items.length; step++) {
                const index = (this._activeIndex() + delta * step + items.length) % items.length;
                if (this._isActivatable(items, index)) {
                    this.setActiveItem(index);
                    return;
                }
            }
            return;
        }
        this._activateFromIndex(this._activeIndex() + delta, delta);
    }

    /** Makes the item at an index active, or the nearest one past it that is not skipped. */
    private _activateFromIndex(index: number, fallbackDelta: -1 | 1): void {
        const items = this._options.items();
        const length = items.length;
        while (this._inRange(index, length)) {
            if (this._isActivatable(items, index)) {
                this.setActiveItem(index);
                return;
            }
            index += fallbackDelta;
        }
    }

    /** Adds a typed character to the search, and searches straight away. */
    // A Space here is a letter of the search: held down, it types on.
    // eslint-disable-next-line durusu/act-once-per-press
    private _handleTypeahead(event: KeyboardEvent): boolean {
        const label = this._options.label;
        if (!label) return false;
        if (hasModifierKey(event, 'altKey', 'ctrlKey', 'metaKey')) return false;
        if (event.key.length !== 1) return false;
        // A Space that starts a search is the key that activates the item,
        // so we leave it alone because preventing it would stop the click a menu item depends on.
        if (event.key === ' ' && !this._buffer) return false;

        this._buffer += event.key.toLocaleUpperCase();
        // The timer only clears the search.
        this._typeaheadTimer.cancel();
        this._typeaheadTimer.schedule(() => {
            this._buffer = '';
        }, this._options.typeaheadDebounceTime ?? DEFAULT_TYPEAHEAD_DEBOUNCE_TIME);

        // One letter typed again and again steps through the items it starts,
        // as a native select does.
        const repeated = this._buffer.split('').every(char => char === this._buffer[0]);
        if (!this._search(this._buffer, label) && repeated && this._buffer.length > 1) {
            this._search(this._buffer.charAt(0), label);
        }
        return true;
    }

    /**
     * Makes the next item whose label starts with the search term active, wrapping round,
     * and says whether one did.
     */
    private _search(searchTerm: string, label: (item: T) => string): boolean {
        if (!searchTerm) return false;
        const items = this._options.items();
        if (items.length === 0) return false;
        const active = this._activeIndex();
        const start = active < 0 ? 0 : active + (searchTerm.length === 1 ? 1 : 0);

        for (let step = 0; step < items.length; step++) {
            const index = (start + step) % items.length;
            const item = items[index];
            if (
                item !== undefined &&
                this._isActivatable(items, index) &&
                label(item).trim().toLocaleUpperCase().startsWith(searchTerm)
            ) {
                this.setActiveItem(index);
                return true;
            }
        }
        return false;
    }

    /** Whether the item at an index is in the list and not skipped. */
    private _isActivatable(items: readonly T[], index: number): boolean {
        return this._inRange(index, items.length) && !this._skip(items[index] as T);
    }
}
