# Durusu Base — Key manager

`KeyManager`, a class of `@durusu/base/a11y`, moves through a list of items with the keyboard: the arrow keys, Home and End, and typing the start of an item's label. It keeps track of the active item, and leaves what "active" means to the component. A menu moves focus to the active item; a listbox keeps focus on itself and points `aria-activedescendant` at it. One key manager serves both.

```ts
import { KeyManager } from '@durusu/base/a11y';
```

The same folder holds the functions that read modifier keys, input method composition and Escape, which the key manager and many components use on their own.

## Using it

Give the key manager its `KeyManagerOptions`: at least the items as a signal and a function to call when an item becomes active. Pass it every keydown, and destroy it with its owner:

```ts
export class Menu {
  private readonly _keys = new KeyManager<MenuItem>({
    items: this._items,
    wrap: true,
    homeAndEnd: true,
    skip: item => item.disabled(),
    label: item => item._label(),
    onActivate: item => item.focus(this._focusOrigin),
    onTabOut: () => this._trigger?._close('tab')
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this._keys.destroy());
  }

  protected _onKeydown(event: KeyboardEvent): void {
    this._keys.onKeydown(event);
  }
}
```

`onKeydown()` returns whether it handled the key, and calls `preventDefault()` on every key it handles, and on no other. A component that handles more keys of its own, such as Enter, checks the result first.

## Focus or aria-activedescendant

`onActivate(item, index)` is the only place the two patterns differ.

- **Focus.** The component moves focus to the item, as the menu above does. Assistive technology follows focus.
- **`aria-activedescendant`.** Focus stays on the list or on an input, and the component points `aria-activedescendant` at the active item's ID and scrolls it into view. A select and an autocomplete work this way, so that typing goes on in the input.

`onActivate` is called every time `setActiveItem()` is, even for the item that is already active, so that a component can focus a row again after the pointer left it. `updateActiveItem()` changes the active item without calling it, for when the component has already done what activation would do, such as when the user clicked the item.

## The active item

`activeIndex` and `activeItem` are signals, so templates and effects can read them directly. With no active item, they are -1 and `null`.

When the list changes, the active item stays active if it is still in the new list, found by reference, so filtering or reordering doesn't lose it. If it has gone, there is no active item.

Items can be anything, including `''`, `0` and `false`. The key manager checks indexes against the list rather than checking whether an item is truthy.

## Keys

| Key                   | Does                                                          | When                                   |
| --------------------- | ------------------------------------------------------------- | -------------------------------------- |
| Down, Up              | next and previous item                                        | `orientation: 'vertical'`, the default |
| Right, Left           | next and previous item, swapped when `direction()` is `'rtl'` | `orientation: 'horizontal'`            |
| Home, End             | first and last item                                           | `homeAndEnd: true`                     |
| Tab                   | calls `onTabOut()`, and is not handled, so focus moves on     | always                                 |
| A printable character | typeahead                                                     | `label` is given                       |

Navigation passes over the items `skip` returns `true` for. By default these are items whose `disabled` property is `true`. Pass `skip: () => false` to stop on every item: a select does that while its panel is open, so that a screen reader can still find the disabled options.

With `wrap: true`, moving past either end goes round to the other. Without it, navigation stops at the ends.

`wrap`, `orientation` and `homeAndEnd` take a value, or a function such as a signal, which is read on each key. A component whose orientation is an input passes the signal itself:

```ts
private readonly _keys = new KeyManager({
  items: this.tabs,
  orientation: this.orientation,
  direction: () => getDirection(this._host),
  onActivate: (_tab, index) => this._focusTab(index)
});
```

A navigation key held with a modifier is not handled, so that shortcuts such as Shift+Down for extending a selection reach the component. List the modifiers navigation may be held with in `allowedModifiers`.

Keys pressed while an input method editor is composing text are never handled, since they belong to the composition.

## Typeahead

Typing the start of an item's label makes that item active. Typeahead works only when `label` is given, and compares labels without regard to case or leading and trailing spaces.

- **A single character** searches from the item after the active one, so pressing `a` again moves on to the next item starting with "a", wrapping round.
- **Several characters** typed in quick succession build one search, which starts at the active item, so typing "ab" keeps the "Abbot" that "a" found.
- **One letter typed again and again** steps through the items it starts, as a native select does, unless a label starts with the repeated letters themselves: "aa" finds "Aaron" before moving on to the next "a".
- **The search ends** 200 milliseconds after the last character, or after `typeaheadDebounceTime`. Any navigation key the key manager handles ends it too, as does `cancelTypeahead()`. `isTyping()` says whether a search is in progress.
- **The search runs on every character**, not when the timer fires, so a single letter moves straight away.

A Space that would start a search is left alone, because Space is also the key that activates an item, and preventing it would stop the click a menu item depends on. A Space within a search is part of it, as in "de luxe".
Characters typed with Ctrl, Alt or Meta held are shortcuts, not searches.

## Key event helpers

| Function                              | Says whether                                                                                                                             |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `hasModifierKey(event, ...modifiers)` | any of the modifiers is held, or any modifier at all when none are named                                                                 |
| `hasOnlyModifierKeys(event, allowed)` | no modifier is held but the allowed ones                                                                                                 |
| `isComposingEvent(event)`             | the key belongs to text an input method editor is composing                                                                              |
| `isEscapeDismissal(event)`            | the key is an Escape an overlay should close on: no modifier held, not already handled, and not ending a composition                     |
| `isCommandShortcut(event, key)`       | the key is pressed with Ctrl or ⌘ alone and not already handled; on a layout with no Latin letters, the key in the letter's place counts |

A modifier, `ModifierKey`, is named as the `KeyboardEvent` property that reports it:
`'altKey'`, `'shiftKey'`, `'ctrlKey'` and `'metaKey'`. `ALL_MODIFIERS` lists
the four.

`isEscapeDismissal()` lets overlays stack. The topmost one to close calls `preventDefault()`, and the ones beneath see that the Escape has been handled and stay open. An Escape pressed while an input method editor is composing text cancels the composition, so it closes nothing.
