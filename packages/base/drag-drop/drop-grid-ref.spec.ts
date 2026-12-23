import { movePointerTo, pressOn, releasePointer } from '@durusu/base/testing';
import { DragRef, DRAG_PREVIEW_CLASS } from './drag-ref';
import {
    DropGridRef,
    DROP_GRID_CLASS,
    DROP_GRID_RECEIVING_CLASS,
    GridDropEvent,
    GridHoverEvent
} from './drop-grid-ref';

/** Gives an element a fixed box, since jsdom lays nothing out. */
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

function drag(element: HTMLElement, from: [number, number], to: [number, number][]): void {
    pressOn(element, { clientX: from[0], clientY: from[1] });
    for (const [x, y] of to) movePointerTo({ clientX: x, clientY: y });
}

function release(x: number, y: number): void {
    releasePointer({ clientX: x, clientY: y });
}

/**
 * A week of 7 columns, 100px wide, and 24 rows of 20px from y=0, 
 * with one event in column 1 from row 2, two rows tall.
 */
function buildWeek(direction: 'ltr' | 'rtl' = 'ltr') {
    const host = document.body.appendChild(document.createElement('div'));
    host.dir = direction;
    box(host, { left: 0, top: 0, width: 700, height: 480 });
    const element = host.appendChild(document.createElement('div'));
    const left = direction === 'rtl' ? 700 - 200 : 100;
    box(element, { left, top: 40, width: 100, height: 40 });
    const item = new DragRef(element, { threshold: 1, floating: true, data: 'standup' });
    const grid = new DropGridRef(host, {
        columns: 7,
        rows: 24,
        span: () => ({ columns: 1, rows: 2 }),
        autoScroll: false
    });
    grid.attach(item);
    const drops: GridDropEvent[] = [];
    const hovers: GridHoverEvent[] = [];
    grid.dropped.listen(event => drops.push(event));
    grid.hovered.listen(event => hovers.push(event));
    return { host, element, item, grid, drops, hovers };
}

