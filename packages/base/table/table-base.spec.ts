import { NgTemplateOutlet } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    Directive,
    TemplateRef,
    forwardRef,
    input,
    signal
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TableBase, TableTemplate } from './table-base';
import { TableColumnBase } from './table-column-base';
import { TableSectionRowBase } from './table-row-base';
import { advanceSort, ariaSortOf, NO_SORT } from './table-sort';
import { endOffsets, startOffsets, stickyEdges } from './table-sticky';
import { CellContext, ColumnAlign, TABLE_HOST } from './table-types';
import { tableView } from './table-view';

interface City {
    name: string;
    people: number;
}

const CITIES: City[] = [
    { name: 'Nairobi', people: 4_400_000 },
    { name: 'Mombasa', people: 1_200_000 },
    { name: 'Kisumu', people: 400_000 }
];

/** Column made of the base alone, with templates handed in. */
@Directive({ selector: '[durusuGridColumn]' })
class GridColumn extends TableColumnBase<City> {
    protected readonly _errorName = 'a grid column';
    readonly name = input.required<string>();
    readonly align = input<ColumnAlign>('start');
    readonly head = input<TemplateRef<unknown>>();
    readonly cell = input<TemplateRef<CellContext<City>>>();

    headerTemplate(): TemplateRef<unknown> | null {
        return this.head() ?? null;
    }

    cellTemplate(): TemplateRef<CellContext<City>> | null {
        return this.cell() ?? null;
    }

    footerTemplate(): TemplateRef<unknown> | null {
        return null;
    }
}

@Directive({ selector: '[durusuGridHeaderRow]' })
class GridHeaderRow extends TableSectionRowBase {
    readonly section = 'header' as const;
}

