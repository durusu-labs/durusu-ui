import { signal, WritableSignal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KeyManager, KeyManagerOptions } from './key-manager';

interface Item {
    label: string;
    disabled: boolean;
}

const item = (label: string, disabled = false): Item => ({ label, disabled });

/** Gets a fixture item by index, and throws if there is none. */
const at = (items: readonly Item[], index: number): Item => {
    const found = items[index];
    if (!found) throw Error(`No fixture item at ${index}`);
    return found;
};

function make(
    items: Item[] = [item('Alpha'), item('Beta'), item('Gamma')],
    options: Partial<KeyManagerOptions<Item>> = {}
) {
    const source: WritableSignal<Item[]> = signal(items);
    const activated: Item[] = [];
    const manager = new KeyManager<Item>({
        items: source,
        label: i => i.label,
        onActivate: i => activated.push(i),
        ...options
    });
    return { manager, activated, source, items };
}

const key = (k: string, init: KeyboardEventInit = {}) =>
    new KeyboardEvent('keydown', { key: k, ...init });

describe('activation', () => {
    it('invokes onActivate on setActiveItem', () => {
        const { manager, activated, items } = make();
        manager.setActiveItem(at(items, 1));
        expect(manager.activeItem()).toBe(items[1]);
        expect(activated).toEqual([items[1]]);
    });

    it('invokes onActivate even when re-activating the current item', () => {
        // Consumers rely on this to focus a row again after the pointer left it.
        const { manager, activated, items } = make();
        manager.setActiveItem(at(items, 0));
        manager.setActiveItem(at(items, 0));
        expect(activated).toEqual([items[0], items[0]]);
    });

    it('does not invoke onActivate on updateActiveItem', () => {
        const { manager, activated, items } = make();
        manager.updateActiveItem(at(items, 1));
        expect(manager.activeItem()).toBe(items[1]);
        expect(activated).toEqual([]);
    });

    it('clears the active item on updateActiveItem(-1)', () => {
        const { manager, items } = make();
        manager.setActiveItem(at(items, 0));
        manager.updateActiveItem(-1);
        expect(manager.activeItem()).toBeNull();
    });
});

describe('navigation', () => {
    it('steps through matches when one letter is typed quickly again and again', () => {
        const items = [item('Apple'), item('Banana'), item('Avocado'), item('Apricot')];
        const { manager } = make(items);
        manager.onKeydown(key('a'));
        manager.onKeydown(key('a'));
        expect(manager.activeItem()).toBe(items[2]);
        manager.onKeydown(key('a'));
        expect(manager.activeItem()).toBe(items[3]);
        manager.onKeydown(key('a'));
        expect(manager.activeItem()).toBe(items[0]);
    });

    it('prefers a label that starts with the repeated letters themselves', () => {
        const items = [item('Anna'), item('Aaron'), item('Abel')];
        const { manager } = make(items);
        manager.onKeydown(key('a'));
        manager.onKeydown(key('a'));
        expect(manager.activeItem()).toBe(items[1]);
    });

    it('skips items the predicate rejects', () => {
        const items = [item('Alpha'), item('Beta', true), item('Gamma')];
        const { manager } = make(items, { skip: i => i.disabled });
        manager.setFirstItemActive();
        manager.setNextItemActive();
        expect(manager.activeItem()).toBe(items[2]);
    });

    it('defaults to skipping items whose `disabled` is true', () => {
        // With no `skip` given, the default reads `item.disabled`,
        // so the common case needs no options.
        const items = [item('Alpha'), item('Beta', true), item('Gamma')];
        const { manager } = make(items);
        manager.setFirstItemActive();
        manager.setNextItemActive();
        expect(manager.activeItem()).toBe(items[2]);
    });

    it('lets a custom predicate override the default entirely', () => {
        // Skipping nothing is a fair choice. The select makes it while its panel is open,
        // so that a screen reader can still find the disabled options.
        const items = [item('Alpha'), item('Beta', true), item('Gamma')];
        const { manager } = make(items, { skip: () => false });
        manager.setFirstItemActive();
        manager.setNextItemActive();
        expect(manager.activeItem()).toBe(items[1]);
    });

    it('stops at the end without wrap', () => {
        const { manager, items } = make();
        manager.setLastItemActive();
        manager.setNextItemActive();
        expect(manager.activeItem()).toBe(items[2]);
    });

    it('wraps when asked', () => {
        const { manager, items } = make(undefined, { wrap: true });
        manager.setLastItemActive();
        manager.setNextItemActive();
        expect(manager.activeItem()).toBe(items[0]);
    });

    it('does not loop forever when every item is skipped', () => {
        const items = [item('Alpha', true), item('Beta', true)];
        const { manager } = make(items, { skip: i => i.disabled, wrap: true });
        manager.setFirstItemActive();
        expect(manager.activeItem()).toBeNull();
    });
});

