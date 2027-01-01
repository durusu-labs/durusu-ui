import { DragRef } from './drag-ref';
import { DropContainerRef, DropEvent, DropZone } from './drop-container-ref';
import { KeyboardDrag } from './keyboard-drag';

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

const key = (name: string) => new KeyboardEvent('keydown', { key: name, bubbles: true });

describe('KeyboardDrag', () => {
    afterEach(() => document.body.replaceChildren());

    describe('picking up', () => {
        const grabKeys = [' ', 'Enter'];
        for (const name of grabKeys) {
            it(`grabs the item on ${name === ' ' ? 'Space' : name}`, () => {
                const { items, container } = buildList();
                const keyboard = new KeyboardDrag();

                const handled = keyboard.handleKey(key(name), at(items, 0));

                expect(handled).toBe(true);
                expect(keyboard.isDragging).toBe(true);
                expect(container.items).toHaveLength(3);
                keyboard.destroy();
            });
        }

        it('picks up once while the key is held down', () => {
            const { items } = buildList();
            const keyboard = new KeyboardDrag();
            const held = new KeyboardEvent('keydown', { key: ' ', repeat: true });
            expect(keyboard.handleKey(held, at(items, 0))).toBe(true);
            expect(keyboard.isDragging).toBe(false);
            keyboard.handleKey(key(' '), at(items, 0));
            expect(keyboard.handleKey(held, at(items, 0))).toBe(true);
            expect(keyboard.isDragging).toBe(true);
            keyboard.destroy();
        });

        it('leaves other keys to the page', () => {
            const { items } = buildList();
            const keyboard = new KeyboardDrag();

            expect(keyboard.handleKey(key('a'), at(items, 0))).toBe(false);
            expect(keyboard.handleKey(key('ArrowDown'), at(items, 0))).toBe(false);
            expect(keyboard.isDragging).toBe(false);
            keyboard.destroy();
        });

        it('will not grab an item with no container', () => {
            const element = document.body.appendChild(document.createElement('div'));
            const loose = new DragRef(element);
            const keyboard = new KeyboardDrag();

            expect(keyboard.handleKey(key(' '), loose)).toBe(false);
            loose.destroy();
            keyboard.destroy();
        });

        it('will not grab a disabled item', () => {
            const { items } = buildList();
            const first = at(items, 0);
            first.disabled = true;
            const keyboard = new KeyboardDrag();

            keyboard.grab(first);

            expect(keyboard.isDragging).toBe(false);
            keyboard.destroy();
        });
    });

    describe('moving', () => {
        // One press, one position. `after` a row and `before` the next are the
        // same place, so a list that stepped through both would spend every
        // other press standing still.
        it('steps down a position at a time', () => {
            const { items } = buildList(4);
            const keyboard = new KeyboardDrag();
            keyboard.grab(at(items, 0));

            keyboard.handleKey(key('ArrowDown'), at(items, 0));

            expect(keyboard.target).toEqual({ index: 1, zone: 'after' });

            keyboard.handleKey(key('ArrowDown'), at(items, 0));
            expect(keyboard.target).toEqual({ index: 2, zone: 'after' });
            keyboard.destroy();
        });

        it('steps back up again', () => {
            const { items } = buildList(4);
            const keyboard = new KeyboardDrag();
            keyboard.grab(at(items, 0));
            keyboard.handleKey(key('ArrowDown'), at(items, 0));
            keyboard.handleKey(key('ArrowDown'), at(items, 0));

            keyboard.handleKey(key('ArrowUp'), at(items, 0));

            expect(keyboard.target).toEqual({ index: 1, zone: 'after' });
            keyboard.destroy();
        });

        // The position it reports is the position the drop lands on, which is
        // also what it announces.
        it('moves the item one position for each press, both ways', () => {
            const down: number[] = [];
            for (let presses = 1; presses <= 3; presses++) {
                const { items, container } = buildList(4);
                const drops: DropEvent[] = [];
                container.dropped.listen(event => drops.push(event));
                const keyboard = new KeyboardDrag();
                keyboard.grab(at(items, 0));
                for (let step = 0; step < presses; step++) {
                    keyboard.handleKey(key('ArrowDown'), at(items, 0));
                }
                keyboard.drop();
                down.push(at(drops, 0).currentIndex);
                keyboard.destroy();
                document.body.replaceChildren();
            }
            expect(down).toEqual([1, 2, 3]);

            const up: number[] = [];
            for (let presses = 1; presses <= 3; presses++) {
                const { items, container } = buildList(4);
                const drops: DropEvent[] = [];
                container.dropped.listen(event => drops.push(event));
                const keyboard = new KeyboardDrag();
                keyboard.grab(at(items, 3));
                for (let step = 0; step < presses; step++) {
                    keyboard.handleKey(key('ArrowUp'), at(items, 3));
                }
                keyboard.drop();
                up.push(at(drops, 0).currentIndex);
                keyboard.destroy();
                document.body.replaceChildren();
            }
            expect(up).toEqual([2, 1, 0]);
        });

        // A position the container refuses is passed over, rather than walling
        // the item in behind it.
        it('steps past a position the container will not take', () => {
            const { items, container } = buildList(5, {
                canSort: index => index !== 2 && index !== 3
            });
            const keyboard = new KeyboardDrag();
            keyboard.grab(at(items, 0));

            keyboard.handleKey(key('ArrowDown'), at(items, 0));
            expect(keyboard.target).toEqual({ index: 1, zone: 'after' });

            keyboard.handleKey(key('ArrowDown'), at(items, 0));
            expect(keyboard.target).toEqual({ index: 4, zone: 'after' });

            keyboard.destroy();
            container.destroy();
        });

        it('stays put when nothing further along is allowed', () => {
            const { items } = buildList(4, { canSort: index => index === 0 });
            const keyboard = new KeyboardDrag();
            keyboard.grab(at(items, 0));

            expect(keyboard.handleKey(key('ArrowDown'), at(items, 0))).toBe(true);

            expect(keyboard.target).toEqual({ index: 0, zone: 'before' });
            keyboard.destroy();
        });

        it('stops at the ends', () => {
            const { items } = buildList(3);
            const keyboard = new KeyboardDrag();
            keyboard.grab(at(items, 0));

            for (let step = 0; step < 20; step++) keyboard.handleKey(key('ArrowUp'), at(items, 0));
            expect(keyboard.target).toEqual({ index: 0, zone: 'before' });

            for (let step = 0; step < 20; step++)
                keyboard.handleKey(key('ArrowDown'), at(items, 0));
            expect(keyboard.target).toEqual({ index: 2, zone: 'after' });
            keyboard.destroy();
        });

        it('jumps to either end', () => {
            const { items } = buildList(4);
            const keyboard = new KeyboardDrag();
            keyboard.grab(at(items, 0));

            keyboard.handleKey(key('End'), at(items, 0));
            expect(keyboard.target).toEqual({ index: 3, zone: 'after' });

            keyboard.handleKey(key('Home'), at(items, 0));
            expect(keyboard.target).toEqual({ index: 0, zone: 'before' });
            keyboard.destroy();
        });

        // The cross axis belongs to the page, not to the drag.
        it('ignores arrows across the list axis', () => {
            const { items } = buildList(3);
            const keyboard = new KeyboardDrag();
            keyboard.grab(at(items, 0));

            expect(keyboard.handleKey(key('ArrowRight'), at(items, 0))).toBe(false);
            expect(keyboard.target).toEqual({ index: 0, zone: 'before' });
            keyboard.destroy();
        });

        it('follows a horizontal list along its own axis', () => {
            const { items, container } = buildList(3);
            container.withConfig({ orientation: 'horizontal' });
            const keyboard = new KeyboardDrag();
            keyboard.grab(at(items, 0));

            expect(keyboard.handleKey(key('ArrowRight'), at(items, 0))).toBe(true);
            expect(keyboard.target).toEqual({ index: 1, zone: 'after' });
            expect(keyboard.handleKey(key('ArrowDown'), at(items, 0))).toBe(false);
            keyboard.destroy();
        });

        it('only listens to the item it picked up', () => {
            const { items } = buildList(3);
            const keyboard = new KeyboardDrag();
            keyboard.grab(at(items, 0));

            expect(keyboard.handleKey(key('ArrowDown'), at(items, 1))).toBe(false);
            keyboard.destroy();
        });
    });

    // The pointer and the keyboard must offer the same targets, or a tree can
    // be nested by mouse and not by keyboard.
    describe('in a bands container', () => {
        it('steps through into as well as before and after', () => {
            const { items, container } = buildList(3);
            container.withConfig({ mode: 'bands' });
            const keyboard = new KeyboardDrag();
            keyboard.grab(at(items, 0));

            const zones: DropZone[] = [];
            for (let step = 0; step < 3; step++) {
                keyboard.handleKey(key('ArrowDown'), at(items, 0));
                zones.push(at([keyboard.target], 0)?.zone as DropZone);
            }

            expect(zones).toEqual(['into', 'after', 'before']);
            keyboard.destroy();
        });

        it('nests with the cross axis', () => {
            const { items, container } = buildList(3);
            container.withConfig({ mode: 'bands' });
            const keyboard = new KeyboardDrag();
            keyboard.grab(at(items, 0));

            expect(keyboard.handleKey(key('ArrowRight'), at(items, 0))).toBe(true);
            expect(keyboard.target).toEqual({ index: 0, zone: 'into' });

            keyboard.handleKey(key('ArrowLeft'), at(items, 0));
            expect(keyboard.target).toEqual({ index: 0, zone: 'before' });
            keyboard.destroy();
        });
    });

    describe('finishing', () => {
        it('reports the drop through the container', () => {
            const { items, container } = buildList(3);
            const events: DropEvent[] = [];
            container.dropped.listen(event => events.push(event));
            const keyboard = new KeyboardDrag();
            keyboard.grab(at(items, 0));
            keyboard.handleKey(key('End'), at(items, 0));

            keyboard.handleKey(key(' '), at(items, 0));

            expect(events).toHaveLength(1);
            expect(at(events, 0).previousIndex).toBe(0);
            expect(at(events, 0).currentIndex).toBe(2);
            expect(keyboard.isDragging).toBe(false);
            keyboard.destroy();
        });

        it('says nothing when cancelled', () => {
            const { items, container } = buildList(3);
            const events: DropEvent[] = [];
            container.dropped.listen(event => events.push(event));
            const keyboard = new KeyboardDrag();
            keyboard.grab(at(items, 0));
            keyboard.handleKey(key('End'), at(items, 0));

            keyboard.handleKey(key('Escape'), at(items, 0));

            expect(events).toEqual([]);
            expect(keyboard.isDragging).toBe(false);
            keyboard.destroy();
        });

        it('can pick up again after dropping', () => {
            const { items } = buildList(3);
            const keyboard = new KeyboardDrag();
            keyboard.grab(at(items, 0));
            keyboard.handleKey(key(' '), at(items, 0));

            keyboard.handleKey(key(' '), at(items, 1));

            expect(keyboard.isDragging).toBe(true);
            keyboard.destroy();
        });
    });

    describe('what it announces', () => {
        it('says where the item was picked up, moved and dropped', () => {
            const { items } = buildList(3);
            const said: string[] = [];
            const keyboard = new KeyboardDrag({ announce: message => said.push(message) });

            keyboard.grab(at(items, 0));
            keyboard.handleKey(key('ArrowDown'), at(items, 0));
            keyboard.handleKey(key(' '), at(items, 0));

            expect(said).toHaveLength(3);
            expect(at(said, 0)).toContain('Grabbed');
            expect(at(said, 2)).toContain('Dropped');
            keyboard.destroy();
        });

        it('says when a move was abandoned', () => {
            const { items } = buildList(3);
            const said: string[] = [];
            const keyboard = new KeyboardDrag({ announce: message => said.push(message) });
            keyboard.grab(at(items, 0));

            keyboard.handleKey(key('Escape'), at(items, 0));

            expect(at(said, said.length - 1)).toContain('Cancelled');
            keyboard.destroy();
        });

        it('takes the wording from the application', () => {
            const { items } = buildList(3);
            const said: string[] = [];
            const keyboard = new KeyboardDrag({
                announce: message => said.push(message),
                messages: { grabbed: () => 'Aufgenommen' }
            });

            keyboard.grab(at(items, 0));

            expect(at(said, 0)).toBe('Aufgenommen');
            keyboard.destroy();
        });

        it('works with nothing listening', () => {
            const { items } = buildList(3);
            const keyboard = new KeyboardDrag();

            expect(() => {
                keyboard.grab(at(items, 0));
                keyboard.handleKey(key('ArrowDown'), at(items, 0));
                keyboard.handleKey(key(' '), at(items, 0));
            }).not.toThrow();
            keyboard.destroy();
        });
    });
});
