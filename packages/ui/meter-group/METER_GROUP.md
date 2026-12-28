# Durusu UI — Meter group

One bar split into the parts of a whole, with a legend: a disk's photos, apps and documents; a
budget's rent, food and transport. Each part is a segment and an entry in the legend, and what no
part takes is the rest.

A group does not judge: a part has a share, not a state. For one value that is good or bad, use
the meter, `@durusu/ui/meter`. Its sibling `@durusu/ui/circular-meter-group`
draws the same parts around a ring, with the same items.

```ts
import { MeterGroupModule } from '@durusu/ui/meter-group';
```

```html
<durusu-meter-group label="Macintosh HD" max="512" [format]="{ style: 'unit', unit: 'gigabyte' }">
    <durusu-meter-item label="Photos" value="182.4" />
    <durusu-meter-item label="Apps" value="96.1" />
    <durusu-meter-item label="Documents" value="41.7" />
    <durusu-meter-item label="Other" value="18.3" other />
</durusu-meter-group>
```

`MeterGroupModule` brings `durusu-meter-group`, `durusu-meter-item` and
`ng-template[meterItemIcon]`; each is standalone too. `exportAs: 'durusuMeterGroup'`, and the
item's `'durusuMeterItem'`.

## Anatomy

| Part         | Is                                                                                                                                                                                  |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| bar          | 8px high, rounded `radius-full` at its outer start and end only. A meter group has no size.                                                                                         |
| segment      | One part, as long as its share of the range. Segments meet edge to edge, square where they meet.                                                                                    |
| rest         | What is left of the range, in `surface-strong`, after the last segment.                                                                                                             |
| legend       | A swatch, the label and the value of every part, in `label-small`, 12px from the bar. Without room for both, a value goes under its label.                                          |
| label, value | The row above: the label in `label-small` at the start, the parts' total in `body-small`, `on-surface-muted`, at the end. Without room for both, the total takes a line of its own. |

Parts are laid end to end from `min`, each its own `value` long; a negative one counts as none.
What runs past `max` is cut off there, with a development warning. The segments and the rest
share the bar's width exactly by their shares of the range.

## Inputs

| Input                           | Default                                |                                                                                                                                                      |
| ------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `min`, `max`                    | `0`, `100`                             | The range: `max` is the whole. A `max` below `min` is raised to it, with a development warning.                                                      |
| `format`                        | config, `{ maximumFractionDigits: 1 }` | Writes the total and each part. With `style: 'percent'` a part is its share of the range. A function gets each length, and the range counted from 0. |
| `label`                         | none                                   | Drawn above the bar, and names the group.                                                                                                            |
| `aria-label`, `aria-labelledby` | none                                   | Name it without a drawn label. `aria-labelledby` takes over from `label`.                                                                            |
| `showValue`                     | config, `true`                         | The parts' total at the end of the label's row.                                                                                                      |
| `orientation`                   | config, `'horizontal'`                 | `'vertical'`: the bar stands up and fills from the bottom, with the legend beside it. Give the group a height, or it takes `vertical-min-height`.    |
| `legend`                        | config, `'end'`                        | `'end'`, after the bar; `'start'`, before it; `'none'`.                                                                                              |
| `legendOrientation`             | config, `'horizontal'`                 | `'vertical'`: entries one under another, values lined up at the end.                                                                                 |

| Item input  | Default           |                                                                                       |
| ----------- | ----------------- | ------------------------------------------------------------------------------------- |
| `label`     | required          | The part's name, in the legend and as its meter's name.                               |
| `value`     | `0`               | Its length, in the group's units.                                                     |
| `other`     | `false`           | The "Other" part: drawn in `outline` wherever it stands, and takes no colour's place. |
| `valueText` | the written value | Said in place of the part's value: "14 hours of 40".                                  |

| Member    |                                                                     |
| --------- | ------------------------------------------------------------------- |
| `total()` | A signal: the parts' total, negative parts as none.                 |
| `range()` | A signal: `{ min, max }`, with `max` raised to `min` when below it. |

Leave out `label` and turn `showValue` off, and only the bar and the legend are drawn, for a header
of your own. Name the group with `aria-labelledby`.

## Colours

Parts take the data colours, `data-1` to `data-8`, by their place, never by what they mean. An item
marked `other` is drawn in `outline` wherever it stands, and the parts around it keep their places.
`data-1` is primary, so a group with one part is the brand, and the rest keep apart from each
other, also for colour-blind readers.

- Eight parts plus "Other" at most. Development warns past eight: fold the small parts into one
  marked `other`. Past eight, colours come round again.
- Order the parts largest first, "Other" last, and the legend follows.
- The legend names every part with its value, and each part is its own meter, so none is told by
  colour alone.

## Hover

Hovering a segment, or its entry in the legend, dims the other parts to `opacity-disabled-content`
and shows a tooltip with the part's label and value, "Apps: 96.1 GB". The tooltip is
`@durusu/ui/tooltip`'s, and repeats what the legend says, so nothing is only in it.
It lets the pointer through, as it may lie over the legend.

Segments resize, and parts dim, in 250ms on `easing-move`. A part added or taken away
grows from nothing or shrinks into it.

## Icons

An `ng-template meterItemIcon` in an item is drawn in its legend entry in place of the swatch, in
the part's colour, 16px across.

```html
<durusu-meter-item label="Photos" value="54.2">
    <ng-template meterItemIcon><svg viewBox="0 0 24 24" aria-hidden="true">…</svg></ng-template>
</durusu-meter-item>
```

## Accessibility

- The host is a `group`, named by `label` through `aria-labelledby`, or by your `aria-label` or
  `aria-labelledby`, and described by the written total. With no name, a development warning.
- Each segment is a `meter` named by its part's label, with `aria-valuemin` `0`, `aria-valuemax`
  the range's length, `aria-valuenow` its length as drawn, and `aria-valuetext` its written value
  or `valueText`. A part with nothing to draw keeps its meter.
- The legend is the meters' visible text, so it is hidden from assistive technology rather than
  read twice. The tooltip's text is a template, so it adds no description to a meter either.
- In forced colours the parts are `Highlight`, "Other" `GrayText`, and the rest `Canvas`. The bar
  is outlined, and a `Canvas` line marks where two parts meet.

## Configuration

```ts
providers: [
    provideMeterGroupConfig({ legendOrientation: 'vertical', format: { style: 'percent' } }),
    provideMeterGroupLabels({ tooltipText: (label, value) => `${label} : ${value}` }),
    { provide: LOCALE_ID, useValue: 'fr-FR' }
];
```

| Config, `provideMeterGroupConfig()` | Default                        |
| ----------------------------------- | ------------------------------ |
| `format`                            | `{ maximumFractionDigits: 1 }` |
| `showValue`                         | `true`                         |
| `orientation`                       | `'horizontal'`                 |
| `legend`                            | `'end'`                        |
| `legendOrientation`                 | `'horizontal'`                 |

| Labels, `provideMeterGroupLabels()` | Default                                      |
| ----------------------------------- | -------------------------------------------- |
| `tooltipText`                       | `` (label, value) => `${label}: ${value}` `` |

## Theming

```scss
.storage {
    @include durusu.meter-group-overrides((
        height: 12px
    ));
}
```

The mixin sets tokens for its scope: put the class on an element around the group, not on the
group itself. An unknown token fails the build. The parts take the system's data colours,
`data-1` to `data-8`: change them for one group with `theme-overrides()`, as in
`@include durusu.theme-overrides((data-1: durusu.token(tertiary)))`.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).
