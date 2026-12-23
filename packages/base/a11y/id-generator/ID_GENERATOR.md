# Durusu Base — ID generator

`IdGenerator`, a service of `@durusu/base/a11y`, generates element IDs that are unique in the page. Accessible markup links elements through their IDs: a label to its control with `for`, a field to its hint and error with `aria-describedby`, a trigger to its panel
with `aria-controls`. A component that renders those elements needs IDs no
other element on the page has, and `IdGenerator` supplies them.

```ts
import { IdGenerator } from '@durusu/base/a11y';
```

## Generating an ID

Inject the service and call `nextId()` with a prefix. Each call returns an ID
that no earlier call has returned.

```ts
@Component({
  selector: 'durusu-toggle-switch',
  host: { '[id]': 'id()' }
})
export class ToggleSwitch {
  /** ID of the toggle switch. Defaults to a generated ID. */
  readonly id = input(inject(IdGenerator).nextId('duc-toggle-switch'));
}
```

Generate the ID once, when the component is created, and keep it. An ID that
changes after the first render breaks every reference to it.

## The format

An ID is the prefix, a hyphen and a counter:

| Call                      | Application ID | ID                     |
| ------------------------- | -------------- | ---------------------- |
| `nextId()`                | `'ng'`         | `dub-0`                |
| `nextId('duc-paginator')` | `'ng'`         | `duc-paginator-0`      |
| `nextId('duc-paginator')` | `'app1'`       | `duc-paginator-app1-0` |

The prefix defaults to `'dub'`. Each prefix counts from 0 on its own, so the
first chip and the first paginator are both numbered 0.

## Choosing a prefix

A component passes the BEM block of what the ID is for, such as
`duc-toggle-switch`, or `duc-field-hint` for an element inside it. The ID then says in
the DOM which component made it, which helps when reading markup or a failing
test.

Pass the prefix without a trailing hyphen. The generator adds the hyphen
itself, so `nextId('duc-chip-list-')` gives `duc-chip-list--0`, and a double
hyphen in an ID reads like a BEM modifier.

## Several applications in one page

A page can run more than one Angular application, as a page built from micro
frontends does. Applications bundled separately each have their own counters,
so two of them would both generate `duc-paginator-0`.

Each application has an `APP_ID`, which defaults to `'ng'`. When it is not the
default, the generator adds it before the counter, as `duc-paginator-app1-0`
does in the table above. Give each application on a shared page its own
`APP_ID`:

```ts
bootstrapApplication(App, {
  providers: [{ provide: APP_ID, useValue: 'orders' }]
});
```

The counter belongs to the prefix with the application's ID added, not to the
prefix as given. The prefix `duc-chip` in the application `list` and the prefix
`duc-chip-list` in an application with the default ID therefore share one
sequence, and never generate the same ID.

## Why the counters are shared

The counters live in the module, not on the service. Within one bundle, every
instance of `IdGenerator` draws from the same counters, whichever injector
created it: the root injector, a lazy route's injector, or several test beds in
one run. This keeps IDs unique however many generators there are.

The cost is that nothing resets the counters. IDs keep counting across tests,
so a test that checks an exact ID uses a prefix no other test uses, and a test
that only needs uniqueness checks the pattern, as in
`expect(id).toMatch(/^duc-toggle-switch-\d+$/)`.

## What it is not for

- **Stable IDs.** An ID depends on how many were generated before it, so it
  changes between page loads and between the server and the browser. Don't
  store one, or use it in a URL or a test snapshot.
- **IDs a consumer gives.** When a component has an `id` input, a consumer's
  value wins, and the generated ID is only its default, as in the example
  above.
- **Keys.** A `track` expression or a map key should come from the data, not
  from the DOM.
