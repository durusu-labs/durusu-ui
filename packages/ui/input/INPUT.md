# Durusu UI — Input

`durusuInput` makes a native `<input>` or `<textarea>` a [field](../field/FIELD.md)'s control. It reports focus, value, disabled, read-only and invalid to whatever is round it. The element stays native, so forms, autofill, password managers and mobile keyboards behave as on any input.

The input draws its own box: on its own, and in a field, which labels and describes it. In an [input group](../input-group/INPUT_GROUP.md) the group draws one box round the input and its addons, and the input is bare.

The height of its box is the field's `size`, or else `provideInputConfig({ size })`.

```html
<durusu-field>
    <label fieldLabel>Email</label>
    <input durusuInput type="email" autocomplete="email" formControlName="email" />
</durusu-field>
```

```ts
import { TextInput } from '@durusu/ui/input';
```

Import `TextInput`, or `InputModule`, which also brings the [mask](#mask), the [clear button](#clear-button) and the [password toggle](#password-toggle).

## `durusuInput`

On `input` and `textarea`. Its types are text, email, password, number, search, tel and url, and the date and time types; a checkbox, radio, range, file or button type throws in development, since each has its own control.

| Input                 | Type         | Default               | Notes                                                                    |
| --------------------- | ------------ | --------------------- | ------------------------------------------------------------------------ |
| `id`                  | `string`     | generated             | The element's ID, which the label points at. Empty, it is generated.     |
| `disabled`            | `boolean`    | `false`               | When no form says so. The directive owns the element's `disabled`.       |
| `readonly`            | `boolean`    | `false`               | The directive owns the element's `readOnly`.                             |
| `disabledInteractive` | `boolean`    | config → `false`      | Disabled but focusable: read-only and `aria-disabled` instead.           |
| `showErrors`          | `ShowErrors` | config → forms config | When an invalid input shows its errors: `touched`, `dirty`, `submitted`. |
| `showCounter`         | `boolean`    | `false`               | Shows the character count under the box, against `maxlength` if set.     |
| `aria-describedby`    | `string`     | —                     | Read before the field's hints or errors.                                 |

| Member         | Type               | Notes                                                                     |
| -------------- | ------------------ | ------------------------------------------------------------------------- |
| `element`      | the native element |                                                                           |
| `type`         | `Signal<string>`   | The element's `type` now, such as `'text'` while a password shows.        |
| `empty`        | `Signal<boolean>`  | No text, no half-typed number, and no face of its own, as a date has.     |
| `focus()`      |                    | Focuses the input.                                                        |
| `clear()`      |                    | Empties it as the user would, so its form hears, and focuses it.          |
| `stepUp(n?)`   |                    | Raises a number by its `step`, within `min` and `max`, as the user would. |
| `stepDown(n?)` |                    | Lowers a number the same way.                                             |
| `canStepUp`    | `Signal<boolean>`  | Whether a number can be raised: not disabled, read-only or at its `max`.  |
| `canStepDown`  | `Signal<boolean>`  | Whether a number can be lowered: not disabled, read-only or at its `min`. |

It works with signal forms (`[formField]`), reactive forms and template-driven forms alike, and reads from any of them whether the input is disabled, read-only, required and invalid, and its errors, which the field can [word](../field/FIELD.md#errors). A required validator adds no `required` attribute, so the input sets `aria-required` for it.

Rendered on a server, the input is sent as its template and its form have it: disabled or read-only, and with the value, `type`, `required` and `maxlength` it was written with, so its field shows its first state before any script runs.

Its `exportAs` is `durusuInput`: `#email="durusuInput"`.

## Types

Use the right `type`, `inputmode` and `autocomplete`, so mobile keyboards and password managers work. A placeholder is an example, never the label.

- **Number** shows no native spinners. Put steppers beside it in an input group, as icon buttons that call `stepDown()` and `stepUp()`. Stepped while focus is elsewhere, as from such a button, the input announces its new value. Disable each stepper with `canStepDown()` and `canStepUp()`, and add `disabledInteractive`, so that the button that reaches a bound keeps focus: `<button durusuIconButton [disabled]="!tickets.canStepUp()" disabledInteractive>`.
- **Search** shows no native clear button. Put a [clear button](#clear-button) beside it in an input group.
- **Password** takes a [password toggle](#password-toggle) beside it in an input group.
- **Date and time** types draw their own face, so a label in the box always floats over them.

## Mask

`[inputMask]` on an input keeps its text in a shape as the user types, such as a phone number's. The mask's own characters appear by themselves, a character that doesn't fit is dropped, and pasted text is read with or without them.

```html
<durusu-field>
    <label fieldLabel>Phone</label>
    <input durusuInput type="tel" inputMask="(000) 000-0000" formControlName="phone" />
</durusu-field>
```

| In a mask     | Takes                                                |
| ------------- | ---------------------------------------------------- |
| `0`           | A digit, 0 to 9.                                     |
| `a`           | A letter, of any script.                             |
| `A`           | A letter, written in upper case.                     |
| `*`           | A letter or a digit.                                 |
| `\`           | Nothing: the character after it is the mask's own.   |
| anything else | Nothing: it is the mask's own, written for the user. |

So `00/00` is a card's expiry, `AAA 000A` a number plate, and `\A-0000` a code that starts with the letter A.

- The mask's own characters are written up to the last typed one, and to the mask's end once it is full: `(123`, then `(123) 4`. An input with nothing typed is empty, so its placeholder shows and a required field stays unfilled.
- Deleting one of the mask's own characters deletes the typed one beyond it, so Backspace never sticks.
- A full mask takes no more, as an input at its `maxlength` doesn't.
- A mask of digits alone asks a phone for its number pad, with `inputmode="numeric"`, unless the element has an `inputmode` of its own.
- Text being composed, as by an input method, is masked when the composition ends.

It masks text, tel, search, url and password inputs, with or without `durusuInput`. Any other type throws in development, since a script can't place its caret.

| Input       | Type                          | Notes                                    |
| ----------- | ----------------------------- | ---------------------------------------- |
| `inputMask` | `string \| null \| undefined` | Required. Empty, the input isn't masked. |

| Member          | Type              | Notes                                         |
| --------------- | ----------------- | --------------------------------------------- |
| `unmaskedValue` | `Signal<string>`  | The typed characters, without the mask's own. |
| `complete`      | `Signal<boolean>` | Whether every slot of the mask is filled.     |

Its `exportAs` is `inputMask`: `#phone="inputMask"`.

### The form's value

The form holds the text as the input shows it, `(555) 010-0199`, in signal forms, reactive forms and template-driven forms alike. Three functions work on that text wherever it is:

| Function                     | Returns                                                      |
| ---------------------------- | ------------------------------------------------------------ |
| `unmaskText(mask, text)`     | The typed characters alone, `5550100199`, as a server wants. |
| `maskText(mask, text)`       | The text as the input would show it.                         |
| `isMaskComplete(mask, text)` | Whether the text fills every slot.                           |

A value the form writes is masked for show, whether it carries the mask's characters or not, and the form keeps what it wrote until the user edits the text. So a form can load `5550100199` and show `(555) 010-0199` without becoming dirty.

A mask that isn't full is still a value. Make it an error with a validator:

```ts
const PHONE = '(000) 000-0000';

phone = new FormControl('', control =>
    !control.value || isMaskComplete(PHONE, control.value) ? null : { mask: true }
);
```

### Changing the mask

The mask can change as the user types, as a card number's does with its first digits. The typed characters move to the new mask, and the form hears the new text.

```html
<input durusuInput [inputMask]="amex() ? '0000 000000 00000' : '0000 0000 0000 0000'" />
```

A digit that is the mask's own, as in `+1 000 000 0000`, is read from pasted text only where the text carries the mask's characters before it: `+1 555…` starts with the mask's `1`, and `1555…` with a typed one.

## Password toggle

`[inputPasswordToggle]` on an icon button shows a password input's text, and hides it again. It is a toggle button, `aria-pressed` while the text shows, named "Show password". A press on it leaves focus in the input, and the caret stays where it was. Swap its icon on `revealed()`:

```html
<durusu-field>
    <label fieldLabel>Password</label>
    <durusu-input-group>
        <input
            durusuInput
            #password="durusuInput"
            type="password"
            autocomplete="current-password"
        />
        <button
            durusuIconButton
            size="small"
            inputGroupAddon
            [inputPasswordToggle]="password"
            #toggle="inputPasswordToggle"
        >
            <svg aria-hidden="true">
                <use [attr.href]="toggle.revealed() ? '#eye-off' : '#eye'" />
            </svg>
        </button>
    </durusu-input-group>
</durusu-field>
```

| Input                 | Type        | Default                    |
| --------------------- | ----------- | -------------------------- |
| `inputPasswordToggle` | `TextInput` | required                   |
| `aria-label`          | `string`    | config → `'Show password'` |

| Member     | Type              |
| ---------- | ----------------- |
| `revealed` | `Signal<boolean>` |
| `toggle()` |                   |

## Clear button

`[inputClear]` on an icon button empties an input, as the user would, so its form hears the change, and focuses the input again. A press on it leaves focus in a focused input, so the input is not blurred first. The button hides while there is nothing to clear, or the input is disabled or read-only. It is named "Clear".

```html
<durusu-field>
    <label fieldLabel>Search people</label>
    <durusu-input-group>
        <input durusuInput #search="durusuInput" type="search" />
        <button durusuIconButton size="small" inputGroupAddon [inputClear]="search">
            <svg aria-hidden="true">…</svg>
        </button>
    </durusu-input-group>
</durusu-field>
```

| Input        | Type        | Default            |
| ------------ | ----------- | ------------------ |
| `inputClear` | `TextInput` | required           |
| `aria-label` | `string`    | config → `'Clear'` |

## Textarea

A textarea scrolls with the library's slim scrollbar. It is at least `4rem` tall, its text 8px from the box's top and bottom, and the box grows with it. It resizes by its corner. To grow it with its content between a number of lines,
size it in CSS, where the browser supports `field-sizing`:

```css
.notes {
  field-sizing: content;
  min-block-size: 3lh;
  max-block-size: 6lh;
}
```

A browser without `field-sizing` keeps the fixed box, which still resizes by its corner.

## Character count

`showCounter` shows the input's length at the end of the line under the box, as "25 / 80" against its `maxlength`, or "25" with none. It is `body-small` in `on-surface-muted`, beside the hints or the errors.

## States

Every state is the field's: the input only reports them. Autofill keeps the field's ground and the value's colour; it does not turn yellow. Selected text is `primary` at `opacity-press`, and the caret is `primary`, `danger` while invalid.

## Configuration

```ts
providers: [
    provideInputConfig({
        // The height of an input that draws its own box.
        size: 'medium',
        disabledInteractive: false,
        // undefined follows provideFormsConfig(), whose default is 'touched'.
        showErrors: undefined
    }),
    provideInputLabels({ clear: 'Clear', showPassword: 'Show password' })
];
```

## Theming

`input-overrides()` changes the input's tokens for every field under a selector:

```scss
@use '@durusu/ui' as durusu;

.editor {
    @include durusu.input-overrides((caret-color: durusu.token(tertiary)));
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The value's type is the field's `value-*` tokens, `body-medium`, since the field lays the line out around it.

## Files

| File                                      | Holds                                                            |
| ----------------------------------------- | ---------------------------------------------------------------- |
| `input.ts`                                | `TextInput`                                                      |
| `input-password-toggle.ts`                | `InputPasswordToggle`                                            |
| `input-clear.ts`                          | `InputClear`                                                     |
| `input-mask.ts`                           | `InputMask`                                                      |
| `input-mask-pattern.ts`                   | reading and writing text through a mask, and the three functions |
| `input-config.ts`                         | `InputConfig`, `provideInputConfig()`                            |
| `input-errors.ts`                         | development errors and warnings                                  |
| `input-module.ts`                         | `InputModule`                                                    |
| `_input-tokens.scss`, `_input-theme.scss` | the tokens and `input-overrides()`                               |
