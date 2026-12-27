# Durusu Base — Forms

`@durusu/base/forms` is the forms entry point of the base. It gives every control one way to read the form it is bound to, whichever kind that is, and one rule for when an invalid control shows its errors. A control built on it works the same with a signal form's `[formField]`, a reactive form and `ngModel`.

```ts
import { controlForm, provideFormsConfig } from '@durusu/base/forms';
```

An app uses the config. The rest is for building controls.

## When errors show

An invalid control does not show its errors at once, or a form would open covered in them. `showErrors` says when it does:

| Rule          | Shows the errors once                                    |
| ------------- | -------------------------------------------------------- |
| `'touched'`   | The control has lost focus. This is the default.         |
| `'dirty'`     | Its value has changed.                                   |
| `'submitted'` | The form has been submitted.                             |
| a function    | It returns `true` for the control's `ErrorStateContext`. |

Every named rule also shows the errors after a submit. A function decides on its own.

Set the rule for the application, or for a route or a component and everything inside it:

```ts
providers: [provideFormsConfig({ showErrors: 'dirty' })];
```

A control's own `showErrors` input wins over the config. `FormsConfig` is the type of the options, and `ShowErrors` the type of a rule.

A function reads the `ErrorStateContext`:

| Field       | Whether                                   |
| ----------- | ----------------------------------------- |
| `invalid`   | The control is invalid.                   |
| `touched`   | It has lost focus at least once.          |
| `dirty`     | Its value has changed at least once.      |
| `submitted` | The form is submitted, until it is reset. |

```ts
provideFormsConfig({
  showErrors: ({ invalid, touched, dirty }) => invalid && touched && dirty
});
```

## A control's form state

`controlForm()` gives a control its state, merged from its own inputs and from the form bound to it. Call it in an injection context:

```ts
export class Checkbox {
  readonly required = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly showErrors = input<ShowErrors>();
  readonly errorState = input<boolean>();

  protected readonly _form = controlForm({
    showErrors: this.showErrors,
    errorState: this.errorState,
    required: this.required,
    disabled: this.disabled
  });
}
```

| Member       | Signal of whether                                                         |
| ------------ | ------------------------------------------------------------------------- |
| `errorState` | The control shows as invalid. An `errorState` input set by hand wins.     |
| `required`   | The control's input or its form requires a value.                         |
| `disabled`   | The control's input, its form, or a disabled group around it disables it. |
| `readonly`   | The control's input or a signal form's rule makes it read-only.           |

`binding` is the `FormBinding` underneath. The optional second argument is called at each event of a reactive or template-driven form, for a control that has to do something of its own then.

## FormBinding

`FormBinding` is the form bound to one control, read as signals. `controlForm()` creates it. A control whose state does not fit `controlForm()` creates one itself, in an injection context, and calls `sync()` after every render.

| Member       | What it is                                                                                                                  |
| ------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `bound`      | Whether any form is bound.                                                                                                  |
| `signalForm` | Whether it is a signal form, which writes the control's attributes itself.                                                  |
| `value`      | Signal of the form's value.                                                                                                 |
| `disabled`   | Signal of whether the form or a disabled group disables the control, or `undefined` when neither does and no form is bound. |
| `readonly`   | Signal of whether a signal form's rule makes the control read-only.                                                         |
| `required`   | Signal of whether the form requires a value.                                                                                |
| `errors`     | Signal of the control's validation errors, in the form's order.                                                             |
| `errorState` | Signal of whether the control should show its errors, by its rule.                                                          |
| `sync()`     | Picks up a swapped control, changed validators and a reset form.                                                            |

`required` is true for a signal form's rule, a `required` validator, or a `required` attribute on a reactive or template-driven control. A validator added with an event, such as `updateValueAndValidity()`, shows at once, and any other at the next render.

Each error is a `ControlError`, the same shape for every kind of form: its `validator`, the name of the validator that failed, such as `'required'`, the validator's parameters by name, such as `requiredLength`, and the `message` a signal form's validator gives.

## A disabled group

A native control inside `<fieldset disabled>` is disabled with it. `DISABLED_GROUP` gives a component that groups controls the same reach: it provides the token with a signal, and every control inside reads it through its `FormBinding`, so that it looks and acts disabled with the group.

```ts
@Directive({
  selector: '[myFieldset]',
  providers: [{ provide: DISABLED_GROUP, useFactory: () => inject(MyFieldset).disabled }]
})
export class MyFieldset {
  readonly disabled = input(false, { transform: booleanAttribute });
}
```

## Field slots

A field often holds pieces that have to find each other: an input and the picker it opens, a control and its clear button. `defineFieldSlot()` defines a slot that holds one such piece for each field, with no registry on the field itself.

```ts
export const pickerSlot = defineFieldSlot<Picker>(() => injectFieldContext());
```

Its argument injects the context of the field around the caller, or `null` outside one. The slot has two functions, both called in an injection context:

| Function          | Does                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| `register(piece)` | Makes a piece its field's, until the piece is destroyed. Does nothing outside a field.            |
| `inject()`        | Signal of the piece of the caller's field, or `null` outside a field or before the piece is made. |

```ts
// The picker
constructor() {
  pickerSlot.register(this);
}

// The input beside it
private readonly _picker = pickerSlot.inject();
```
