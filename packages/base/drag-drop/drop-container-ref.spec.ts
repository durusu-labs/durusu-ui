import { cssValue, movePointerTo, pressOn, releasePointer } from '@durusu/base/testing';
import { DragRef } from './drag-ref';
import {
    DropContainerRef,
    DropEvent,
    moveItemInArray,
    transferArrayItem
} from './drop-container-ref';

/** Gets the entry at an index, and fails the test when there is none. */
function at<T>(list: readonly T[], index: number): T {
    const found = list[index];
    if (found === undefined) throw Error(`Nothing at index ${index}`);
    return found;
}

/** Gives an element a fixed box, since jsdom lays nothing out. */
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

function press(element: HTMLElement, x: number, y: number): void {
    pressOn(element, { clientX: x, clientY: y });
}

function movePointer(x: number, y: number): void {
    movePointerTo({ clientX: x, clientY: y });
}

function release(x: number, y: number): void {
    releasePointer({ clientX: x, clientY: y });
}

/** A vertical list of rows, each 20px tall starting at y=0. */
function buildList(count = 3, options: { horizontal?: boolean } = {}) {
    const host = document.body.appendChild(document.createElement('div'));
    box(host, { left: 0, top: 0, width: 200, height: 20 * count });
    const items: DragRef[] = [];
    for (let index = 0; index < count; index++) {
        const element = host.appendChild(document.createElement('div'));
        box(
            element,
            options.horizontal
                ? { left: index * 40, top: 0, width: 40, height: 20 }
                : { left: 0, top: index * 20, width: 200, height: 20 }
        );
        const ref = new DragRef(element, { threshold: 1, data: index });
        items.push(ref);
    }
    const container = new DropContainerRef(host, {
        orientation: options.horizontal ? 'horizontal' : 'vertical'
    }).withItems(items);
    return { host, items, container };
}

