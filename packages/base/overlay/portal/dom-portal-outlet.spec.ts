import {
    AfterViewInit,
    ApplicationRef,
    Component,
    Directive,
    ElementRef,
    EnvironmentInjector,
    InjectionToken,
    Injector,
    TemplateRef,
    ViewChild,
    ViewContainerRef,
    createComponent,
    createEnvironmentInjector,
    inject,
    signal
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { createApplication } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DomPortalOutlet } from './dom-portal-outlet';
import { ComponentPortal, Portal, PortalOutlet, TemplatePortal } from './portal';

describe('portals', () => {
    describe('DomPortalOutlet', () => {
        let outletElement: HTMLElement;
        let outlet: DomPortalOutlet;
        let appRef: ApplicationRef;
        let envInjector: EnvironmentInjector;
        let hostFixture: ComponentFixture<HostComponent>;
        let viewContainerRef: ViewContainerRef;

        beforeEach(() => {
            appRef = TestBed.inject(ApplicationRef);
            envInjector = TestBed.inject(EnvironmentInjector);

            outletElement = document.createElement('div');
            document.body.appendChild(outletElement);
            outlet = new DomPortalOutlet(outletElement, appRef, envInjector);

            hostFixture = TestBed.createComponent(HostComponent);
            hostFixture.detectChanges();
            viewContainerRef = hostFixture.componentInstance.viewContainerRef;
        });

        afterEach(() => {
            outletElement.remove();
        });

        describe('component portals', () => {
            it('attaches and detaches a component portal with a view container ref', () => {
                const portal = new ComponentPortal(PizzaMsg, viewContainerRef);

                const ref = outlet.attach(portal);
                hostFixture.detectChanges();

                expect(ref.instance instanceof PizzaMsg).toBe(true);
                expect(outletElement.textContent).toContain('Pizza');

                outlet.detach();

                expect(outletElement.innerHTML).toBe('');
            });

            it('attaches and detaches a component portal without a view container ref', () => {
                const portal = new ComponentPortal(PizzaMsg);

                const ref = outlet.attach(portal);
                ref.changeDetectorRef.detectChanges();

                expect(ref.instance instanceof PizzaMsg).toBe(true);
                expect(outletElement.textContent).toContain('Pizza');

                outlet.detach();

                expect(outletElement.innerHTML).toBe('');
            });

            it('uses the injector supplied by the portal', () => {
                const portal = new ComponentPortal(
                    PizzaMsg,
                    viewContainerRef,
                    new ChocolateInjector(hostFixture.componentInstance.injector)
                );

                const ref = outlet.attach(portal);
                hostFixture.detectChanges();

                expect(ref.instance.snack).toBeInstanceOf(Chocolate);
            });

            // The host provides `Chocolate` itself, so only a token nothing else provides shows
            // that the portal's injector was used.
            it('prefers the portal injector over the view container injector', () => {
                const portal = new ComponentPortal(
                    SnackReader,
                    viewContainerRef,
                    Injector.create({
                        providers: [{ provide: SNACK_NAME, useValue: 'from portal' }],
                        parent: hostFixture.componentInstance.injector
                    })
                );

                const ref = outlet.attach(portal);
                hostFixture.detectChanges();

                expect(ref.instance.name).toBe('from portal');
            });

            it('falls back to the view container ref injector when the portal has none', () => {
                // `HostComponent` provides `Chocolate`, so its view container must find it, even
                // though the portal has no injector.
                const portal = new ComponentPortal(PizzaMsg, viewContainerRef);

                const ref = outlet.attach(portal);
                hostFixture.detectChanges();

                expect(ref.instance.snack).toBeInstanceOf(Chocolate);
            });

            it('resolves the environment injector from the portal injector', () => {
                // This guards against a regression: the component must see providers from a child
                // environment injector. See angular/components#30609.
                const childEnvironment = createEnvironmentInjector(
                    [Chocolate],
                    envInjector,
                    'child environment'
                );

                const owner = createComponent(EmptyComponent, {
                    environmentInjector: childEnvironment
                });
                const portal = new ComponentPortal(PizzaMsg, null, owner.injector);

                const ref = outlet.attach(portal);
                ref.changeDetectorRef.detectChanges();

                expect(ref.instance.snack).toBeInstanceOf(Chocolate);

                outlet.detach();
                owner.destroy();
                childEnvironment.destroy();
            });

            it('falls back to the outlet environment injector when the portal has none', () => {
                const portal = new ComponentPortal(PizzaMsg);

                const ref = outlet.attach(portal);

                expect(ref.instance).toBeTruthy();
                expect(ref.instance.snack).toBeNull();
            });
        });

        describe('template portals', () => {
            it('attaches and detaches a template portal', () => {
                const portal = new TemplatePortal(
                    hostFixture.componentInstance.templateRef,
                    viewContainerRef
                );

                outlet.attach(portal);
                hostFixture.detectChanges();

                expect(outletElement.textContent).toContain('Cake');

                outlet.detach();

                expect(outletElement.textContent?.trim()).toBe('');
            });

            it('moves the DOM nodes before running change detection', () => {
                const portal = new TemplatePortal(
                    hostFixture.componentInstance.trackedTemplateRef,
                    viewContainerRef
                );

                outlet.attach(portal);
                hostFixture.detectChanges();

                const tracker = trackers[trackers.length - 1];
                if (!tracker) throw Error('the tracked template never built its directive');
                expect(tracker.parentOnViewInit).toBe(outletElement);
            });

            it('projects context passed to the constructor', () => {
                const portal = new TemplatePortal(
                    hostFixture.componentInstance.contextTemplateRef,
                    viewContainerRef,
                    { $implicit: { status: 'fresh' } }
                );

                outlet.attach(portal);
                hostFixture.detectChanges();

                expect(outletElement.textContent).toContain('fresh');
            });

            it('uses the injector supplied by the portal', () => {
                const portal = new TemplatePortal(
                    hostFixture.componentInstance.snackTemplateRef,
                    viewContainerRef,
                    undefined,
                    new ChocolateInjector(hostFixture.componentInstance.injector)
                );

                outlet.attach(portal);
                hostFixture.detectChanges();

                expect(outletElement.textContent).toContain('Chocolate');
            });

            it('resolves through the portal injector', () => {
                const portal = new TemplatePortal(
                    hostFixture.componentInstance.readerTemplateRef,
                    viewContainerRef,
                    undefined,
                    Injector.create({
                        providers: [{ provide: SNACK_NAME, useValue: 'from portal' }],
                        parent: hostFixture.componentInstance.injector
                    })
                );

                outlet.attach(portal);
                hostFixture.detectChanges();

                expect(outletElement.textContent).toContain('from portal');
            });

            it('exposes the template element ref as the origin', () => {
                const portal = new TemplatePortal(
                    hostFixture.componentInstance.templateRef,
                    viewContainerRef
                );

                expect(portal.origin).toBeInstanceOf(ElementRef);
            });
        });

        describe('attachment state', () => {
            it('reports whether a portal is attached', () => {
                expect(outlet.hasAttached()).toBe(false);

                outlet.attach(new ComponentPortal(PizzaMsg, viewContainerRef));
                expect(outlet.hasAttached()).toBe(true);

                outlet.detach();
                expect(outlet.hasAttached()).toBe(false);

                outlet.attach(
                    new TemplatePortal(hostFixture.componentInstance.templateRef, viewContainerRef)
                );
                expect(outlet.hasAttached()).toBe(true);
            });

            it('sets the attached host on the portal', () => {
                const portal = new ComponentPortal(PizzaMsg, viewContainerRef);

                outlet.attach(portal);
                expect(portal.isAttached).toBe(true);

                outlet.detach();
                expect(portal.isAttached).toBe(false);
            });

            it('throws when attaching a null portal', () => {
                // @ts-expect-error -- Callers outside TypeScript can pass null, as tested here.
                expect(() => outlet.attach(null)).toThrowError('Must provide a portal to attach');
            });

            it('throws when a portal is already attached', () => {
                outlet.attach(new ComponentPortal(PizzaMsg, viewContainerRef));

                expect(() =>
                    outlet.attach(new ComponentPortal(PizzaMsg, viewContainerRef))
                ).toThrowError('Host already has a portal attached');
            });

            it('throws when attaching an unknown portal type', () => {
                expect(() => outlet.attach(new UnknownPortal())).toThrowError(
                    /Attempting to attach an unknown Portal type/
                );
            });

            it('accepts a loosely typed Portal through the PortalOutlet contract', () => {
                const asOutlet: PortalOutlet = outlet;
                const portal: Portal<unknown> = new ComponentPortal(PizzaMsg, viewContainerRef);

                expect(() => asOutlet.attach(portal)).not.toThrow();
                expect(outlet.hasAttached()).toBe(true);
            });
        });

        describe('disposal', () => {
            it('removes the outlet element', () => {
                expect(document.body.contains(outletElement)).toBe(true);

                outlet.dispose();

                expect(document.body.contains(outletElement)).toBe(false);
            });

            it('detaches an attached portal', () => {
                const portal = new ComponentPortal(PizzaMsg, viewContainerRef);
                outlet.attach(portal);

                outlet.dispose();

                expect(outlet.hasAttached()).toBe(false);
                expect(portal.isAttached).toBe(false);
            });

            it('throws when attaching after disposal', () => {
                outlet.dispose();

                expect(() =>
                    outlet.attach(new ComponentPortal(PizzaMsg, viewContainerRef))
                ).toThrowError('This PortalOutlet has already been disposed');
            });
        });

        describe('ownership', () => {
            // Two outlets holding one portal would render it twice, and a later `portal.detach()`
            // would release only one of them.
            it('refuses a portal another outlet already holds', () => {
                const other = new DomPortalOutlet(
                    document.createElement('div'),
                    appRef,
                    envInjector
                );
                const portal = new ComponentPortal(PizzaMsg);
                other.attach(portal);

                expect(() => outlet.attach(portal)).toThrowError(
                    'Portal is already attached to another host'
                );
                expect(outlet.hasAttached()).toBe(false);
                other.detach();
            });

            it('accepts the same portal again once it is detached', () => {
                const portal = new ComponentPortal(PizzaMsg);
                outlet.attach(portal);
                outlet.detach();

                const ref = outlet.attach(portal);
                ref.changeDetectorRef.detectChanges();

                expect(outletElement.textContent).toContain('Pizza');
            });
        });

        // The teardown of a parent view removes only its own host element, so content this outlet
        // moved would stay rendered until its owner detaches. The outlet cleans up itself rather
        // than relying on every owner to.
        describe('external teardown', () => {
            it('removes a template portal whose view container is destroyed', () => {
                outlet.attach(
                    new TemplatePortal(hostFixture.componentInstance.templateRef, viewContainerRef)
                );
                expect(outletElement.textContent).toContain('Cake');

                hostFixture.destroy();

                expect(outletElement.textContent?.trim()).toBe('');
            });

            it('removes a component portal whose view container is destroyed', () => {
                const ref = outlet.attach(new ComponentPortal(PizzaMsg, viewContainerRef));
                ref.changeDetectorRef.detectChanges();

                hostFixture.destroy();

                expect(outletElement.children.length).toBe(0);
            });

            it('removes nodes a root control-flow block added after attach', () => {
                const host = hostFixture.componentInstance;
                outlet.attach(new TemplatePortal(host.conditionalTemplateRef, viewContainerRef));
                host.showExtra.set(true);
                hostFixture.detectChanges();
                expect(outletElement.textContent).toContain('extra');

                hostFixture.destroy();

                expect(outletElement.textContent?.trim()).toBe('');
            });

            // Owners such as the overlay base their own teardown on `hasAttached()`, so the outlet
            // keeps its state until they detach.
            it('stays attached until its owner detaches', () => {
                const portal = new TemplatePortal(
                    hostFixture.componentInstance.templateRef,
                    viewContainerRef
                );
                outlet.attach(portal);

                hostFixture.destroy();
                expect(outlet.hasAttached()).toBe(true);

                expect(() => outlet.detach()).not.toThrow();
                expect(outlet.hasAttached()).toBe(false);
                expect(portal.isAttached).toBe(false);
            });

            it('disposes cleanly after an external teardown', () => {
                outlet.attach(new ComponentPortal(PizzaMsg, viewContainerRef));
                hostFixture.destroy();

                expect(() => outlet.dispose()).not.toThrow();
                expect(document.body.contains(outletElement)).toBe(false);
            });

            it('removes a root-attached component when the application is destroyed', async () => {
                const app = await createApplication();
                const element = document.body.appendChild(document.createElement('div'));
                const isolated = new DomPortalOutlet(
                    element,
                    app,
                    app.injector.get(EnvironmentInjector)
                );
                isolated.attach(new ComponentPortal(PizzaMsg)).changeDetectorRef.detectChanges();

                app.destroy();

                expect(element.children.length).toBe(0);
                expect(() => isolated.detach()).not.toThrow();
                element.remove();
            });

            // Cleanup covers only what the outlet holds. A node a consumer has moved elsewhere is
            // theirs.
            it('leaves nodes that were moved out of the outlet', () => {
                outlet.attach(
                    new TemplatePortal(
                        hostFixture.componentInstance.snackTemplateRef,
                        viewContainerRef
                    )
                );
                hostFixture.detectChanges();
                const elsewhere = document.body.appendChild(document.createElement('section'));
                const moved = outletElement.querySelector('durusu-pizza-msg');
                if (!moved) throw Error('expected the component host in the outlet');
                elsewhere.appendChild(moved);

                hostFixture.destroy();

                expect(moved.parentNode).toBe(elsewhere);
                elsewhere.remove();
            });

            it('still empties the outlet on its own detach', () => {
                outlet.attach(
                    new TemplatePortal(hostFixture.componentInstance.templateRef, viewContainerRef)
                );

                outlet.detach();

                expect(outletElement.childNodes.length).toBe(0);
            });
        });

        // This describes current behaviour rather than a requirement. A
        // portal's nodes live in the outlet, so the container finds the insertion point before
        // them outside its own parent. Don't insert views ahead of a portal's view.
        it('cannot host a view inserted before the portal view in its container', () => {
            const host = hostFixture.componentInstance;
            outlet.attach(new TemplatePortal(host.templateRef, viewContainerRef));

            expect(() =>
                viewContainerRef.createEmbeddedView(host.contextTemplateRef, {}, 0)
            ).toThrow();
        });

        describe('application ref teardown', () => {
            it('skips detachView once the application is destroyed', () => {
                const stub = createAppRefStub(true);
                const isolated = new DomPortalOutlet(
                    document.createElement('div'),
                    stub.appRef,
                    envInjector
                );

                isolated.attach(new ComponentPortal(PizzaMsg));
                isolated.detach();

                expect(stub.detachView).not.toHaveBeenCalled();
            });

            it('detaches the view while the application is alive', () => {
                const stub = createAppRefStub(false);
                const isolated = new DomPortalOutlet(
                    document.createElement('div'),
                    stub.appRef,
                    envInjector
                );

                isolated.attach(new ComponentPortal(PizzaMsg));
                isolated.detach();

                expect(stub.detachView).toHaveBeenCalled();
            });
        });
    });

    describe('Portal', () => {
        let outlet: DomPortalOutlet;

        beforeEach(() => {
            outlet = new DomPortalOutlet(
                document.createElement('div'),
                TestBed.inject(ApplicationRef),
                TestBed.inject(EnvironmentInjector)
            );
        });

        it('attaches itself to a host', () => {
            const portal = new ComponentPortal(PizzaMsg);

            const ref = portal.attach(outlet);

            expect(ref.instance instanceof PizzaMsg).toBe(true);
            expect(portal.isAttached).toBe(true);
        });

        it('detaches itself from its host', () => {
            const portal = new ComponentPortal(PizzaMsg);
            portal.attach(outlet);

            portal.detach();

            expect(portal.isAttached).toBe(false);
            expect(outlet.hasAttached()).toBe(false);
        });

        it('throws when attaching to a null host', () => {
            // @ts-expect-error -- Callers outside TypeScript can pass null, as tested here.
            expect(() => new ComponentPortal(PizzaMsg).attach(null)).toThrowError(
                'Attempting to attach a portal to a null PortalOutlet'
            );
        });

        it('throws when attaching to a host that already has a portal', () => {
            outlet.attach(new ComponentPortal(PizzaMsg));

            expect(() => new ComponentPortal(PizzaMsg).attach(outlet)).toThrowError(
                'Host already has a portal attached'
            );
        });

        it('throws when attaching a portal that is already attached elsewhere', () => {
            const other = new DomPortalOutlet(
                document.createElement('div'),
                TestBed.inject(ApplicationRef),
                TestBed.inject(EnvironmentInjector)
            );
            const portal = new ComponentPortal(PizzaMsg);
            portal.attach(other);

            expect(() => portal.attach(outlet)).toThrowError(
                'Portal is already attached to a host'
            );
            expect(outlet.hasAttached()).toBe(false);
            portal.detach();
        });

        it('throws when detaching a portal that is not attached', () => {
            expect(() => new ComponentPortal(PizzaMsg).detach()).toThrowError(
                'Attempting to detach a portal that is not attached to a host'
            );
        });

        // A minimal outlet with no records of its own. What `Portal` guarantees must hold for any
        // `PortalOutlet`, not only for `DomPortalOutlet`.
        function bareHost(occupied = false): PortalOutlet {
            return {
                attach: () => undefined,
                detach: () => undefined,
                dispose: () => undefined,
                hasAttached: () => occupied
            };
        }

        it('refuses an occupied host even if the host would accept', () => {
            expect(() => new ComponentPortal(PizzaMsg).attach(bareHost(true))).toThrowError(
                'Host already has a portal attached'
            );
        });

        it('forgets its host on detach even if the host keeps no records', () => {
            const portal = new ComponentPortal(PizzaMsg);
            portal.attach(bareHost());

            portal.detach();

            expect(portal.isAttached).toBe(false);
        });

        it('does not stay attached when the host throws during attach', () => {
            const failing: PortalOutlet = {
                attach: () => {
                    throw new Error('attach failed');
                },
                detach: () => undefined,
                dispose: () => undefined,
                hasAttached: () => false
            };
            const portal = new ComponentPortal(PizzaMsg);

            expect(() => portal.attach(failing)).toThrowError('attach failed');
            expect(portal.isAttached).toBe(false);
        });
    });
});