/** Table made of the base alone: its own block, its own template, no styles. */
@Component({
    selector: 'durusu-grid',
    imports: [NgTemplateOutlet],
    template: `
        @if (_hasHeader()) {
            @for (row of _headerRows(); track $index) {
                <div [class]="_sectionRowClasses(row, 'header')" role="row">
                    @for (column of row.columns; track column.name()) {
                        <ng-container [ngTemplateOutlet]="column.headerTemplate()" />
                    }
                </div>
            }
        }
        @for (view of _bodyViews(); track view.context.$implicit) {
            <div
                [class]="_bodyRowClasses(view)"
                role="row"
                [attr.aria-rowindex]="_ariaRowIndex('body', view.context.index)"
            >
                @for (column of view.columns; track column.name()) {
                    <ng-container
                        [ngTemplateOutlet]="column.cellTemplate()"
                        [ngTemplateOutletContext]="view.context"
                    />
                }
            </div>
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'my-grid' },
    providers: [{ provide: TABLE_HOST, useExisting: forwardRef(() => Grid) }]
})
class Grid extends TableBase<City> {
    protected readonly _block = 'my-grid';
    protected readonly _noData = signal<TableTemplate | undefined>(undefined);
    protected readonly _detail = signal<TableTemplate<CellContext<City>> | undefined>(undefined);
    protected readonly _loading = signal<TableTemplate | undefined>(undefined);
    readonly rowCount = input<number | undefined>(undefined);

    protected _resizeLabel(column: string): string {
        return `Resize ${column}`;
    }

    protected _widthText(pixels: number): string {
        return `${String(pixels)}px`;
    }
}

@Component({
    imports: [Grid, GridColumn, GridHeaderRow],
    template: `
        <durusu-grid
            [data]="rows()"
            [columns]="shown()"
            [rowCount]="count()"
            [stickyHeader]="stuck()"
            [resizableColumns]="resizable()"
            [loading]="loading()"
        >
            <ng-template #nameHead><div>Name</div></ng-template>
            <ng-template #nameCell let-city
                ><div>{{ city.name }}</div></ng-template
            >
            <ng-template #peopleHead><div>People</div></ng-template>
            <ng-template #peopleCell let-city
                ><div>{{ city.people }}</div></ng-template
            >
            <ng-container durusuGridColumn name="name" sticky [head]="nameHead" [cell]="nameCell" />
            <ng-container
                durusuGridColumn
                name="people"
                align="end"
                [head]="peopleHead"
                [cell]="peopleCell"
            />
            @if (customHeader()) {
                <ng-container durusuGridHeaderRow [columns]="['people']" />
            }
        </durusu-grid>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Host {
    readonly rows = signal<readonly City[]>(CITIES);
    readonly shown = signal<readonly string[]>([]);
    readonly count = signal<number | undefined>(undefined);
    readonly stuck = signal(false);
    readonly resizable = signal(false);
    readonly loading = signal(false);
    readonly customHeader = signal(false);
}

async function render(): Promise<ComponentFixture<Host>> {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return fixture;
}

function grid(fixture: ComponentFixture<Host>): HTMLElement {
    return (fixture.nativeElement as HTMLElement).querySelector('durusu-grid') as HTMLElement;
}

function rows(fixture: ComponentFixture<Host>, section: string): HTMLElement[] {
    return Array.from(grid(fixture).querySelectorAll<HTMLElement>(`.my-grid__row--${section}`));
}

describe('TableBase', () => {
    it('gives the host the table role, and no row count until it is known', async () => {
        const fixture = await render();
        expect(grid(fixture).getAttribute('role')).toBe('table');
        expect(grid(fixture).hasAttribute('aria-rowcount')).toBe(false);
        expect(grid(fixture).hasAttribute('aria-busy')).toBe(false);
    });

    it('renders every declared column, in the order declared, under the block the table names', async () => {
        const fixture = await render();
        const [header] = rows(fixture, 'header');
        expect(Array.from(header.children).map(cell => cell.textContent.trim())).toEqual([
            'Name',
            'People'
        ]);
        const body = rows(fixture, 'body');
        expect(body.map(row => row.children[0].textContent.trim())).toEqual([
            'Nairobi',
            'Mombasa',
            'Kisumu'
        ]);
        expect(body[1].classList).toContain('my-grid__row--alternate');
    });

    it('marks each cell with its column, alignment and role', async () => {
        const fixture = await render();
        const [header] = rows(fixture, 'header');
        const [first] = rows(fixture, 'body');
        const head = header.children[1];
        const cell = first.children[1];
        expect(head.getAttribute('role')).toBe('columnheader');
        expect(head.classList).toContain('my-grid__cell--header');
        expect(cell.getAttribute('role')).toBe('cell');
        expect(Array.from(cell.classList)).toEqual(
            expect.arrayContaining([
                'my-grid__cell',
                'my-grid__cell--column-people',
                'my-grid__cell--align-end'
            ])
        );
        expect(first.children[0].classList).toContain('my-grid__cell--sticky');
        expect(first.children[0].classList).toContain('my-grid__cell--sticky-edge-start');
    });

    it('shows the columns asked for, and reports a name no column answers to', async () => {
        const fixture = await render();
        fixture.componentInstance.shown.set(['people']);
        await fixture.whenStable();
        expect(rows(fixture, 'body')[0].children.length).toBe(1);
        expect(rows(fixture, 'body')[0].children[0].textContent.trim()).toBe('4400000');

        fixture.componentInstance.shown.set(['altitude']);
        expect(() => fixture.detectChanges()).toThrowError(/no column named "altitude"/);
    });

    it('lets a declared header row show its own columns', async () => {
        const fixture = await render();
        fixture.componentInstance.customHeader.set(true);
        await fixture.whenStable();
        const [header] = rows(fixture, 'header');
        expect(Array.from(header.children).map(cell => cell.textContent.trim())).toEqual([
            'People'
        ]);
    });

    it('positions the rows among all of them once the count is given', async () => {
        const fixture = await render();
        fixture.componentInstance.count.set(40);
        await fixture.whenStable();
        // The header row is counted too.
        expect(grid(fixture).getAttribute('aria-rowcount')).toBe('41');
        expect(rows(fixture, 'body').map(row => row.getAttribute('aria-rowindex'))).toEqual([
            '2',
            '3',
            '4'
        ]);
    });

    it('sticks the header rows, and hands each its offset in a custom property', async () => {
        const fixture = await render();
        fixture.componentInstance.stuck.set(true);
        await fixture.whenStable();
        const [header] = rows(fixture, 'header');
        expect(header.classList).toContain('my-grid__row--sticky');
        expect(header.style.getPropertyValue('--dub-table-sticky-offset')).toBe('0px');
    });

    it('puts a separator, named by the table, in each resizable header', async () => {
        const fixture = await render();
        fixture.componentInstance.resizable.set(true);
        await fixture.whenStable();
        const handle = grid(fixture).querySelector<HTMLElement>('.my-grid__resize-handle');
        expect(handle?.getAttribute('role')).toBe('separator');
        expect(handle?.getAttribute('aria-label')).toBe('Resize Name');
        expect(handle?.parentElement?.classList).toContain('my-grid__cell--resizable');
    });

    it('is busy while loading', async () => {
        const fixture = await render();
        fixture.componentInstance.loading.set(true);
        await fixture.whenStable();
        expect(grid(fixture).getAttribute('aria-busy')).toBe('true');
    });

    it('refuses a column declared outside any table', () => {
        @Component({
            imports: [GridColumn],
            template: `<ng-container durusuGridColumn name="lost" />`
        })
        class Lost {}
        const fixture = TestBed.createComponent(Lost);
        expect(() => fixture.detectChanges()).toThrowError(/a grid column has no table to join/);
    });
});

describe('table sort state', () => {
    it('cycles a column through ascending, descending and none', () => {
        const first = advanceSort(NO_SORT, 'name');
        expect(first).toEqual({ active: 'name', direction: 'asc' });
        const second = advanceSort(first, 'name');
        expect(second).toEqual({ active: 'name', direction: 'desc' });
        expect(ariaSortOf(second, 'name')).toBe('descending');
        expect(advanceSort(second, 'name')).toEqual(NO_SORT);
    });

    it('keeps a column sorted when clearing is off', () => {
        const state = { active: 'name', direction: 'desc' } as const;
        expect(advanceSort(state, 'name', { clearDisabled: true }).direction).toBe('asc');
    });
});

describe('table view', () => {
    it('filters, sorts and pages the rows', () => {
        const view = tableView<City>({ data: () => CITIES, pageSize: 2 });
        view.sort.set({ active: 'people', direction: 'asc' });
        expect(view.rows().map(city => city.name)).toEqual(['Kisumu', 'Mombasa']);
        expect(view.pageCount()).toBe(2);
        view.setPage({ pageIndex: 1 });
        expect(view.rows().map(city => city.name)).toEqual(['Nairobi']);
        view.filter.set('MOMB');
        expect(view.page()).toBe(0);
        expect(view.total()).toBe(1);
    });
});

describe('sticky column offsets', () => {
    it('adds up the stuck widths before a column from each edge', () => {
        expect(startOffsets([40, 100, 60], [true, false, true])).toEqual([0, null, 40]);
        expect(endOffsets([40, 100, 60], [false, true, true])).toEqual([null, 60, 0]);
        expect(stickyEdges([true, true, false], [false, false, true])).toEqual({
            lastStart: 1,
            firstEnd: 2
        });
    });
});