describe('DropContainerRef', () => {
    afterEach(() => document.body.replaceChildren());

    describe('where a drop lands', () => {
        it('reads the half of the row the pointer is on', () => {
            const { items, container } = buildList(3);
            container.start(at(items, 0));

            expect(container.targetAt({ x: 10, y: 25 })).toEqual({ index: 1, zone: 'before' });
            expect(container.targetAt({ x: 10, y: 35 })).toEqual({ index: 1, zone: 'after' });
            for (const item of items) item.destroy();
        });

        it('reads columns in a horizontal list', () => {
            const { items, container } = buildList(3, { horizontal: true });
            container.start(at(items, 0));

            expect(container.targetAt({ x: 45, y: 10 })).toEqual({ index: 1, zone: 'before' });
            expect(container.targetAt({ x: 75, y: 10 })).toEqual({ index: 1, zone: 'after' });
            for (const item of items) item.destroy();
        });

        it('clamps past either end', () => {
            const { items, container } = buildList(3);
            container.start(at(items, 0));

            expect(container.targetAt({ x: 10, y: -500 })).toEqual({ index: 0, zone: 'before' });
            expect(container.targetAt({ x: 10, y: 500 })).toEqual({ index: 2, zone: 'after' });
            for (const item of items) item.destroy();
        });

        // A tree needs to tell reordering from nesting.
        describe('bands', () => {
            it('splits each row into before, into and after', () => {
                const { items, container } = buildList(3);
                container.withConfig({ mode: 'bands', edgeRatio: 0.25 });
                container.start(at(items, 0));

                // Row 1 spans y 20..40.
                expect(container.targetAt({ x: 10, y: 22 })).toEqual({ index: 1, zone: 'before' });
                expect(container.targetAt({ x: 10, y: 30 })).toEqual({ index: 1, zone: 'into' });
                expect(container.targetAt({ x: 10, y: 38 })).toEqual({ index: 1, zone: 'after' });
                for (const item of items) item.destroy();
            });

            // In a tree that would make a node its own parent.
            it('refuses to drop an item into itself', () => {
                const { items, container } = buildList(3);
                container.withConfig({ mode: 'bands' });
                const events: DropEvent[] = [];
                container.dropped.listen(event => events.push(event));
                const first = at(items, 0);

                press(first.rootElement, 10, 5);
                // The middle of its own row.
                movePointer(10, 10);
                release(10, 10);

                expect(at(events, 0).target).not.toBe(first);
                expect(at(events, 0).zone).not.toBe('into');
                for (const item of items) item.destroy();
            });

            it('still nests into a different row', () => {
                const { items, container } = buildList(3);
                container.withConfig({ mode: 'bands' });
                const events: DropEvent[] = [];
                container.dropped.listen(event => events.push(event));
                const first = at(items, 0);

                press(first.rootElement, 10, 5);
                // The middle of row 1.
                movePointer(10, 30);
                release(10, 30);

                expect(at(events, 0).zone).toBe('into');
                expect(at(events, 0).target).toBe(at(items, 1));
                for (const item of items) item.destroy();
            });

            it('follows the configured edge share', () => {
                const { items, container } = buildList(3);
                container.withConfig({ mode: 'bands', edgeRatio: 0.45 });
                container.start(at(items, 0));

                expect(container.targetAt({ x: 10, y: 28 })).toEqual({ index: 1, zone: 'before' });
                expect(container.targetAt({ x: 10, y: 30 })).toEqual({ index: 1, zone: 'into' });
                for (const item of items) item.destroy();
            });
        });
    });

    describe('dropping', () => {
        function dropEventFrom(container: DropContainerRef): DropEvent[] {
            const events: DropEvent[] = [];
            container.dropped.listen(event => events.push(event));
            return events;
        }

        it('reports where the item came from and where it landed', () => {
            const { items, container } = buildList(3);
            const events = dropEventFrom(container);
            const first = at(items, 0);

            press(first.rootElement, 10, 5);
            // Past the last row's midpoint.
            movePointer(10, 55);
            release(10, 55);

            expect(events).toHaveLength(1);
            expect(at(events, 0).previousIndex).toBe(0);
            expect(at(events, 0).currentIndex).toBe(2);
            expect(at(events, 0).zone).toBe('after');
            for (const item of items) item.destroy();
        });

        // Removing the item first shifts everything after it up by one.
        it('accounts for the gap the item leaves behind', () => {
            const { items, container } = buildList(4);
            const events = dropEventFrom(container);
            const first = at(items, 0);

            press(first.rootElement, 10, 5);
            // Before row 2, which sits at 40..60.
            movePointer(10, 45);
            release(10, 45);

            expect(at(events, 0).currentIndex).toBe(1);
            for (const item of items) item.destroy();
        });

        it('says nothing and restores the item when cancelled', () => {
            const { items, container } = buildList(3);
            const events = dropEventFrom(container);
            const first = at(items, 0);
            press(first.rootElement, 10, 5);
            movePointer(10, 55);

            first.cancel();

            expect(events).toEqual([]);
            expect(first.container).toBe(container);
            for (const item of items) item.destroy();
        });

        it('names the row a tree drop nests into', () => {
            const { items, container } = buildList(3);
            container.withConfig({ mode: 'bands' });
            const events = dropEventFrom(container);
            const first = at(items, 0);

            press(first.rootElement, 10, 5);
            // The middle of row 1.
            movePointer(10, 30);
            release(10, 30);

            expect(at(events, 0).zone).toBe('into');
            expect(at(events, 0).target).toBe(items[1]);
            for (const item of items) item.destroy();
        });
    });

    describe('showing the gap', () => {
        it('slides the items between the old and new places', () => {
            const { items } = buildList(3);
            const first = at(items, 0);

            press(first.rootElement, 10, 5);
            // After the last row.
            movePointer(10, 55);

            expect(at(items, 1).rootElement.style.transform).toBe(
                cssValue('transform', 'translate3d(0px, -20px, 0)')
            );
            expect(at(items, 2).rootElement.style.transform).toBe(
                cssValue('transform', 'translate3d(0px, -20px, 0)')
            );
            for (const item of items) item.destroy();
        });

        it('puts them back when the drag ends', () => {
            const { items } = buildList(3);
            const first = at(items, 0);
            press(first.rootElement, 10, 5);
            movePointer(10, 55);

            release(10, 55);

            expect(at(items, 1).rootElement.style.transform).toBe('');
            for (const item of items) item.destroy();
        });

        it('stays still when sorting is turned off', () => {
            const { items, container } = buildList(3);
            container.withConfig({ sorting: false });
            const first = at(items, 0);

            press(first.rootElement, 10, 5);
            movePointer(10, 55);

            expect(at(items, 1).rootElement.style.transform).toBe('');
            for (const item of items) item.destroy();
        });

        // In a tree the rows do not part; the band shows the intent instead.
        it('stays still in a bands container', () => {
            const { items, container } = buildList(3);
            container.withConfig({ mode: 'bands' });
            const first = at(items, 0);

            press(first.rootElement, 10, 5);
            movePointer(10, 55);

            expect(at(items, 1).rootElement.style.transform).toBe('');
            for (const item of items) item.destroy();
        });
    });

    describe('moving between containers', () => {
        it('takes an item from another container', () => {
            const left = buildList(2);
            const right = buildList(2);
            const entered: string[] = [];
            right.container.entered.listen(() => entered.push('entered'));
            left.container.exited.listen(() => entered.push('exited'));
            const item = at(left.items, 0);

            press(item.rootElement, 10, 5);
            movePointer(10, 30);
            right.container.enter(item, { x: 10, y: 30 });

            expect(entered).toEqual(['exited', 'entered']);
            expect(item.container).toBe(right.container);
            for (const ref of [...left.items, ...right.items]) ref.destroy();
        });

        it('reports both containers on drop', () => {
            const left = buildList(2);
            const right = buildList(2);
            const events: DropEvent[] = [];
            right.container.dropped.listen(event => events.push(event));
            const item = at(left.items, 0);

            press(item.rootElement, 10, 5);
            movePointer(10, 30);
            right.container.enter(item, { x: 10, y: 10 });
            release(10, 10);

            expect(events).toHaveLength(1);
            expect(at(events, 0).previousContainer).toBe(left.container);
            expect(at(events, 0).container).toBe(right.container);
            expect(at(events, 0).previousIndex).toBe(0);
            for (const ref of [...left.items, ...right.items]) ref.destroy();
        });

        it('refuses an item its predicate rejects', () => {
            const left = buildList(2);
            const right = buildList(2);
            right.container.withConfig({ canEnter: () => false });

            expect(right.container.accepts(at(left.items, 0))).toBe(false);
            expect(left.container.accepts(at(left.items, 0))).toBe(true);
            for (const ref of [...left.items, ...right.items]) ref.destroy();
        });
    });

    describe('how close the pointer has to be', () => {
        // A pointer taken well clear of the list is aiming somewhere else.
        it('stops sorting once the pointer is far outside', () => {
            const { items, container } = buildList(4);
            const events: DropEvent[] = [];
            container.dropped.listen(event => events.push(event));
            const first = at(items, 0);

            press(first.rootElement, 10, 5);
            // Far to the right of a 200px-wide list.
            movePointer(900, 55);
            release(900, 55);

            expect(at(events, 0).currentIndex).toBe(0);
            expect(at(events, 0).pointerOverContainer).toBe(false);
            for (const item of items) item.destroy();
        });

        it('still sorts just outside the edge', () => {
            const { items, container } = buildList(4);
            const events: DropEvent[] = [];
            container.dropped.listen(event => events.push(event));
            const first = at(items, 0);

            press(first.rootElement, 10, 5);
            // Within the slack around a 200px list.
            movePointer(205, 55);
            release(205, 55);

            expect(at(events, 0).currentIndex).toBe(2);
            for (const item of items) item.destroy();
        });
    });

    describe('scrolling under the drag', () => {
        // The geometry is measured once; auto-scrolling moves the rows out
        // from under it, so it has to be shifted by however much was scrolled.
        it('shifts the cached geometry by the scrolled distance', () => {
            const { items, container, host } = buildList(4);
            const first = at(items, 0);
            press(first.rootElement, 10, 5);
            movePointer(10, 25);
            expect(container.targetAt({ x: 10, y: 25 })).toEqual({ index: 1, zone: 'before' });

            host.scrollTop = 20;
            container.handleScroll();

            // The same pointer position is now over the row below.
            expect(container.targetAt({ x: 10, y: 25 })).toEqual({ index: 2, zone: 'before' });
            for (const item of items) item.destroy();
        });

        // The thing that scrolls is often a panel around the list, not the
        // list; measuring the list would see nothing move.
        it('follows a scrollable ancestor rather than only itself', () => {
            const panel = document.body.appendChild(document.createElement('div'));
            panel.style.overflowY = 'auto';
            Object.defineProperties(panel, {
                scrollHeight: { configurable: true, value: 500 },
                clientHeight: { configurable: true, value: 100 }
            });
            const built = buildList(4);
            panel.appendChild(built.host);
            const first = at(built.items, 0);

            press(first.rootElement, 10, 5);
            movePointer(10, 25);
            expect(built.container.targetAt({ x: 10, y: 25 })).toEqual({
                index: 1,
                zone: 'before'
            });

            panel.scrollTop = 20;
            built.container.handleScroll();

            expect(built.container.targetAt({ x: 10, y: 25 })).toEqual({
                index: 2,
                zone: 'before'
            });
            for (const item of built.items) item.destroy();
        });

        it('does nothing when nothing has scrolled', () => {
            const { items, container } = buildList(3);
            const first = at(items, 0);
            press(first.rootElement, 10, 5);
            movePointer(10, 25);

            container.handleScroll();

            expect(container.targetAt({ x: 10, y: 25 })).toEqual({ index: 1, zone: 'before' });
            for (const item of items) item.destroy();
        });
    });

    describe('items that change mid-drag', () => {
        // A directive registers before its element is in the document, so the
        // order can only be read once a drag is actually starting.
        it('asks for the items again when a drag begins', () => {
            const { items, container } = buildList(3);
            const reordered = [at(items, 2), at(items, 1), at(items, 0)];
            container.withConfig({ provideItems: () => reordered });

            press(at(items, 0).rootElement, 10, 5);
            movePointer(10, 25);

            expect(container.items).toEqual(reordered);
            for (const item of items) item.destroy();
        });

        it('forgets an item that is destroyed while dragging', () => {
            const { items, container } = buildList(4);
            const first = at(items, 0);
            press(first.rootElement, 10, 5);
            movePointer(10, 35);

            at(items, 2).destroy();

            expect(container.items).toHaveLength(3);
            // The cached geometry drops it too: the row it occupied is a hole
            // now, not a target.
            expect(container.targetAt({ x: 10, y: 45 })).toEqual({ index: 2, zone: 'after' });
            expect(() => {
                movePointer(10, 55);
                release(10, 55);
            }).not.toThrow();
            for (const item of [items[0], items[1], items[3]]) item?.destroy();
        });

        it('stops dragging when the dragged item itself goes away', () => {
            const { items, container } = buildList(3);
            const first = at(items, 0);
            press(first.rootElement, 10, 5);
            movePointer(10, 35);

            first.destroy();

            expect(container.isReceiving).toBe(false);
            for (const item of items.slice(1)) item.destroy();
        });
    });

    describe('the sort predicate', () => {
        // Declared options that are never consulted are worse than absent ones.
        it('refuses a target it rejects and keeps the last allowed one', () => {
            const { items, container } = buildList(4);
            container.withConfig({ canSort: index => index <= 1 });
            const first = at(items, 0);
            const events: DropEvent[] = [];
            container.dropped.listen(event => events.push(event));

            press(first.rootElement, 10, 5);
            // This would land at index 1, which the predicate allows.
            movePointer(10, 45);
            // This would land at index 3, which the predicate rejects.
            movePointer(10, 75);
            release(10, 75);

            expect(at(events, 0).currentIndex).toBe(1);
            for (const item of items) item.destroy();
        });

        it('is asked about the index the item would land on', () => {
            const { items, container } = buildList(3);
            const asked: number[] = [];
            container.withConfig({
                canSort: index => {
                    asked.push(index);
                    return true;
                }
            });
            const first = at(items, 0);

            press(first.rootElement, 10, 5);
            movePointer(10, 55);

            expect(asked).toContain(2);
            for (const item of items) item.destroy();
        });

        it('sorts freely when no predicate is given', () => {
            const { items, container } = buildList(3);
            const events: DropEvent[] = [];
            container.dropped.listen(event => events.push(event));
            const first = at(items, 0);

            press(first.rootElement, 10, 5);
            movePointer(10, 55);
            release(10, 55);

            expect(at(events, 0).currentIndex).toBe(2);
            for (const item of items) item.destroy();
        });
    });

    describe('items that carry their own transform', () => {
        // An item may be rotated or scaled by the consumer; the gap offset is
        // ours to add and ours to take away.
        it('adds the gap offset in front of the existing transform', () => {
            const { items } = buildList(3);
            const second = at(items, 1);
            second.rootElement.style.transform = 'rotate(180deg)';
            const first = at(items, 0);

            press(first.rootElement, 10, 5);
            movePointer(10, 55);

            expect(second.rootElement.style.transform).toBe(
                cssValue('transform', 'translate3d(0px, -20px, 0) rotate(180deg)')
            );
            for (const item of items) item.destroy();
        });

        it('restores it when the drag ends', () => {
            const { items } = buildList(3);
            const second = at(items, 1);
            second.rootElement.style.transform = 'rotate(180deg)';
            const first = at(items, 0);
            press(first.rootElement, 10, 5);
            movePointer(10, 55);

            release(10, 55);

            expect(second.rootElement.style.transform).toBe('rotate(180deg)');
            for (const item of items) item.destroy();
        });
    });

    describe('array helpers', () => {
        it('moves an item within an array', () => {
            expect(moveItemInArray(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
            expect(moveItemInArray(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
        });

        it('leaves an array alone for a move to the same place', () => {
            expect(moveItemInArray(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
        });

        it('clamps indices rather than making holes', () => {
            expect(moveItemInArray(['a', 'b'], 0, 99)).toEqual(['b', 'a']);
            expect(moveItemInArray(['a', 'b'], -5, 1)).toEqual(['b', 'a']);
            expect(moveItemInArray([], 0, 1)).toEqual([]);
        });

        it('transfers between arrays', () => {
            const from = ['a', 'b'];
            const to = ['x'];

            transferArrayItem(from, to, 0, 1);

            expect(from).toEqual(['b']);
            expect(to).toEqual(['x', 'a']);
        });

        it('does nothing when transferring from an empty array', () => {
            const to = ['x'];

            transferArrayItem([], to, 0, 0);

            expect(to).toEqual(['x']);
        });
    });
});
