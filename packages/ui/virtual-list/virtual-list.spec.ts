import { Component, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FixedSizeVirtualScroll, VirtualScrollableElement } from '@durusu/base/scrolling';
import {
    installResizeObserverMock,
    required,
    resize,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { VirtualList } from './virtual-list';
import { provideVirtualListConfig } from './virtual-list-config';
import { VirtualListItem, VirtualListLoadingIndicator } from './virtual-list-item';
import { VirtualListRange, VirtualListRole } from './virtual-list-types';

// jsdom has no layout: tests set the container's height and scroll position.
let scrollerHeight = 200;
let scrollerWidth = 300;
const positions = new WeakMap<Element, { top: number; left: number }>();

function installLayout(): void {
    const scrolls = (element: Element) => element.classList.contains('dub-virtual-scrollable');
    Object.defineProperty(Element.prototype, 'clientHeight', {
        configurable: true,
        get(this: Element) {
            return scrolls(this) ? scrollerHeight : 0;
        }
    });
    Object.defineProperty(Element.prototype, 'clientWidth', {
        configurable: true,
        get(this: Element) {
            return scrolls(this) ? scrollerWidth : 0;
        }
    });
    for (const [prop, axis] of [
        ['scrollTop', 'top'],
        ['scrollLeft', 'left']
    ] as const) {
        Object.defineProperty(Element.prototype, prop, {
            configurable: true,
            get(this: Element) {
                return positions.get(this)?.[axis] ?? 0;
            },
            set(this: Element, value: number) {
                const current = positions.get(this) ?? { top: 0, left: 0 };
                positions.set(this, { ...current, [axis]: value });
            }
        });
    }
}

const frame = () => new Promise<void>(resolve => setTimeout(resolve, 20));

async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    await frame();
    fixture.detectChanges();
    await fixture.whenStable();
    await frame();
    fixture.detectChanges();
}

interface Contact {
    readonly id: number;
    readonly name: string;
}

const contacts = (count: number, from = 0): Contact[] =>
    Array.from({ length: count }, (_, index) => ({
        id: from + index,
        name: `Contact ${from + index}`
    }));

@Component({
    imports: [VirtualList, VirtualListItem, VirtualListLoadingIndicator],
    template: `
        <durusu-virtual-list
            style="display: block; height: 200px"
            [items]="items()"
            [itemSize]="itemSize()"
            [total]="total()"
            [loading]="loading()"
            [placeholderRows]="placeholderRows()"
            [role]="role()"
            [buffer]="buffer()"
            [orientation]="orientation()"
            [track]="track()"
            aria-label="Contacts"
            (rangeChange)="ranges.push($event)"
        >
            <ng-template
                virtualListItem
                let-contact
                let-i="index"
                let-count="count"
                let-last="last"
            >
                <span class="row" [attr.data-last]="last"
                    >{{ contact.name }} ({{ i + 1 }}/{{ count }})</span
                >
                <input class="field" />
            </ng-template>
            @if (customLoader()) {
                <ng-template virtualListLoadingIndicator let-i="index"
                    ><span class="loader">Row {{ i }}</span></ng-template
                >
            }
        </durusu-virtual-list>
    `
})
class Host {
    readonly items = signal<readonly (Contact | undefined)[]>(contacts(1000));
    readonly itemSize = signal<number | string | undefined>(undefined);
    readonly total = signal<number | undefined>(undefined);
    readonly loading = signal(false);
    readonly placeholderRows = signal<number | undefined>(undefined);
    readonly role = signal<VirtualListRole | undefined>(undefined);
    readonly buffer = signal<number | undefined>(undefined);
    readonly orientation = signal<'vertical' | 'horizontal' | undefined>(undefined);
    readonly track = signal<((index: number, contact: Contact) => unknown) | undefined>(undefined);
    readonly customLoader = signal(false);
    readonly ranges: VirtualListRange[] = [];
    readonly list = viewChild.required(VirtualList<Contact>);
}

