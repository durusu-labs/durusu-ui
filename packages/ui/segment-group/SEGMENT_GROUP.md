# Durusu UI — Segment group

One choice among a few views or modes. `<durusu-segment-group>` is a radio group drawn as a track: an indicator sits behind the chosen segment and slides to the next one when the value changes. One segment is always chosen.

```html
<durusu-segment-group aria-label="View" [(value)]="view">
    <durusu-segment value="list">List</durusu-segment>
    <durusu-segment value="board">Board</durusu-segment>
    <durusu-segment value="calendar">Calendar</durusu-segment>
</durusu-segment-group>
```

```ts
import { SegmentGroupModule } from '@durusu/ui/segment-group';
```

`SegmentGroupModule` brings `SegmentGroup` and `Segment`.

## When to use

| For                                                  | Use             |
| ---------------------------------------------------- | --------------- |
| Which of two to five views or modes is showing       | a segment group |
| Options that format or filter, one, several or none  | a toggle group  |
| Sections with their own panels, which take focus     | tabs            |
| One of several answers in a form, with room for each | a radio group   |
| More than five choices                               | a select        |
| Actions                                              | a button group  |

## Anatomy

- **host** — `durusu-segment-group`, with `role="radiogroup"`. The track: a tinted surface with the group's corners and a small padding.
- **indicator** — one raised surface behind the chosen segment. It is sized from that segment, so segments may differ in width, and it is hidden from assistive technology.
- **segment** — `durusu-segment`: a label over a native radio. It takes text, an icon, or both. A label too long for its segment is cut with an ellipsis; next to an icon, wrap the label in a `<span>` for that.

## API

### `<durusu-segment-group>`

Exported as `durusuSegmentGroup`. `SegmentGroup` is generic: `[(value)]` and `(selectionChange)` take the signal's own type.

| Input / output      | Type                         | Default           | Notes                                                                        |
| ------------------- | ---------------------------- | ----------------- | ---------------------------------------------------------------------------- |
| `value`             | `T`                          | `null`            | Two-way. Also a form control: `formControlName`, `[formControl]`, `ngModel`. |
| `size`              | `Size`                       | config → `medium` | As tall as a button or a field box of the same size.                         |
| `orientation`       | `'horizontal' \| 'vertical'` | `horizontal`      | `vertical` stacks the segments.                                              |
| `fill`              | `boolean`                    | `false`           | Fills the container, with segments of equal size.                            |
| `disabled`          | `boolean`                    | `false`           | Disables every segment. A disabled form control does too.                    |
| `compareWith`       | `SegmentCompareFn`           | `===`             | Whether two values are the same choice, for values that are objects.         |
| `name`              | `string`                     | generated         | Name the radios share, for a plain form post.                                |
| `aria-labelledby`   | `string`                     | —                 | What names the group; a field's label follows it.                            |
| `aria-describedby`  | `string`                     | —                 | What describes the group; a field's hints follow it.                         |
| `(selectionChange)` | `SegmentChange<T>`           |                   | The user chose a segment. Never for a value set in code.                     |

`SegmentChange` is `{ source, value }`: the segment chosen and the group's value now.

### `<durusu-segment>`

| Input        | Type      | Default | Notes                                              |
| ------------ | --------- | ------- | -------------------------------------------------- |
| `value`      | `unknown` | —       | Value the group takes when this segment is chosen. |
| `disabled`   | `boolean` | `false` | Disables this segment alone.                       |
| `aria-label` | `string`  | —       | Name of a segment that shows an icon alone.        |

`focus(options?)` focuses it. `group` is the group it belongs to.

## Always one chosen

Set the group's value to the value of one of its segments. When the value matches none, the first segment that can be chosen is shown as chosen, the value stays as it is, and a development warning says so. Pressing the segment shown, or Space on it, then makes it the value. Choosing the chosen segment again changes nothing. For a choice that can be cleared, or several at once, use a toggle group.

## Keyboard

| Key        | Does                                          |
| ---------- | --------------------------------------------- |
| Tab        | to the chosen segment                         |
| Arrow keys | choose the next or previous segment, wrapping |
| Space      | chooses the focused segment                   |

These are the native radio's own keys. Left and right follow the direction of the page.

## Forms and fields

```html
<durusu-field>
    <label fieldLabel>Billing</label>
    <durusu-segment-group formControlName="billing">
        <durusu-segment value="monthly">Monthly</durusu-segment>
        <durusu-segment value="yearly">Yearly</durusu-segment>
    </durusu-segment-group>
    <durusu-hint>Yearly saves two months.</durusu-hint>
</durusu-field>
```

The field's label names the group and its hint describes it. The control is touched once focus leaves a segment. A group always has a value, so it has no required or invalid state of its own.

A native form's reset leaves the choice as it is, and a plain form post sends the chosen segment's value under `name` when the value is a string or a number.

## Values that are objects

Values are matched with `===`. For objects that arrive again as copies, such as a list fetched twice, give `compareWith` a function that returns whether two values are the same choice:

```html
<durusu-segment-group aria-label="Plan" [compareWith]="sameId" [(value)]="plan">
    @for (plan of plans(); track plan.id) {
        <durusu-segment [value]="plan">{{ plan.name }}</durusu-segment>
    }
</durusu-segment-group>
```

```ts
sameId = (first: Plan | null, second: Plan | null) => first?.id === second?.id;
```

## Configuration

```ts
import { provideSegmentGroupConfig } from '@durusu/ui/segment-group';

providers: [provideSegmentGroupConfig({ size: 'small' })];
```

## Development warnings

- A group with no name: set `aria-label` or `aria-labelledby`, or put it in a field.
- A segment with no text and no `aria-label`.
- A value that matches no segment.
- Two segments with the same value, of which the second can never be chosen.
- A radio outside the group with the same name in the same form.
- Fewer than two or more than five segments.

## Accessibility

- The group is a `radiogroup` and each segment a native radio, so a screen reader announces the name, the choice and its position, such as "2 of 3".
- The focus ring is drawn on the segment that holds the focused radio.
- Before the indicator is placed, such as on the server, the chosen segment draws it itself, so the choice shows without script.
- In forced colours the chosen segment takes the system's selection colours.
- The indicator slides only to another segment. When the layout moves the chosen one, such as on a resize, it follows at once.
- The indicator does not slide when motion is turned off.

## Theming

```scss
@use '@durusu/ui' as durusu;

.pricing {
    @include durusu.segment-group-overrides(
        (border-radius: durusu.token(radius-full), track-padding: 4px)
    );
}
```

The tokens are listed in [TOKENS.md](./TOKENS.md).
