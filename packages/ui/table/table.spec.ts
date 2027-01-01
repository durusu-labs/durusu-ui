import { ChangeDetectionStrategy, Component, Provider, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { MotionService } from '@durusu/base/motion';
import { ColumnResizeEvent, NO_SORT, tableView, TableView } from '@durusu/base/table';
import { Column, TableCell, TableFooterCell, TableHeaderCell, TableNoData } from './table-column';
import { Table } from './table';
import { TableModule } from './table-module';

interface Person {
    id: number;
    name: string;
    age: number;
}

function people(count: number): Person[] {
    return Array.from({ length: count }, (_, index) => ({
        id: index,
        name: `name ${index}`,
        age: 20 + index
    }));
}

@Component({
    imports: [Table, Column, TableCell, TableHeaderCell, TableFooterCell, TableNoData],
    template: `
        <table
            durusuTable
            [data]="rows()"
            [columns]="shown()"
            [track]="tracker()"
            [rowClass]="rowClass()"
            [fixedLayout]="fixed()"
            (rendered)="renders.push($event)"
        >
            <durusu-column name="name">
                <th *tableHeaderCell>Name</th>
                <td *tableCell="let person">{{ person.name }}</td>
                <td *tableFooterCell>Total</td>
            </durusu-column>

            <durusu-column name="age">
                <th *tableHeaderCell>Age</th>
                <td *tableCell="let person; let index = index; let last = last">
                    {{ person.age }}{{ last ? '*' : '' }}#{{ index }}
                </td>
                <td *tableFooterCell>{{ total() }}</td>
            </durusu-column>

            <durusu-column name="id">
                <td *tableCell="let person">{{ person.id }}</td>
            </durusu-column>

            <ng-template tableNoData>Nothing here</ng-template>
        </table>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Host {
    readonly rows = signal<Person[]>(people(3));
    readonly shown = signal<readonly string[]>(['name', 'age']);
    readonly tracker = signal<((index: number, row: Person) => unknown) | undefined>(undefined);
    readonly rowClass = signal<
        string | readonly string[] | ((row: Person, index: number) => string) | undefined
    >(undefined);
    readonly fixed = signal(false);
    readonly renders: number[] = [];
    total(): number {
        return this.rows().reduce((sum, person) => sum + person.age, 0);
    }
}

function required<T>(value: T | null | undefined, what = 'element'): T {
    if (value === null || value === undefined) throw Error(`Expected ${what}`);
    return value;
}

function text(element: Element | null | undefined): string {
    return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function root(fixture: ComponentFixture<unknown>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
}

function rowsOf(fixture: ComponentFixture<unknown>, selector = 'tbody tr'): HTMLElement[] {
    return Array.from(root(fixture).querySelectorAll<HTMLElement>(selector));
}

function grid(fixture: ComponentFixture<unknown>): string[][] {
    return Array.from(root(fixture).querySelectorAll<HTMLElement>('.duc-table__row')).map(row =>
        Array.from(row.querySelectorAll<HTMLElement>('.duc-table__cell')).map(cell => text(cell))
    );
}

describe('Table', () => {
    let fixture: ComponentFixture<Host>;
    let host: Host;

    function build(): void {
        fixture = TestBed.createComponent(Host);
        host = fixture.componentInstance;
        fixture.detectChanges();
    }

    afterEach(() => document.body.replaceChildren());

    describe('what it renders', () => {
        it('renders a header, a row per item and a footer', () => {
            build();

            expect(grid(fixture)).toEqual([
                ['Name', 'Age'],
                ['name 0', '20#0'],
                ['name 1', '21#1'],
                ['name 2', '22*#2'],
                ['Total', '63']
            ]);
        });

        it('renders into the native table sections', () => {
            build();
            const table = root(fixture).querySelector('table') as HTMLTableElement;

            expect(table.querySelectorAll('thead .duc-table__row')).toHaveLength(1);
            expect(table.querySelectorAll('tbody .duc-table__row')).toHaveLength(3);
            expect(table.querySelectorAll('tfoot .duc-table__row')).toHaveLength(1);
        });

        it('gives every cell the class of its column', () => {
            build();
            const first = required(root(fixture).querySelector('tbody .duc-table__row'), 'row');

            expect(required(first.children[0], 'cell').classList).toContain('duc-column-name');
            expect(required(first.children[1], 'cell').classList).toContain('duc-column-age');
        });

        // A column name is not a class name.
        it('makes a class-safe name out of an awkward column name', () => {
            @Component({
                imports: [Table, Column, TableCell],
                template: `<table durusuTable [data]="[{}]">
                    <durusu-column name="a column!@#$name">
                        <td *tableCell>value</td>
                    </durusu-column>
                </table>`,
                changeDetection: ChangeDetectionStrategy.OnPush
            })
            class Awkward {}

            const awkward = TestBed.createComponent(Awkward);
            awkward.detectChanges();

            expect(root(awkward).querySelector('.duc-column-a-column----name')).not.toBeNull();
            awkward.destroy();
        });

        it('gives cells their positional context', () => {
            build();

            expect(grid(fixture)[1]?.[1]).toBe('20#0');
            expect(grid(fixture)[3]?.[1]).toBe('22*#2');
        });

        it('carries the accessibility roles a table needs', () => {
            build();
            const table = root(fixture).querySelector('table') as HTMLElement;

            expect(table.getAttribute('role')).toBe('table');
            expect(table.querySelector('thead')?.getAttribute('role')).toBe('rowgroup');
            expect(table.querySelector('thead th')?.getAttribute('role')).toBe('columnheader');
            expect(table.querySelector('tbody tr')?.getAttribute('role')).toBe('row');
            expect(table.querySelector('tbody td')?.getAttribute('role')).toBe('cell');
        });

        it('keeps a role the consumer set', () => {
            @Component({
                imports: [Table, Column, TableCell],
                template: `<table durusuTable role="treegrid" [data]="[{}]">
                    <durusu-column name="a"><td *tableCell>x</td></durusu-column>
                </table>`,
                changeDetection: ChangeDetectionStrategy.OnPush
            })
            class Custom {}

            const custom = TestBed.createComponent(Custom);
            custom.detectChanges();

            expect(root(custom).querySelector('table')?.getAttribute('role')).toBe('treegrid');
            custom.destroy();
        });
    });

    // `<td *tableCell>` is the cell itself, not something wrapped in one.
    describe('the cell element belongs to the template', () => {
        it('uses the template element as the cell, with nothing around it', () => {
            build();
            const table = required(root(fixture).querySelector('table'), 'table');

            for (const row of Array.from(table.querySelectorAll<HTMLElement>('tr'))) {
                const children = Array.from(row.children);
                expect(children.length, 'cells in the row').toBe(2);
                for (const cell of children) {
                    expect(cell.querySelector('td, th'), 'a cell inside a cell').toBeNull();
                }
            }
        });

        it('stamps the table marks onto that element', () => {
            build();
            const first = required(rowsOf(fixture)[0], 'row');
            const cell = required(first.children[0] as HTMLElement | undefined, 'cell');

            expect(cell.tagName).toBe('TD');
            expect(cell.classList).toContain('duc-table__cell');
            expect(cell.classList).toContain('duc-column-name');
            expect(cell.getAttribute('role')).toBe('cell');
        });

        it('marks header cells as headers', () => {
            build();
            const header = required(
                root(fixture).querySelector<HTMLElement>('thead th'),
                'header cell'
            );

            expect(header.classList).toContain('duc-table__cell--header');
            expect(header.getAttribute('role')).toBe('columnheader');
        });

        it('leaves a role the template set', () => {
            @Component({
                imports: [Table, Column, TableCell],
                template: `<table durusuTable [data]="[{}]">
                    <durusu-column name="a">
                        <td *tableCell role="gridcell">x</td>
                    </durusu-column>
                </table>`,
                changeDetection: ChangeDetectionStrategy.OnPush
            })
            class Custom {}

            const custom = TestBed.createComponent(Custom);
            custom.detectChanges();

            expect(
                required(root(custom).querySelector('tbody td'), 'cell').getAttribute('role')
            ).toBe('gridcell');
            custom.destroy();
        });

        it('keeps classes the template set alongside its own', () => {
            @Component({
                imports: [Table, Column, TableCell],
                template: `<table durusuTable [data]="[{}]">
                    <durusu-column name="a">
                        <td *tableCell class="mine">x</td>
                    </durusu-column>
                </table>`,
                changeDetection: ChangeDetectionStrategy.OnPush
            })
            class Classy {}

            const classy = TestBed.createComponent(Classy);
            classy.detectChanges();

            const cell = required(root(classy).querySelector('tbody td'), 'cell');
            expect(cell.classList).toContain('mine');
            expect(cell.classList).toContain('duc-column-a');
            classy.destroy();
        });

        it('fills in a body cell for a column with only a header', () => {
            @Component({
                imports: [Table, Column, TableCell, TableHeaderCell],
                template: `<table durusuTable [data]="rows()" [columns]="['a', 'spacer', 'b']">
                    <durusu-column name="a">
                        <td *tableCell="let row">{{ row.a }}</td>
                    </durusu-column>
                    <durusu-column name="spacer">
                        <th *tableHeaderCell>Spacer</th>
                    </durusu-column>
                    <durusu-column name="b">
                        <td *tableCell="let row">{{ row.b }}</td>
                    </durusu-column>
                </table>`,
                changeDetection: ChangeDetectionStrategy.OnPush
            })
            class Gappy {
                readonly rows = signal([{ a: 'left', b: 'right' }]);
            }

            const gappy = TestBed.createComponent(Gappy);
            gappy.detectChanges();

            const row = required(root(gappy).querySelector<HTMLElement>('tbody tr'), 'row');
            const cells = Array.from(row.children);
            expect(cells, 'a column with no cell template left a gap').toHaveLength(3);
            expect(required(cells[1], 'cell').classList).toContain('duc-column-spacer');
            // The column after the gap still carries its own marks and content.
            expect(required(cells[2], 'cell').classList).toContain('duc-column-b');
            expect(required(cells[2], 'cell').textContent?.trim()).toBe('right');
            gappy.destroy();
        });

        // Without a cell, every column after it shifts by one.
        it('fills in a cell for a column with no template for the section', () => {
            build();
            host.shown.set(['name', 'id']);
            fixture.detectChanges();

            const header = required(root(fixture).querySelector('thead tr'), 'header row');
            expect(Array.from(header.children)).toHaveLength(2);
            const cells = Array.from(rowsOf(fixture)[0]?.children ?? []);
            expect(cells).toHaveLength(2);
            expect(required(cells[1] as HTMLElement, 'cell').classList).toContain('duc-column-id');
        });
    });

    describe('columns', () => {
        it('shows the columns in the order asked for', () => {
            build();
            host.shown.set(['age', 'name']);
            fixture.detectChanges();

            expect(grid(fixture)[0]).toEqual(['Age', 'Name']);
            expect(grid(fixture)[1]).toEqual(['20#0', 'name 0']);
        });

        it('leaves out columns that are declared but not listed', () => {
            build();

            expect(grid(fixture)[1]).toHaveLength(2);
            expect(root(fixture).querySelector('.duc-column-id')).toBeNull();
        });

        it('adds and removes a column without touching the others', () => {
            build();
            const firstRow = () => rowsOf(fixture)[0];
            const before = firstRow();

            host.shown.set(['name', 'age', 'id']);
            fixture.detectChanges();

            expect(grid(fixture)[1]).toEqual(['name 0', '20#0', '0']);
            expect(firstRow(), 'the row was rebuilt for a column change').toBe(before);
        });

        it('shows every declared column when none are listed', () => {
            build();
            host.shown.set([]);
            fixture.detectChanges();

            expect(grid(fixture)[1]).toHaveLength(3);
        });

        it('complains about a column that was never declared', () => {
            build();
            host.shown.set(['name', 'nope']);

            expect(() => fixture.detectChanges()).toThrow(/no column named "nope"/);
        });

        it('complains about two columns with the same name', () => {
            @Component({
                imports: [Table, Column, TableCell],
                template: `<table durusuTable [data]="[]">
                    <durusu-column name="same"><td *tableCell>a</td></durusu-column>
                    <durusu-column name="same"><td *tableCell>b</td></durusu-column>
                </table>`,
                changeDetection: ChangeDetectionStrategy.OnPush
            })
            class Duplicated {}

            const duplicated = TestBed.createComponent(Duplicated);

            expect(() => duplicated.detectChanges()).toThrow(
                /more than one column is named "same"/
            );
        });

        it('renders no header when no shown column declares one', () => {
            build();
            host.shown.set(['id']);
            fixture.detectChanges();

            expect(root(fixture).querySelector('thead .duc-table__row')).toBeNull();
            expect(root(fixture).querySelector('tfoot .duc-table__row')).toBeNull();
        });

        it('leaves a cell empty for a column with no template for that section', () => {
            build();
            host.shown.set(['name', 'id']);
            fixture.detectChanges();

            // `id` has a data cell but no header cell.
            expect(grid(fixture)[0]).toEqual(['Name', '']);
        });
    });

    describe('rows', () => {
        // A cell drawn from a template makes its query look through every cell again when next read.
        it('looks a cell template up once, not once for each row', () => {
            build();
            const lookups = vi.spyOn(Column.prototype, 'cellTemplate');

            host.rows.set(people(200));
            fixture.detectChanges();

            expect(rowsOf(fixture)).toHaveLength(200);
            expect(lookups.mock.calls.length).toBeLessThan(20);
            lookups.mockRestore();
        });

        it('follows the data as it changes', () => {
            build();
            host.rows.set(people(5));
            fixture.detectChanges();

            expect(rowsOf(fixture)).toHaveLength(5);
        });

        // Identity is the consumer's to define.
        it('keeps the row elements when tracking by a stable key', () => {
            build();
            host.tracker.set((_index, person) => person.id);
            fixture.detectChanges();
            const before = rowsOf(fixture);

            host.rows.set(people(3).map(person => ({ ...person, name: `${person.name}!` })));
            fixture.detectChanges();

            const after = rowsOf(fixture);
            // The very same elements, not equal-looking ones.
            after.forEach((row, index) => expect(row).toBe(before[index]));
            expect(grid(fixture)[1]?.[0]).toBe('name 0!');
        });

        it('rebuilds the rows when tracking by identity and the objects change', () => {
            build();
            const before = rowsOf(fixture);

            host.rows.set(people(3).map(person => ({ ...person })));
            fixture.detectChanges();

            rowsOf(fixture).forEach((row, index) => expect(row).not.toBe(before[index]));
        });

        it('moves a row element rather than rebuilding it when the order changes', () => {
            build();
            host.tracker.set((_index, person) => person.id);
            fixture.detectChanges();
            const before = rowsOf(fixture);

            host.rows.set([...host.rows()].reverse());
            fixture.detectChanges();

            const after = rowsOf(fixture);
            expect(after[0]).toBe(before[2]);
            expect(after[2]).toBe(before[0]);
        });

        it('takes row classes as a value or as a function', () => {
            build();
            host.rowClass.set('plain');
            fixture.detectChanges();
            expect(required(rowsOf(fixture)[0], 'row').classList).toContain('plain');

            host.rowClass.set((_row, index) => (index % 2 === 0 ? 'even-row' : 'odd-row'));
            fixture.detectChanges();
            const rows = rowsOf(fixture);
            expect(required(rows[0], 'row').classList).toContain('even-row');
            expect(required(rows[1], 'row').classList).toContain('odd-row');
        });

        it('sets the fixed-layout class only when asked', () => {
            build();
            const table = required(root(fixture).querySelector('table'), 'table');
            expect(table.classList).not.toContain('duc-table--fixed-layout');

            host.fixed.set(true);
            fixture.detectChanges();

            expect(table.classList).toContain('duc-table--fixed-layout');
        });
    });

    describe('when there is nothing to show', () => {
        it('shows the empty template instead of rows', () => {
            build();
            host.rows.set([]);
            fixture.detectChanges();

            expect(rowsOf(fixture)).toHaveLength(1);
            expect(text(root(fixture).querySelector('.duc-table__row--no-data'))).toBe(
                'Nothing here'
            );
        });

        it('spans the empty cell across the shown columns', () => {
            build();
            host.rows.set([]);
            fixture.detectChanges();

            expect(
                root(fixture).querySelector('.duc-table__cell--no-data')?.getAttribute('colspan')
            ).toBe('2');
        });

        it('keeps the header and footer while empty', () => {
            build();
            host.rows.set([]);
            fixture.detectChanges();

            expect(grid(fixture)[0]).toEqual(['Name', 'Age']);
            expect(grid(fixture).slice(-1)[0]).toEqual(['Total', '0']);
        });

        it('puts the rows back when data returns', () => {
            build();
            host.rows.set([]);
            fixture.detectChanges();
            host.rows.set(people(2));
            fixture.detectChanges();

            expect(root(fixture).querySelector('.duc-table__row--no-data')).toBeNull();
            expect(rowsOf(fixture)).toHaveLength(2);
        });

        it('renders nothing extra when no empty template was given', () => {
            @Component({
                imports: [Table, Column, TableCell],
                template: `<table durusuTable [data]="rows()">
                    <durusu-column name="a"><td *tableCell>x</td></durusu-column>
                </table>`,
                changeDetection: ChangeDetectionStrategy.OnPush
            })
            class Bare {
                readonly rows = signal<unknown[]>([]);
            }

            const bare = TestBed.createComponent(Bare);
            bare.detectChanges();

            expect(root(bare).querySelectorAll('tbody tr')).toHaveLength(0);
            bare.destroy();
        });
    });

    describe('without a native table element', () => {
        @Component({
            imports: [Table, Column, TableCell, TableHeaderCell],
            template: `<durusu-table [data]="rows()" [columns]="['name']">
                <durusu-column name="name">
                    <th *tableHeaderCell>Name</th>
                    <td *tableCell="let person">{{ person.name }}</td>
                </durusu-column>
            </durusu-table>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Flex {
            readonly rows = signal(people(2));
        }

        it('renders rows and cells as elements, with the same roles', () => {
            const flex = TestBed.createComponent(Flex);
            flex.detectChanges();

            expect(root(flex).querySelectorAll('.duc-table__row')).toHaveLength(3);
            expect(root(flex).querySelector('durusu-table')?.getAttribute('role')).toBe('table');
            expect(root(flex).querySelector('.duc-table__cell')?.getAttribute('role')).toBe(
                'columnheader'
            );
            expect(root(flex).querySelector('thead')).toBeNull();
            flex.destroy();
        });
    });

    describe('reporting renders', () => {
        it('says how many rows were rendered, after they are in the document', async () => {
            build();
            await fixture.whenStable();

            expect(host.renders.slice(-1)[0]).toBe(3);

            host.rows.set(people(7));
            fixture.detectChanges();
            await fixture.whenStable();

            expect(host.renders.slice(-1)[0]).toBe(7);
        });

        it('reports an empty set too', async () => {
            build();
            host.rows.set([]);
            fixture.detectChanges();
            await fixture.whenStable();

            expect(host.renders.slice(-1)[0]).toBe(0);
        });
    });
});

