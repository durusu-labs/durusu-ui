import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LiveAnnouncer } from '@durusu/base/a11y';
import { movePointerTo, pressOn, releasePointer } from '@durusu/base/testing';
import { moveItemInArray } from '@durusu/base/drag-drop';
import { TableCell, Column, TableHeaderCell } from './table-column';
import { Table } from './table';
import { TableRowDragHandle, TableRowReorder, RowDropEvent } from './table-reorder';

interface Person {
    id: number;
    name: string;
    locked?: boolean;
    heading?: boolean;
}

const PEOPLE: Person[] = [
    { id: 1, name: 'Ada' },
    { id: 2, name: 'Grace' },
    { id: 3, name: 'Katherine' },
    { id: 4, name: 'Dorothy' }
];

const ROW_HEIGHT = 20;

const root = (fixture: ComponentFixture<unknown>) => fixture.nativeElement as HTMLElement;

const names = (fixture: ComponentFixture<ReorderHost>) =>
    fixture.componentInstance.people().map(person => person.name);

const bodyRows = (fixture: ComponentFixture<unknown>) =>
    Array.from(root(fixture).querySelectorAll<HTMLElement>('.duc-table__row--body'));

const handles = (fixture: ComponentFixture<unknown>) =>
    Array.from(root(fixture).querySelectorAll<HTMLButtonElement>('.duc-table__drag-handle'));

/** A value the test needs to be there. */
function present<T>(value: T | undefined, what = 'value'): T {
    if (value === undefined) throw Error(`Expected a ${what}`);
    return value;
}

const handleAt = (fixture: ComponentFixture<unknown>, index: number) =>
    present(handles(fixture)[index], `handle at ${index}`);

const bodyRowAt = (fixture: ComponentFixture<unknown>, index: number) =>
    present(bodyRows(fixture)[index], `body row at ${index}`);

/** jsdom lays nothing out, so each row's box is declared. Rows are 20 tall. */
function layOut(fixture: ComponentFixture<unknown>): void {
    const shape = (element: HTMLElement, top: number, height: number) => {
        const rect = {
            x: 0,
            y: top,
            left: 0,
            top,
            width: 200,
            height,
            right: 200,
            bottom: top + height
        };
        element.getBoundingClientRect = () => ({ ...rect, toJSON: () => rect }) as DOMRect;
    };
    const rows = bodyRows(fixture);
    shape(root(fixture).querySelector('.duc-table') ?? root(fixture), 0, ROW_HEIGHT * rows.length);
    rows.forEach((row, index) => {
        shape(row, index * ROW_HEIGHT, ROW_HEIGHT);
        for (const cell of Array.from(row.children))
            shape(cell as HTMLElement, index * ROW_HEIGHT, ROW_HEIGHT);
    });
}

/** The y that sits in the given half of the row at an index. */
const midOf = (index: number) => index * ROW_HEIGHT + ROW_HEIGHT / 2;
const lowerOf = (index: number) => index * ROW_HEIGHT + ROW_HEIGHT - 2;

/** Drags the handle of one row until the pointer is over another, then drops. */
function dragRow(
    fixture: ComponentFixture<unknown>,
    from: number,
    to: number,
    half: 'upper' | 'lower' = 'upper'
): void {
    const handle = handles(fixture)[from];
    if (!handle) throw Error(`No handle for row ${from}`);
    const clientY = half === 'upper' ? midOf(to) - ROW_HEIGHT / 4 : lowerOf(to);
    pressOn(handle, { clientX: 10, clientY: midOf(from) });
    movePointerTo({ clientX: 10, clientY: midOf(from) + 10 });
    movePointerTo({ clientX: 10, clientY });
    releasePointer({ clientX: 10, clientY });
}

function press(element: HTMLElement, key: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    element.dispatchEvent(event);
    return event;
}

