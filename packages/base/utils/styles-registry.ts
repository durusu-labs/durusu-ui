import {
    ApplicationRef,
    ComponentRef,
    createComponent,
    EnvironmentInjector,
    inject,
    Injector,
    Service,
    Type
} from '@angular/core';

/** Components each application has loaded styles from, and the instances it created. */
const appsWithStyles = new WeakMap<
    ApplicationRef,
    {
        registered: Set<Type<unknown>>;
        refs: ComponentRef<unknown>[];
    }
>();

/** Service that loads a component's styles once per application. */
@Service()
export class StylesRegistry {
    /** Injector used to look up the application. */
    private readonly _injector = inject(Injector);

    /** Injector the style components are created in. */
    private readonly _envInjector = inject(EnvironmentInjector);

    /** The application, once it has been looked up. */
    private _appRef?: ApplicationRef;

    /** Creates a component for its styles, unless this application has already done so. */
    register(component: Type<unknown>): void {
        const appRef = this._getAppRef();
        let appData = appsWithStyles.get(appRef);

        if (!appData) {
            appData = {
                registered: new Set(),
                refs: []
            };

            const registeredAppData = appData;
            appsWithStyles.set(appRef, registeredAppData);

            appRef.onDestroy(() => {
                for (const ref of registeredAppData.refs) {
                    ref.destroy();
                }

                appsWithStyles.delete(appRef);
            });
        }

        if (appData.registered.has(component)) {
            return;
        }

        appData.registered.add(component);

        // We keep the component to destroy it with the application, 
        // but we don't attach it to the application, so that it never runs change detection.
        const ref = createComponent(component, {
            environmentInjector: this._envInjector
        });
        appData.refs.push(ref);
    }

    /** Gets the application, looking it up on first use. */
    private _getAppRef(): ApplicationRef {
        // We look it up late, because a registry created during bootstrap would otherwise inject
        // the application while it is still being created, which is a circular dependency.
        return (this._appRef ??= this._injector.get(ApplicationRef));
    }
}
