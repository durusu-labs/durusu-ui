# Durusu UI — Field

`<durusu-field>` labels one control, describes it with hints and shows its errors. Give it a `<label fieldLabel>`, one control, and optionally hints and errors. The label is a native `<label>`, the hints and the errors describe the control, and an invalid control is marked `aria-invalid`.

The field is the form row: it draws no box. The control connects to the field by itself, and keeps its own look:

- **A control that draws a box**, such as an `<input durusuInput>`, a textarea, a select, a combobox, a chip grid, a treeselect, a listbox or a date range input. The field is as wide as a box, lines its label up with it and keeps a line under it for a message.
- **A `<durusu-input-group>`**, the box when it holds more than a control: icons, units, buttons, a label that floats, or several controls. The field labels and describes what the group holds. See [INPUT-GROUP.md](../input-group/INPUT-GROUP.md).
- **A control with no box**, such as a checkbox, a switch, a slider, a radio group, a rating, a toggle-button group or a radial slider. The field labels and describes it.

`<durusu-field-group>` stacks fields into a form, evenly spaced, and can put every label beside its control. `<fieldset fieldSet>` gathers the fields that answer one question under a legend.

```html
<durusu-field-group labelPosition="start">
    <durusu-field>
        <label fieldLabel>Full name</label>
        <input durusuInput autocomplete="name" />
        <durusu-hint>As on your passport.</durusu-hint>
    </durusu-field>

    <durusu-field>
        <label fieldLabel>Volume</label>
        <durusu-slider formControlName="volume" />
        <durusu-hint>Applies to every speaker.</durusu-hint>
    </durusu-field>

    <fieldset fieldSet>
        <legend fieldLegend>Delivery</legend>
        <durusu-field>
            <durusu-radio-group formControlName="delivery" required>…</durusu-radio-group>
            <durusu-error>Choose how we deliver.</durusu-error>
        </durusu-field>
    </fieldset>
</durusu-field-group>
```

```ts
import { FieldModule } from '@durusu/ui/field';
import { TextInput } from '@durusu/ui/input';
```

Import `FieldModule` for everything here, or the standalone classes you use. The input is its own entry point, [`@durusu/ui/input`](../input/INPUT.md). A `<label fieldLabel>` whose directive isn't imported is a plain label, so the field warns of it in development, and a `durusuInput` whose directive isn't imported leaves the field with no control, so the field throws.

## `<durusu-field>`