@Component({
    imports: [VirtualList, VirtualListItem, VirtualScrollableElement],
    template: `
        <div durusuVirtualScrollingElement style="height: 200px; overflow: auto">
            <durusu-virtual-list [items]="items">
                <ng-template virtualListItem let-contact>{{ contact.name }}</ng-template>
            </durusu-virtual-list>
        </div>
    `
})
class InScroller {
    readonly items = contacts(500);
}

async function create<T>(type: new () => T, providers: unknown[] = []) {
    TestBed.configureTestingModule({ providers: providers as never[] });
    const fixture = TestBed.createComponent(type);
    await settle(fixture as ComponentFixture<unknown>);
    const host = fixture.nativeElement as HTMLElement;
    const list = required(host.querySelector<HTMLElement>('durusu-virtual-list'), 'the list');
    const viewport = required(
        host.querySelector<HTMLElement>('durusu-virtual-scroll-viewport'),
        'the viewport'
    );
    return { fixture, host, list, viewport };
}

const rows = (root: Element) =>
    Array.from(root.querySelectorAll<HTMLElement>('.duc-virtual-list__row'));
const itemRows = (root: Element) =>
    rows(root).filter(row => !row.classList.contains('duc-virtual-list__row--placeholder'));
const placeholders = (root: Element) =>
    rows(root).filter(row => row.classList.contains('duc-virtual-list__row--placeholder'));
const spacer = (root: Element) =>
    required(root.querySelector<HTMLElement>('.dub-virtual-scroll-spacer'), 'the spacer');

