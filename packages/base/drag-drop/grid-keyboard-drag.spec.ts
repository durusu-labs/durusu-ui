import { createKeyboardEvent } from '@durusu/base/testing';
import { DragRef } from './drag-ref';
import { DropGridRef, GridDropEvent, GridHoverEvent } from './drop-grid-ref';
import { GridKeyboardDrag } from './grid-keyboard-drag';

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

function key(name: string): KeyboardEvent {
    return createKeyboardEvent('keydown', name);
}

/** A grid of 5 columns and 10 rows, with an item two rows tall in column 1 from row 2. */
function build(direction: 'ltr' | 'rtl' = 'ltr') {
    const host = document.body.appendChild(document.createElement('div'));
    host.dir = direction;
    box(host, { left: 0, top: 0, width: 500, height: 200 });
    const element = host.appendChild(document.createElement('div'));
    box(element, { left: direction === 'rtl' ? 300 : 100, top: 40, width: 100, height: 40 });
    const item = new DragRef(element, { floating: true });
    const grid = new DropGridRef(host, {
        columns: 5,
        rows: 10,
        span: () => ({ columns: 1, rows: 2 }),
        canDrop: cell => cell.column !== 3
    });
    const said: string[] = [];
    const keyboard = new GridKeyboardDrag({
        announce: message => said.push(message),
        describe: cell => `Day ${cell.column + 1} at ${cell.row}`
    });
    const drops: GridDropEvent[] = [];
    const hovers: GridHoverEvent[] = [];
    grid.dropped.listen(event => drops.push(event));
    grid.hovered.listen(event => hovers.push(event));
    const press = (name: string) =>
        keyboard.handleKey(key(name), item, grid, { column: 1, row: 2 });
    return { item, grid, keyboard, said, drops, hovers, press };
}

describe('GridKeyboardDrag', () => {
    afterEach(() => document.body.replaceChildren());

    it('picks up once while the key is held down', () => {
        const { item, grid, keyboard, press } = build();
        press(' ');
        const held = new KeyboardEvent('keydown', { key: ' ', repeat: true });
        expect(keyboard.handleKey(held, item, grid, { column: 1, row: 2 })).toBe(true);
        expect(keyboard.isDragging).toBe(true);
    });

    it('picks the item up with Space and announces where it is', () => {
        const { keyboard, press, said, hovers } = build();
        expect(press(' ')).toBe(true);
        expect(keyboard.isDragging).toBe(true);
        expect(keyboard.cell).toEqual({ column: 1, row: 2 });
        expect(said[0]).toContain('Grabbed. Day 2 at 2.');
        expect(hovers[0]?.target?.cell).toEqual({ column: 1, row: 2 });
    });

    it('leaves other keys alone until the item is picked up', () => {
        const { press } = build();
        expect(press('ArrowDown')).toBe(false);
    });

    it('moves a cell at a time and drops with the same event as the pointer', () => {
        const { press, drops, said } = build();
        press('Enter');
        press('ArrowDown');
        press('ArrowRight');
        press('PageDown');
        press(' ');
        expect(drops[0]?.cell).toEqual({ column: 2, row: 7 });
        expect(drops[0]?.previousCell).toEqual({ column: 1, row: 2 });
        expect(drops[0]?.source).toBe('keyboard');
        expect(said[said.length - 1]).toBe('Dropped. Day 3 at 7.');
    });

    it('keeps the span inside the grid', () => {
        const { press, keyboard } = build();
        press(' ');
        for (let index = 0; index < 20; index++) press('ArrowDown');
        press('End');
        expect(keyboard.cell).toEqual({ column: 4, row: 8 });
        press('Home');
        expect(keyboard.cell).toEqual({ column: 0, row: 8 });
    });

    it('passes over refused cells but will not drop on one', () => {
        const { press, drops, said, keyboard } = build();
        press(' ');
        press('ArrowRight');
        press('ArrowRight');
        expect(said[said.length - 1]).toBe("Day 4 at 2. Can't drop here.");
        press(' ');
        expect(drops.length).toBe(0);
        expect(keyboard.isDragging).toBe(true);
        expect(said[said.length - 1]).toBe("Can't drop at Day 4 at 2.");
    });

    it('goes back on Escape and drops nothing', () => {
        const { press, drops, said, keyboard, hovers } = build();
        press(' ');
        press('ArrowDown');
        press('Escape');
        expect(keyboard.isDragging).toBe(false);
        expect(drops.length).toBe(0);
        expect(said[said.length - 1]).toBe('Cancelled. Back at Day 2 at 2.');
        expect(hovers[hovers.length - 1]?.target).toBeNull();
    });

    it('abandons the move when focus tabs away, and lets the Tab through', () => {
        const { press, keyboard } = build();
        press(' ');
        expect(press('Tab')).toBe(false);
        expect(keyboard.isDragging).toBe(false);
    });

    it('turns the arrows round in a right to left layout', () => {
        const { press, keyboard } = build('rtl');
        press(' ');
        press('ArrowLeft');
        expect(keyboard.cell).toEqual({ column: 2, row: 2 });
    });

    it('picks up an item from outside the grid at a chosen cell', () => {
        const { grid, keyboard, drops } = build();
        const outside = new DragRef(document.body.appendChild(document.createElement('div')));
        keyboard.grab(outside, grid, { column: 0, row: 0 });
        keyboard.moveTo({ column: 4, row: 4 });
        keyboard.drop();
        expect(drops[0]?.item).toBe(outside);
        expect(drops[0]?.previousCell).toBeNull();
        expect(drops[0]?.cell).toEqual({ column: 4, row: 4 });
    });
});
