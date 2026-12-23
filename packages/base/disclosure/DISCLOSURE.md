# Durusu Base — Disclosure

`@durusu/base/disclosure` is the entry point for content that opens and closes in place, under
a header or a trigger. The accordion's items, the collapsible, a vertical stepper's steps and a
treeview's groups are all built on it, so that they move, hide and are found by find in page
alike.

## What it does

|                                |                                                                                                                                                                                                                                                                                         |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Open**                       | It follows its input, then the user or code. `changed` tells a two-way binding.                                                                                                                                                                                                         |
| **Moving**                     | Its region's grid row goes from `0fr` to `1fr`, so it opens to its content's height, whatever that is. Each change waits for the transition's end, or for a timer when no `transitionend` comes, as in a hidden tab. Then `afterExpand` or `afterCollapse` is called.                   |
| **At first**                   | Nothing moves: what is open on load is drawn open, and no event fires.                                                                                                                                                                                                                  |
| **Reduced or disabled motion** | Each change ends at once, as `MotionService.animate()` says.                                                                                                                                                                                                                            |
| **Closed**                     | It is inert at once, so out of the tab order and the accessibility tree. Once it has finished closing, its body is `hidden`: `until-found` by default, so that find in page reaches its text and opens it, or `hidden` for what must be opened on purpose, as a linear stepper's steps. |
| **Focus**                      | Focus in a body that closes is moved by `focusOnClose`, such as to its header.                                                                                                                                                                                                          |
| **Lazy**                       | `rendered` is true from its first opening on. Make costly content then, and keep it.                                                                                                                                                                                                    |

## The state

```ts
private readonly _state = disclosure({
    expanded: this.expandedInput,
    disabled: () => this.disabled(),
    region: () => this._region().nativeElement,
    focusOnClose: () => this.focus(),
    changed: expanded => this.expandedChange.emit(expanded),
    afterExpand: () => this.afterExpand.emit(),
    afterCollapse: () => this.afterCollapse.emit()
});
```

`disclosure()` makes a `DisclosureState`, in an injection context or with `injector`. Its
`DisclosureOptions`:

| Option                         | Is                                                                                              |
| ------------------------------ | ----------------------------------------------------------------------------------------------- |
| `expanded`                     | Whether it is open, as its owner says. Required.                                                |
| `region`                       | The element that moves. Required.                                                               |
| `disabled`                     | Whether the user is kept from opening and closing it. Code still can, with `write()`.           |
| `hidden`                       | How the body is hidden once closed: `'until-found'`, the default, or `'hidden'`.                |
| `property`                     | The CSS property whose transition ends a change. Defaults to `'grid-template-rows'`.            |
| `focusOnClose`                 | Moves focus out of a body that closes with focus in it.                                         |
| `changed`                      | Called when it opens or closes, by the user, by find in page or by code, for a two-way binding. |
| `opened`, `closed`             | Called when it starts to open, or to close.                                                     |
| `afterExpand`, `afterCollapse` | Called once a change has finished.                                                              |
| `injector`                     | The injector to use outside an injection context.                                               |

| Member                                        | Is                                                                                                                                                                                 |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `expanded`, `phase`, `rendered`, `ready`      | Signals: whether it is open; its `TransitionPhase`, `closed`, `opening`, `open` or `closing`; whether its lazy content is made; whether it is laid out.                            |
| `hidden`                                      | The body's `hidden` attribute: the mode once it is closed and settled, else `null`.                                                                                                |
| `open()`, `close()`, `toggle()`, `set(value)` | As the user would, so not while `disabled`.                                                                                                                                        |
| `write(value)`                                | Whatever the lock, as a group closing one item when another opens.                                                                                                                 |
| `onBeforeMatch()`                             | For the body's `(beforematch)`. The region's `transitionend` needs no binding: the state listens to its `region` itself, with a `TransitionEndWatcher` from `@durusu/base/motion`. |

## The directive

`durusuDisclosure`, the `Disclosure` directive, puts the state on a template's region, for a
component with no state of its own to add, such as the vertical stepper's.

```html
<div class="my-region" durusuDisclosure [(expanded)]="open" hiddenMode="hidden"
     #panel="durusuDisclosure">
    <div class="my-body" [attr.hidden]="panel.state.hidden()"
         (beforematch)="panel.state.onBeforeMatch()">…</div>
</div>
```

| Member                         | Is                                                                                                                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `expanded`                     | A model: whether the region is open. Bind it with `[(expanded)]` to hear when find in page opens the region. It takes a boolean; a bare attribute does not mean `true`. |
| `hiddenMode`                   | How the body is hidden once closed: `until-found`, the default, or `hidden`.                                                                                            |
| `afterExpand`, `afterCollapse` | Outputs: the region has finished opening, or closing.                                                                                                                   |
| `state`                        | The `DisclosureState`, for the body's `hidden` attribute and `onBeforeMatch()`.                                                                                         |

It is inert while closed, and carries `dub-disclosure`, `--open` and `--static`.

## The styles

```scss
@use '@durusu/theming' as durusu;
@use '@durusu/base' as base;

.my-region {
    @include base.disclosure-region(durusu.token(duration-250), durusu.token(easing-move));
}

.my-body {
    @include base.disclosure-body();
    @include base.disclosure-fade(durusu.token(duration-150), durusu.token(easing-move));
}
```

`disclosure-fade()` is optional: it fades the body in while the region opens and out while it closes, so that its content does not slide in fully drawn. Give it a duration shorter than the region's. The state settles on the region's own transition, so the fade never ends a change.

Give `disclosure-region()` system duration tokens: the theming engine caps them under reduced motion, as it does everywhere else. `disclosure-region()` also takes the selectors that open it and hold it still, `$open` and `$static`, for a component whose own modifier says so: `'.duc-accordion-item--expanded > &'`. `disclosure-fade()` takes them too, relative to the body.

`disclosure-region()` takes `$collapse-duration` too, for a region that closes faster than it opens. A transition takes the duration of the state it goes to, so the closed state carries
`$collapse-duration` and the open state `$duration`. Left out, `$duration` serves both.

## Who uses it

| Component                  | How                                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `durusu-accordion-item`    | The state, and the fade. The accordion keeps one item open, or binds `[(value)]`.                                  |
| `durusu-collapsible`       | The state, the fade and a shorter close, under triggers of yours.                                                  |
| `durusu-stepper`, vertical | The directive, on each step's body: hidden, not until found.                                                       |
| `durusu-treeview`          | The directive, on each parent's group of children, with the fade. The tree holds it still while a filter is typed. |

The table's detail rows come and go with the data and the virtual window, and are counted in the rows' indexes, so they appear at once.