describe('DropGridRef', () => {
    afterEach(() => document.body.replaceChildren());

    it('marks its element', () => {
        const { host, grid } = buildWeek();
        expect(host.classList).toContain(DROP_GRID_CLASS);
        grid.destroy();
        expect(host.classList).not.toContain(DROP_GRID_CLASS);
    });

    it('reads the cell under a point, held inside the grid', () => {
        const { grid } = buildWeek();
        expect(grid.cellAt({ x: 250, y: 65 })).toEqual({ column: 2, row: 3 });
        expect(grid.cellAt({ x: -40, y: 9999 })).toEqual({ column: 0, row: 23 });
    });

    it('counts columns from the right in a right to left layout', () => {
        const { grid } = buildWeek('rtl');
        expect(grid.cellAt({ x: 650, y: 0 })).toEqual({ column: 0, row: 0 });
        expect(grid.cellRect({ column: 0, row: 0 }).left).toBe(600);
    });

    it('measures a cell and the box of a span', () => {
        const { grid } = buildWeek();
        expect(grid.cellSize()).toEqual({ width: 100, height: 20 });
        const rect = grid.cellRect({ column: 2, row: 3 }, { columns: 1, rows: 2 });
        expect([rect.left, rect.top, rect.width, rect.height]).toEqual([200, 60, 100, 40]);
    });

    it('finds the cell an item inside it starts in', () => {
        const { grid, item } = buildWeek();
        expect(grid.cellOf(item)).toEqual({ column: 1, row: 2 });
    });

    it('drops the item with its start where it was grabbed, snapped to the nearest cell', () => {
        const { element, drops } = buildWeek();
        // Grabbed 15px into the event, moved one column right and 2.6 rows down.
        drag(
            element,
            [150, 55],
            [
                [200, 60],
                [252, 107]
            ]
        );
        release(252, 107);
        expect(drops.length).toBe(1);
        expect(drops[0]?.cell).toEqual({ column: 2, row: 5 });
        expect(drops[0]?.previousCell).toEqual({ column: 1, row: 2 });
        expect(drops[0]?.source).toBe('pointer');
        expect(drops[0]?.item.data).toBe('standup');
    });

    it('keeps the whole span inside the grid', () => {
        const { element, drops } = buildWeek();
        drag(
            element,
            [150, 45],
            [
                [160, 300],
                [690, 479]
            ]
        );
        release(690, 479);
        expect(drops[0]?.cell).toEqual({ column: 6, row: 22 });
    });

    it('follows the start edge from the right in a right to left layout', () => {
        const { element, drops } = buildWeek('rtl');
        // The event is in column 1, at 500-600px. Moved one column further from the right.
        drag(
            element,
            [590, 45],
            [
                [560, 45],
                [490, 45]
            ]
        );
        release(490, 45);
        expect(drops[0]?.cell).toEqual({ column: 2, row: 2 });
    });

    it('emits where the drag would land, then null when it ends', () => {
        const { element, hovers, host } = buildWeek();
        drag(
            element,
            [150, 45],
            [
                [160, 45],
                [255, 45]
            ]
        );
        expect(host.classList).toContain(DROP_GRID_RECEIVING_CLASS);
        const last = hovers[hovers.length - 1];
        expect(last?.target?.cell).toEqual({ column: 2, row: 2 });
        expect(last?.target?.allowed).toBe(true);
        release(255, 45);
        expect(hovers[hovers.length - 1]?.target).toBeNull();
        expect(host.classList).not.toContain(DROP_GRID_RECEIVING_CLASS);
    });

    it('drops nothing when the drag is cancelled', () => {
        const { element, drops, item } = buildWeek();
        drag(
            element,
            [150, 45],
            [
                [160, 45],
                [255, 45]
            ]
        );
        item.cancel();
        expect(drops.length).toBe(0);
    });

    it('lifts a floating preview and leaves the item in place', () => {
        const { element, item } = buildWeek();
        drag(
            element,
            [150, 45],
            [
                [160, 45],
                [255, 45]
            ]
        );
        const preview = item.previewElement;
        expect(preview?.classList).toContain(DRAG_PREVIEW_CLASS);
        expect(preview?.style.left).toBe('205px');
        expect(element.style.transform).toBe('');
        release(255, 45);
        expect(preview?.isConnected).toBe(false);
    });

    it('shows a refused cell and drops nothing there', () => {
        const { element, grid, drops, hovers } = buildWeek();
        grid.withConfig({ canDrop: cell => cell.column !== 3 });
        drag(
            element,
            [150, 45],
            [
                [160, 45],
                [355, 45]
            ]
        );
        expect(hovers[hovers.length - 1]?.target?.allowed).toBe(false);
        release(355, 45);
        expect(drops.length).toBe(0);
    });

    it('drops in a connected grid, under the pointer for items from elsewhere', () => {
        const week = buildWeek();
        const tray = document.body.appendChild(document.createElement('div'));
        box(tray, { left: 800, top: 0, width: 200, height: 400 });
        const trayGrid = new DropGridRef(tray, { autoScroll: false });
        const trayDrops: GridDropEvent[] = [];
        trayGrid.dropped.listen(event => trayDrops.push(event));
        week.grid.connectedTo = [trayGrid];

        drag(
            week.element,
            [150, 45],
            [
                [160, 45],
                [900, 200]
            ]
        );
        release(900, 200);
        expect(week.drops.length).toBe(0);
        expect(trayDrops[0]?.grid).toBe(trayGrid);
        expect(trayDrops[0]?.previousGrid).toBe(week.grid);
        expect(trayDrops[0]?.cell).toEqual({ column: 0, row: 0 });
    });

    it('takes an item dragged in from elsewhere at the cell under the pointer', () => {
        const week = buildWeek();
        const tray = document.body.appendChild(document.createElement('div'));
        box(tray, { left: 800, top: 0, width: 200, height: 400 });
        const card = tray.appendChild(document.createElement('div'));
        box(card, { left: 800, top: 0, width: 200, height: 60 });
        const job = new DragRef(card, { threshold: 1, floating: true });
        const trayGrid = new DropGridRef(tray, { autoScroll: false });
        trayGrid.connectedTo = [week.grid];
        trayGrid.attach(job);

        drag(
            card,
            [900, 30],
            [
                [880, 30],
                [450, 205]
            ]
        );
        release(450, 205);
        expect(week.drops[0]?.cell).toEqual({ column: 4, row: 10 });
        expect(week.drops[0]?.previousGrid).toBe(trayGrid);
        expect(week.drops[0]?.previousCell).toEqual({ column: 0, row: 0 });
    });

    it('drops nothing when released outside every grid', () => {
        const { element, drops } = buildWeek();
        drag(
            element,
            [150, 45],
            [
                [160, 45],
                [2000, 2000]
            ]
        );
        release(2000, 2000);
        expect(drops.length).toBe(0);
    });

    it('stops following an item once detached', () => {
        const { element, drops, grid, item } = buildWeek();
        const detach = grid.attach(item);
        detach();
        drag(
            element,
            [150, 45],
            [
                [160, 45],
                [255, 45]
            ]
        );
        release(255, 45);
        expect(drops.length).toBe(0);
    });
});
