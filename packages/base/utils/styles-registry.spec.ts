import '@angular/compiler';

import {
    ApplicationRef,
    Component,
    EnvironmentInjector,
    Injector,
    OnDestroy,
    provideZonelessChangeDetection,
    runInInjectionContext
} from '@angular/core';
import { createApplication } from '@angular/platform-browser';

import { StylesRegistry } from './styles-registry';

let constructed: string[] = [];
let destroyed: string[] = [];
let checked = 0;

@Component({
    selector: 'durusu-styles-a',
    template: ''
})
class StylesA implements OnDestroy {
    constructor() {
        constructed.push('a');
    }

    ngOnDestroy(): void {
        destroyed.push('a');
    }
}

@Component({
    selector: 'durusu-styles-b',
    template: ''
})
class StylesB implements OnDestroy {
    constructor() {
        constructed.push('b');
    }

    ngOnDestroy(): void {
        destroyed.push('b');
    }
}

/** A component whose template reads a getter, so that the suite can see it being checked. */
@Component({ selector: 'durusu-styles-checked', template: '{{ probe }}' })
class StylesChecked {
    get probe(): string {
        checked++;
        return '';
    }
}

describe('StylesRegistry', () => {
    const apps: ApplicationRef[] = [];

    async function createApp(): Promise<ApplicationRef> {
        const appRef = await createApplication({
            providers: [provideZonelessChangeDetection()]
        });

        apps.push(appRef);
        return appRef;
    }

    function createRegistry(appRef: ApplicationRef): StylesRegistry {
        return runInInjectionContext(appRef.injector, () => new StylesRegistry());
    }

    beforeEach(() => {
        constructed = [];
        destroyed = [];
        checked = 0;
    });

    afterEach(() => {
        for (const appRef of apps.splice(0)) {
            try {
                appRef.destroy();
            } catch {
                // The test destroyed this application itself.
            }
        }
    });

    describe('registration', () => {
        it('instantiates the component', async () => {
            const registry = createRegistry(await createApp());

            registry.register(StylesA);

            expect(constructed).toEqual(['a']);
        });

        it('instantiates it only once however often it is registered', async () => {
            const registry = createRegistry(await createApp());

            registry.register(StylesA);
            registry.register(StylesA);
            registry.register(StylesA);

            expect(constructed).toEqual(['a']);
        });

        it('instantiates each distinct component', async () => {
            const registry = createRegistry(await createApp());

            registry.register(StylesA);
            registry.register(StylesB);

            expect(constructed).toEqual(['a', 'b']);
        });

        it('deduplicates across registry instances in one app', async () => {
            const appRef = await createApp();

            createRegistry(appRef).register(StylesA);
            createRegistry(appRef).register(StylesA);

            expect(constructed).toEqual(['a']);
        });
    });

    describe('per-application isolation', () => {
        it('instantiates once per application', async () => {
            const first = await createApp();
            const second = await createApp();

            createRegistry(first).register(StylesA);
            createRegistry(second).register(StylesA);

            expect(constructed).toEqual(['a', 'a']);
        });

        it('leaves other applications untouched when one is destroyed', async () => {
            const first = await createApp();
            const second = await createApp();

            createRegistry(first).register(StylesA);
            createRegistry(second).register(StylesB);

            first.destroy();

            expect(destroyed).toEqual(['a']);
        });
    });

    // The component is created but never attached to the application, so it does not take
    // part in change detection.
    describe('detachment from the application', () => {
        it('does not change-detect the component when it is created', async () => {
            const registry = createRegistry(await createApp());

            registry.register(StylesChecked);

            expect(checked).toBe(0);
        });

        it('does not change-detect the component on tick', async () => {
            const appRef = await createApp();

            createRegistry(appRef).register(StylesChecked);
            appRef.tick();
            appRef.tick();

            expect(checked).toBe(0);
        });

        it('does not attach the component to the application', async () => {
            const appRef = await createApp();

            createRegistry(appRef).register(StylesA);

            expect(appRef.viewCount).toBe(0);
        });
    });

    // The components carry no styles here: inline styles become virtual modules some runners cannot
    // load, and some strip CSS. That Angular then inserts a loader's stylesheet is checked in
    // base.browser.spec.ts.
    describe('rendering', () => {
        it('renders each component off the page, so its styles load with nothing on screen', async () => {
            const registry = createRegistry(await createApp());

            registry.register(StylesA);
            registry.register(StylesB);

            expect(constructed).toEqual(['a', 'b']);
            expect(document.querySelector('durusu-styles-a, durusu-styles-b')).toBeNull();
        });

        it('renders a component again in another application', async () => {
            createRegistry(await createApp()).register(StylesA);
            createRegistry(await createApp()).register(StylesA);

            expect(constructed).toEqual(['a', 'a']);
        });
    });

    describe('application teardown', () => {
        it('destroys the components it created', async () => {
            const appRef = await createApp();

            createRegistry(appRef).register(StylesA);
            appRef.destroy();

            expect(destroyed).toEqual(['a']);
        });

        it('destroys every component, not just the first', async () => {
            const appRef = await createApp();
            const registry = createRegistry(appRef);

            registry.register(StylesA);
            registry.register(StylesB);
            appRef.destroy();

            expect(destroyed).toEqual(['a', 'b']);
        });

        it('is a no-op for an application that registered nothing', async () => {
            const appRef = await createApp();

            createRegistry(appRef);

            expect(() => appRef.destroy()).not.toThrow();
            expect(destroyed).toEqual([]);
        });

        it('lets a later application register the same component again', async () => {
            const first = await createApp();

            createRegistry(first).register(StylesA);
            first.destroy();

            const second = await createApp();
            createRegistry(second).register(StylesA);

            expect(constructed).toEqual(['a', 'a']);
        });

        // This describes what happens now rather than a requirement. Registering with a
        // destroyed application throws, because its injector is destroyed, rather than doing
        // nothing.
        it('throws when registering after the application is destroyed', async () => {
            const appRef = await createApp();
            const registry = createRegistry(appRef);

            registry.register(StylesA);
            appRef.destroy();

            expect(() => registry.register(StylesB)).toThrow();
        });
    });

    describe('lazy ApplicationRef resolution', () => {
        function createCountingRegistry(appRef: ApplicationRef): {
            registry: StylesRegistry;
            resolutions: () => number;
        } {
            let resolutions = 0;
            const injector = Injector.create({
                parent: appRef.injector,
                providers: [
                    {
                        provide: ApplicationRef,
                        useFactory: () => {
                            resolutions++;
                            return appRef;
                        },
                        deps: []
                    },
                    { provide: EnvironmentInjector, useValue: appRef.injector }
                ]
            });

            return {
                registry: runInInjectionContext(injector, () => new StylesRegistry()),
                resolutions: () => resolutions
            };
        }

        it('does not resolve ApplicationRef when the registry is constructed', async () => {
            const { resolutions } = createCountingRegistry(await createApp());

            expect(resolutions()).toBe(0);
        });

        it('resolves it on the first registration', async () => {
            const { registry, resolutions } = createCountingRegistry(await createApp());

            registry.register(StylesA);

            expect(resolutions()).toBe(1);
        });

        it('caches it across registrations', async () => {
            const { registry, resolutions } = createCountingRegistry(await createApp());

            registry.register(StylesA);
            registry.register(StylesB);
            registry.register(StylesA);

            expect(resolutions()).toBe(1);
        });
    });
});
