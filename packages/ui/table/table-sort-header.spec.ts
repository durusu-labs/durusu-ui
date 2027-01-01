import { ChangeDetectionStrategy, Component, ErrorHandler, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { NO_SORT, SortDirection, SortState } from '@durusu/base/table';
import { TableSort, TableSortHeader } from './table-sort-header';
import { TableCell, Column, TableHeaderCell } from './table-column';
import { Table } from './table';

interface Person {
    name: string;
    age: number;
}

@Component({
    imports: [Table, Column, TableCell, TableHeaderCell, TableSort, TableSortHeader],
    template: `
        <table
            durusuTable
            tableSort
            [data]="rows"
            [sort]="sort()"
            [sortStart]="start()"
            [sortClearDisabled]="clearDisabled()"
            [sortDisabled]="allDisabled()"
            (sortChange)="changes.push($event); sort.set($event)"
        >
            <durusu-column name="name">
                <th *tableHeaderCell tableSortHeader [disabled]="nameDisabled()">Name</th>
                <td *tableCell="let person of rows">{{ person.name }}</td>
            </durusu-column>
            <durusu-column name="age">
                <th
                    *tableHeaderCell
                    [tableSortHeader]="ageId()"
                    start="desc"
                    sortLabel="Sort by age"
                >
                    Age
                </th>
                <td *tableCell="let person of rows">{{ person.age }}</td>
            </durusu-column>
        </table>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class SortHost {
    readonly rows: Person[] = [{ name: 'Ada', age: 36 }];
    readonly sort = signal<SortState>(NO_SORT);
    readonly start = signal<SortDirection>('asc');
    readonly clearDisabled = signal(false);
    readonly allDisabled = signal(false);
    readonly nameDisabled = signal(false);
    readonly ageId = signal('');
    readonly changes: SortState[] = [];
}

function setup(): ComponentFixture<SortHost> {
    const fixture = TestBed.createComponent(SortHost);
    fixture.detectChanges();
    return fixture;
}

const root = (fixture: ComponentFixture<unknown>) => fixture.nativeElement as HTMLElement;
const headers = (fixture: ComponentFixture<unknown>) =>
    Array.from(root(fixture).querySelectorAll<HTMLElement>('thead th'));
const header = (fixture: ComponentFixture<unknown>, index: number): HTMLElement => {
    const found = headers(fixture)[index];
    if (!found) throw Error(`no header ${index}`);
    return found;
};
const button = (fixture: ComponentFixture<unknown>, index: number) =>
    header(fixture, index).querySelector<HTMLButtonElement>('button.duc-table-sort-header__button');
const press = (fixture: ComponentFixture<unknown>, index: number) => {
    const found = button(fixture, index);
    if (!found) throw Error(`no button in header ${index}`);
    found.click();
    fixture.detectChanges();
};

/** Errors Angular reports rather than throws, as from an after-render effect. */
function reportedErrors(): string[] {
    const errors: string[] = [];
    TestBed.configureTestingModule({
        providers: [
            {
                provide: ErrorHandler,
                useValue: { handleError: (error: unknown) => errors.push(String(error)) }
            }
        ]
    });
    return errors;
}

describe('TableSortHeader', () => {
    it('puts a real button inside the cell, which keeps aria-sort', () => {
        const fixture = setup();
        const control = button(fixture, 0);
        expect(control?.type).toBe('button');
        expect(control?.textContent).toContain('Name');
        expect(header(fixture, 0).getAttribute('aria-sort')).toBe('none');
        expect(header(fixture, 0).hasAttribute('tabindex')).toBe(false);
    });

    it('describes the action, by default and as given, with an id per header', () => {
        const fixture = setup();
        const describedBy = [0, 1].map(
            index => button(fixture, index)?.getAttribute('aria-describedby') ?? ''
        );
        expect(describedBy[0]).not.toBe(describedBy[1]);
        const description = (id: string) =>
            root(fixture).querySelector(`#${id}`)?.textContent?.trim();
        expect(description(describedBy[0] ?? '')).toBe('Sort');
        expect(description(describedBy[1] ?? '')).toBe('Sort by age');
    });

    it('asks for the next direction, with the sort and the header options', () => {
        const fixture = setup();
        press(fixture, 0);
        press(fixture, 0);
        press(fixture, 0);
        expect(fixture.componentInstance.changes).toEqual([
            { active: 'name', direction: 'asc' },
            { active: 'name', direction: 'desc' },
            NO_SORT
        ]);
        press(fixture, 1);
        expect(fixture.componentInstance.changes.slice(-1)[0]).toEqual({
            active: 'age',
            direction: 'desc'
        });
    });

    it('follows the sort-level start and clearDisabled', () => {
        const fixture = setup();
        fixture.componentInstance.start.set('desc');
        fixture.componentInstance.clearDisabled.set(true);
        fixture.detectChanges();
        press(fixture, 0);
        press(fixture, 0);
        press(fixture, 0);
        expect(fixture.componentInstance.changes.map(change => change.direction)).toEqual([
            'desc',
            'asc',
            'desc'
        ]);
    });

    it('reports the direction on the cell and marks the sorted indicator', () => {
        const fixture = setup();
        fixture.componentInstance.sort.set({ active: 'name', direction: 'desc' });
        fixture.detectChanges();
        expect(header(fixture, 0).getAttribute('aria-sort')).toBe('descending');
        expect(header(fixture, 0).classList).toContain('duc-table-sort-header--sorted');
        const indicator = header(fixture, 0).querySelector('.duc-table-sort-header__indicator');
        expect(indicator?.classList).toContain('duc-table-sort-header__indicator--descending');
        expect(header(fixture, 1).getAttribute('aria-sort')).toBe('none');
    });

    it('puts an arrow in every sortable header, shown in full on the sorted one', () => {
        const fixture = setup();
        expect(
            headers(fixture).map(
                cell => cell.querySelector('.duc-table-sort-header__arrow') !== null
            )
        ).toEqual([true, true]);
        fixture.componentInstance.sort.set({ active: 'name', direction: 'asc' });
        fixture.detectChanges();
        expect(
            headers(fixture).map(cell => cell.classList.contains('duc-table-sort-header--sorted'))
        ).toEqual([true, false]);
    });

    it('drops the button when disabled, and reports a sorted direction only', () => {
        const fixture = setup();
        fixture.componentInstance.nameDisabled.set(true);
        fixture.detectChanges();
        expect(button(fixture, 0)).toBeNull();
        expect(header(fixture, 0).textContent).toContain('Name');
        expect(header(fixture, 0).hasAttribute('aria-sort')).toBe(false);
        expect(header(fixture, 0).querySelector('.duc-table-sort-header__indicator')).toBeNull();
        fixture.componentInstance.sort.set({ active: 'name', direction: 'asc' });
        fixture.detectChanges();
        expect(header(fixture, 0).getAttribute('aria-sort')).toBe('ascending');
        expect(
            header(fixture, 0).querySelector('.duc-table-sort-header__indicator')
        ).not.toBeNull();
    });

    it('turns off every header when the sort is disabled', () => {
        const fixture = setup();
        fixture.componentInstance.allDisabled.set(true);
        fixture.detectChanges();
        expect([button(fixture, 0), button(fixture, 1)]).toEqual([null, null]);
    });

    it('takes its name from its column, or its own, and re-registers when that changes', () => {
        const fixture = setup();
        fixture.componentInstance.ageId.set('years');
        fixture.detectChanges();
        press(fixture, 1);
        expect(fixture.componentInstance.changes.slice(-1)[0]?.active).toBe('years');
        // Its old name is free again: another rename to it is accepted.
        fixture.componentInstance.ageId.set('');
        fixture.detectChanges();
        press(fixture, 1);
        expect(fixture.componentInstance.changes.slice(-1)[0]?.active).toBe('age');
    });

    it('lets two headers swap names in one change', () => {
        @Component({
            imports: [Table, Column, TableHeaderCell, TableSort, TableSortHeader],
            template: `
                <table durusuTable tableSort [data]="[]" (sortChange)="last = $event">
                    <durusu-column name="a"
                        ><th *tableHeaderCell [tableSortHeader]="ids()[0]">A</th></durusu-column
                    >
                    <durusu-column name="b"
                        ><th *tableHeaderCell [tableSortHeader]="ids()[1]">B</th></durusu-column
                    >
                </table>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Swap {
            readonly ids = signal<readonly [string, string]>(['p', 'q']);
            last: SortState = NO_SORT;
        }
        const errors = reportedErrors();
        const fixture = TestBed.createComponent(Swap);
        fixture.detectChanges();
        fixture.componentInstance.ids.set(['q', 'p']);
        fixture.detectChanges();
        expect(errors).toEqual([]);
        press(fixture, 0);
        expect(fixture.componentInstance.last.active).toBe('q');
        // Each still holds its name: both taking one is reported.
        fixture.componentInstance.ids.set(['q', 'q']);
        fixture.detectChanges();
        expect(errors.join()).toMatch(/more than one sort header is named "q"/);
    });

    it('reports two headers with one name, once they have settled', () => {
        const errors = reportedErrors();
        const fixture = TestBed.createComponent(SortHost);
        fixture.componentInstance.ageId.set('name');
        fixture.detectChanges();
        expect(errors.join()).toMatch(/more than one sort header is named "name"/);
    });

    it('complains about a header outside a sort', () => {
        @Component({
            imports: [TableSortHeader],
            template: `<table>
                <tr>
                    <th tableSortHeader="x">X</th>
                </tr>
            </table>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Orphan {}
        expect(() => TestBed.createComponent(Orphan).detectChanges()).toThrow(
            /inside an element that carries `tableSort`/
        );
    });

    it('complains about an invalid direction', () => {
        const fixture = setup();
        fixture.componentInstance.sort.set({ active: 'name', direction: 'up' as SortDirection });
        expect(() => fixture.detectChanges()).toThrow(/"up" is not a sort direction/);
    });

    it('takes a projected icon in place of the arrow', () => {
        @Component({
            imports: [Table, Column, TableHeaderCell, TableSort, TableSortHeader],
            template: `
                <table durusuTable tableSort [data]="[]">
                    <durusu-column name="a">
                        <th *tableHeaderCell tableSortHeader>
                            A <svg tableSortIcon class="mine"></svg>
                        </th>
                    </durusu-column>
                </table>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Icon {}
        const fixture = TestBed.createComponent(Icon);
        fixture.detectChanges();
        const indicator = root(fixture).querySelector('.duc-table-sort-header__indicator');
        expect(indicator?.querySelector('.mine')).not.toBeNull();
        expect(indicator?.querySelector('.duc-table-sort-header__arrow')).toBeNull();
    });
});
