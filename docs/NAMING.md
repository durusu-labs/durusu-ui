# Naming

The names of classes, selectors, injection tokens and files in `@durusu/base` and `@durusu/ui`. The lint rules in `tools/eslint-plugin` enforce what this page states, and their messages point back here.

## Classes

- A class takes the plain name of what it is: `Tooltip`, `Accordion`, `PopoverTrigger`. No class name starts with `Durusu`.
- A class never takes the name of a browser global, because an import of it would shadow the global in every file that uses it. Qualify the name instead: `ListOption`, not `Option`; `TextInput`, not `Input`.

## Selectors

- **Elements** start with `durusu-`: `<durusu-accordion>`, `<durusu-icon>`.
- **A parent directive**, the class its entry point is named after, keeps the prefix as an attribute: `Tooltip` in `tooltip/` is `[durusuTooltip]`, `Card` in `card/` is `[durusuCard]`.
- **A slot**, every other directive of an entry point, takes the bare name of its class: `PopoverTitle` is `[popoverTitle]`, `AccordionTitle` is `[accordionTitle]`.
- **A trigger** ends in `For` and takes what it opens: `[popoverTriggerFor]`, `[menuTriggerFor]`.
- A slot's attribute is never a native HTML attribute. `[popover]` would meet the browser's own Popover API, so a slot is named after its component and its role.
- `exportAs` is the selector's name without `For`. An element keeps the prefix there too: `<durusu-popover>` is exported as `durusuPopover`, and `[popoverTriggerFor]` as `popoverTrigger`.
- In `@durusu/base`, directives keep the `durusu` prefix, because a base directive is generic and has no component name to take.

Where a class is named apart from its selector, such as `TextInput` and `[durusuInput]`, the package's `eslint.config.mjs` lists the pair under `aliases`.

## Injection tokens

- In `@durusu/ui`, an injection token is `DURUSU_<THING>`: `DURUSU_RADIO_GROUP`.
- In `@durusu/base`, an injection token is named for what it configures, without `DURUSU_`.

## Files

- A component's slot directives live in `<component>-slots.ts`. That file holds slot directives only: attribute selectors and `ng-template[...]` selectors, no elements.
- A component's tokens are in `_<component>-tokens.scss`, and the mixin that sets them is in `_<component>-theme.scss`.

## Types

What sort of thing it is takes `type` in inputs, config keys and types, private ones included, never `kind`: `menuItemType` with `MenuItemType`, `ChipContainerType`. On a `<button>` or an `<input>`, plain `type` is the native attribute, so there the input carries the directive's name.

## Sizes

Every `size` input takes exactly `small`, `medium` or `large`.
