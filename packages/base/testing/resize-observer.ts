/** A browser like `ResizeObserver` for environments without one, such as jsdom. */
export class MockResizeObserver {
    /** Every observer constructed since the mock was installed, in order. */
    static instances: MockResizeObserver[] = [];

    /** The elements being watched, with the options each was observed with. */
    readonly observed = new Map<Element, ResizeObserverOptions | undefined>();
    /** Whether the observer has been disconnected, until it observes again. */
    disconnected = false;

    constructor(private readonly _callback: ResizeObserverCallback) {
        MockResizeObserver.instances.push(this);
    }

    /** Starts watching an element, as the real `observe` does. */
    observe(target: Element, options?: ResizeObserverOptions): void {
        this.disconnected = false;
        this.observed.set(target, options);
    }

    /** Stops watching an element, as the real `unobserve` does. */
    unobserve(target: Element): void {
        this.observed.delete(target);
    }

    /** Stops watching every element, as the real `disconnect` does. */
    disconnect(): void {
        this.observed.clear();
        this.disconnected = true;
    }

    /** Delivers one batch, with an entry for each target the observer watches, in order. */
    deliver(...targets: Element[]): void {
        if (this.disconnected) return;
        const entries = targets
            .filter(target => this.observed.has(target))
            .map(target => ({ target, contentRect: contentRectOf(target) }) as ResizeObserverEntry);
        if (entries.length) this._callback(entries, this as unknown as ResizeObserver);
    }
}

/** The size an entry reports: the one a test gives the element, as jsdom lays nothing out. */
function contentRectOf(target: Element): DOMRectReadOnly {
    return { width: target.clientWidth, height: target.clientHeight } as DOMRectReadOnly;
}

/** Whether the mock is installed. */
let installed = false;

/** The global `ResizeObserver` from before the mock was installed. */
let previous: { value: unknown } = { value: undefined };

/** Gets the global scope, typed so that its `ResizeObserver` can be replaced. */
function globalScope(): { ResizeObserver?: unknown } {
    return globalThis as { ResizeObserver?: unknown };
}

/** Drives the mock from a test. */
export interface ResizeObserverControl {
    /** Delivers a resize for the elements, in one batch per observer, as the browser would. */
    resize(...elements: Element[]): void;
    /** Whether any live observer is watching `element`. */
    isObserved(element: Element): boolean;
}

/** Installs the mock as the global `ResizeObserver`, and forgets earlier instances. */
export function installResizeObserverMock(): ResizeObserverControl {
    MockResizeObserver.instances = [];
    if (!installed) {
        // Kept so that uninstalling restores a real observer where the environment has one.
        previous = { value: globalScope().ResizeObserver };
        installed = true;
    }
    globalScope().ResizeObserver = MockResizeObserver;
    return { resize, isObserved: element => observersWatching(element) > 0 };
}

/** Removes the mock, and restores the `ResizeObserver` that was there before it was installed. */
export function uninstallResizeObserverMock(): void {
    if (!installed) return;
    if (previous.value === undefined) delete globalScope().ResizeObserver;
    else globalScope().ResizeObserver = previous.value;
    installed = false;
}

/** Resizes the given elements, in one batch per observer. */
export function resize(...targets: Element[]): void {
    for (const observer of MockResizeObserver.instances) observer.deliver(...targets);
}

/** The number of live observers watching `element`. */
export function observersWatching(element: Element): number {
    return MockResizeObserver.instances.filter(observer => observer.observed.has(element)).length;
}