interface Member {
    id: number;
    name: string;
    team: string;
    age: number | null;
}

const MEMBERS: Member[] = [
    { id: 1, name: 'Zoë Ödegaard', team: 'Design', age: 34 },
    { id: 2, name: 'ada', team: 'Platform', age: 28 },
    { id: 3, name: 'Bram', team: 'Design', age: null },
    { id: 4, name: 'Item 10', team: 'Ops', age: 41 },
    { id: 5, name: 'Item 2', team: 'Ops', age: 28 }
];

describe('tableView', () => {
    const names = (view: TableView<Member>) => view.rows().map(member => member.name);

    it('filters by any value, ignoring case and accents', () => {
        const view = tableView({ data: signal(MEMBERS) });
        view.filter.set('ODE');
        expect(names(view)).toEqual(['Zoë Ödegaard']);
        view.filter.set('28');
        expect(names(view)).toEqual(['ada', 'Item 2']);
        view.filter.set('  ');
        expect(view.total()).toBe(5);
    });

    it('filters a syllable by its whole, and an accent written on its own', () => {
        const names = ['\uAC01', '\uAC00', 'Zoe\u0301'];
        const view = tableView({ data: signal(names.map(name => ({ name }))) });
        view.filter.set('\uAC00');
        expect(view.total()).toBe(1);
        view.filter.set('zo\u00E9');
        expect(view.total()).toBe(1);
    });

    it('filters by the columns named, and by a function of the row', () => {
        const view = tableView({ data: signal(MEMBERS), filterBy: ['team'] });
        view.filter.set('design');
        expect(names(view)).toEqual(['Zoë Ödegaard', 'Bram']);
        view.where.set(member => member.age !== null);
        expect(names(view)).toEqual(['Zoë Ödegaard']);
        view.clearFilters();
        expect(view.total()).toBe(5);
    });

    it('sorts text in the locale’s order, numbers in it by size, empty values last', () => {
        const view = tableView({
            data: signal(MEMBERS),
            sort: { active: 'name', direction: 'asc' }
        });
        expect(names(view)).toEqual(['ada', 'Bram', 'Item 2', 'Item 10', 'Zoë Ödegaard']);
        view.sort.set({ active: 'age', direction: 'desc' });
        expect(view.rows().map(member => member.age)).toEqual([41, 34, 28, 28, null]);
        view.sort.set({ active: 'age', direction: 'asc' });
        // Equal values keep their order: a stable sort.
        expect(view.rows().map(member => member.id)).toEqual([2, 5, 1, 4, 3]);
        view.sort.set(NO_SORT);
        expect(view.rows().map(member => member.id)).toEqual([1, 2, 3, 4, 5]);
    });

    it('sorts by an accessor of your own', () => {
        const view = tableView({
            data: signal(MEMBERS),
            sortBy: { name: (member: Member) => member.name.length },
            sort: { active: 'name', direction: 'asc' }
        });
        expect(names(view)[0]).toBe('ada');
        expect(names(view).slice(-1)[0]).toBe('Zoë Ödegaard');
    });

    it('pages, and goes back to the first page as the sort, filter or size changes', () => {
        const data = signal(MEMBERS);
        const view = tableView({ data, pageSize: 2 });
        expect([view.total(), view.pageCount(), names(view)]).toEqual([
            5,
            3,
            ['Zoë Ödegaard', 'ada']
        ]);
        view.pageIndex.set(2);
        expect([view.offset(), names(view)]).toEqual([4, ['Item 2']]);
        view.filter.set('i');
        expect(view.page()).toBe(0);
        view.pageIndex.set(9);
        // Past the last page: the last.
        expect(view.page()).toBe(view.pageCount() - 1);
        view.setPage({ pageIndex: 0, pageSize: 0 });
        expect(view.pageCount()).toBe(1);
    });

    it('follows the data', () => {
        const data = signal<Member[] | null>(MEMBERS.slice(0, 2));
        const view = tableView({ data });
        expect(view.total()).toBe(2);
        data.set(null);
        expect(view.total()).toBe(0);
    });

    it('selects all of the page, or all the filter keeps', () => {
        const page = tableView({ data: signal(MEMBERS), pageSize: 2 });
        expect(page.selectAllRows()).toHaveLength(2);
        const all = tableView({ data: signal(MEMBERS), pageSize: 2, selectAll: 'filtered' });
        expect(all.selectAllRows()).toHaveLength(5);
        expect(
            tableView({
                data: signal(MEMBERS),
                selection: 'single'
            }).selection.isMultipleSelection()
        ).toBe(false);
    });
});

