# Durusu Base — Current row state

A row in a list, a navigation or a set of steps can be the one the person is on: the page they
are reading, the step they have reached, today in a list of days. `@durusu/base/a11y` holds the type for that state, the transform that reads it from a template, and the function that writes it as `aria-current`.

```ts
import { ariaCurrent, RowCurrent, rowCurrentAttribute } from '@durusu/base/a11y';
```

## The state

`RowCurrent` is `true`, `false`, or the kind of item the row is, as `aria-current` names it:
`'page'`, `'step'`, `'location'`, `'date'` or `'time'`.

## Reading the input

`rowCurrentAttribute` is an input transform. It lets a template write the state as a bare
attribute, as text or as a bound value:

```ts
export class ListItem {
  readonly current = input<RowCurrent, RowCurrentInput>(false, {
    transform: rowCurrentAttribute
  });
}
```

| Written as                        | Read as   |
| --------------------------------- | --------- |
| `current`, `current=""`, `"true"` | `true`    |
| `current="page"`, or another kind | that kind |
| `"false"`, `null`, `undefined`    | `false`   |
| any other text                    | `true`    |

`RowCurrentInput` is the type of everything the transform accepts.

## Writing `aria-current`

`ariaCurrent(current, isLink)` gives the attribute's value, or `null` to leave it off:

```ts
host: { '[attr.aria-current]': '_ariaCurrent()' }

protected readonly _ariaCurrent = computed(() => ariaCurrent(this.current(), this._isLink));
```

| `current` | On a link | On anything else |
| --------- | --------- | ---------------- |
| `false`   | `null`    | `null`           |
| `true`    | `'page'`  | `'true'`         |
| a kind    | that kind | that kind        |

A plain `true` on a link means the page the link leads to is the one shown, which is what a
navigation's current link says.