describe('onKeydown — what it claims to have handled', () => {
    it('does NOT consume a leading Space', () => {
        // This is the regression the file was written for.
        // Space is both a typeahead character and the key that activates an item,
        // and taking it here would prevent the click a menu item depends on.
        const { manager, items } = make();
        manager.setActiveItem(at(items, 0));
        expect(manager.onKeydown(key(' '))).toBe(false);
    });

    it('DOES consume a Space that continues a buffer in progress', () => {
        // The Space in "de luxe" is part of a search, not an activation,
        // so the rule depends on whether a search has started, not on the key.
        const { manager } = make([item('de luxe'), item('demo')]);
        expect(manager.onKeydown(key(' '))).toBe(false);
        manager.onKeydown(key('d'));
        expect(manager.onKeydown(key(' '))).toBe(true);
    });

    it('reports Tab as unhandled but still notifies the consumer', () => {
        const onTabOut = vi.fn();
        const { manager } = make(undefined, { onTabOut });
        expect(manager.onKeydown(key('Tab'))).toBe(false);
        expect(onTabOut).toHaveBeenCalledOnce();
    });

    it('ignores arrows on the wrong axis', () => {
        const { manager } = make(undefined, { orientation: 'horizontal' });
        expect(manager.onKeydown(key('ArrowDown'))).toBe(false);
        expect(manager.onKeydown(key('ArrowRight'))).toBe(true);
    });

    it('ignores Home and End unless enabled', () => {
        const { manager } = make();
        expect(manager.onKeydown(key('Home'))).toBe(false);
        const enabled = make(undefined, { homeAndEnd: true });
        expect(enabled.manager.onKeydown(key('Home'))).toBe(true);
    });

    it('ignores an IME composition event', () => {
        const { manager } = make();
        const composing = new KeyboardEvent('keydown', { key: 'ArrowDown', isComposing: true });
        expect(manager.onKeydown(composing)).toBe(false);
    });

    it('preventDefaults only what it handled', () => {
        const { manager } = make();
        const handled = key('ArrowDown');
        const spy = vi.spyOn(handled, 'preventDefault');
        manager.onKeydown(handled);
        expect(spy).toHaveBeenCalledOnce();

        const ignored = key('Tab');
        const ignoredSpy = vi.spyOn(ignored, 'preventDefault');
        manager.onKeydown(ignored);
        expect(ignoredSpy).not.toHaveBeenCalled();
    });
});

describe('modifiers', () => {
    it('ignores navigation held with an unlisted modifier', () => {
        const { manager } = make();
        expect(manager.onKeydown(key('ArrowDown', { shiftKey: true }))).toBe(false);
    });

    it('allows a modifier the consumer listed', () => {
        const { manager } = make(undefined, { allowedModifiers: ['shiftKey'] });
        expect(manager.onKeydown(key('ArrowDown', { shiftKey: true }))).toBe(true);
    });

    it('never treats Ctrl/Alt/Meta as typeahead', () => {
        // Ctrl+A selects everything in a multi-select. It is not a search for "a".
        const { manager } = make();
        expect(manager.onKeydown(key('a', { ctrlKey: true }))).toBe(false);
    });
});

