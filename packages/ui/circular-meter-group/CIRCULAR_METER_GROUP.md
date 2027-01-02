# Durusu UI — Circular meter group

One ring split into the parts of a whole, with a legend: a disk's photos, apps and documents; a budget's rent, food and transport. Each part is an arc and an entry in the legend, the total is written in the middle, and what no part takes is the rest of the ring.

It is the meter group drawn as a ring, and takes the same items, the same colours and the same words. A group does not judge: a part has a share, not a state. For one value that is good or bad, use the circular meter, `@durusu/ui/circular-meter`. Parts of a whole on one bar are `@durusu/ui/meter-group`.

```ts
import { CircularMeterGroupModule } from '@durusu/ui/circular-meter-group';
```

```html
<durusu-circular-meter-group label="Macintosh HD" max="512" [format]="{ style: 'unit', unit: 'gigabyte' }">
    <durusu-meter-item label="Photos" value="182.4" />
    <durusu-meter-item label="Apps" value="96.1" />
    <durusu-meter-item label="Documents" value="41.7" />
    <durusu-meter-item label="Other" value="18.3" other />
</durusu-circular-meter-group>
```

`CircularMeterGroupModule` brings `durusu-circular-meter-group` and the meter group's `durusu-meter-item` and `ng-template[meterItemIcon]`; each is standalone too, and the entry point re-exports `MeterItem` and `MeterItemIcon`. `exportAs: 'durusuCircularMeterGroup'`.

## Anatomy

| Part   | Is                                                                                                                                                                                                                |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ring   | The circular meter's ring: `9rem` across with an 8px stroke by default.                                                                                                                                           |
| arc    | One part, as long as its share of the range, clockwise from the top. Arcs meet edge to edge, square where they meet.                                                                                              |
| ends   | The drawing's start at the top and its end where the parts end are round, in the first and the last part's colours.                                                                                               |
| rest   | What is left of the range, in `surface-strong`, after the last arc.                                                                                                                                               |
| value  | The parts' total, in the middle of the ring: `title-large`, `title-medium` at medium, in `on-surface`.                                                                                                            |
| label  | Inside the ring under the total by default, or under the ring. `label-medium`, `on-surface-muted`.                                                                                                                |
| legend | A swatch, the label and the value of every part, one under another, in `label-small`, 24px beside the ring. Without room beside it, it wraps under the ring. Without room for both, a value goes under its label. |

Parts are laid end to end from `min`, each its own `value` long; a negative one counts as none.
What runs past `max` is cut off there, with a development warning. The ring runs clockwise from
the top right to left too, as a clock face does; the legend and the text mirror.

## Sizes

| `size`           | Ring   | Stroke | Total          |
| ---------------- | ------ | ------ | -------------- |
| `small`          | `4rem` | 6px    | `title-small`  |
| `medium`         | `6rem` | 6px    | `title-medium` |
| `large`, default | `9rem` | 8px    | `title-large`  |

The rings are the circular meter's, so the two sit together on a dashboard. The total is one line, scaled down where it is wider than the ring's inside. A small ring writes its label beside it, at the inline end. A group's total is often a longer figure than a circular meter's percentage, such as "338.5 GB", so its default size is `large`.

## Inputs

| Input                           | Default                                |                                                                                                                                                      |
| ------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `min`, `max`                    | `0`, `100`                             | The range: `max` is the whole ring. A `max` below `min` is raised to it, with a development warning.                                                 |
| `format`                        | config, `{ maximumFractionDigits: 1 }` | Writes the total and each part. With `style: 'percent'` a part is its share of the range. A function gets each length, and the range counted from 0. |
| `label`                         | none                                   | Written with the ring, and names the group.                                                                                                          |
| `aria-label`, `aria-labelledby` | none                                   | Name it without a written label. `aria-labelledby` takes over from `label`.                                                                          |
| `showValue`                     | config, `true`                         | The parts' total in the middle of the ring.                                                                                                          |
| `size`                          | config, `'large'`                      | `'small'`, `'medium'` or `'large'`.                                                                                                                  |
| `labelPosition`                 | config, `'inside'`                     | At the medium and large sizes: `'inside'`, under the total, or `'below'`, under the ring.                                                            |
| `legend`                        | config, `'end'`                        | `'end'`, after the ring; `'start'`, before it; `'none'`.                                                                                             |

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

Leave out `label` and turn `showValue` off, and the middle of the ring is empty, for a heading of your own. Name the group with `aria-labelledby`.

## Colours

