import { ChangeDetectionStrategy, Component, Provider, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SelectionModel } from '@durusu/base/collections';
import {
    installResizeObserverMock,
    resize,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { provideTableConfig, provideTableLabels, provideTextColumnConfig } from './table-config';
import { TableModule } from './table-module';

interface Fruit {
    name: string;
    stock: number;
}

const FRUIT: Fruit[] = [
    { name: 'apple', stock: 3 },
    { name: 'pear', stock: 5 }
];

@Component({
    imports: [TableModule],
    template: `
        <durusu-table-container [aria-label]="label()">
            <table durusuTable tableSort stickyHeader [data]="rows">
                <durusu-select-column [selection]="selection" />
                <durusu-text-column name="name" />
                <durusu-column name="stock" align="end">
                    <th *tableHeaderCell tableSortHeader>Stock</th>
                    <td *tableCell="let fruit of rows">{{ fruit.stock }}</td>
                </durusu-column>
            </table>
            <p tableContainerFooter>2 fruit</p>
        </durusu-table-container>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Host {
    readonly rows = FRUIT;
    readonly selection = new SelectionModel<Fruit>(true);
    readonly label = signal<string | undefined>('Fruit');
}

function setup(providers: Provider[] = []): ComponentFixture<Host> {
    TestBed.configureTestingModule({ imports: [Host], providers });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return fixture;
}

const root = (fixture: ComponentFixture<Host>) => fixture.nativeElement as HTMLElement;
const table = (fixture: ComponentFixture<Host>) =>
    root(fixture).querySelector('table') as HTMLElement;

describe('TableContainer', () => {
    it('names its scrolling box as a region, and leaves the frame unnamed', () => {
        const fixture = setup();
        const container = root(fixture).querySelector('durusu-table-container') as HTMLElement;
        const viewport = container.querySelector('.duc-table-container__viewport');
        expect(viewport?.getAttribute('role')).toBe('region');
        expect(viewport?.getAttribute('aria-label')).toBe('Fruit');
        expect(container.hasAttribute('aria-label')).toBe(false);
        expect(viewport?.contains(table(fixture))).toBe(true);
    });

    it('is no region without a name', () => {
        const fixture = setup();
        fixture.componentInstance.label.set(undefined);
        fixture.detectChanges();
        const viewport = root(fixture).querySelector('.duc-table-container__viewport');
        expect(viewport?.hasAttribute('role')).toBe(false);
    });

    it('puts its footer content under the scrolling box, outside it', () => {
        const fixture = setup();
        const footer = root(fixture).querySelector('.duc-table-container__footer');
        expect(footer?.textContent).toContain('2 fruit');
        expect(
            root(fixture)
                .querySelector('.duc-table-container__viewport')
                ?.contains(footer ?? null)
        ).toBe(false);
    });

    it('watches the table that takes the place of the first, as after a loading state', () => {
        installResizeObserverMock();
        const loaded = signal(false);
        @Component({
            imports: [TableModule],
            template: `<durusu-table-container>
                @if (loaded()) {
                    <table durusuTable [data]="[]"></table>
                } @else {
                    <p>Loading</p>
                }
            </durusu-table-container>`
        })
        class SwapHost {
            readonly loaded = loaded;
        }
        const fixture = TestBed.createComponent(SwapHost);
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;
        const viewport = host.querySelector('.duc-table-container__viewport') as HTMLElement;
        loaded.set(true);
        fixture.detectChanges();
        Object.defineProperty(viewport, 'scrollHeight', { value: 900 });
        resize(host.querySelector('table') as HTMLElement);
        fixture.detectChanges();
        expect(viewport.getAttribute('tabindex')).toBe('0');
        uninstallResizeObserverMock();
    });

    it('takes no tab stop while nothing overflows', () => {
        const fixture = setup();
        const viewport = root(fixture).querySelector('.duc-table-container__viewport');
        expect(viewport?.hasAttribute('tabindex')).toBe(false);
    });
});

describe('the sticky header', () => {
    it('takes its shadow once rows scroll under it, and drops it at the top', () => {
        const fixture = setup();
        const host = table(fixture);
        const cell = host.querySelector<HTMLElement>('.duc-table__cell--header');
        const viewport = root(fixture).querySelector(
            '.duc-table-container__viewport'
        ) as HTMLElement;
        // jsdom lays nothing out: the viewport is made to scroll, and the header to stick.
        viewport.style.overflow = 'auto';
        fixture.detectChanges();
        let top = 0;
        host.getBoundingClientRect = () => ({ top: -120 }) as DOMRect;
        if (cell) cell.getBoundingClientRect = () => ({ top }) as DOMRect;
        viewport.dispatchEvent(new Event('scroll'));
        fixture.detectChanges();
        expect(host.classList).toContain('duc-table--header-stuck');
        top = -120;
        viewport.dispatchEvent(new Event('scroll'));
        fixture.detectChanges();
        expect(host.classList).not.toContain('duc-table--header-stuck');
    });
});

describe('the configuration', () => {
    it('gives rows their rules and stripes', () => {
        const fixture = setup([provideTableConfig({ striped: true, dividers: 'none' })]);
        expect(table(fixture).classList).toContain('duc-table--striped');
        expect(table(fixture).classList).not.toContain('duc-table--dividers-full');
    });

    it('has one row height, with no input or class to change it', () => {
        const fixture = setup();
        const host = table(fixture);
        expect(Array.from(host.classList).some(name => name.includes('row-height'))).toBe(false);
        expect(host.hasAttribute('rowheight')).toBe(false);
    });

    it('words the select column and the sort from the labels', () => {
        const fixture = setup([
            provideTableLabels({ selectRow: 'Choose', selectAll: 'Choose all', sort: 'Order' })
        ]);
        const boxes = Array.from(table(fixture).querySelectorAll('durusu-checkbox'));
        expect(boxes.map(box => box.querySelector('input')?.getAttribute('aria-label'))).toEqual([
            'Choose all',
            'Choose',
            'Choose'
        ]);
        expect(
            table(fixture).querySelector('.duc-table-sort-header__description')?.textContent
        ).toBe('Order');
    });

    it('words a text column header from its config', () => {
        const fixture = setup([
            provideTextColumnConfig({ headerText: name => name.toUpperCase() })
        ]);
        const headers = Array.from(table(fixture).querySelectorAll('th')).map(cell =>
            cell.textContent?.trim()
        );
        expect(headers[1]).toBe('NAME');
    });
});
