# Durusu UI — Stepper

Shows progress through a fixed sequence of steps and lets people move between them: a checkout, an account set up, an import, a form too long for one page. Each step is a header, a numbered mark and a label, joined to the next by a line; the active step's panel sits below, with its Back and Next buttons.

For sections that can be read in any order without a sense of progress, use tabs. For a trail to the page you are on, a breadcrumb.

```ts
import { StepperModule } from '@durusu/ui/stepper';
```

```html
<durusu-stepper aria-label="Checkout">
    <durusu-step label="Shipping" [stepControl]="shipping">
        <form [formGroup]="shipping">…</form>
        <durusu-step-actions>
            <button durusuButton stepperNext>Next</button>
        </durusu-step-actions>
    </durusu-step>
    <durusu-step label="Payment" [stepControl]="payment">…</durusu-step>
    <durusu-step label="Review">…</durusu-step>
</durusu-stepper>
```

`StepperModule` brings the stepper, its steps, their label and content templates, the icon template, the Next and Previous buttons and the actions row. Each is standalone too.

## Anatomy

| Part                             | Selector                                         | Is                                                                                                                                                               |
| -------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Stepper`                        | `durusu-stepper`                                 | The step headers and the panels. `exportAs: 'durusuStepper'`.                                                                                                    |
| `Step`                           | `durusu-step`                                    | One step: its label, rules and panel. It draws nothing where it is written. `exportAs: 'durusuStep'`.                                                            |
| `StepLabel`                      | `ng-template[stepLabel]`                         | A step's label beyond a string: an icon, a count. The step's `label` still names it.                                                                             |
| `StepContent`                    | `ng-template[stepContent]`                       | A step's panel as a template, built only when the step first opens.                                                                                              |
| `StepperIcon`                    | `ng-template[stepperIcon]`                       | The mark for one state: `number`, `done`, `edit`, `error`. Context: `StepperIconContext`, `$implicit` and `index` the step's place from 0, `active`, `optional`. |
| `StepperNext`, `StepperPrevious` | `button[stepperNext]`, `button[stepperPrevious]` | Your buttons, going forward and back by the stepper's rules.                                                                                                     |
| `StepActions`                    | `durusu-step-actions`                            | The row of Back and Next buttons at the end of a panel, laid out at its end.                                                                                     |

The header of each step is a mark, a 32px disc, and a label with an optional description under it. The connector is the line between two steps.

## Inputs

`durusu-stepper`:

| Input               | Default                |                                                                                                                                          |
| ------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `[(selectedIndex)]` | `0`                    | The open step, from 0. Writing it opens a step whatever the rules.                                                                       |
| `orientation`       | config, `'horizontal'` | `horizontal`: the headers in a row, one panel below. `vertical`: each panel under its header, indented to the label. Core `Orientation`. |
| `labelPosition`     | config, `'end'`        | Horizontal only: each label beside its mark, or `bottom`, under it.                                                                      |
| `renderMode`        | config, `'lazy'`       | `lazy` builds a panel when its step first opens and keeps it; `eager`, all at once.                                                      |
| `linear`            | config, `true`         | Each step must be done before the next opens.                                                                                            |
| `aria-label`        |                        | Names the step list: "Checkout steps".                                                                                                   |

`durusu-step`:

| Input         | Default |                                                                                                         |
| ------------- | ------- | ------------------------------------------------------------------------------------------------------- |
| `label`       | `''`    | Its name. A noun phrase.                                                                                |
| `description` | `''`    | A quieter `body-medium` line under the label.                                                           |
| `stepControl` | `null`  | Its form: done when valid or disabled; in error when invalid once left, or once Next was pressed on it. |
| `completed`   | `false` | Done, without a form.                                                                                   |
| `errorState`  | `false` | The error mark, without a form. Never counts as done.                                                   |
| `optional`    | `false` | "Optional" under the label; never holds a linear stepper back.                                          |
| `editable`    | `true`  | In a linear stepper, whether a done step can be opened again.                                           |
| `disabled`    | `false` | Never opened. Faded, still reached by the arrow keys and read.                                          |
| `state`       | unset   | The mark's state, set. Unset, the stepper works it out.                                                 |

The open step stays open when steps before it are added or removed, and `selectedIndex` follows it.

## Outputs and methods

`selectionChange` emits `{ selectedIndex, previouslySelectedIndex, selectedStep, previouslySelectedStep }` as another step opens by a header, the keys, a button or a method. Writing `selectedIndex` emits nothing.

| Member                  |                                                                                                                       |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `next()`                | The next step, by the rules. A disabled step is passed over.                                                          |
| `previous()`            | The nearest step before that can be opened.                                                                           |
| `select(index)`         | Opens a step by the rules, as its header does, and returns whether it is open: for an "Edit" button on a review step. |
| `reset()`               | Back to the first step that can be opened, as new: nothing visited, forms untouched, one panel built.                 |
| `steps`, `selectedStep` | Signals of its steps and the open one.                                                                                |

## Linear

Linear is the default. A step opens when every step before it is done, optional or disabled: a disabled step can never be done, so it holds nothing back. Before the open step, a step opens again when it is `editable`.

A step is done when its `stepControl` is valid or disabled; without a form, when it is `completed` and has no `errorState`.

Next on a step that is not done stays, and shows why: its `stepControl` is marked touched, so each field says what is missing, and its mark turns to error. A step without a form turns to error too, until it is `completed`. When the open step is done but one before it no longer is, that one shows its error instead. Nothing disables the button, as a disabled Next says nothing of what to fix.

A header has no background. Hover turns its label and an outlined number mark `on-surface`, and a press `primary`; the open step stays `on-surface` and a step in error `danger`. A step that can't be opened yet looks upcoming, an outlined mark and a muted label, and answers neither.

## The marks

| State    | Mark                                                              | Label              |
| -------- | ----------------------------------------------------------------- | ------------------ |
| Upcoming | Outlined: a 2px `outline` edge, its number in `on-surface-muted`. | `on-surface-muted` |
| Active   | Solid `primary`, its number in `on-primary`.                      | `on-surface`       |
| Done     | Solid `primary`, a check in `on-primary`.                         | `on-surface-muted` |
| Edit     | As done, with a pencil. Only when a step sets `state="edit"`.     | `on-surface-muted` |
| Error    | Solid `danger`, an alert glyph in `on-danger`.                    | `danger`           |

The marks differ by more than colour: an outline, a fill, a glyph. A step left shows as done, which opens nothing in a linear stepper: only `completed`, or a valid form, does. The line after a done step fills with `primary` from that step to the next, in 250ms on `easing-move`.

## Panels

A panel is built the first time its step opens, and kept, so what was typed stays. Content written straight in a step is built with the page, whatever the mode: put it in an `ng-template stepContent` for `lazy` to wait.

A horizontal panel rises into place as it shows, unless motion is reduced. Vertical, the step's body opens to its panel's height and its content fades in, while the step left closes, as an accordion's: the disclosure core's, `@durusu/base/disclosure`. A closed step's panel is hidden once it has finished closing, and not found by find in page, as a linear stepper decides which steps may open.

## Keyboard

The headers are one tab stop, the open step's. ← and → move along a horizontal row, ↑ and ↓ down a vertical one; Home and End go to the first and last. Enter or Space opens the step. On a right-to-left page ← and → swap.

A Next or Back in a panel closes the panel it is in, so focus goes to the open step's header, which says where it is. So it does when `reset()`, a binding or a disabled step closes the panel.

## Layout

The stepper is a size container. Under 32.5rem of its own width, a horizontal stepper keeps every mark, joined, and only the open step's label; so it does at any width when its labels overflow the row, until it is wide enough for them again. The open label wraps rather than run over the next step. Past even that, the row scrolls, its bar hidden, and keeps the open header in view.

A header keeps its width, so no header runs into the next, and its focus ring has room inside the row's scroll box.

Use three to six steps; a development warning says so otherwise.

## Accessibility

- Linear, the headers are buttons in a named ordered list; the open one has `aria-current="step"`.
- Steps visited in any order (`[linear]="false"`) in a row make a tablist: each header a `tab` with `aria-selected`, each panel a `tabpanel`. A vertical stepper keeps its list, as its panels sit inside it, and each header says whether its panel is open with `aria-expanded`.
- Each header's name is its label. Where it stands is its description, out of sight: "Step 2 of 4, completed, can be changed", from the labels. The marks are hidden from assistive technology.
- Each panel is named by its header, and by the stepper's `aria-label` before it, so two steppers' panels can be told apart.
- A header that can't be opened yet is still reached and read, with `aria-disabled` and "not available yet".
- In forced colours the marks and lines take the system's colours: the active mark the highlight, done marks a solid `CanvasText` fill.

## Configuration

```ts
providers: [
    provideStepperConfig({ linear: false, labelPosition: 'bottom' }),
    provideStepperLabels({
        optional: 'Facultatif',
        position: (position, total) => `Étape ${position} sur ${total}`
    })
];
```

| Config          | Default        |
| --------------- | -------------- |
| `orientation`   | `'horizontal'` |
| `labelPosition` | `'end'`        |
| `renderMode`    | `'lazy'`       |
| `linear`        | `true`         |

| Label                                           | Default                                                                    |
| ----------------------------------------------- | -------------------------------------------------------------------------- |
| `optional`                                      | `'Optional'`                                                               |
| `completed`, `editable`, `error`, `unavailable` | `'completed'`, `'can be changed'`, `'has an error'`, `'not available yet'` |
| `position`                                      | `` (position, total) => `Step ${position} of ${total}` ``                  |

## Theming

```scss
.onboarding {
    @include durusu.stepper-overrides((
        done-mark-background-color: durusu.token(success),
        done-mark-text-color: durusu.token(on-success),
        done-connector-color: durusu.token(success)
    ));
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

Tokens are named for the CSS property each sets: `-background-color`, `-text-color`, `-border-radius`. A state is a prefix: `done-mark-background-color`. The line's `connector-width` is its width across its run, as a border's.