Parts take the data colours, `data-1` to `data-8`, by their place, never by what they mean. An item marked `other` is drawn in `outline` wherever it stands, and the parts around it keep their places.

- Eight parts plus "Other" at most. Development warns past eight: fold the small parts into one marked `other`. Past eight, colours come round again.
- Order the parts largest first, "Other" last, and the legend follows.
- The legend names every part with its value, and each part is its own meter, so none is told by colour alone.

## Hover

Hovering an arc, or its entry in the legend, dims the other parts to `opacity-disabled-content` and shows a tooltip with the part's label and value, "Apps: 96.1 GB". The tooltip points to the middle of the arc, from the side of the ring the arc is on. It is `@durusu/ui/tooltip`'s, and repeats what the legend says, so nothing is only in it. It lets the pointer through, as it may lie over the legend.

Arcs grow from zero when the ring first appears, and move to new lengths, in 400ms on `easing-move`: the circular meter's motion. A part added or taken away grows from nothing or shrinks into it. With motion off, they are drawn at once.

## Icons

An `ng-template meterItemIcon` in an item is drawn in its legend entry in place of the swatch, in the part's colour, 16px across.

```html
<durusu-meter-item label="Photos" value="54.2">
    <ng-template meterItemIcon><svg viewBox="0 0 24 24" aria-hidden="true">…</svg></ng-template>
</durusu-meter-item>
```

## An icon in the ring

```html
<durusu-circular-meter-group label="iPhone" max="128" [format]="gigabytes">
    <ng-template circularMeterGroupIcon><durusu-icon name="smartphone" /></ng-template>
    <durusu-meter-item label="Photos" value="54.2" />
    <durusu-meter-item label="Music" value="21.6" />
</durusu-circular-meter-group>
```

`<ng-template circularMeterGroupIcon>` draws an icon in the middle of the ring, to show what is divided. The total is then written outside it, over the label: under the ring, or beside a small one. `labelPosition` has no effect, and `showValue="false"` leaves the label alone. The template is given the total as `$implicit`.

The icon is as large as the size's `ring-icon-size` token: 1.5, 2.25 or 3.5rem, and `ring-icon-color` colours it. It is hidden from assistive technology, so name the group in words.

## Accessibility

- The host is a `group`, named by `label` through `aria-labelledby`, or by your `aria-label` or `aria-labelledby`, and described by the written total. With no name, a development warning.
- Each part is a `meter` named by its label, with `aria-valuemin` `0`, `aria-valuemax` the range's length, `aria-valuenow` its length as drawn, and `aria-valuetext` its written value or `valueText`. It stands at the middle of its arc. A part with nothing to draw keeps its meter.
- The drawing, the text in the ring and the legend are hidden from assistive technology, which hears the same through the meters and the group's name and description. The tooltip's text is a template, so it adds no description to a meter either.
- In forced colours the parts are `Highlight`, "Other" `GrayText`, and the rest `Canvas`. The ring is outlined at both edges, and a `Canvas` line marks where two parts meet.

## Configuration

```ts
providers: [
    provideCircularMeterGroupConfig({ size: 'medium', labelPosition: 'below' }),
    provideMeterGroupLabels({ tooltipText: (label, value) => `${label} : ${value}` }),
    { provide: LOCALE_ID, useValue: 'fr-FR' }
];
```

| Config, `provideCircularMeterGroupConfig()` | Default                        |
| ------------------------------------------- | ------------------------------ |
| `format`                                    | `{ maximumFractionDigits: 1 }` |
| `showValue`                                 | `true`                         |
| `legend`                                    | `'end'`                        |
| `size`                                      | `'large'`                      |
| `labelPosition`                             | `'inside'`                     |

The words are the meter group's, so one provider sets both groups'.

| Labels, `provideMeterGroupLabels()` | Default                                      |
| ----------------------------------- | -------------------------------------------- |
| `tooltipText`                       | `` (label, value) => `${label}: ${value}` `` |

## Theming

```scss
.storage {
    @include durusu.circular-meter-group-overrides((
        large-stroke-width: 12px
    ));
}
```

The mixin sets tokens for its scope: put the class on an element around the group, not on the group itself. An unknown token fails the build. The parts take the system's data colours, `data-1` to `data-8`: change them for one group with `theme-overrides()`, as in `@include durusu.theme-overrides((data-1: durusu.token(tertiary)))`. `stroke-linecap: butt` squares the drawing's ends too. Every token, with its default, is in [TOKENS.md](./TOKENS.md).
