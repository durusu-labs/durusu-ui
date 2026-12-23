import { TestElement } from './test-element';

/** Finds elements and harnesses inside one part of the page. */
export interface HarnessLoader {
    /** Gets the first element matching a selector, and fails when there is none. */
    getElement(selector: string): Promise<TestElement>;

    /** Gets every element matching a selector, in document order. */
    getAllElements(selector: string): Promise<TestElement[]>;

    /** Gets the first harness matching a query, and fails when there is none. */
    getHarness<T extends ComponentHarness>(query: HarnessQuery<T>): Promise<T>;

    /** Gets the first harness matching a query, or null when there is none. */
    getHarnessOrNull<T extends ComponentHarness>(query: HarnessQuery<T>): Promise<T | null>;

    /** Gets every harness matching a query, in document order. */
    getAllHarnesses<T extends ComponentHarness>(query: HarnessQuery<T>): Promise<T[]>;

    /** Whether any harness matches a query. */
    hasHarness<T extends ComponentHarness>(query: HarnessQuery<T>): Promise<boolean>;

    /** Counts the harnesses matching a query. */
    countHarnesses<T extends ComponentHarness>(query: HarnessQuery<T>): Promise<number>;

    /** Gets a loader for the first element matching a selector, and fails when there is none. */
    getChildLoader(selector: string): Promise<HarnessLoader>;

    /** Gets a loader for each element matching a selector, in document order. */
    getAllChildLoaders(selector: string): Promise<HarnessLoader[]>;
}

/** A loader scoped to one harness's host element, which a harness is constructed with. */
export interface LocatorFactory extends HarnessLoader {
    /** Gets the host element. */
    host(): Promise<TestElement>;
}

/** Base class for component harnesses. */
export abstract class ComponentHarness {
    constructor(
        /** The loader scoped to this harness's host element. */
        protected readonly locatorFactory: LocatorFactory
    ) {}

    /** Gets the host element. */
    async host(): Promise<TestElement> {
        return this.locatorFactory.host();
    }

    /** Creates a function that gets the first element matching a selector, or fails. */
    protected locatorFor(selector: string): () => Promise<TestElement> {
        return () => this.locatorFactory.getElement(selector);
    }

    /** Creates a function that gets the first element matching a selector, or null. */
    protected locatorForOptional(selector: string): () => Promise<TestElement | null> {
        return async () => (await this.locatorFactory.getAllElements(selector))[0] ?? null;
    }

    /** Creates a function that gets every element matching a selector. */
    protected locatorForAll(selector: string): () => Promise<TestElement[]> {
        return () => this.locatorFactory.getAllElements(selector);
    }

    /** Creates a function that gets the first harness matching a query, or fails. */
    protected harnessFor<T extends ComponentHarness>(query: HarnessQuery<T>): () => Promise<T> {
        return () => this.locatorFactory.getHarness(query);
    }

    /** Creates a function that gets every harness matching a query. */
    protected harnessForAll<T extends ComponentHarness>(
        query: HarnessQuery<T>
    ): () => Promise<T[]> {
        return () => this.locatorFactory.getAllHarnesses(query);
    }
}

/** A harness class, how it is constructed, and the selector of the element it is for. */
export interface ComponentHarnessConstructor<T extends ComponentHarness> {
    new (locatorFactory: LocatorFactory): T;

    /** The selector of the element the harness is for. */
    hostSelector: string;
}

/** A query for harnesses, a harness class, or a predicate that narrows one. */
export type HarnessQuery<T extends ComponentHarness> =
    ComponentHarnessConstructor<T> | HarnessPredicate<T>;

/** A condition a harness must meet, with a description for failure messages. */
interface Condition<T extends ComponentHarness> {
    readonly description: string;
    readonly matches: (harness: T) => Promise<boolean>;
}

/** A harness class narrowed by conditions. */
export class HarnessPredicate<T extends ComponentHarness> {
    private readonly _conditions: Condition<T>[] = [];

    constructor(
        /** The harness class this predicate narrows. */
        readonly harnessType: ComponentHarnessConstructor<T>
    ) {}

    /** Adds a condition, described for failure messages. */
    add(description: string, matches: (harness: T) => Promise<boolean>): this {
        this._conditions.push({ description, matches });
        return this;
    }

    /** Adds a condition on a named value, or nothing when the value is undefined. */
    addOption<V>(
        name: string,
        value: V | undefined,
        matches: (harness: T, value: V) => Promise<boolean>
    ): this {
        if (value === undefined) return this;
        return this.add(`${name} = ${describeValue(value)}`, harness => matches(harness, value));
    }

    /** Whether a harness meets every condition. Conditions are checked in order. */
    async evaluate(harness: T): Promise<boolean> {
        for (const condition of this._conditions) {
            if (!(await condition.matches(harness))) return false;
        }
        return true;
    }

    /** Keeps the harnesses that meet every condition, in their order. */
    async filter(harnesses: T[]): Promise<T[]> {
        const kept: T[] = [];
        for (const harness of harnesses) {
            if (await this.evaluate(harness)) kept.push(harness);
        }
        return kept;
    }

    /** Describes the query, the harness class and its conditions. */
    getDescription(): string {
        const conditions = this._conditions.map(condition => condition.description).join(', ');
        return conditions ? `${this.harnessType.name} with ${conditions}` : this.harnessType.name;
    }
}

/** Whether text matches what a filter asked for. */
export async function matchesText(
    value: string | Promise<string>,
    wanted: string | RegExp
): Promise<boolean> {
    const text = (await value).trim();
    return typeof wanted === 'string' ? text === wanted.trim() : wanted.test(text);
}

/** Describes a filter value for a failure message, showing a pattern as a pattern. */
function describeValue(value: unknown): string {
    return value instanceof RegExp ? value.toString() : JSON.stringify(value);
}

/** Creates the error thrown when no harness matches a query. */
export function noMatchingHarnessError(description: string): Error {
    return Error(
        `[durusu-harness] Found no ${description}. Check that the component has rendered inside ` +
            `the loader's element, or use getHarnessOrNull() when it may be absent.`
    );
}

/** Creates the error thrown when no element matches a selector. */
export function noMatchingElementError(selector: string): Error {
    return Error(
        `[durusu-harness] Found no element matching "${selector}". Check the selector, or get ` +
            `every match instead when the element may be absent.`
    );
}
