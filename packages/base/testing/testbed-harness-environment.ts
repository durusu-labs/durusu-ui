import { ComponentFixture } from '@angular/core/testing';
import {
    ComponentHarness,
    ComponentHarnessConstructor,
    HarnessLoader,
    HarnessPredicate,
    HarnessQuery,
    LocatorFactory,
    noMatchingElementError,
    noMatchingHarnessError
} from './component-harness';
import { TestElement, UnitTestElement } from './test-element';

/** Splits a query into its harness class and its predicate, if it has one. */
function splitQuery<T extends ComponentHarness>(
    query: HarnessQuery<T>
): { type: ComponentHarnessConstructor<T>; predicate: HarnessPredicate<T> | null } {
    return query instanceof HarnessPredicate
        ? { type: query.harnessType, predicate: query }
        : { type: query, predicate: null };
}

/** Finds harnesses and elements in a `TestBed` fixture. */
export class TestbedHarnessEnvironment implements LocatorFactory {
    private constructor(
        private readonly _root: Element,
        private readonly _fixture: ComponentFixture<unknown>
    ) {}

    /** Creates a loader for a fixture's root element. */
    static loader(fixture: ComponentFixture<unknown>): TestbedHarnessEnvironment {
        return new TestbedHarnessEnvironment(fixture.nativeElement as Element, fixture);
    }

    /** Creates a loader for the document body. */
    static documentLoader(fixture: ComponentFixture<unknown>): TestbedHarnessEnvironment {
        return new TestbedHarnessEnvironment(document.body, fixture);
    }

    /** Creates a harness for a fixture's root element, after settling the fixture. */
    static async harnessForFixture<T extends ComponentHarness>(
        fixture: ComponentFixture<unknown>,
        harnessType: ComponentHarnessConstructor<T>
    ): Promise<T> {
        const environment = TestbedHarnessEnvironment.loader(fixture);
        await environment.settle();
        return environment._create(harnessType, fixture.nativeElement as Element);
    }

    /** Runs change detection, then waits for the fixture to become stable. */
    async settle(): Promise<void> {
        this._fixture.detectChanges();
        await this._fixture.whenStable();
    }

    /** Gets the element this loader is scoped to. */
    async host(): Promise<TestElement> {
        await this.settle();
        return this._wrap(this._root);
    }

    /**
     * Implemented as part of `HarnessLoader`.
     * @docs-private
     */
    async getElement(selector: string): Promise<TestElement> {
        const element = (await this.getAllElements(selector))[0];
        if (!element) throw noMatchingElementError(selector);
        return element;
    }

    /**
     * Implemented as part of `HarnessLoader`.
     * @docs-private
     */
    async getAllElements(selector: string): Promise<TestElement[]> {
        await this.settle();
        return this._matches(selector).map(element => this._wrap(element));
    }

    /**
     * Implemented as part of `HarnessLoader`.
     * @docs-private
     */
    async getHarness<T extends ComponentHarness>(query: HarnessQuery<T>): Promise<T> {
        const harness = await this.getHarnessOrNull(query);
        if (!harness) {
            const { predicate, type } = splitQuery(query);
            throw noMatchingHarnessError(predicate ? predicate.getDescription() : type.name);
        }
        return harness;
    }

    /**
     * Implemented as part of `HarnessLoader`.
     * @docs-private
     */
    async getHarnessOrNull<T extends ComponentHarness>(query: HarnessQuery<T>): Promise<T | null> {
        return (await this.getAllHarnesses(query))[0] ?? null;
    }

    /**
     * Implemented as part of `HarnessLoader`.
     * @docs-private
     */
    async getAllHarnesses<T extends ComponentHarness>(query: HarnessQuery<T>): Promise<T[]> {
        await this.settle();
        const { type, predicate } = splitQuery(query);
        const candidates = this._matches(type.hostSelector).map(element =>
            this._create(type, element)
        );
        return predicate ? predicate.filter(candidates) : candidates;
    }

    /**
     * Implemented as part of `HarnessLoader`.
     * @docs-private
     */
    async hasHarness<T extends ComponentHarness>(query: HarnessQuery<T>): Promise<boolean> {
        return (await this.getHarnessOrNull(query)) !== null;
    }

    /**
     * Implemented as part of `HarnessLoader`.
     * @docs-private
     */
    async countHarnesses<T extends ComponentHarness>(query: HarnessQuery<T>): Promise<number> {
        return (await this.getAllHarnesses(query)).length;
    }

    /**
     * Implemented as part of `HarnessLoader`.
     * @docs-private
     */
    async getChildLoader(selector: string): Promise<HarnessLoader> {
        const loader = (await this.getAllChildLoaders(selector))[0];
        if (!loader) throw noMatchingElementError(selector);
        return loader;
    }

    /**
     * Implemented as part of `HarnessLoader`.
     * @docs-private
     */
    async getAllChildLoaders(selector: string): Promise<HarnessLoader[]> {
        await this.settle();
        return this._matches(selector).map(
            element => new TestbedHarnessEnvironment(element, this._fixture)
        );
    }

    /** Gets the elements in this loader's scope that match a selector, in document order. */
    private _matches(selector: string): Element[] {
        const inside = Array.from(this._root.querySelectorAll(selector));
        return this._root.matches(selector) ? [this._root, ...inside] : inside;
    }

    /** Wraps an element so that each interaction settles this fixture. */
    private _wrap(element: Element): TestElement {
        return new UnitTestElement(element, () => this.settle());
    }

    /** Creates a harness whose loader is scoped to an element. */
    private _create<T extends ComponentHarness>(
        type: ComponentHarnessConstructor<T>,
        element: Element
    ): T {
        return new type(new TestbedHarnessEnvironment(element, this._fixture));
    }
}