/** The table itself, inside the host. */
const tableIn = (fixture: ComponentFixture<unknown>) =>
    required(root(fixture).querySelector<HTMLElement>('table'), 'the table');

const ANIMATIONS_OFF: Provider = {
    provide: MotionService,
    useValue: { animationsDisabled: () => true, state: () => 'disabled', disabled: () => true }
};

@Component({
    imports: [TableModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-column-picker [for]="table" />
        <table
            durusuTable
            tableSort
            #table="durusuTable"
            [view]="view"
            [resizableColumns]="resizable()"
            [(columnWidths)]="widths"
            [(columns)]="columns"
            (columnResize)="resizes.push($event)"
        >
            <durusu-select-column [rowLabel]="rowLabel" />
            <durusu-text-column name="name" />
            <durusu-column name="age" align="end" [minWidth]="60" [maxWidth]="120">
                <th *tableHeaderCell tableSortHeader>Age</th>
                <td *tableCell="let member">{{ member.age }}</td>
            </durusu-column>
            <durusu-column name="id" label="Number" [resizable]="false">
                <th *tableHeaderCell>#</th>
                <td *tableCell="let member">{{ member.id }}</td>
            </durusu-column>
        </table>
    `
})
class ViewHost {
    readonly table = viewChild.required<Table<Member>>('table');
    readonly view = tableView({ data: signal(MEMBERS), pageSize: 2 });
    readonly resizable = signal(true);
    readonly widths = signal<Readonly<Record<string, number>>>({});
    readonly columns = signal<readonly string[]>([]);
    readonly resizes: ColumnResizeEvent[] = [];
    readonly rowLabel = (member: Member) => `Select ${member.name}`;
}

function mount<T>(component: new () => T): { fixture: ComponentFixture<T>; host: T } {
    TestBed.configureTestingModule({ imports: [component], providers: [ANIMATIONS_OFF] });
    const fixture = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    TestBed.tick();
    return { fixture, host: fixture.componentInstance };
}

function settle(fixture: ComponentFixture<unknown>): void {
    fixture.detectChanges();
    TestBed.tick();
}

/** The header cells' text, a sort button's description aside. */
const headers = (fixture: ComponentFixture<unknown>) =>
    Array.from(root(fixture).querySelectorAll('thead th')).map(cell =>
        text(cell).replace(/Sort$/, '')
    );

/** The text of one column's cells, in the body. */
const columnText = (fixture: ComponentFixture<unknown>, column: string) =>
    Array.from(root(fixture).querySelectorAll(`tbody td.duc-column-${column}`)).map(cell =>
        text(cell)
    );

describe('Table with a view', () => {
    afterEach(() => {
        for (const element of Array.from(document.body.children)) element.remove();
    });

    it('shows the page, and counts every row for assistive technology', () => {
        const { fixture } = mount(ViewHost);
        expect(columnText(fixture, 'name')).toEqual(['Zoë Ödegaard', 'ada']);
        const table = tableIn(fixture);
        // The header, the five members.
        expect(table.getAttribute('aria-rowcount')).toBe('6');
        expect(rowsOf(fixture)[0]?.getAttribute('aria-rowindex')).toBe('2');
    });

    it('a page on: the rows, and their positions among all of them', () => {
        const { fixture, host } = mount(ViewHost);
        host.view.pageIndex.set(1);
        settle(fixture);
        expect(columnText(fixture, 'name')).toEqual(['Bram', 'Item 10']);
        expect(rowsOf(fixture)[0]?.getAttribute('aria-rowindex')).toBe('4');
    });

    it('sorts by a header press, in the view, and goes back to the first page', () => {
        const { fixture, host } = mount(ViewHost);
        host.view.pageIndex.set(1);
        settle(fixture);
        const button = required(root(fixture).querySelector<HTMLButtonElement>('thead th button'));
        button.click();
        settle(fixture);
        expect(host.view.sort()).toEqual({ active: 'age', direction: 'asc' });
        expect(host.view.page()).toBe(0);
        expect(columnText(fixture, 'age')).toEqual(['28', '28']);
        const sorted = root(fixture).querySelector('th[aria-sort]:not([aria-sort="none"])');
        expect(sorted?.getAttribute('aria-sort')).toBe('ascending');
    });

    it('selects in the view’s selection; select-all covers the page', () => {
        const { fixture, host } = mount(ViewHost);
        const selectAll = required(
            root(fixture).querySelector<HTMLInputElement>('.duc-table__select-all input')
        );
        selectAll.click();
        settle(fixture);
        expect(host.view.selection.selected().map(member => member.id)).toEqual([1, 2]);
        expect(
            rowsOf(fixture).every(row => row.classList.contains('duc-table__row--selected'))
        ).toBe(true);
    });

    it('stripes rows by their index, whatever row the page starts on', () => {
        const { fixture } = mount(ViewHost);
        expect(
            rowsOf(fixture).map(row => row.classList.contains('duc-table__row--alternate'))
        ).toEqual([false, true]);
    });
});

describe('resizing columns', () => {
    afterEach(() => {
        for (const element of Array.from(document.body.children)) element.remove();
    });

    const handle = (fixture: ComponentFixture<unknown>, column: string) =>
        required(
            root(fixture).querySelector<HTMLElement>(
                `thead th.duc-column-${column} .duc-table__resize-handle`
            ),
            `${column}'s handle`
        );
    const header = (fixture: ComponentFixture<unknown>, column: string) =>
        required(root(fixture).querySelector<HTMLElement>(`thead th.duc-column-${column}`));
    const press = (target: HTMLElement, key: string, init: KeyboardEventInit = {}) => {
        const event = new KeyboardEvent('keydown', {
            key,
            bubbles: true,
            cancelable: true,
            ...init
        });
        target.dispatchEvent(event);
        return event;
    };

    it('puts a named separator at the end of each resizable header, none where it may not', () => {
        const { fixture } = mount(ViewHost);
        const name = handle(fixture, 'name');
        expect(name.getAttribute('role')).toBe('separator');
        expect(name.getAttribute('aria-orientation')).toBe('vertical');
        expect(name.getAttribute('aria-label')).toBe('Resize Name column');
        expect(name.tabIndex).toBe(0);
        expect(handle(fixture, 'age').getAttribute('aria-valuemax')).toBe('120');
        expect(
            root(fixture).querySelector('th.duc-column-id .duc-table__resize-handle')
        ).toBeNull();
        expect(
            root(fixture).querySelector('th.duc-column-select .duc-table__resize-handle')
        ).toBeNull();
    });

    it('the arrows widen and narrow it, within its limits; Delete gives it back', () => {
        const { fixture, host } = mount(ViewHost);
        const age = handle(fixture, 'age');
        expect(press(age, 'ArrowRight').defaultPrevented).toBe(true);
        settle(fixture);
        // jsdom lays nothing out: from 0, as far as the minimum.
        expect(host.widths()).toEqual({ age: 60 });
        expect(header(fixture, 'age').style.width).toBe('60px');
        press(age, 'ArrowRight', { shiftKey: true });
        press(age, 'ArrowRight', { shiftKey: true });
        settle(fixture);
        expect(host.widths()).toEqual({ age: 120 });
        expect(handle(fixture, 'age').getAttribute('aria-valuenow')).toBe('120');
        expect(handle(fixture, 'age').getAttribute('aria-valuetext')).toBe('120 pixels');
        press(age, 'Delete');
        settle(fixture);
        expect(host.widths()).toEqual({});
        expect(header(fixture, 'age').style.width).toBe('');
        expect(host.resizes.slice(-1)[0]).toEqual({ column: 'age', width: null });
    });

    it('leaves an arrow with a modifier to the browser, as Alt+Left goes back', () => {
        const { fixture, host } = mount(ViewHost);
        for (const init of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) {
            const event = press(handle(fixture, 'age'), 'ArrowLeft', init);
            expect(event.defaultPrevented).toBe(false);
        }
        settle(fixture);
        expect(host.widths()).toEqual({});
    });

    it('follows the pointer from the edge, and reports once it lets go', () => {
        const { fixture, host } = mount(ViewHost);
        const name = handle(fixture, 'name');
        const pointer = (type: string, clientX: number) =>
            name.dispatchEvent(
                new MouseEvent(type, { button: 0, clientX, bubbles: true, cancelable: true })
            );
        pointer('pointerdown', 100);
        settle(fixture);
        expect(tableIn(fixture).classList).toContain('duc-table--resizing');
        pointer('pointermove', 250);
        pointer('pointermove', 300);
        expect(host.resizes).toEqual([]);
        pointer('pointerup', 300);
        settle(fixture);
        expect(host.widths()).toEqual({ name: 200 });
        expect(host.resizes).toEqual([{ column: 'name', width: 200 }]);
        expect(tableIn(fixture).classList).not.toContain('duc-table--resizing');
    });

    it('applies widths given back, and takes the handles away when it may not resize', () => {
        const { fixture, host } = mount(ViewHost);
        host.widths.set({ name: 180 });
        settle(fixture);
        expect(header(fixture, 'name').style.width).toBe('180px');
        host.resizable.set(false);
        settle(fixture);
        expect(root(fixture).querySelector('.duc-table__resize-handle')).toBeNull();
    });
});