describe('horizontal navigation in RTL', () => {
    it('flips Left and Right', () => {
        const items = [item('Alpha'), item('Beta')];
        const { manager } = make(items, {
            orientation: 'horizontal',
            direction: () => 'rtl'
        });
        manager.setFirstItemActive();
        manager.onKeydown(key('ArrowLeft'));
        expect(manager.activeItem()).toBe(items[1]);
    });

    it('does not flip in LTR', () => {
        const items = [item('Alpha'), item('Beta')];
        const { manager } = make(items, {
            orientation: 'horizontal',
            direction: () => 'ltr'
        });
        manager.setFirstItemActive();
        manager.onKeydown(key('ArrowRight'));
        expect(manager.activeItem()).toBe(items[1]);
    });
});

describe('typeahead', () => {
    beforeEach(() => vi.useFakeTimers());

    it('is inert without a label accessor', () => {
        const manager = new KeyManager<Item>({
            items: signal([item('Alpha')]),
            onActivate: () => undefined
        });
        expect(manager.onKeydown(key('A'))).toBe(false);
    });

    // With nothing active, the search starts at the first item,
    // so a single character must not pass over item 0 for a later match.
    it('considers the first item when nothing is active', () => {
        const items = [item('Apple'), item('Banana'), item('Avocado')];
        const { manager } = make(items);
        manager.onKeydown(key('a'));
        expect(manager.activeItem()).toBe(items[0]);
    });

    it('cycles through matches on repeated presses', () => {
        const items = [item('Apple'), item('Banana'), item('Avocado')];
        const { manager } = make(items);
        manager.onKeydown(key('a'));
        vi.advanceTimersByTime(201);
        manager.onKeydown(key('a'));
        expect(manager.activeItem()).toBe(items[2]);
        vi.advanceTimersByTime(201);
        manager.onKeydown(key('a'));
        expect(manager.activeItem()).toBe(items[0]);
    });

    it('skips items the predicate rejects', () => {
        const items = [item('Apple', true), item('Avocado')];
        const { manager } = make(items);
        manager.onKeydown(key('a'));
        expect(manager.activeItem()).toBe(items[1]);
    });

    it('does not preventDefault a leading Space', () => {
        const { manager } = make();
        const space = key(' ');
        const spy = vi.spyOn(space, 'preventDefault');
        manager.onKeydown(space);
        expect(spy).not.toHaveBeenCalled();
    });

    it('matches a prefix case-insensitively', () => {
        const { manager, items } = make();
        manager.onKeydown(key('b'));
        expect(manager.activeItem()).toBe(items[1]);
    });

    it('searches FORWARD from the active item on a single character', () => {
        const items = [item('Ant'), item('Bee'), item('Ape')];
        const { manager } = make(items);
        manager.setActiveItem(at(items, 0));
        manager.onKeydown(key('a'));
        expect(manager.activeItem()).toBe(items[2]);
    });

    it('starts AT the active item once a buffer is building', () => {
        // A single character searches from the next item, so repeated presses cycle.
        // A longer term starts at the active one, so "ab" keeps the "Abbot" that
        // "a" just found rather than moving past it.
        const items = [item('Bee'), item('Abbot'), item('Acorn')];
        const { manager } = make(items);
        manager.onKeydown(key('a'));
        expect(manager.activeItem()).toBe(items[1]);
        manager.onKeydown(key('b'));
        expect(manager.activeItem()).toBe(items[1]);
    });

    it('expires the buffer after the debounce', () => {
        const items = [item('Abbot'), item('Bee')];
        const { manager } = make(items, { typeaheadDebounceTime: 200 });
        manager.onKeydown(key('a'));
        vi.advanceTimersByTime(201);
        manager.onKeydown(key('b'));
        expect(manager.activeItem()).toBe(items[1]);
    });

    it('is cancelled by navigation, so arrows never extend a search', () => {
        const items = [item('Abbot'), item('Bee'), item('Acorn')];
        const { manager } = make(items);
        manager.onKeydown(key('a'));
        manager.onKeydown(key('ArrowDown'));
        expect(manager.isTyping()).toBe(false);
    });

    it('reports isTyping only while a buffer is live', () => {
        const { manager } = make(undefined, { typeaheadDebounceTime: 200 });
        expect(manager.isTyping()).toBe(false);
        manager.onKeydown(key('a'));
        expect(manager.isTyping()).toBe(true);
        vi.advanceTimersByTime(201);
        expect(manager.isTyping()).toBe(false);
    });
});

