# Durusu Base — Portal

A portal, from `@durusu/base/overlay`, renders a piece of UI somewhere other than where it is declared. A menu's items are written inside the menu's template, but they have to appear in a panel at the end of the body, above everything else. A portal carries them there, while they stay part of the component that declared them: its bindings,
its injector and its change detection.

```ts
import { ComponentPortal, DomPortalOutlet, TemplatePortal } from '@durusu/base/overlay';
```

Portals live in the overlay entry point, which is built on them, and most components reach them through a panel.
Use portals directly when you are building a surface the overlay doesn't cover.

## Portals and outlets

There are two halves:

- **A portal** is what to render: a component, with `ComponentPortal`, or a template, with `TemplatePortal`.
- **An outlet** is where to render it. `DomPortalOutlet` renders into an element of the page. Anything that implements `PortalOutlet` can be an outlet.

An outlet holds one portal at a time, and a portal is in one outlet at a time.

## Rendering a template

A `TemplatePortal` takes the template and the view container that owns the view it creates:

```ts
export class Menu {
  private readonly _template = viewChild.required<TemplateRef<unknown>>('items');
  private readonly _viewContainer = inject(ViewContainerRef);
  private readonly _appRef = inject(ApplicationRef);
  private readonly _environment = inject(EnvironmentInjector);

  open(panel: HTMLElement): void {
    const outlet = new DomPortalOutlet(panel, this._appRef, this._environment);
    outlet.attach(new TemplatePortal(this._template(), this._viewContainer));
  }
}
```

The view container creates the embedded view, so it is checked with the component that owns the container, and destroyed with it. Pass a context as the third argument, and an injector as the fourth.

The outlet moves the view's nodes into its element before change detection first runs, so a directive that reads the DOM in a lifecycle hook sees where it finally sits.

## Rendering a component

A `ComponentPortal` takes the component, and optionally a view container and an injector:

```ts
const ref = outlet.attach(new ComponentPortal(HintPanel, null, this._injector));
ref.setInput('message', this.message());
ref.changeDetectorRef.detectChanges();
```

**The outlet does not run change detection** when it attaches a component. A component with required inputs can't render until they are set, and rendering it during `attach()` would throw halfway through and leave the outlet half attached. So the caller sets the inputs, then runs change detection. A caller with no inputs to set runs it straight after `attach()`.

**With a view container,** the component is created in that container, joins its change detection, and is destroyed with it. Its host element is still moved into the outlet.

**Without one,** the component is attached to the application, which checks it with every other root view. Its environment injector comes from the portal's injector when there is one, so the component still sees providers from a lazy-loaded route or another child environment injector. Otherwise it is the outlet's.

## Attaching and detaching

Either half can do it:

```ts
outlet.attach(portal); // or portal.attach(outlet)
outlet.detach(); // or portal.detach()
```

Both record the attachment on both halves, so `portal.isAttached` and `outlet.hasAttached()` always agree. A detached portal can be attached again, to the same outlet or another.

These are refused with an error:

- attaching a portal to an outlet that already holds one
- attaching a portal that another outlet already holds, which would render it twice
- attaching to an outlet that has been disposed
- attaching a portal that is neither a component nor a template portal
- detaching a portal that isn't attached

A refused or failed attach leaves both halves as they were.

## Disposing

`dispose()` detaches the portal and removes the outlet's element from the page, for good. After it, the outlet refuses every portal. So pass the outlet an element it can own, such as one created for it, as the overlay does for each panel. Calling `dispose()` again does nothing.

## Teardown from outside

The content an outlet renders belongs to a view somewhere else, and that view can be destroyed without the outlet being told: the component that declared a template goes away, or the application is destroyed. Destroying a view removes only its own host element, so content the outlet moved would otherwise stay on the page.

The outlet removes that content itself as soon as its view is destroyed, but it keeps reporting `hasAttached()` until its owner calls `detach()`. Owners such as the overlay base their own teardown on that state, so it changes only when they say so. Detaching or disposing after such a teardown is safe.

Only what the outlet still holds is removed. A node a consumer has moved somewhere else is left where it is.

## One thing to avoid

A template portal's nodes live in the outlet, not next to its view container. Don't insert another view into the same container before the portal's view: the container would look for the insertion point next to the portal's nodes, which are outside the container's own element, and the insertion throws.
