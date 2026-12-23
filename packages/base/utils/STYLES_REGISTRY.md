# Durusu Base — Styles registry

`StylesRegistry` adds a stylesheet to the page the first time something needs it, once per application. The base and the components use it for the styles of directives and services, which have no stylesheet of their own.

```ts
import { StylesRegistry } from '@durusu/base/utils';
```

It is public so that the components in `@durusu/ui` can use it. Apps rarely need it: a component's own stylesheet is the usual place for styles.

## The problem it solves

In Angular, only a component can carry styles. A directive such as a ripple, or a service such as the live announcer, still needs some CSS: the announcer's element must be visually hidden, and the ripple's waves must be positioned.

Asking every consumer to import a stylesheet for each of these is easy to forget, and the failure is quiet: the feature works but looks wrong. Putting the CSS in a global stylesheet loads it on pages that never use the feature.
The registry loads it with the code that needs it, and only when that code runs.

## How it works

The styles live in a loader: a component that renders nothing and exists only to carry them.

```ts
@Component({
  selector: 'durusu-ripple-styles-loader',
  template: '',
  styleUrl: './ripple.scss',
  encapsulation: ViewEncapsulation.None
})
export class _RippleStylesLoader {}
```

The directive or service registers the loader when it is created:

```ts
constructor() {
    inject(StylesRegistry).register(_RippleStylesLoader);
}
```

The first registration in an application creates the loader, and creating a component is what makes Angular add its styles to the page. Later registrations, from any directive and any instance of the registry, find the loader already created and do nothing. When the application is destroyed, the registry destroys the loaders it created, and Angular removes their styles.

The loader is never attached to the application, so it never runs change detection, and it never appears in the DOM.

## Writing a loader

- **No encapsulation.** Set `encapsulation: ViewEncapsulation.None`. With the default, Angular scopes the styles to the loader's own host, which is never rendered, so they would match nothing.
- **A selector of its own.** Name it after the feature, as `durusu-<feature>-styles-loader`. Angular tells components apart by a hash of their selector and template, not their styles. Two loaders with the same selector and an empty template look like one component, and the second one's styles are silently dropped.
- **An empty template.** The loader renders nothing; its styles are the whole of it.
- **One loader per stylesheet.** Features that share styles share a loader: focus monitoring, the live announcer and the aria describer all register `_A11yStylesLoader`.

## Where to register

Register in the constructor of whatever needs the styles, so that they are in the page before it renders. Registering is cheap after the first time, so there is no need to guard it.

## Applications and tests

The registry keeps one record per application. Two applications in one page each create the loader once, and destroying one leaves the other's styles in place. Each test bed has an application of its own, so each test that needs the styles gets them, whatever the tests before it registered.

Registering with an application that has already been destroyed throws, because its injector is gone.

The registry looks up the application on its first registration rather than when it is created. A service created during bootstrap can therefore inject the registry without depending on the application, which is still being created at that point.
