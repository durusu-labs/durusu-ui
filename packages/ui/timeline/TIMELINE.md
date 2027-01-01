# Durusu UI — Timeline

Events in order along a line, down the page or across it. A timeline is a list, one list item an event. With a `status`, an event is a step of a process or a status event, its state drawn and read out; without one, it is a plain event, as in an activity feed or a changelog.

```html
<durusu-timeline aria-label="Order 4417">
    <durusu-timeline-item status="completed">
        <time timelineOpposite datetime="2026-11-20T09:15">09:15</time>
        <span timelineTitle>Ordered</span>
        <p>Confirmation sent.</p>
        <span timelineConnector>2 days</span>
    </durusu-timeline-item>
    <durusu-timeline-item status="current">
        <span timelineTitle>Shipped</span>
    </durusu-timeline-item>
    <durusu-timeline-item status="upcoming">
        <span timelineTitle>Delivered</span>
    </durusu-timeline-item>
</durusu-timeline>
```

```ts
import {
    Timeline,
    TimelineItem,
    TimelineTitle,
    TimelineOpposite,
    TimelineMarker,
    TimelineConnector
} from '@durusu/ui/timeline';
```

Import the standalone pieces you use, or `TimelineModule` for an NgModule: the timeline, its items and their four slots.

## Inputs

`durusu-timeline` (exportAs `durusuTimeline`):

| Input         | Type                              | Default             | Notes                                                           |
| ------------- | --------------------------------- | ------------------- | --------------------------------------------------------------- |
| `orientation` | `'vertical' \| 'horizontal'`      | config → `vertical` | Down the page, or across it.                                    |
| `align`       | `'start' \| 'end' \| 'alternate'` | config → `start`    | The content after the line, before it, or on each side in turn. |

Name every timeline with `aria-label` or `aria-labelledby`.

`durusu-timeline-item` (exportAs `durusuTimelineItem`):

| Input    | Type                                                             | Default | Notes                 |
| -------- | ---------------------------------------------------------------- | ------- | --------------------- |
| `status` | `'completed' \| 'current' \| 'upcoming' \| 'success' \| 'error'` | unset   | Unset: a plain event. |

`TimelineAlign` and `TimelineStatus` type the values. `orientation` takes the common `Orientation`.

## Slots

Each is a directive on any element of yours, projected into its place:

- `timelineTitle`: the event's title, in `title-small`, on the line the marker is centred on. Give every event one: without it, the marker centres on a line as tall as a title's, and the content's first line sits a little above the marker's centre.
- `timelineOpposite`: across the line from the content, in `body-small`, its first line level with the title. Use a `<time>` with a machine-readable `datetime`. It takes no room when there is none.
- `timelineMarker`: an icon, a number or initials in place of the dot. It is shown in an icon disc in the status's colours, which grows to fit it, and the rail widens to the widest marker, so the line stays straight. It is hidden from a screen reader: say what it means in the content. It must be the item's direct child; inside an `<ng-container>`, give the container `ngProjectAs="[timelineMarker]"`.
- `timelineConnector`: words on the line to the next event, the line broken around them. They are hidden from a screen reader: say what matters in the content too.

Anything else in the item is its content, after the title, in `body-small`. Keep each event to a title and one or two lines.

## Statuses

| Status      | Marker                                                  | Read out              |
| ----------- | ------------------------------------------------------- | --------------------- |
| unset       | a solid `primary` dot                                   | nothing               |
| `completed` | a solid `primary` dot                                   | "Completed"           |
| `current`   | a solid `primary` dot with a halo                       | `aria-current="step"` |
| `upcoming`  | an open dot outlined in `outline`                       | "Upcoming"            |
| `success`   | a check in an icon disc, `success-container`            | "Succeeded"           |
| `error`     | an exclamation mark in an icon disc, `danger-container` | "Failed"              |