@Component({
    imports: [Table, Column, TableCell, TableHeaderCell, TableRowReorder, TableRowDragHandle],
    template: `
        <table
            durusuTable
            tableRowReorder
            [data]="people()"
            [track]="byId"
            [pinned]="pinned()"
            [rowReorderDisabled]="reorderDisabled()"
            [rowReorderCanDrag]="canDrag()"
            [rowReorderCanDrop]="canDrop()"
            (rowDrop)="onDrop($event)"
        >
            <durusu-column name="handle">
                <th *tableHeaderCell>Order</th>
                <td *tableCell="let person of people()">
                    @if (!person.heading) {
                        <button
                            type="button"
                            tableRowDragHandle
                            [disabled]="person.locked ?? false"
                            [attr.aria-label]="'Reorder ' + person.name"
                        >
                            drag
                        </button>
                    }
                </td>
            </durusu-column>
            <durusu-column name="name">
                <th *tableHeaderCell>Name</th>
                <td *tableCell="let person of people()">{{ person.name }}</td>
            </durusu-column>
        </table>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class ReorderHost {
    readonly reorder = viewChild.required(TableRowReorder);
    readonly people = signal<Person[]>([...PEOPLE]);
    readonly reorderDisabled = signal(false);
    readonly canDrag = signal<((row: Person, index: number) => boolean) | undefined>(undefined);
    readonly canDrop = signal<((index: number) => boolean) | undefined>(undefined);
    readonly pinned = signal<((row: Person, index: number) => boolean) | undefined>(undefined);
    readonly drops: RowDropEvent[] = [];
    readonly byId = (_index: number, person: Person) => person.id;

    /** What a consumer does: the table reports, the data is the consumer's. */
    onDrop(event: RowDropEvent): void {
        this.drops.push(event);
        this.people.set(
            moveItemInArray([...this.people()], event.previousIndex, event.currentIndex)
        );
    }
}

/** Renders, measures the rows where they landed, and renders again. */
function settle(fixture: ComponentFixture<unknown>): void {
    fixture.detectChanges();
    layOut(fixture);
    fixture.detectChanges();
}

function build(): ComponentFixture<ReorderHost> {
    const fixture = TestBed.createComponent(ReorderHost);
    settle(fixture);
    return fixture;
}

afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
});

describe('row reordering by pointer', () => {
    it('reports where a row dragged up should go, and nothing more', () => {
        const fixture = build();

        dragRow(fixture, 2, 0);

        expect(fixture.componentInstance.drops).toEqual([
            { previousIndex: 2, currentIndex: 0, source: 'pointer' }
        ]);
        // The consumer moved it; the table did not.
        expect(names(fixture)).toEqual(['Katherine', 'Ada', 'Grace', 'Dorothy']);
    });

    it('reports a row dragged down past the row it lands after', () => {
        const fixture = build();

        dragRow(fixture, 0, 2, 'lower');

        expect(fixture.componentInstance.drops).toEqual([
            { previousIndex: 0, currentIndex: 2, source: 'pointer' }
        ]);
        expect(names(fixture)).toEqual(['Grace', 'Katherine', 'Ada', 'Dorothy']);
    });

    // Dropping a row where it already was is not a change to report.
    it('says nothing when the row lands where it started', () => {
        const fixture = build();

        dragRow(fixture, 1, 1);

        expect(fixture.componentInstance.drops).toEqual([]);
        expect(names(fixture)).toEqual(['Ada', 'Grace', 'Katherine', 'Dorothy']);
    });

    it('can move a row twice, with the rows renumbered in between', () => {
        const fixture = build();

        dragRow(fixture, 3, 0);
        settle(fixture);
        dragRow(fixture, 1, 3, 'lower');

        expect(names(fixture)).toEqual(['Dorothy', 'Grace', 'Katherine', 'Ada']);
    });

    it('leaves the row in place when the drag is abandoned', () => {
        const fixture = build();
        const handle = handleAt(fixture, 0);

        pressOn(handle, { clientX: 10, clientY: midOf(0) });
        movePointerTo({ clientX: 10, clientY: midOf(3) });
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

        expect(fixture.componentInstance.drops).toEqual([]);
        expect(names(fixture)).toEqual(['Ada', 'Grace', 'Katherine', 'Dorothy']);
    });

    // A press that never travels is a click on the handle.
    it('does not start from a press that stays put', () => {
        const fixture = build();
        const handle = handleAt(fixture, 0);

        pressOn(handle, { clientX: 10, clientY: 10 });
        movePointerTo({ clientX: 11, clientY: 11 });
        releasePointer({ clientX: 11, clientY: 11 });

        expect(fixture.componentInstance.drops).toEqual([]);
    });

    it('starts only from the handle, not from the row', () => {
        const fixture = build();
        const nameCell = bodyRowAt(fixture, 0).children[1] as HTMLElement;

        pressOn(nameCell, { clientX: 10, clientY: midOf(0) });
        movePointerTo({ clientX: 10, clientY: midOf(3) });
        releasePointer({ clientX: 10, clientY: midOf(3) });

        expect(fixture.componentInstance.drops).toEqual([]);
    });
});

describe('what the drag does to the table while it runs', () => {
    it('hides the row, holds its slot, and carries a copy of it', () => {
        const fixture = build();
        const row = bodyRowAt(fixture, 1);

        pressOn(handleAt(fixture, 1), { clientX: 10, clientY: midOf(1) });
        movePointerTo({ clientX: 10, clientY: midOf(1) + 10 });

        expect(row.style.display).toBe('none');
        const placeholder = root(fixture).querySelector('.duc-table__row--drag-placeholder');
        expect(placeholder).not.toBe(null);
        // Not one of the table's rows: it would shift every row after it.
        expect(placeholder?.classList.contains('duc-table__row--body')).toBe(false);
        expect(placeholder?.getAttribute('aria-hidden')).toBe('true');
        expect(bodyRows(fixture)).toHaveLength(4);

        const preview = document.querySelector('.duc-table__drag-preview');
        expect(preview?.nodeName).toBe('TABLE');
        expect(preview?.textContent).toContain('Grace');

        releasePointer({ clientX: 10, clientY: midOf(1) + 10 });
        expect(row.style.display).toBe('');
        expect(document.querySelector('.duc-table__drag-preview')).toBe(null);
    });

    // The copy travels in a table of its own, keeping the measured widths.
    it('gives the copy a column for each cell, at the width it had', () => {
        const fixture = build();

        pressOn(handleAt(fixture, 1), { clientX: 10, clientY: midOf(1) });
        movePointerTo({ clientX: 10, clientY: midOf(1) + 10 });

        const preview = document.querySelector<HTMLElement>('.duc-table__drag-preview');
        const columns = Array.from(preview?.querySelectorAll('col') ?? []);
        expect(columns.map(column => column.style.width)).toEqual(['200px', '200px']);
        expect(preview?.style.tableLayout).toBe('fixed');
        // Themed as the table is, so the copy is not a bare row.
        expect(preview?.classList.contains('duc-table')).toBe(true);
    });

    it('gives the copy sticky offset, as it has nothing to stick to', () => {
        const sticky = '--dub-table-sticky-offset';
        const fixture = build();
        bodyRows(fixture)[1]?.style.setProperty(sticky, '40px');
        pressOn(handleAt(fixture, 1), { clientX: 10, clientY: midOf(1) });
        movePointerTo({ clientX: 10, clientY: midOf(1) + 10 });
        const copy = document.querySelector<HTMLElement>('.duc-table__drag-preview tr');
        expect(copy).not.toBeNull();
        expect(copy?.style.getPropertyValue(sticky)).toBe('');
        releasePointer({ clientX: 10, clientY: midOf(1) });
    });

    // The engine's classes are written onto the element, surviving the table's rebinds.
    it("keeps the engine's classes through a change detection run", () => {
        const fixture = build();
        const row = bodyRowAt(fixture, 0);
        expect(row.classList.contains('dub-drag')).toBe(true);

        fixture.componentInstance.pinned.set(() => false);
        fixture.detectChanges();

        expect(row.classList.contains('dub-drag')).toBe(true);
        expect(row.classList.contains('duc-table__row--body')).toBe(true);
    });

    // Every row refusing touch gestures would stop the table scrolling at all.
    it('leaves the rows pannable and refuses the pan on the handle only', () => {
        const fixture = build();

        for (const row of bodyRows(fixture))
            expect(row.style.getPropertyValue('touch-action')).toBe('');
        // The handle's own `touch-action` is the stylesheet's.
        expect(handles(fixture)).toHaveLength(4);
    });
});

describe('which rows may move', () => {
    it('will not drag a row with no handle', () => {
        const fixture = build();
        fixture.componentInstance.people.set([
            { id: 9, name: 'Heading', heading: true },
            ...PEOPLE
        ]);
        settle(fixture);

        const row = bodyRowAt(fixture, 0);
        pressOn(row, { clientX: 10, clientY: midOf(0) });
        movePointerTo({ clientX: 10, clientY: midOf(3) });
        releasePointer({ clientX: 10, clientY: midOf(3) });

        expect(fixture.componentInstance.drops).toEqual([]);
    });

    it('will not drag any row while reordering is off', () => {
        const fixture = build();
        fixture.componentInstance.reorderDisabled.set(true);
        fixture.detectChanges();

        dragRow(fixture, 2, 0);

        expect(fixture.componentInstance.drops).toEqual([]);
    });

    it('drags again once reordering is back on', () => {
        const fixture = build();
        fixture.componentInstance.reorderDisabled.set(true);
        fixture.detectChanges();
        fixture.componentInstance.reorderDisabled.set(false);
        fixture.detectChanges();

        dragRow(fixture, 2, 0);

        expect(fixture.componentInstance.drops).toHaveLength(1);
    });

    it('asks the consumer whether a row may be picked up', () => {
        const fixture = build();
        fixture.componentInstance.canDrag.set(person => person.name !== 'Katherine');
        fixture.detectChanges();

        dragRow(fixture, 2, 0);
        expect(fixture.componentInstance.drops).toEqual([]);

        dragRow(fixture, 1, 0);
        expect(fixture.componentInstance.drops).toHaveLength(1);
    });

    it('asks the consumer whether a row may land at an index', () => {
        const fixture = build();
        // The first row is a fixture: nothing may take its place.
        fixture.componentInstance.canDrop.set(index => index > 0);
        fixture.detectChanges();

        dragRow(fixture, 2, 0);

        expect(fixture.componentInstance.drops).toEqual([]);
        expect(names(fixture)).toEqual(['Ada', 'Grace', 'Katherine', 'Dorothy']);
    });

    // A disabled handle holds its row still.
    it('holds a row still through a disabled handle', () => {
        const fixture = build();
        fixture.componentInstance.people.set([
            { ...present(PEOPLE[0]), locked: true },
            ...PEOPLE.slice(1)
        ]);
        settle(fixture);

        expect(handles(fixture)[0]?.disabled).toBe(true);
        expect(fixture.componentInstance.reorder().container.items[0]?.disabled).toBe(true);
        // Not just the browser refusing a click: the key path refuses too.
        expect(press(handleAt(fixture, 0), ' ').defaultPrevented).toBe(false);
        expect(fixture.componentInstance.reorder().container.items[1]?.disabled).toBe(false);
    });
});

describe('row reordering by keyboard', () => {
    it('picks a row up, moves it, and puts it down', () => {
        const fixture = build();
        const handle = handleAt(fixture, 2);

        press(handle, ' ');
        press(handle, 'ArrowUp');
        press(handle, 'ArrowUp');
        press(handle, ' ');

        expect(fixture.componentInstance.drops).toEqual([
            { previousIndex: 2, currentIndex: 0, source: 'keyboard' }
        ]);
        expect(names(fixture)).toEqual(['Katherine', 'Ada', 'Grace', 'Dorothy']);
    });

    it('takes Enter as well as Space', () => {
        const fixture = build();
        const handle = handleAt(fixture, 0);

        press(handle, 'Enter');
        press(handle, 'ArrowDown');
        press(handle, 'Enter');

        expect(fixture.componentInstance.drops).toHaveLength(1);
    });

    it('abandons the move on Escape', () => {
        const fixture = build();
        const handle = handleAt(fixture, 3);

        press(handle, ' ');
        press(handle, 'ArrowUp');
        press(handle, 'Escape');

        expect(fixture.componentInstance.drops).toEqual([]);
        expect(names(fixture)).toEqual(['Ada', 'Grace', 'Katherine', 'Dorothy']);
    });

    it('jumps to the ends with Home and End', () => {
        const fixture = build();

        press(handleAt(fixture, 1), ' ');
        press(handleAt(fixture, 1), 'End');
        press(handleAt(fixture, 1), ' ');

        expect(fixture.componentInstance.drops).toEqual([
            { previousIndex: 1, currentIndex: 3, source: 'keyboard' }
        ]);
    });

    // A key that moved the row must not also scroll the page or submit a form.
    it('takes the default action away from the keys it used', () => {
        const fixture = build();
        const handle = handleAt(fixture, 0);

        expect(press(handle, ' ').defaultPrevented).toBe(true);
        expect(press(handle, 'ArrowDown').defaultPrevented).toBe(true);
        expect(press(handle, 'Escape').defaultPrevented).toBe(true);
    });

    it('leaves a key it did not use alone', () => {
        const fixture = build();

        expect(press(handleAt(fixture, 0), 'Tab').defaultPrevented).toBe(false);
        expect(press(handleAt(fixture, 0), 'a').defaultPrevented).toBe(false);
    });

    // A key-driven move has no preview, so the rows say what is happening.
    it('marks the row it is carrying and where it would land', () => {
        const fixture = build();
        const handle = handleAt(fixture, 0);
        const rows = bodyRows(fixture);

        press(handle, ' ');
        expect(rows[0]?.classList.contains('duc-table__row--grabbed')).toBe(true);

        press(handle, 'ArrowDown');
        expect(rows[1]?.classList.contains('duc-table__row--drop-after')).toBe(true);

        press(handle, 'ArrowDown');
        expect(rows[1]?.classList.contains('duc-table__row--drop-after')).toBe(false);
        expect(rows[2]?.classList.contains('duc-table__row--drop-after')).toBe(true);

        press(handle, 'Escape');
        expect(root(fixture).querySelector('[class*="duc-table__row--drop"]')).toBe(null);
        expect(root(fixture).querySelector('.duc-table__row--grabbed')).toBe(null);
    });

    it('clears the marks after a drop as well as a cancel', () => {
        const fixture = build();
        const handle = handleAt(fixture, 0);

        press(handle, ' ');
        press(handle, 'ArrowDown');
        press(handle, ' ');

        expect(root(fixture).querySelector('[class*="duc-table__row--drop"]')).toBe(null);
        expect(root(fixture).querySelector('.duc-table__row--grabbed')).toBe(null);
    });

    it('says what happened, for a screen reader', async () => {
        const fixture = build();
        const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');
        const handle = handleAt(fixture, 1);

        press(handle, ' ');
        press(handle, 'ArrowDown');
        press(handle, ' ');

        expect(announce.mock.calls.map(call => [call[0], call[1]])).toEqual([
            ['Grabbed. Item 2 of 4.', 'assertive'],
            ['Position 3 of 4.', 'assertive'],
            ['Dropped at position 3 of 4.', 'assertive']
        ]);
        // The position it announced is the position the row took.
        expect(names(fixture)).toEqual(['Ada', 'Katherine', 'Grace', 'Dorothy']);
    });

    it('does nothing for a key on a handle whose row cannot move', () => {
        const fixture = build();
        fixture.componentInstance.reorderDisabled.set(true);
        fixture.detectChanges();

        const event = press(handleAt(fixture, 0), ' ');

        expect(event.defaultPrevented).toBe(false);
        expect(fixture.componentInstance.drops).toEqual([]);
    });
});

describe('in a virtual table', () => {
    it('counts places among all the rows, not those rendered', async () => {
        const asked: string[] = [];
        const drops: RowDropEvent[] = [];
        @Component({
            imports: [Table, Column, TableCell, TableRowReorder, TableRowDragHandle],
            template: `<div class="scroller" style="overflow: auto">
                <table
                    durusuTable
                    tableRowReorder
                    virtual
                    [data]="rows"
                    [itemSize]="40"
                    [buffer]="0"
                    [rowReorderCanDrag]="canDrag"
                    (rowDrop)="drops.push($event)"
                >
                    <durusu-column name="name">
                        <td *tableCell="let row of rows">
                            <button tableRowDragHandle>{{ row }}</button>
                        </td>
                    </durusu-column>
                </table>
            </div>`
        })
        class VirtualReorderHost {
            readonly rows = Array.from({ length: 200 }, (_, index) => `row ${index}`);
            readonly drops = drops;
            readonly canDrag = (row: string, index: number) => {
                asked.push(`${row} at ${index}`);
                return true;
            };
        }
        const fixture = TestBed.createComponent(VirtualReorderHost);
        document.body.append(root(fixture));
        fixture.detectChanges();
        const scroller = root(fixture).querySelector('.scroller') as HTMLElement;
        Object.defineProperty(scroller, 'clientHeight', { value: 200 });
        const spacer = root(fixture).querySelector('.duc-table__spacer--before') as HTMLElement;
        vi.spyOn(spacer, 'getBoundingClientRect').mockReturnValue({ top: -4000 } as DOMRect);
        asked.length = 0;
        scroller.dispatchEvent(new Event('scroll'));
        await new Promise(done => setTimeout(done, 40));
        fixture.detectChanges();
        expect(asked[0]).toBe('row 100 at 100');

        const handle = handles(fixture)[0];
        if (!handle) throw Error('No handle');
        press(handle, ' ');
        press(handle, 'ArrowDown');
        press(handle, ' ');
        expect(drops).toEqual([{ previousIndex: 100, currentIndex: 101, source: 'keyboard' }]);
    });
});

describe('declaring it', () => {
    @Component({
        imports: [TableRowDragHandle],
        template: `<button type="button" tableRowDragHandle>Move</button>`
    })
    class LooseHandle {}

    it('refuses a handle with no reorder to join', () => {
        expect(() => TestBed.createComponent(LooseHandle).detectChanges()).toThrowError(
            /no reorder to join/
        );
    });

    it("exposes the engine's container, for a consumer that drives it", () => {
        const fixture = build();

        expect(fixture.componentInstance.reorder().container.items).toHaveLength(4);
        expect(fixture.componentInstance.reorder().container.orientation).toBe('vertical');
    });

    it("gives up a row's ref when the row goes away", () => {
        const fixture = build();
        fixture.componentInstance.people.set(PEOPLE.slice(0, 2));
        settle(fixture);

        expect(fixture.componentInstance.reorder().container.items).toHaveLength(2);
    });

    it("takes a row's ref on when a row arrives", () => {
        const fixture = build();
        fixture.componentInstance.people.set([...PEOPLE, { id: 5, name: 'Mary' }]);
        settle(fixture);

        expect(fixture.componentInstance.reorder().container.items).toHaveLength(5);
        dragRow(fixture, 4, 0);
        expect(fixture.componentInstance.drops).toEqual([
            { previousIndex: 4, currentIndex: 0, source: 'pointer' }
        ]);
    });

    it('follows the rendered order after a reorder, not the order it first saw', () => {
        const fixture = build();

        dragRow(fixture, 0, 3, 'lower');
        settle(fixture);

        const order = fixture.componentInstance
            .reorder()
            .container.items.map(item => item.rootElement.textContent?.trim().split(/\s+/)[1]);
        expect(order).toEqual(['Grace', 'Katherine', 'Dorothy', 'Ada']);
    });
});

describe('a row-templated table', () => {
    @Component({
        imports: [Table, Column, TableCell, TableRowReorder, TableRowDragHandle],
        template: `
            <durusu-table tableRowReorder [data]="people" (rowDrop)="drops.push($event)">
                <durusu-column name="name">
                    <div *tableCell="let person of people">
                        <button type="button" tableRowDragHandle>drag</button>
                        {{ person.name }}
                    </div>
                </durusu-column>
            </durusu-table>
        `,
        changeDetection: ChangeDetectionStrategy.OnPush
    })
    class DivHost {
        readonly people = PEOPLE;
        readonly drops: RowDropEvent[] = [];
    }

    // A row out of its table stops being a row, so the copy travels in a host of its kind.
    it('carries the copy in a host of the layout it came from', () => {
        const fixture = TestBed.createComponent(DivHost);
        settle(fixture);

        pressOn(handleAt(fixture, 1), { clientX: 10, clientY: midOf(1) });
        movePointerTo({ clientX: 10, clientY: midOf(1) + 10 });

        const preview = document.querySelector<HTMLElement>('.duc-table__drag-preview');
        expect(preview?.nodeName).toBe('DURUSU-TABLE');
        expect(preview?.classList.contains('duc-table')).toBe(true);
        // The row is the host's own child, which is what the flex rules ask for.
        expect(preview?.firstElementChild?.classList.contains('duc-table__row')).toBe(true);
        // Out of the flow, where `width: 100%` would measure the viewport.
        expect(preview?.style.width).toBe('200px');

        releasePointer({ clientX: 10, clientY: midOf(1) + 10 });
    });

    it('reorders a div layout by pointer', () => {
        const fixture = TestBed.createComponent(DivHost);
        settle(fixture);

        dragRow(fixture, 2, 0);

        expect(fixture.componentInstance.drops).toEqual([
            { previousIndex: 2, currentIndex: 0, source: 'pointer' }
        ]);
    });
});
