import { DragDropRegistry } from './drag-drop-registry';
import { DragRef } from './drag-ref';
import { DropContainerRef } from './drop-container-ref';

function at<T>(list: readonly T[], index: number): T {
    const found = list[index];
    if (found === undefined) throw Error(`Nothing at index ${index}`);
    return found;
}

function box(element: HTMLElement, rect: Partial<DOMRect>): void {
    const full = { x: 0, y: 0, top: 0, left: 0, width: 100, height: 20, ...rect } as DOMRect;
    const resolved = {
        ...full,
        right: full.left + full.width,
        bottom: full.top + full.height,
        toJSON: () => full
    } as DOMRect;
    element.getBoundingClientRect = () => resolved;
}

function buildList(count = 3, config: Parameters<DropContainerRef['withConfig']>[0] = {}) {
    const host = document.body.appendChild(document.createElement('div'));
    box(host, { left: 0, top: 0, width: 200, height: 20 * count });
    const items: DragRef[] = [];
    for (let index = 0; index < count; index++) {
        const element = host.appendChild(document.createElement('div'));
        box(element, { left: 0, top: index * 20, width: 200, height: 20 });
        items.push(new DragRef(element, { threshold: 1, data: index }));
    }
    const container = new DropContainerRef(host, config).withItems(items);
    return { host, items, container };
}

describe('DragDropRegistry', () => {
    let registry: DragDropRegistry;

    beforeEach(() => {
        registry = new DragDropRegistry();
    });

    afterEach(() => document.body.replaceChildren());

    it('keeps the containers registered with it', () => {
        const left = buildList(1);
        const right = buildList(1);

        registry.registerContainer(left.container);
        registry.registerContainer(right.container);
        expect(registry.containers).toHaveLength(2);

        registry.removeContainer(left.container);
        expect(registry.containers).toEqual([right.container]);
    });

    describe('routing a moving item', () => {
        function connect() {
            const left = buildList(2);
            const right = buildList(2);
            box(right.host, { left: 300, top: 0, width: 200, height: 40 });
            registry.registerContainer(left.container);
            registry.registerContainer(right.container);
            left.container.connectedTo = [right.container];
            return { left, right };
        }

        it('hands the item to a connected container under the pointer', () => {
            const { left, right } = connect();
            const item = at(left.items, 0);
            left.container.start(item);

            const found = registry.route(item, { x: 350, y: 10 });

            expect(found).toBe(right.container);
            expect(item.container).toBe(right.container);
        });

        it('leaves the item where it is when the pointer is over nothing', () => {
            const { left } = connect();
            const item = at(left.items, 0);
            left.container.start(item);

            expect(registry.route(item, { x: 900, y: 900 })).toBe(left.container);
            expect(item.container).toBe(left.container);
        });

        // A list that never opted in must not receive, wherever the pointer goes.
        it('will not route into an unconnected container', () => {
            const { left } = connect();
            left.container.connectedTo = [];
            const item = at(left.items, 0);
            left.container.start(item);

            expect(registry.route(item, { x: 350, y: 10 })).toBe(left.container);
            expect(item.container).toBe(left.container);
        });

        it('respects a container that refuses the item', () => {
            const { left, right } = connect();
            expect(right.container.accepts(at(left.items, 0))).toBe(true);
            right.container.withConfig({ canEnter: () => false });
            const item = at(left.items, 0);
            left.container.start(item);

            expect(registry.route(item, { x: 350, y: 10 })).toBe(left.container);
        });

        it('ignores a container that was removed from the registry', () => {
            const { left, right } = connect();
            registry.removeContainer(right.container);
            const item = at(left.items, 0);
            left.container.start(item);

            expect(registry.route(item, { x: 350, y: 10 })).toBe(left.container);
        });

        // Nested lists overlap, and the innermost one is the one being aimed at.
        it('prefers the innermost container when they overlap', () => {
            const outerHost = document.body.appendChild(document.createElement('div'));
            box(outerHost, { left: 0, top: 0, width: 400, height: 400 });
            const innerHost = outerHost.appendChild(document.createElement('div'));
            box(innerHost, { left: 0, top: 0, width: 400, height: 400 });
            const outer = new DropContainerRef(outerHost);
            const inner = new DropContainerRef(innerHost);
            registry.registerContainer(outer);
            registry.registerContainer(inner);

            const source = buildList(1);
            registry.registerContainer(source.container);
            source.container.connectedTo = [outer, inner];
            const item = at(source.items, 0);
            source.container.start(item);

            expect(registry.route(item, { x: 100, y: 100 })).toBe(inner);
            outer.destroy();
            inner.destroy();
        });

        it('does nothing for an item that belongs to no container', () => {
            const element = document.body.appendChild(document.createElement('div'));
            const loose = new DragRef(element);

            expect(registry.route(loose, { x: 0, y: 0 })).toBeNull();
            loose.destroy();
        });
    });
});