describe('reacting to the item list changing', () => {
    it('keeps the active item by reference when the list is rebuilt', () => {
        // Filtering creates a new array, and the same item must stay active.
        const { manager, source, items } = make();
        manager.setActiveItem(at(items, 1));
        source.set([...items]);
        expect(manager.activeItem()).toBe(items[1]);
    });

    it('drops the active item when it leaves the list', () => {
        const { manager, source, items } = make();
        manager.setActiveItem(at(items, 2));
        source.set([at(items, 0), at(items, 1)]);
        expect(manager.activeItem()).toBeNull();
    });
});

describe('falsy items', () => {
    // `T` is unconstrained, so '', 0 and false are real items, not gaps.
    it('navigates onto falsy items', () => {
        const source = signal<readonly number[]>([0, 1, 2]);
        const manager = new KeyManager<number>({ items: source, onActivate: () => undefined });
        manager.setFirstItemActive();
        expect(manager.activeItem()).toBe(0);
        manager.setNextItemActive();
        expect(manager.activeItem()).toBe(1);
    });

    it('typeahead-matches an empty-string label', () => {
        const source = signal<readonly string[]>(['', 'x']);
        const manager = new KeyManager<string>({
            items: source,
            label: value => value || 'blank',
            onActivate: () => undefined
        });
        manager.onKeydown(key('b'));
        expect(manager.activeIndex()).toBe(0);
    });
});

describe('Home and End', () => {
    it('activate the first and last enabled items', () => {
        const items = [item('Alpha', true), item('Beta'), item('Gamma'), item('Delta', true)];
        const { manager } = make(items, { homeAndEnd: true });
        manager.onKeydown(key('End'));
        expect(manager.activeItem()).toBe(items[2]);
        manager.onKeydown(key('Home'));
        expect(manager.activeItem()).toBe(items[1]);
    });
});

describe('options given as functions', () => {
    it('reads orientation, wrap and homeAndEnd on each key', () => {
        const orientation = signal<'vertical' | 'horizontal'>('vertical');
        const wrap = signal(false);
        const homeAndEnd = signal(false);
        const { manager, items } = make(undefined, { orientation, wrap, homeAndEnd });
        manager.setActiveItem(2);

        expect(manager.onKeydown(key('ArrowDown'))).toBe(true);
        expect(manager.activeItem()).toBe(items[2]);
        wrap.set(true);
        manager.onKeydown(key('ArrowDown'));
        expect(manager.activeItem()).toBe(items[0]);

        orientation.set('horizontal');
        expect(manager.onKeydown(key('ArrowDown'))).toBe(false);
        manager.onKeydown(key('ArrowRight'));
        expect(manager.activeItem()).toBe(items[1]);

        expect(manager.onKeydown(key('End'))).toBe(false);
        homeAndEnd.set(true);
        manager.onKeydown(key('End'));
        expect(manager.activeItem()).toBe(items[2]);
    });
});

describe('destroy', () => {
    it('clears a pending typeahead timer', () => {
        vi.useFakeTimers();
        const { manager } = make();
        manager.onKeydown(key('a'));
        manager.destroy();
        expect(() => vi.runAllTimers()).not.toThrow();
        expect(manager.isTyping()).toBe(false);
    });
});