describe('the column picker', () => {
    afterEach(() => {
        for (const element of Array.from(document.body.children)) element.remove();
    });

    function open(fixture: ComponentFixture<unknown>): HTMLElement[] {
        required(document.querySelector<HTMLButtonElement>('.duc-column-picker__trigger')).click();
        settle(fixture);
        return Array.from(document.querySelectorAll<HTMLElement>('.duc-column-picker__item'));
    }
    const label = (item: Element) => text(item.querySelector('durusu-checkbox'));
    const box = (item: Element) => required(item.querySelector<HTMLInputElement>('input'));

    it('lists every column, shown ones first, by their labels', () => {
        const { fixture } = mount(ViewHost);
        const items = open(fixture);
        expect(items.map(label)).toEqual(['Select', 'Name', 'Age', 'Number']);
        // The select column cannot be hidden.
        expect(box(items[0] as HTMLElement).disabled).toBe(true);
        expect(box(items[1] as HTMLElement).checked).toBe(true);
    });

    it('hides and shows a column, writing the table’s columns', () => {
        const { fixture, host } = mount(ViewHost);
        let items = open(fixture);
        box(items[2] as HTMLElement).click();
        settle(fixture);
        expect(host.columns()).toEqual(['select', 'name', 'id']);
        expect(headers(fixture)).toEqual(['', 'Name', '#']);
        items = Array.from(document.querySelectorAll<HTMLElement>('.duc-column-picker__item'));
        // Hidden ones last, unchecked; back where it was declared.
        expect(items.map(label)).toEqual(['Select', 'Name', 'Number', 'Age']);
        box(items[3] as HTMLElement).click();
        settle(fixture);
        expect(host.columns()).toEqual(['select', 'name', 'age', 'id']);
    });

    it('keeps focus on a column as hiding it moves its row', () => {
        const { fixture } = mount(ViewHost);
        const name = () =>
            required(
                document.querySelector<HTMLElement>('.duc-column-picker__item[data-column="name"]')
            );
        open(fixture);
        box(name()).focus();
        box(name()).click();
        settle(fixture);
        expect(document.activeElement).toBe(box(name()));
        expect(name().nextElementSibling).toBeNull();
    });

    it('moves a column up and down, and resets', () => {
        const { fixture, host } = mount(ViewHost);
        const items = open(fixture);
        required(items[3]?.querySelector<HTMLButtonElement>('.duc-column-picker__up')).click();
        settle(fixture);
        expect(host.columns()).toEqual(['select', 'name', 'id', 'age']);
        expect(
            required(
                items[1]?.querySelector<HTMLButtonElement>('.duc-column-picker__up')
            ).getAttribute('aria-label')
        ).toBe('Move Name up');
        required(
            Array.from(
                document.querySelectorAll<HTMLButtonElement>('.duc-column-picker__footer button')
            )[0]
        ).click();
        settle(fixture);
        expect(host.columns()).toEqual([]);
        expect(headers(fixture)).toEqual(['', 'Name', 'Age', '#']);
    });
});