Steps done and the current one are solid, and the line leaving a completed step is the dots' colour too, up to the next step; from the current step on, the line is `outline-subtle` and the steps to come are open. Where a process has got to shows by shape as well as colour. Status events differ by their glyph; put the word in the title as well, "Deploy failed". The words are hidden text before the content, after the opposite, so a screen reader hears "09:15, Completed, Ordered"; change them with `provideTimelineLabels()`. Bind `status` to state and a dot eases between statuses.

The dot, its outline, the halo and the line are painted at the middle of one box as wide as the rail, so the dot sits on the line within a fifth of a device pixel at any zoom or pixel density, right to left as well. Each edge is eased over one device pixel at the screen's density, as anti-aliasing does, so the dots are round and smooth at 1x as at 3x.

## Layout

Vertical, the line runs down a rail of its own, at least 20px wide, each marker centred on its title's line and the line from each marker's centre to the next. Events are `item-gap` apart, and the line shows at least `connector-min-size` between two markers, half of it either side of words on it. The last event has no line after it. `end` puts the content before the line, set to its end; `alternate` sets the line in the middle and the content on each side in turn, the opposite across from it.

Horizontal, each event is a column as wide as the others, its marker at the start and the line to the next, the content below; `end` puts the content above, and `alternate` puts it above and below in turn. A column narrower than a word breaks the word: on a narrow screen, keep a timeline vertical.

An event can hold a timeline of its own, such as the steps inside one step. It keeps its own orientation, side and statuses.

Only positions change between layouts, never tokens. Everything follows the text's direction. Newest first for an activity feed, oldest first for a process.

## Accessibility

- The timeline is a `list` and each event a `listitem`, so a screen reader says how many there are and where you are.
- Name the list. Events are not named: their content is what is read.
- The status is read as words, the current step as `aria-current="step"`.
- The marker, the line and the line's words are hidden from a screen reader.
- Links and buttons in an event are yours, in the content, with their own states: the timeline is static and owns no click or focus.
- In forced colours, the dots, the halo and the line keep their drawing in system colours, the halo in `Highlight`; icon discs are outlined, the current one in `Highlight`.

## Configuration

```ts
providers: [
    provideTimelineConfig({ orientation: 'horizontal', align: 'alternate' }),
    provideTimelineLabels({
        completed: 'Terminé',
        upcoming: 'À venir',
        success: 'Réussi',
        error: 'Échec'
    })
];
```

`TimelineConfig` holds `orientation` and `align`; each is also an input, which wins. `TimelineLabels` holds the words for `completed`, `upcoming`, `success` and `error`. A nearer provider changes only the values it names.

## Misuse

In development these warn in the console, prefixed `[durusu-timeline]`:

- a `durusu-timeline-item` outside a `durusu-timeline`, or wrapped in an element inside one: a list item needs its list, and shares its grid;
- a `timelineMarker` that the item cannot show, inside an `<ng-container>`.

A marker deeper in the content, inside an element of yours, is content.

## Theming

```scss
@use '@durusu/ui' as durusu;

.brand-timeline {
    @include durusu.timeline-overrides(
        (
            marker-size: 16px,
            marker-color: durusu.token(tertiary),
            upcoming-marker-color: durusu.token(tertiary)
        )
    );
}
```

The mixin sets the tokens on the rule it is in, so they reach every timeline under it. The current halo and the line after a completed step follow `marker-color` unless you set their own tokens, so recolouring the dots recolours them too. A name it does not know fails the build. Without Sass, set the same names as custom properties, `--duc-timeline-<name>`.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The open dot's fill is the page's surface: on another background, set `upcoming-marker-background-color` to it.

Stable classes: `duc-timeline`, `--vertical`, `--horizontal`, `--align-start`, `--align-end`, `--align-alternate`; `duc-timeline-item`, `--status-completed`, `--status-current`, `--status-upcoming`, `--status-success`, `--status-error`, `--status-none`, `--icon-marker`, `--custom-marker`; its boxes `__opposite`, `__axis`, `__head`, `__marker`, `__glyph`, `__connector`, `__content`, `__status`; and on your elements `__title`, `__opposite-content`, `__marker-content`, `__connector-label`.