/** Creates an `ApplicationRef` stub in a fixed destroyed state. */
function createAppRefStub(destroyed: boolean) {
    const detachView = vi.fn();
    const attachView = vi.fn();
    const appRef = { destroyed, attachView, detachView } as unknown as ApplicationRef;
    return { appRef, attachView, detachView };
}

class Chocolate {
    toString(): string {
        return 'Chocolate';
    }
}

/** Injector that resolves `Chocolate` and delegates everything else. */
class ChocolateInjector implements Injector {
    constructor(private _parent: Injector) {}

    // This matches `Injector.get`, whose own signature uses `any`.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    get(token: any, notFoundValue?: any): any {
        return token === Chocolate ? new Chocolate() : this._parent.get(token, notFoundValue);
    }
}

/** Injection token that only the injectors built by the injector tests provide. */
const SNACK_NAME = new InjectionToken<string>('SNACK_NAME');

@Component({
    selector: 'durusu-snack-reader',
    template: '{{ name }}'
})
class SnackReader {
    readonly name = inject(SNACK_NAME, { optional: true });
}

/** Portal that is neither a ComponentPortal nor a TemplatePortal. */
class UnknownPortal extends Portal<unknown> {}

@Component({
    selector: 'durusu-empty-component',
    template: ''
})
class EmptyComponent {}

