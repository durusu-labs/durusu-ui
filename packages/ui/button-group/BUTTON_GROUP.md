# Durusu UI — Button group

Related actions joined into one row or column. `<durusu-button-group>` joins the buttons written inside it edge to edge and gives them one appearance and one size. It holds no value and adds nothing to a press: each button still does its own work.

```html
<durusu-button-group aria-label="History">
    <button durusuButton (click)="back()">Back</button>
    <button durusuButton (click)="forward()">Forward</button>
</durusu-button-group>
```

```ts
import { ButtonGroupModule } from '@durusu/ui/button-group';
```

`ButtonGroupModule` brings the group and the buttons (`ButtonModule`). Import `ButtonGroup` on its own when you import the button classes yourself.

## When to use

| For                                                     | Use                  |
| ------------------------------------------------------- | -------------------- |
| Two to four actions that belong together                | a button group       |
| One main action with a menu of related ones             | a split button       |
| Options that stay pressed, one or several at a time     | a toggle group       |
| Actions that are unrelated, or of different importance  | buttons side by side |
| A control with text, an icon or a button inside its box | an input group       |

## Anatomy

- **host** — `durusu-button-group`, with `role="group"`. Name it with `aria-label` or `aria-labelledby` when the buttons alone do not say what they share.
- **buttons** — any `durusuButton` or `durusuIconButton` written as a child. The inner corners are square. Neighbours share exactly one line: each button lies over the edge of the one before it, and that earlier edge is not drawn. The line is the later button's, in its colour and state. Beside a disabled button it is the live button's, so a faded edge never stands in for a live one.
- **dividers** — between `filled`, `tonal` and `raised` buttons, which have no edge to share: a hairline in the content colour at `divider-opacity`.

## API

### `ButtonGroup`

Selector `durusu-button-group`, exported as `durusuButtonGroup`.

| Input         | Type                                            | Default        | Description                                           |
| ------------- | ----------------------------------------------- | -------------- | ----------------------------------------------------- |
| `appearance`  | `'filled' \| 'tonal' \| 'raised' \| 'outlined'` | `'outlined'`   | Appearance of every button. Wins over a button's own. |
| `color`       | `ColorWithNeutral`                              | —              | Colour of a button that sets none.                    |
| `size`        | `'small' \| 'medium' \| 'large'`                | `'medium'`     | Size of every button. Wins over a button's own.       |
| `orientation` | `'horizontal' \| 'vertical'`                    | `'horizontal'` | Whether the buttons form a row or a column.           |
| `disabled`    | `boolean`                                       | `false`        | Disables every button.                                |

The group takes no `text` appearance, since text buttons have no fill or edge to join. In development it warns and uses the configured appearance.

A button may still set its own `color`, such as one `danger` action in a neutral group, and its own `disabled` and `loading`.

### Config

```ts
import { provideButtonGroupConfig } from '@durusu/ui/button-group';

providers: [provideButtonGroupConfig({ appearance: 'tonal', size: 'small' })];
```

| Option       | Type                    | Default      |
| ------------ | ----------------------- | ------------ |
| `appearance` | `ButtonGroupAppearance` | `'outlined'` |
| `size`       | `Size`                  | `'medium'`   |

## In a narrow place

A row stays one row: its buttons shrink and cut their labels short. Icon buttons keep their size.

## Keyboard

Each button is a tab stop of its own, as it is outside a group. Inside a toolbar, the toolbar's arrow keys move between them.

## Accessibility

- The host is a `group`. A screen reader announces its name before the first button it reaches.
- An icon button needs an `aria-label`, in a group as anywhere.
- A disabled group disables each button natively.

## Theming

The buttons are themed with `button-overrides()`. The group's own tokens cover what joins them:

```scss
@use '@durusu/ui' as durusu;

.toolbar {
    @include durusu.button-group-overrides((divider-opacity: 0.5));
}
```

The tokens are listed in [TOKENS.md](./TOKENS.md).
