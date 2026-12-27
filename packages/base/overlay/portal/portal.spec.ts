import {
    ApplicationRef,
    Component,
    ComponentRef,
    EnvironmentInjector,
    OnDestroy,
    TemplateRef,
    ViewChild,
    ViewContainerRef,
    inject,
    input,
    signal
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DomPortalOutlet } from './dom-portal-outlet';
import { ComponentPortal, TemplatePortal } from './portal';

// The portal under churn, and under the awkward lifecycles it exists to survive:
// components that need their inputs set before they can render,
// handlers that tear down from inside teardown,
// and many outlets swapping portals in random order.

function required<T>(value: T | null | undefined, what = 'value'): T {
    if (value === null || value === undefined) throw Error(`Expected ${what}`);
    return value;
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Number of components built and destroyed, so that a leak shows up as a difference. */
const census = { built: 0, destroyed: 0 };

@Component({ selector: 'durusu-plain', template: '<p class="body">plain</p>' })
class Plain implements OnDestroy {
    constructor() {
        census.built++;
    }
    ngOnDestroy(): void {
        census.destroyed++;
    }
}

/**
 * A component that cannot render until its inputs are set.
 *
 * Rendering it during `attach` would throw halfway through
 * and leave the outlet half attached.
 */
@Component({
    selector: 'durusu-demanding',
    template: '<p class="body">{{ label() }}</p>'
})
class Demanding {
    readonly label = input.required<string>();
}

@Component({
    selector: 'durusu-self-destroying',
    template: '<p>going</p>'
})
class SelfDestroying implements OnDestroy {
    static outlet: DomPortalOutlet | undefined;
    ngOnDestroy(): void {
        // This tears the outlet down from inside its own teardown.
        SelfDestroying.outlet?.dispose();
    }
}

@Component({
    template: `
        <ng-template #single>single</ng-template>
        <ng-template #many>
            <span class="first">one</span>
            <span class="second">two</span>
        </ng-template>
        <ng-template #conditional>
            @if (shown()) {
                <span class="conditional">here</span>
            }
        </ng-template>
    `
})
class Templates {
    @ViewChild('single', { static: true }) single!: TemplateRef<unknown>;
    @ViewChild('many', { static: true }) many!: TemplateRef<unknown>;
    @ViewChild('conditional', { static: true }) conditional!: TemplateRef<unknown>;
    readonly shown = signal(true);
    readonly viewContainerRef = inject(ViewContainerRef);
}

describe('portals under pressure', () => {
    let appRef: ApplicationRef;
    let envInjector: EnvironmentInjector;
    let host: HTMLElement;
    let outlet: DomPortalOutlet;
    let templates: ComponentFixture<Templates>;

    function newOutlet(): { element: HTMLElement; outlet: DomPortalOutlet } {
        const element = document.body.appendChild(document.createElement('div'));
        return { element, outlet: new DomPortalOutlet(element, appRef, envInjector) };
    }

    beforeEach(() => {
        census.built = 0;
        census.destroyed = 0;
        appRef = TestBed.inject(ApplicationRef);
        envInjector = TestBed.inject(EnvironmentInjector);
        const built = newOutlet();
        host = built.element;
        outlet = built.outlet;
        templates = TestBed.createComponent(Templates);
        templates.detectChanges();
    });

    afterEach(() => {
        SelfDestroying.outlet = undefined;
        document.body.replaceChildren();
    });

    // The outlet must not render a component whose inputs the caller has not set yet.
    // Whoever sets the inputs runs change detection.
    describe('the caller-renders contract', () => {
        it('attaches a component that cannot render yet', () => {
            let ref: ComponentRef<Demanding> | undefined;

            expect(() => {
                ref = outlet.attach(new ComponentPortal(Demanding)) as ComponentRef<Demanding>;
            }, 'attaching threw before the caller could set inputs').not.toThrow();

            expect(outlet.hasAttached(), 'attachment was not recorded').toBe(true);
            expect(ref, 'no component reference came back').toBeDefined();
        });

        it('paints once the caller sets the inputs and runs change detection', () => {
            const ref = outlet.attach(new ComponentPortal(Demanding)) as ComponentRef<Demanding>;

            expect(host.querySelector('.body')?.textContent ?? '').toBe('');

            ref.setInput('label', 'ready');
            ref.changeDetectorRef.detectChanges();

            expect(host.querySelector('.body')?.textContent).toBe('ready');
        });

        it('does not accumulate instances when the same component is attached repeatedly', () => {
            for (let round = 0; round < 8; round++) {
                outlet.attach(new ComponentPortal(Plain));
                outlet.detach();
            }

            expect(census.built, 'built').toBe(8);
            expect(census.destroyed, 'destroyed').toBe(8);
            expect(host.querySelectorAll('durusu-plain')).toHaveLength(0);
        });
    });

    describe('teardown that tears down', () => {
        it('survives the outlet being disposed from a component destroy handler', () => {
            SelfDestroying.outlet = outlet;
            outlet.attach(new ComponentPortal(SelfDestroying));

            expect(() => outlet.detach()).not.toThrow();
            expect(outlet.hasAttached()).toBe(false);
            expect(host.querySelector('durusu-self-destroying')).toBeNull();
        });

        it('survives a component destroyed from underneath the outlet', () => {
            const ref = outlet.attach(new ComponentPortal(Plain)) as ComponentRef<Plain>;

            ref.destroy();

            expect(host.querySelector('durusu-plain'), 'markup left behind').toBeNull();
            expect(() => outlet.detach()).not.toThrow();
            expect(() => outlet.dispose()).not.toThrow();
        });

        it('survives an embedded view destroyed from underneath the outlet', () => {
            const portal = new TemplatePortal(
                templates.componentInstance.single,
                templates.componentInstance.viewContainerRef
            );
            const view = outlet.attach(portal);

            view.destroy();

            expect(host.textContent?.trim()).toBe('');
            expect(() => outlet.detach()).not.toThrow();
        });

        it('takes repeated disposal and refuses to attach afterwards', () => {
            outlet.attach(new ComponentPortal(Plain));

            outlet.dispose();
            expect(() => outlet.dispose()).not.toThrow();
            expect(() => outlet.attach(new ComponentPortal(Plain))).toThrow(/disposed/);
            expect(census.destroyed).toBe(1);
        });
    });

    describe('templates with awkward shapes', () => {
        it('places and removes every root node of a multi-root template', () => {
            const portal = new TemplatePortal(
                templates.componentInstance.many,
                templates.componentInstance.viewContainerRef
            );

            outlet.attach(portal);
            expect(host.querySelector('.first')).not.toBeNull();
            expect(host.querySelector('.second')).not.toBeNull();

            outlet.detach();
            expect(host.querySelector('.first'), 'first root left behind').toBeNull();
            expect(host.querySelector('.second'), 'second root left behind').toBeNull();
        });

        it('carries nodes a template adds after it was attached', () => {
            templates.componentInstance.shown.set(false);
            templates.detectChanges();
            const portal = new TemplatePortal(
                templates.componentInstance.conditional,
                templates.componentInstance.viewContainerRef
            );
            const view = outlet.attach(portal);

            templates.componentInstance.shown.set(true);
            view.detectChanges();

            expect(host.querySelector('.conditional'), 'late node never arrived').not.toBeNull();
            outlet.detach();
        });

        it('cleans up a template whose content is gone by the time it detaches', () => {
            const portal = new TemplatePortal(
                templates.componentInstance.conditional,
                templates.componentInstance.viewContainerRef
            );
            const view = outlet.attach(portal);
            templates.componentInstance.shown.set(false);
            view.detectChanges();

            expect(() => outlet.detach()).not.toThrow();
            expect(host.querySelector('.conditional')).toBeNull();
        });
    });

    describe('one portal, many outlets', () => {
        it('refuses to attach a portal that is already somewhere else', () => {
            const second = newOutlet();
            const portal = new ComponentPortal(Plain);
            outlet.attach(portal);

            expect(() => second.outlet.attach(portal)).toThrow();

            expect(second.outlet.hasAttached(), 'the refused outlet kept state').toBe(false);
            outlet.detach();
            second.outlet.dispose();
        });

        it('lets a detached portal move to another outlet', () => {
            const second = newOutlet();
            const portal = new ComponentPortal(Plain);
            outlet.attach(portal);
            outlet.detach();

            second.outlet.attach(portal);

            expect(second.element.querySelector('durusu-plain')).not.toBeNull();
            expect(host.querySelector('durusu-plain')).toBeNull();
            second.outlet.dispose();
        });

        it('refuses a second portal in an occupied outlet', () => {
            outlet.attach(new ComponentPortal(Plain));

            expect(() => outlet.attach(new ComponentPortal(Plain))).toThrow();

            expect(census.built, 'the refused portal still built a component').toBe(1);
            outlet.detach();
        });
    });

    describe('the application view registry', () => {
        // A view left attached to the application keeps running change detection
        // for a component nobody can see.
        it('returns to its starting view count after churn', () => {
            const before = appRef.viewCount;

            for (let round = 0; round < 10; round++) {
                outlet.attach(new ComponentPortal(Plain));
                outlet.detach();
            }

            expect(appRef.viewCount, 'views left attached to the application').toBe(before);
        });

        it('returns to its starting view count when outlets are disposed while full', () => {
            const before = appRef.viewCount;
            const outlets = Array.from({ length: 6 }, () => newOutlet());

            for (const entry of outlets) entry.outlet.attach(new ComponentPortal(Plain));
            for (const entry of outlets) entry.outlet.dispose();

            expect(appRef.viewCount).toBe(before);
            expect(census.destroyed).toBe(6);
        });
    });

    describe('randomized churn across outlets', () => {
        for (const seed of [1, 7, 42, 1234]) {
            it(`holds every invariant for seed ${seed}`, () => {
                const next = seeded(seed);
                const pick = (n: number) => Math.floor(next() * n);
                const baseline = appRef.viewCount;
                const outlets = Array.from({ length: 4 }, () => ({
                    ...newOutlet(),
                    portal: undefined as ComponentPortal<Plain> | TemplatePortal | undefined,
                    disposed: false
                }));

                for (let step = 0; step < 60; step++) {
                    const where = `seed ${seed} step ${step}`;
                    const entry = required(outlets[pick(outlets.length)], 'outlet');
                    const operation = pick(6);

                    if (entry.disposed) {
                        expect(
                            () => entry.outlet.attach(new ComponentPortal(Plain)),
                            where
                        ).toThrow();
                    } else if (operation <= 2 && !entry.outlet.hasAttached()) {
                        const portal =
                            next() < 0.5
                                ? new ComponentPortal(Plain)
                                : new TemplatePortal(
                                      templates.componentInstance.many,
                                      templates.componentInstance.viewContainerRef
                                  );
                        entry.outlet.attach(portal);
                        entry.portal = portal;
                    } else if (operation === 3) {
                        entry.outlet.detach();
                        entry.portal = undefined;
                    } else if (operation === 4) {
                        entry.outlet.dispose();
                        entry.portal = undefined;
                        entry.disposed = true;
                    } else if (entry.outlet.hasAttached()) {
                        // Attaching to an occupied outlet is refused, and the refusal must not
                        // disturb what is already there.
                        expect(
                            () => entry.outlet.attach(new ComponentPortal(Plain)),
                            where
                        ).toThrow();
                    }

                    for (const other of outlets) {
                        const attached = other.outlet.hasAttached();
                        expect(other.portal !== undefined, `${where}: state disagrees`).toBe(
                            attached
                        );
                        expect(
                            other.element.childNodes.length > 0,
                            `${where}: markup without an attachment`
                        ).toBe(attached);
                        if (other.portal) {
                            expect(other.portal.isAttached, `${where}: portal state`).toBe(true);
                        }
                    }
                }

                for (const entry of outlets) {
                    if (!entry.disposed) entry.outlet.dispose();
                }

                expect(appRef.viewCount, 'views leaked over the run').toBe(baseline);
                expect(census.built - census.destroyed, 'components leaked over the run').toBe(0);
            });
        }
    });
});