@Component({
    selector: 'durusu-pizza-msg',
    template: '<p>Pizza</p><p>{{ snack }}</p>'
})
class PizzaMsg {
    snack = inject(Chocolate, { optional: true });
}

/** Every `TracksParentOnInit` built so far. The latest is the one under test. */
const trackers: TracksParentOnInit[] = [];

/**
 * A directive that records its parent element when its view initialises.
 *
 * It registers itself rather than being found with `@ViewChild`. The portal builds this view
 * outside the declaring component, and whether a view query reaches into it depends on the
 * Angular version.
 */
@Directive({
    selector: '[durusuTracksParentOnInit]'
})
class TracksParentOnInit implements AfterViewInit {
    private readonly _elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

    parentOnViewInit: HTMLElement | null = null;

    constructor() {
        trackers.push(this);
    }

    ngAfterViewInit(): void {
        this.parentOnViewInit = this._elementRef.nativeElement.parentElement;
    }
}

@Component({
    selector: 'durusu-host-component',
    providers: [Chocolate],
    imports: [PizzaMsg, SnackReader, TracksParentOnInit],
    template: `
        <ng-template #template>Cake</ng-template>
        <ng-template #trackedTemplate><div durusuTracksParentOnInit></div></ng-template>
        <ng-template #contextTemplate let-data>{{ data?.status }}</ng-template>
        <ng-template #snackTemplate><durusu-pizza-msg /></ng-template>
        <ng-template #readerTemplate><durusu-snack-reader /></ng-template>
        <ng-template #conditionalTemplate
            >base
            @if (showExtra()) {
                <span>extra</span>
            }
        </ng-template>
    `
})
class HostComponent {
    readonly showExtra = signal(false);
    readonly viewContainerRef = inject(ViewContainerRef);
    readonly injector = inject(Injector);

    @ViewChild('template', { static: true }) templateRef!: TemplateRef<unknown>;
    @ViewChild('trackedTemplate', { static: true }) trackedTemplateRef!: TemplateRef<unknown>;
    @ViewChild('contextTemplate', { static: true }) contextTemplateRef!: TemplateRef<unknown>;
    @ViewChild('snackTemplate', { static: true }) snackTemplateRef!: TemplateRef<unknown>;
    @ViewChild('conditionalTemplate', { static: true })
    conditionalTemplateRef!: TemplateRef<unknown>;
    @ViewChild('readerTemplate', { static: true }) readerTemplateRef!: TemplateRef<unknown>;
}