@Component({
    imports: [TableModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="scroller" style="height: 480px; overflow: auto">
            <table durusuTable virtual striped [data]="rows" [itemSize]="40" [buffer]="2">
                <durusu-text-column name="name" />
            </table>
        </div>
    `
})
class VirtualHost {
    readonly rows = people(1000);
}

describe('virtual rows', () => {
    afterEach(() => {
        for (const element of Array.from(document.body.children)) element.remove();
    });

    it('renders the rows in view and a few more, the rest as space, counting them all', async () => {
        const { fixture } = mount(VirtualHost);
        const scroller = required(document.querySelector<HTMLElement>('.scroller'));
        Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 480 });
        scroller.dispatchEvent(new Event('scroll'));
        await new Promise(resolve => setTimeout(resolve, 40));
        settle(fixture);
        const rows = rowsOf(fixture, 'tbody tr.duc-table__row--body');
        // Twelve in view, two either side.
        expect(rows).toHaveLength(16);
        expect(tableIn(fixture).getAttribute('aria-rowcount')).toBe('1001');
        expect(rows[0]?.getAttribute('aria-rowindex')).toBe('2');
        const after = required(
            root(fixture).querySelector<HTMLElement>('.duc-table__spacer--after td')
        );
        expect(after.style.height).toBe(`${(1000 - 16) * 40}px`);
        expect(root(fixture).querySelector('.duc-table__spacer')?.getAttribute('aria-hidden')).toBe(
            'true'
        );
    });

    it('moves the window as the container scrolls; the rows keep their positions and stripes', async () => {
        const { fixture } = mount(VirtualHost);
        const scroller = required(document.querySelector<HTMLElement>('.scroller'));
        Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 480 });
        const before = required(
            root(fixture).querySelector<HTMLElement>('.duc-table__spacer--before')
        );
        // Scrolled by 101 rows: the rows' top is that far above the container's.
        vi.spyOn(before, 'getBoundingClientRect').mockReturnValue({ top: -4040 } as DOMRect);
        scroller.dispatchEvent(new Event('scroll'));
        await new Promise(resolve => setTimeout(resolve, 40));
        settle(fixture);
        const rows = rowsOf(fixture, 'tbody tr.duc-table__row--body');
        expect(text(rows[0])).toBe('name 99');
        expect(rows[0]?.getAttribute('aria-rowindex')).toBe('101');
        expect(rows[0]?.classList).toContain('duc-table__row--alternate');
        expect(required(before.querySelector<HTMLElement>('td')).style.height).toBe(`${99 * 40}px`);
    });
});

describe('TableModule', () => {
    afterEach(() => document.body.replaceChildren());

    it('brings the table, its columns, rows, sort and reorder', () => {
        @Component({
            imports: [TableModule],
            template: `
                <durusu-table [data]="rows" tableSort tableRowReorder>
                    <durusu-text-column name="name" />
                    <durusu-column name="age">
                        <div *tableHeaderCell tableSortHeader="age">Age</div>
                        <div *tableCell="let person">{{ person.age }}</div>
                    </durusu-column>
                    <durusu-header-row />
                    <durusu-row />
                </durusu-table>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class ModuleHost {
            readonly rows = people(2);
        }
        const fixture = TestBed.createComponent(ModuleHost);
        fixture.detectChanges();

        expect(grid(fixture).slice(1)).toEqual([
            ['name 0', '20'],
            ['name 1', '21']
        ]);
        const [name, age] = grid(fixture)[0] ?? [];
        expect(name).toBe('Name');
        expect(age).toMatch(/^Age/);
        expect(root(fixture).querySelector('.duc-table-sort-header')).not.toBeNull();
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the table stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./table.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    // A slot whose name is no token has no fallback: the property silently drops.
    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-table-[a-z0-9-]+\)/);
    });

    it("names tokens after the CSS properties they set, from the spec's system values", () => {
        for (const reference of [
            'var(--duc-table-background-color, var(--durusu-sys-surface))',
            'var(--duc-table-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-table-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-table-header-background-color, var(--durusu-sys-surface-subtle))',
            'var(--duc-table-header-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-table-header-font, var(--durusu-sys-font-weight-semibold) var(--durusu-sys-label-medium-font-size)/var(--durusu-sys-label-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-table-header-font, var(--durusu-sys-font-weight-semibold) var(--durusu-sys-label-medium-font-size)/var(--durusu-sys-label-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-table-sorted-header-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-table-header-height, 2.5rem)',
            'var(--duc-table-row-height, 2.5rem)',
            'var(--duc-table-cell-padding-inline, 12px)',
            'var(--duc-table-cell-padding-block, 4px)',
            'var(--duc-table-select-cell-width, 2.5rem)',
            'var(--duc-table-container-footer-padding-inline, 12px)',
            'var(--duc-table-border-width, 1px)',
            'var(--duc-table-border-color, var(--durusu-sys-outline-subtle))',
            'var(--duc-table-stripe-background-color, var(--durusu-sys-surface-subtle))',
            'var(--duc-table-hover-state-layer-color, var(--durusu-sys-on-surface))',
            'var(--duc-table-hover-state-layer-opacity, var(--durusu-sys-opacity-hover))',
            'var(--duc-table-selected-state-layer-color, var(--durusu-sys-primary))',
            'var(--duc-table-selected-state-layer-opacity, var(--durusu-sys-opacity-hover))',
            'var(--duc-table-sticky-header-elevation-shadow, var(--durusu-sys-elevation-2))',
            'var(--duc-table-sort-indicator-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-table-transition-duration, var(--durusu-sys-duration-150))',
            'var(--duc-table-container-border-color, var(--durusu-sys-outline-subtle))',
            'var(--duc-table-container-border-radius, var(--durusu-sys-radius-xl))',
            'var(--duc-table-placeholder-background-color, var(--durusu-sys-surface-strong))',
            'var(--duc-focus-ring-color, var(--durusu-sys-primary))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('sizes the header and the rows from their tokens alone', () => {
        expect(css).toContain('block-size: var(--duc-table-header-height');
        expect(css).toContain('var(--duc-table-row-height,');
        expect(css).not.toContain('density');
    });

    it('has one row height: no size modifier and no other row height token', () => {
        expect(css).not.toContain('row-block-size');
        expect(css).not.toContain('row-height-small');
        expect(css).not.toContain('small-row-height');
        expect(css).not.toContain('large-row-height');
    });

    it('draws no rule between columns', () => {
        expect(css).not.toContain('duc-table--grid');
    });

    it('gives end-aligned figures tabular digits', () => {
        expect(css).toMatch(
            /\.duc-table__cell--align-end \{[^}]*font-variant-numeric: tabular-nums/
        );
    });
});

describe('table overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;
    // The table's theme alone: compiling the whole index once per name is slow.
    const themeOnly = (body: string) =>
        compileString(`@use 'table/table-theme' as table;\n${body}`, options).css;

    it('writes a known token as its hook', () => {
        expect(
            themed(`.t { @include durusu.table-overrides((header-background-color: red)); }`)
        ).toContain('--duc-table-header-background-color: red');
    });

    // Many compiles, one per name: more than the default five seconds under load.
    it('fails the build on an unknown token', () => {
        for (const unknown of ['row-color', 'grid-line-color', 'header-type']) {
            expect(() => themeOnly(`@include table.overrides((${unknown}: 0));`), unknown).toThrow(
                /\[durusu-table\]/
            );
        }
    }, 30_000);
});
