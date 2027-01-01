# Durusu UI — Command menu

A command menu finds and runs commands by typing: a search field over a list that narrows with each key. The arrow keys move through what is left and Enter runs the row they are on, so the hands stay on the keyboard. It sits in the
page, or in a dialog that a shortcut opens from anywhere, as a command palette.

To pick a value for a form field, use a combobox or an autocomplete. A short list of actions on one button is a menu.

```ts
import { CommandMenuModule, provideCommandMenuConfig } from '@durusu/ui/command-menu';
```

```html
<durusu-command-menu #menu="durusuCommandMenu">
  <durusu-command-menu-group label="Suggestions">
    <button commandMenuItem (click)="openCalendar()">
      <durusu-icon name="calendar" />
      Calendar
    </button>
    <a commandMenuItem routerLink="/people">
      <durusu-icon name="search" />
      Search people
    </a>
  </durusu-command-menu-group>
  <durusu-command-menu-group label="Settings">
    <button commandMenuItem [keywords]="['preferences', 'options']" (click)="openSettings()">
      <durusu-icon name="settings" />
      Settings
      <kbd commandMenuShortcut>⌘S</kbd>
    </button>
  </durusu-command-menu-group>
  <p commandMenuEmpty>No results for “{{ menu.query() }}”.</p>
</durusu-command-menu>
```

## Anatomy

| Part     | Notes                                                                                                      |
| -------- | ---------------------------------------------------------------------------------------------------------- |
| search   | The field, built in, with a search icon. Focus stays in it throughout.                                     |
| list     | The items, in groups or on their own. It scrolls past the `list-max-height` token.                         |
| group    | `<durusu-command-menu-group label>`. A labelled set of items, hidden while none of them matches.           |
| item     | `commandMenuItem` on a `<button>` or an `<a>`. Its `(click)` runs on a press and on Enter alike.           |
| shortcut | `commandMenuShortcut` in an item: the keys that run it elsewhere, drawn at its end and left out of search. |
| empty    | `commandMenuEmpty`. Shown while nothing matches.                                                           |
| footer   | Optional: `commandMenuFooter`, a row at the foot, for key hints.                                           |

## The menu

| Member          | Default                       | Notes                                                                        |
| --------------- | ----------------------------- | ---------------------------------------------------------------------------- |
| `[(query)]`     | `''`                          | What is typed. Two-way.                                                      |
| `filter`        | `'contains'`                  | How items match. See [Filtering](#filtering).                                |
| `placeholder`   | `'Type a command or search…'` | The field's placeholder, and its accessible name unless `aria-label` is set. |
| `aria-label`    | the placeholder               | Names the field and the list.                                                |
| `closeOnSelect` | `true`                        | Inside a dialog, choosing an item closes it.                                 |
| `(itemSelect)`  | —                             | The item chosen, for one handler in place of a `(click)` on each item.       |
| `active()`      | —                             | The item the keys are on, or `null`.                                         |
| `empty()`       | —                             | Whether nothing matches.                                                     |
| `focus()`       | —                             | Moves focus to the field.                                                    |

An item takes `value`, a string for `(itemSelect)` to tell items apart, `keywords`, more words it is found by, and `disabled`, which keeps it in the list, dimmed, and out of the keys' way.

```html
<durusu-command-menu (itemSelect)="run($event.value())">
  <button commandMenuItem value="new-file">New file</button>
  <button commandMenuItem value="new-folder">New folder</button>
</durusu-command-menu>
```

The defaults come from `provideCommandMenuConfig()`:

```ts
provideCommandMenuConfig({ placeholder: 'Rechercher une commande…', filter: 'startsWith' })
```

## Filtering

Each key filters the items by their text and their `keywords`, ignoring case and accents, and the first match becomes the active item. Items keep the order they are written in.

| `filter`       | Matches                                                                       |
| -------------- | ----------------------------------------------------------------------------- |
| `'contains'`   | Items whose text or keywords hold what is typed.                              |
| `'startsWith'` | Items whose text or a keyword starts with it.                                 |
| `'none'`       | Everything. For items that come from a search on the server.                  |
| a function     | `(text, query, keywords) => boolean`, for matching of your own, fuzzy or not. |

With `'none'`, render the items from what `query` returns:

```html
<durusu-command-menu filter="none" [(query)]="query">
  @for (page of results(); track page.id) {
    <a commandMenuItem [routerLink]="page.url">{{ page.title }}</a>
  }
  <p commandMenuEmpty>No pages found.</p>
</durusu-command-menu>
```

## In a dialog

`<durusu-command-menu-dialog>` opens the menu over the page, near the top of the viewport, on Ctrl K or ⌘K, and the same keys close it. Focus starts in the field. Choosing an item closes it, as Escape and a click outside do, and focus
goes back to where it was.

```html
<button durusuButton="outlined" (click)="palette.show()">Search commands</button>

<durusu-command-menu-dialog #palette="durusuCommandMenuDialog">
  <ng-template>
    <durusu-command-menu>
      <button commandMenuItem (click)="newFile()">New file</button>
      <button commandMenuItem (click)="newFolder()">New folder</button>
      <p commandMenuEmpty>No commands found.</p>
    </durusu-command-menu>
  </ng-template>
</durusu-command-menu-dialog>
```

| Member                          | Default          | Notes                                                                                                              |
| ------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| `[(open)]`                      | `false`          | Whether it is open. Two-way.                                                                                       |
| `shortcut`                      | `'k'`            | The key that, with Ctrl or ⌘, opens and closes it, unless something else has handled the press. `null` binds none. |
| `aria-label`                    | `'Command menu'` | Names the dialog.                                                                                                  |
| `panelClass`                    | —                | Classes on the pane.                                                                                               |
| `(opened)`                      | —                | Emits once it has entered. Not if it closed before then.                                                           |
| `(closed)`                      | —                | Emits once it has closed.                                                                                          |
| `show()`, `close()`, `toggle()` | —                | Do from code what `open` does.                                                                                     |

Its width and its distance from the top are the custom properties
`--duc-command-menu-dialog-width` and `--duc-command-menu-dialog-offset`.

## Keyboard

| Key                | Does                                             |
| ------------------ | ------------------------------------------------ |
| Down, Up           | Move to the next or the previous item, and wrap. |
| Page Down, Page Up | Move by a page of items.                         |
| Home, End          | Move to the first or the last item.              |
| Enter              | Runs the active item, as a click on it does.     |
| Escape             | In a dialog, closes it.                          |

The field is a `combobox` that controls a `listbox`, and the active item is its `aria-activedescendant`, so a screen reader reads each item as the keys reach it. Groups are named by their labels. Disabled items are skipped.

## Theming

```scss
@use '@durusu/ui' as durusu;

.palette {
  @include durusu.command-menu-overrides(
    (
      list-max-height: 28rem,
      item-border-radius: 0
    )
  );
}
```

The tokens are listed in [TOKENS.md](./TOKENS.md).
