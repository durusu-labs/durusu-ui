import { movePointerTo, pressOn, releasePointer, seededRandom } from '@durusu/base/testing';
import { DragRef } from './drag-ref';
import { DropContainerRef, DropEvent } from './drop-container-ref';
import { KeyboardDrag } from './keyboard-drag';

// Horizontal lists in a right to left layout, where index 0 sits at the right.

function box(
    element: HTMLElement,
    rect: { left: number; top: number; width: number; height: number }
): void {
    const resolved = {
        ...rect,
        x: rect.left,
        y: rect.top,
        right: rect.left + rect.width,
        bottom: rect.top + rect.height,
        toJSON: () => rect
    } as DOMRect;
    element.getBoundingClientRect = () => resolved;
}

const WIDTH = 40;

/**
 * A row of items, each 40px wide, from the left in a left to right layout and from the right in a
 * right to left one.
 */
function buildRow(count: number, direction: 'ltr' | 'rtl') {
    const host = document.body.appendChild(document.createElement('div'));
    host.dir = direction;
    const total = count * WIDTH;
    box(host, { left: 0, top: 0, width: total, height: 20 });
    const items: DragRef[] = [];
    for (let index = 0; index < count; index++) {
        const element = host.appendChild(document.createElement('div'));
        const left = direction === 'ltr' ? index * WIDTH : total - (index + 1) * WIDTH;
        box(element, { left, top: 0, width: WIDTH, height: 20 });
        items.push(new DragRef(element, { threshold: 1, data: index }));
    }
    const container = new DropContainerRef(host, { orientation: 'horizontal' }).withItems(items);
    return { host, items, container, total };
}

function first<T>(list: readonly T[]): T {
    const found = list[0];
    if (found === undefined) throw Error('empty');
    return found;
}

afterEach(() => document.body.replaceChildren());

describe('drag and drop, right to left', () => {
    it('reads the start of an item from its right edge', () => {
        const { container, items } = buildRow(4, 'rtl');
        const row = first(items);
        pressOn(row.rootElement, { clientX: 150, clientY: 5 });
        movePointerTo({ clientX: 155, clientY: 5 });

        // Item 1 spans 80..120; its start half is 100..120.
        expect(container.targetAt({ x: 115, y: 5 })).toEqual({ index: 1, zone: 'before' });
        expect(container.targetAt({ x: 85, y: 5 })).toEqual({ index: 1, zone: 'after' });
        // Past the start, at the right, and past the end, at the left.
        expect(container.targetAt({ x: 400, y: 5 })).toEqual({ index: 0, zone: 'before' });
        expect(container.targetAt({ x: -50, y: 5 })).toEqual({ index: 3, zone: 'after' });
        releasePointer({ clientX: 155, clientY: 5 });
        for (const item of items) item.destroy();
    });

    it('mirrors every left to right target exactly', () => {
        const random = seededRandom(10);
        for (let run = 0; run < 20; run++) {
            const count = random.int(1, 7);
            const ltr = buildRow(count, 'ltr');
            const rtl = buildRow(count, 'rtl');
            for (const list of [ltr, rtl]) {
                pressOn(first(list.items).rootElement, { clientX: 1, clientY: 5 });
                movePointerTo({ clientX: 3, clientY: 5 });
            }
            for (let check = 0; check < 50; check++) {
                const x = random.float(-60, ltr.total + 60);
                expect(rtl.container.targetAt({ x: ltr.total - x, y: 5 })).toEqual(
                    ltr.container.targetAt({ x, y: 5 })
                );
            }
            releasePointer({ clientX: 3, clientY: 5 });
            for (const item of [...ltr.items, ...rtl.items]) item.destroy();
            document.body.replaceChildren();
        }
    });

    it('drops at the index the pointer shows, and slides the gap the right way', () => {
        const { container, items } = buildRow(4, 'rtl');
        const events: DropEvent[] = [];
        container.dropped.listen(event => events.push(event));
        const dragged = first(items);

        // Item 0 is at 120..160. Drag it left, past the end half of item 2 at 40..80.
        pressOn(dragged.rootElement, { clientX: 150, clientY: 5 });
        movePointerTo({ clientX: 45, clientY: 5 });

        // Items 1 and 2 slide right, toward the start, into the room item 0 left.
        expect(items[1]?.rootElement.style.transform).toContain('translate3d(40px');
        expect(items[2]?.rootElement.style.transform).toContain('translate3d(40px');
        expect(items[3]?.rootElement.style.transform ?? '').not.toContain('translate3d');
        releasePointer({ clientX: 45, clientY: 5 });

        expect(events.slice(-1)[0]?.currentIndex).toBe(2);
        for (const item of items) item.destroy();
    });

    it('moves forward with the left arrow from the keyboard', () => {
        const { items } = buildRow(3, 'rtl');
        const keyboard = new KeyboardDrag();
        const item = first(items);
        keyboard.grab(item);

        expect(keyboard.handleKey(new KeyboardEvent('keydown', { key: 'ArrowLeft' }), item)).toBe(
            true
        );
        expect(keyboard.target).toEqual({ index: 1, zone: 'after' });
        expect(keyboard.handleKey(new KeyboardEvent('keydown', { key: 'ArrowRight' }), item)).toBe(
            true
        );
        expect(keyboard.target?.index).toBe(0);
        keyboard.destroy();
        for (const each of items) each.destroy();
    });
});