| Input                | Type                             | Default                  | Notes                                                                             |
| -------------------- | -------------------------------- | ------------------------ | --------------------------------------------------------------------------------- |
| `labelPosition`      | `'above' \| 'start'`             | group → config → `above` | See [Where the label sits](#where-the-label-sits).                                |
| `subscriptSizing`    | `'fixed' \| 'dynamic'`           | config → `fixed`         | Under a control's box: `fixed` keeps a line; `dynamic` takes room only when used. |
| `size`               | `'small' \| 'medium' \| 'large'` | config → `medium`        | The size of the control's box. See [Sizes](#sizes).                               |
| `showRequiredMarker` | `boolean`                        | config → `true`          | Draws the asterisk. Off, the control is still required.                           |

The width of a field round a box follows its layout: `width`, 16rem, when nothing sets one, and never wider than its container. The box fills it. A field round a control with no box takes its container's width.

| Read-only member | Type                          | Notes                                                        |
| ---------------- | ----------------------------- | ------------------------------------------------------------ |
| `labelId`        | `Signal<string \| null>`      | ID of the label, which a control that isn't labelable reads. |
| `labelFor`       | `Signal<string \| null>`      | ID of the labelable control the label's `for` points at.     |
| `describedBy`    | `Signal<string \| null>`      | IDs of the shown hints, or of the shown errors.              |
| `box`            | `Signal<HTMLElement \| null>` | The control's box, which a panel opens against.              |

`exportAs: 'durusuField'`. A field labels and describes one control. In development, a second control with no box logs a warning: give it a field of its own, or gather the fields in a field set. A control with a box always takes the label, so a checkbox or a switch beside it never takes it from the input.

### Parts

| Part                 | Where                            | Notes                                                                       |
| -------------------- | -------------------------------- | --------------------------------------------------------------------------- |
| `<label fieldLabel>` | the label                        | One per field. Optional for a control that labels itself, such as a switch. |
| `<durusu-hint>`      | under the control                | `align="start"` (default) or `"end"`; one at each end, at most.             |
| `<durusu-error>`     | under the control, for the hints | Shown while the control is in its error state; wrap each in an `@if`.       |

### Anatomy

- **label**, above the control by default, or beside it; with an asterisk when the control is required;
- **control**, which draws its own box if it has one, or an input group that is the box;
- **hint** or **error**, one line under the control; the error replaces the hint. A control's character count sits at the end of the same line. Under a box the line is kept by default; under any other control it takes room only when it has something to show.

## Where the label sits

| `labelPosition`   | Where                                          |
| ----------------- | ---------------------------------------------- |
| `above` (default) | over the control, always shown                 |
| `start`           | beside the control, at its start, always shown |

The label is `label-medium` in `on-surface` and never moves. Beside the control, it sits `label-start-gap`, 16px, from it, on the first line of a box. In a `<durusu-field-group>` whose `labelPosition` is `start`, every label shares one column, and the labels move above the controls when the group is narrower than 28rem. The group's `labelPosition` is every field's default, and a field's own wins.

A label that floats in a box is the input group's: write the `<label fieldLabel>` in the group, just before its control. It is still the field's label, so the field has one label either way.

```html
<durusu-field>
    <durusu-input-group>
        <label fieldLabel>Email</label>
        <input durusuInput type="email" />
    </durusu-input-group>
    <durusu-hint>We reply within a day.</durusu-hint>
</durusu-field>
```

### How the label reaches the control

| The control is                                                    | The label                                                                                         |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| labelable: an input, a checkbox's input, a switch's button        | gets a `for`, so it names the control and a click focuses it                                      |
| not labelable: a select, a radio group, a range, a rating, a chip | has no `for`; the control names itself with the label's `id`, and a click on the label focuses it |

Both work from the first frame, before any script runs.

## States

The box and its hover, focus, invalid, disabled and read-only looks are the control's, or the input group's. The field adds:

| State    | Look                                                                                                      |
| -------- | --------------------------------------------------------------------------------------------------------- |
| Invalid  | The line under the control in `danger`, with an icon.                                                     |
| Disabled | The label and the line under the control faded.                                                           |
| Required | An asterisk after the label, in `danger`. Assistive technology hears `required` from the control instead. |

A press on the label while the control has focus leaves the focus where it is, so the control is not blurred, and its form does not mark it touched, by a press beside it.

## Sizes

`size` sets the box of the field's control: `small` is 32px tall, `medium` 36px and `large` 40px, the heights of a button of the same size, so a field and a button in one row line up. Every size shares one corner, `radius-lg`.

```html
<durusu-field size="small">
    <label fieldLabel>Search</label>
    <input durusuInput type="search" />
</durusu-field>
<button durusuButton size="small">Search</button>
```

The size reaches whatever draws the box: a text input, a textarea, a select, a combobox, a treeselect, a chip grid, a date range input or an input group. With it step the inline padding and the icons at either end (16px, 20px, 24px). The type never steps: the value is `body-medium` at every size, so it matches the options in the panel the control opens, and the label, the hints and the errors keep their type too. A field round a control with no box has no size.

<!-- sizes:start: generated by tools/scripts/component-tokens.mjs -->

| Token                        | Small  | Medium    | Large    |
| ---------------------------- | ------ | --------- | -------- |
| `<size>-height`              | `2rem` | `2.25rem` | `2.5rem` |
| `<size>-padding-inline`      | `12px` | `12px`    | `16px`   |
| `<size>-icon-size`           | `1rem` | `1.25rem` | `1.5rem` |
| `<size>-label-inside-height` | `3rem` | `3.5rem`  | `4rem`   |

<!-- sizes:end -->

## Errors

A `<durusu-error>` for each case, in an `@if`, shows in place of the hints while the control is in its error state. Say what to do, not only what is wrong:

```html
<durusu-field>
    <label fieldLabel>Postcode</label>
    <input durusuInput formControlName="postcode" />
    <durusu-hint>Five digits.</durusu-hint>
    @if (form.controls.postcode.hasError('pattern')) {
        <durusu-error>Use five digits, like 00100.</durusu-error>
    }
</durusu-field>
```

Give none, and the field shows the control's first error in the words set once for the app. A signal form rule's own `message` wins. A validator's parameters reach a function:

```ts
provideFieldConfig({
    errorMessages: {
        required: 'Fill this in.',
        email: 'Enter an email address, like ada@example.com.',
        // A reactive form's validator and parameter, then a signal form's.
        minlength: (error) => `Use at least ${String(error['requiredLength'])} characters.`,
        minLength: (error) => `Use at least ${String(error['minLength'])} characters.`
    }
});
```

The keys are the validator names as the form reports them: a reactive or template-driven form's error keys (`minlength`), and a signal form's error `kind` (`minLength`). Each error carries that name as its `validator`.

When errors show is one rule for every control, `provideFormsConfig({ showErrors })` from `@durusu/base/forms`: `'touched'`, once left (the default); `'dirty'`, once changed; `'submitted'`; or a function of your own. Submitting the form shows every error.

An error that appears while the user acts is announced politely, so it is read once they pause. The control is described by the hints or, in their place, the shown errors: its `aria-describedby`, after any of its own.

## `<durusu-field-group>`

| Input           | Type                 | Default | Notes                                                 |
| --------------- | -------------------- | ------- | ----------------------------------------------------- |
| `labelPosition` | `'above' \| 'start'` | —       | The default of every field in it. A field's own wins. |

`exportAs: 'durusuFieldGroup'`. Its fields are `row-gap`, 24px, apart, and fill its width. With `labelPosition` at `start`, the fields and the field sets in the group share its two columns, so every label lines up in a column as wide as the widest label, up to `label-start-max-width`, 16rem. The group reads its own width, not the viewport's: narrower than 28rem, the labels move above their controls.

## `<fieldset fieldSet>`

A native `<fieldset>`, styled: no browser border, its fields `row-gap` apart, and a `<legend fieldLegend>` in `title-small`, `legend-gap`, 12px, over the first field. It stays native, so `disabled` on it disables every control in it, and its legend names the group for assistive technology. Use one for a question that several fields answer, such as an address.

## A control of your own

A control connects with `connectToField()` and reads back what the field decides. A control with no box passes what it knows:

```ts
private readonly _field = connectToField({
    id: this.inputId, // the element a `<label for>` points at, or `computed(() => null)`
    labelable: true,
    disabled: this.disabled,
    required: this.required,
    errorState: this.errorState,
    errors: this.errors, // optional
    focus: () => this.focus() // optional: a click on a label with no `for`
});

protected readonly describedBy = computed(() =>
    joinIds(this.ariaDescribedby(), this._field?.describedBy())
);
```

A control that draws a box implements `BoxedFieldControl` and passes itself, in its constructor, once its members are set. The field then sizes itself to a box, lines its label up with the box and keeps the line under it:

```ts
@Component({
    selector: 'my-stars',
    host: {
        '[id]': 'id()',
        '[attr.aria-labelledby]': 'field?.labelId()',
        '[attr.aria-describedby]': 'field?.describedBy()'
    }
})
export class MyStars implements BoxedFieldControl {
    protected readonly field: FieldContext | null;

    readonly boxed = true;
    readonly boxElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    readonly size = computed(() => this.field?.size() ?? 'medium');
    readonly id = signal('stars');
    readonly empty = computed(() => this.value() === 0);
    readonly focused = signal(false);
    readonly disabled = input(false);
    readonly required = input(false);
    readonly errorState = computed(() => …);
    readonly errors = computed(() => …); // optional: for worded errors
    readonly controlType = 'stars';
    readonly labelable = false; // not an <input>: named by labelId

    constructor() {
        this.field = connectToField(this);
    }

    focus(options?: FocusOptions) {
        this.boxElement.focus(options);
    }
}
```

A control with no box of its own can have one without drawing it: put it in a `<durusu-input-group>`, which is the box round whatever it holds.

| The control says       | The field decides from it                              |
| ---------------------- | ------------------------------------------------------ |
| `boxed`                | whether to size itself to a box and keep a line under  |
| `size`                 | where a label beside the box sits                      |
| `boxElement`           | the `box` it hands to what opens a panel               |
| `errorState`, `errors` | whether the errors replace the hints, and the words    |
| `required`             | the asterisk                                           |
| `disabled`             | the faded label and messages                           |
| `characterCount`       | the count at the end of the line under the box         |
| `labelable`, `id`      | the label's `for`, or a control named by `labelId`     |
| `focus()`              | a click on a label with no `for`                       |
| `empty`, `focused`     | read by an input group, to rest or float a label in it |

`readonly`, `errors`, `size`, `boxElement` and `characterCount` are optional. `connectToField()` gives back `labelId`, `describedBy`, `box` and `size`, all signals, or `null` outside a field. A part that works with the field's control rather than being it, such as a datepicker's input reading the box its panel opens against, reads the same with `injectFieldContext()`.

## Motion

An error arriving fades in from just above. With reduced motion, the system's duration tokens shorten it.

## Accessibility

- The label is a native `<label>`; see [How the label reaches the control](#how-the-label-reaches-the-control).
- Hints and errors are linked with `aria-describedby`, after the control's own descriptions; an invalid control sets `aria-invalid`; a required control sets `required` or `aria-required`.
- An error never rests on colour alone: it has an icon, and the control's box a thicker edge.
- The asterisk is hidden from assistive technology, which hears `required` from the control.

## Configuration

`provideFieldConfig()` sets each input's default, and the error words, for the fields below it:

```ts
providers: [
    provideFieldConfig({
        labelPosition: 'above',
        subscriptSizing: 'fixed',
        size: 'medium',
        showRequiredMarker: true,
        errorMessages: { required: 'Fill this in.' }
    })
];
```

Nested providers merge over the ones above them, a field group's `labelPosition` wins over the config's, and a field's own inputs win over all.

## Theming

`field-overrides()` changes the tokens of the fields, field groups and field sets under a selector. The box's tokens, such as `container-color` and `border-radius`, reach every control that draws a box and the input group, which share one box style.

```scss
@use '@durusu/ui' as durusu;

.promo {
    @include durusu.field-overrides(
        (
            border-radius: durusu.token(radius-full),
            medium-height: 3rem,
            focus-border-color: durusu.token(success),
            row-gap: 16px
        )
    );
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The input's own colours, its caret, its selection and a textarea's size are the input's tokens, `input-overrides()`; see [INPUT.md](../input/INPUT.md).

Pieces inside an input group can read two properties it sets, `--duc-field-box-radius` and `--duc-field-box-height`, from which chips and picker toggles take concentric corners.

## Files

| File                                      | Holds                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------ |
| `field.ts`, `.html`                       | `Field` and its template                                                 |
| `field.scss`                              | every field's label and line under it, the field group and the field set |
| `field-styles-loader.ts`                  | the component that loads the stylesheet                                  |
| `label.ts`, `hint.ts`, `error.ts`         | `FieldLabel`, `FieldHint`, `FieldError`                                  |
| `field-slots.ts`                          | the field set and its legend                                             |
| `field-group.ts`                          | `FieldGroup`                                                             |
| `field-control.ts`                        | `FieldControl`, `BoxedFieldControl`, `connectToField()`, `FieldContext`  |
| `field-messages.ts`                       | which messages describe the control, and the worded error                |
| `field-config.ts`                         | `FieldConfig`, `provideFieldConfig()`                                    |
| `field-types.ts`                          | the placement and sizing types                                           |
| `field-errors.ts`                         | development errors and warnings                                          |
| `field-module.ts`                         | `FieldModule`                                                            |
| `_field-tokens.scss`, `_field-theme.scss` | the tokens and `field-overrides()`                                       |
| `_box.scss`                               | the box style that the controls and the input group share                |
| `_field-geometry.scss`                    | a box's height and padding at each size                                  |
| `_field-layout.scss`                      | the field group's breakpoints                                            |