describe('VirtualList', () => {
    beforeAll(() => {
        installLayout();
        installResizeObserverMock();
    });
    afterAll(() => uninstallResizeObserverMock());
    afterEach(() => {
        scrollerHeight = 200;
        scrollerWidth = 300;
        vi.restoreAllMocks();
    });

    describe('rendering', () => {
        it('renders only the rows in view and the buffer', async () => {
            const { fixture, host } = await create(Host);
            fixture.componentInstance.items.set(contacts(100_000));
            await settle(fixture as ComponentFixture<unknown>);

            // 200px of 40px rows is 5 in view, and up to 10 more beyond the end.
            const count = rows(host).length;
            expect(count).toBeGreaterThanOrEqual(10);
            expect(count).toBeLessThanOrEqual(20);
            expect(spacer(host).style.height).toBe(`${100_000 * 40}px`);
        });

        it('gives each row the item template with @for context', async () => {
            const { host } = await create(Host);

            const first = required(host.querySelector('.row'), 'the first row');
            expect(first.textContent?.trim()).toBe('Contact 0 (1/1000)');
        });

        it('boxes every row to the row size, on the host', async () => {
            const { list, fixture } = await create(Host);
            expect(list.style.getPropertyValue('--_row-size')).toBe('40px');

            fixture.componentInstance.itemSize.set(56);
            await settle(fixture as ComponentFixture<unknown>);
            expect(list.style.getPropertyValue('--_row-size')).toBe('56px');
        });

        it('marks the last row of the list, not the last rendered', async () => {
            const { host, fixture } = await create(Host);
            expect(host.querySelector('.duc-virtual-list__row--last')).toBeNull();

            fixture.componentInstance.items.set(contacts(3));
            await settle(fixture as ComponentFixture<unknown>);
            const all = rows(host);
            expect(all.slice(-1)[0]?.classList).toContain('duc-virtual-list__row--last');
            expect(
                all.filter(row => row.classList.contains('duc-virtual-list__row--last'))
            ).toHaveLength(1);
        });

        it('lays rows in a line when horizontal', async () => {
            const { host, list, fixture } = await create(Host);
            fixture.componentInstance.orientation.set('horizontal');
            await settle(fixture as ComponentFixture<unknown>);

            expect(list.classList).toContain('duc-virtual-list--horizontal');
            expect(spacer(host).style.width).toBe(`${1000 * 40}px`);
        });
    });

    describe('item size', () => {
        it('is 2.5rem, 40px, by default', async () => {
            const { host } = await create(Host);
            expect(spacer(host).style.height).toBe('40000px');
        });

        it('takes pixels as a number or text, and rem', async () => {
            const { host, fixture } = await create(Host);
            const set = async (size: number | string) => {
                fixture.componentInstance.itemSize.set(size);
                await settle(fixture as ComponentFixture<unknown>);
                return spacer(host).style.height;
            };
            expect(await set(56)).toBe('56000px');
            expect(await set('48px')).toBe('48000px');
            expect(await set('3rem')).toBe('48000px');
            expect(await set(' 32 ')).toBe('32000px');
        });

        it('follows a new root font size', async () => {
            installResizeObserverMock();
            const root = document.documentElement;
            const { host, fixture } = await create(Host);
            root.style.fontSize = '32px';
            resize(required(host.querySelector('.duc-virtual-list__rem')));
            await settle(fixture as ComponentFixture<unknown>);
            expect(spacer(host).style.height).toBe('80000px');
            root.style.fontSize = '';
        });

        it('warns about a size it cannot read and uses the config one', async () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            const { host, fixture } = await create(Host);
            fixture.componentInstance.itemSize.set('3em');
            await settle(fixture as ComponentFixture<unknown>);

            expect(spacer(host).style.height).toBe('40000px');
            expect(warn).toHaveBeenCalledWith(expect.stringContaining('itemSize is "3em"'));

            fixture.componentInstance.itemSize.set(0);
            await settle(fixture as ComponentFixture<unknown>);
            expect(warn).toHaveBeenCalledWith(expect.stringContaining('itemSize is 0'));
        });

        it('warns when the list is taller than browsers scroll', async () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            const { fixture } = await create(Host);
            fixture.componentInstance.items.set(contacts(500_000));
            await settle(fixture as ComponentFixture<unknown>);

            expect(warn).toHaveBeenCalledWith(expect.stringContaining('20000000px'));
        });
    });

    describe('buffer', () => {
        it('keeps five rows beyond each edge, rendering ten at a time', async () => {
            const { fixture } = await create(Host);
            const strategy = fixture.debugElement
                .query(node => node.name === 'durusu-virtual-scroll-viewport')
                .injector.get(FixedSizeVirtualScroll);
            expect(strategy.minBufferPx()).toBe(200);
            expect(strategy.maxBufferPx()).toBe(400);

            fixture.componentInstance.buffer.set(2);
            fixture.componentInstance.itemSize.set(50);
            await settle(fixture as ComponentFixture<unknown>);
            expect(strategy.minBufferPx()).toBe(100);
            expect(strategy.maxBufferPx()).toBe(200);
        });
    });

    describe('accessibility', () => {
        it('is a named list of listitems that say their place', async () => {
            const { list, viewport, host } = await create(Host);

            expect(list.getAttribute('role')).toBeNull();
            expect(list.getAttribute('aria-label')).toBeNull();
            expect(viewport.getAttribute('role')).toBe('list');
            expect(viewport.getAttribute('aria-label')).toBe('Contacts');
            const first = required(itemRows(host)[0], 'a row');
            expect(first.getAttribute('role')).toBe('listitem');
            expect(first.getAttribute('aria-setsize')).toBe('1000');
            expect(first.getAttribute('aria-posinset')).toBe('1');
        });

        it('is a feed of articles, or carries no roles', async () => {
            const { viewport, host, fixture } = await create(Host);
            fixture.componentInstance.role.set('feed');
            await settle(fixture as ComponentFixture<unknown>);
            expect(viewport.getAttribute('role')).toBe('feed');
            expect(itemRows(host)[0]?.getAttribute('role')).toBe('article');

            fixture.componentInstance.role.set('none');
            await settle(fixture as ComponentFixture<unknown>);
            expect(viewport.getAttribute('role')).toBeNull();
            expect(itemRows(host)[0]?.getAttribute('role')).toBeNull();
            expect(itemRows(host)[0]?.getAttribute('aria-setsize')).toBeNull();
        });

        it('drops a role it does not take, with a warning', async () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            const { viewport, fixture } = await create(Host);
            fixture.componentInstance.role.set('grid' as VirtualListRole);
            await settle(fixture as ComponentFixture<unknown>);

            expect(viewport.getAttribute('role')).toBe('list');
            expect(warn).toHaveBeenCalledWith(expect.stringContaining('role "grid" ignored'));
        });
    });

    describe('placeholders', () => {
        it('draws rows past the items up to total as skeletons, hidden', async () => {
            const { host, fixture } = await create(Host);
            fixture.componentInstance.items.set(contacts(2));
            fixture.componentInstance.total.set(5000);
            await settle(fixture as ComponentFixture<unknown>);

            expect(spacer(host).style.height).toBe(`${5000 * 40}px`);
            expect(itemRows(host)).toHaveLength(2);
            expect(itemRows(host)[0]?.getAttribute('aria-setsize')).toBe('5000');
            const placeholder = required(placeholders(host)[0], 'a placeholder');
            expect(placeholder.getAttribute('aria-hidden')).toBe('true');
            expect(placeholder.getAttribute('role')).toBeNull();
            expect(placeholder.querySelector('durusu-skeleton')).not.toBeNull();
        });

        it('draws undefined holes as placeholders and keeps the places of the rest', async () => {
            const { host, fixture } = await create(Host);
            const items: (Contact | undefined)[] = contacts(10);
            items[1] = undefined;
            fixture.componentInstance.items.set(items);
            await settle(fixture as ComponentFixture<unknown>);

            const all = rows(host);
            expect(all[1]?.classList).toContain('duc-virtual-list__row--placeholder');
            expect(all[2]?.getAttribute('aria-posinset')).toBe('3');
        });

        it('adds placeholder rows after the items while a list of unknown length loads', async () => {
            const { host, viewport, fixture } = await create(Host);
            fixture.componentInstance.items.set(contacts(2));
            fixture.componentInstance.loading.set(true);
            await settle(fixture as ComponentFixture<unknown>);

            expect(placeholders(host)).toHaveLength(3);
            expect(viewport.getAttribute('aria-busy')).toBe('true');
            expect(itemRows(host)[0]?.getAttribute('aria-setsize')).toBe('-1');

            fixture.componentInstance.placeholderRows.set(1);
            await settle(fixture as ComponentFixture<unknown>);
            expect(placeholders(host)).toHaveLength(1);
        });

        it('makes no rows past what a browser can scroll to', async () => {
            vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            const { host, fixture } = await create(Host);
            fixture.componentInstance.items.set(contacts(2));
            fixture.componentInstance.total.set(1e9);
            await settle(fixture as ComponentFixture<unknown>);
            expect(itemRows(host)[0]?.getAttribute('aria-setsize')).toBe('1000000000');
        });

        it('adds no rows while loading when total is known', async () => {
            const { host, fixture } = await create(Host);
            fixture.componentInstance.items.set(contacts(2));
            fixture.componentInstance.total.set(4);
            fixture.componentInstance.loading.set(true);
            await settle(fixture as ComponentFixture<unknown>);

            expect(rows(host)).toHaveLength(4);
            expect(itemRows(host)[0]?.getAttribute('aria-setsize')).toBe('4');
        });

        it('uses the loader template, given the row index', async () => {
            const { host, fixture } = await create(Host);
            fixture.componentInstance.customLoader.set(true);
            fixture.componentInstance.items.set(contacts(2));
            fixture.componentInstance.loading.set(true);
            await settle(fixture as ComponentFixture<unknown>);

            const loaders = Array.from(host.querySelectorAll('.loader')).map(
                node => node.textContent
            );
            expect(loaders).toEqual(['Row 2', 'Row 3', 'Row 4']);
            expect(host.querySelector('durusu-skeleton')).toBeNull();
        });
    });

    describe('range', () => {
        it('says the first range rendered, and leaves out placeholders after the items', async () => {
            const { fixture } = await create(Host);
            const ranges = fixture.componentInstance.ranges;
            expect(ranges.slice(-1)[0]?.start).toBe(0);
            expect(ranges.slice(-1)[0]?.end).toBeGreaterThan(5);

            fixture.componentInstance.items.set(contacts(2));
            fixture.componentInstance.loading.set(true);
            await settle(fixture as ComponentFixture<unknown>);
            expect(ranges.slice(-1)[0]).toEqual({ start: 0, end: 2 });
        });

        it('says a range once', async () => {
            const { fixture } = await create(Host);
            const page = fixture.componentInstance;
            page.items.set(contacts(3));
            page.loading.set(true);
            await settle(fixture as ComponentFixture<unknown>);
            page.loading.set(false);
            await settle(fixture as ComponentFixture<unknown>);
            page.loading.set(true);
            await settle(fixture as ComponentFixture<unknown>);
            expect(page.ranges.filter(each => each.end === 3)).toHaveLength(1);
        });

        it('keeps holes below total in the range, for the page to load', async () => {
            const { fixture } = await create(Host);
            fixture.componentInstance.items.set([]);
            fixture.componentInstance.total.set(1000);
            await settle(fixture as ComponentFixture<unknown>);

            expect(fixture.componentInstance.ranges.slice(-1)[0]?.end).toBeGreaterThan(5);
        });

        it('scrolls a row to the start of the view', async () => {
            const { fixture, viewport } = await create(Host);
            fixture.componentInstance.list().scrollToIndex(100);
            await settle(fixture as ComponentFixture<unknown>);

            expect(viewport.scrollTop).toBe(4000);
            fixture.componentInstance.list().scrollToOffset(120);
            await settle(fixture as ComponentFixture<unknown>);
            expect(viewport.scrollTop).toBe(120);
        });
    });

    describe('track', () => {
        it('reuses rows by position unless a track is given', async () => {
            const { host, fixture } = await create(Host);
            const field = required(host.querySelector<HTMLInputElement>('.field'), 'a field');
            fixture.componentInstance.items.set([...contacts(1, 999), ...contacts(999)]);
            await settle(fixture as ComponentFixture<unknown>);
            expect(host.querySelector('.field')).toBe(field);

            fixture.componentInstance.track.set((_, contact) => contact.id);
            await settle(fixture as ComponentFixture<unknown>);
            const tracked = required(host.querySelector<HTMLElement>('.row'), 'a row');
            const firstField = required(host.querySelector<HTMLInputElement>('.field'), 'a field');
            fixture.componentInstance.items.set([
                ...contacts(1, 5000),
                ...contacts(1, 999),
                ...contacts(999)
            ]);
            await settle(fixture as ComponentFixture<unknown>);

            // The row of contact 999 moved down one place, with its field.
            const fields = Array.from(host.querySelectorAll('.field'));
            expect(fields.indexOf(firstField)).toBe(1);
            expect(tracked.textContent).toContain('Contact 999');
        });
    });

    describe('config', () => {
        it('takes its defaults from provideVirtualListConfig', async () => {
            const { host, viewport } = await create(Host, [
                provideVirtualListConfig({ itemSize: 32, role: 'feed' })
            ]);

            expect(spacer(host).style.height).toBe('32000px');
            expect(viewport.getAttribute('role')).toBe('feed');
        });
    });

    describe('in a scrolling element', () => {
        it('scrolls with the element rather than itself', async () => {
            const { viewport, list } = await create(InScroller);

            expect(viewport.classList).not.toContain('dub-virtual-scrollable');
            expect(list.querySelectorAll('.duc-virtual-list__row').length).toBeGreaterThan(0);
            expect(list.querySelectorAll('.duc-virtual-list__row').length).toBeLessThan(30);
        });
    });
});
