import { ChangeDetectionStrategy, Component, Provider, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { LiveAnnouncer } from '@durusu/base/a11y';
import { movePointerTo, pressOn, releasePointer, required } from '@durusu/base/testing';
import { Picklist, reorderItems } from './picklist';
import { providePicklistConfig, providePicklistLabels } from './picklist-config';
import { PicklistModule } from './picklist-module';
import { PicklistReorderEvent, PicklistSelection, PicklistTransfer } from './picklist-types';

interface Person {
    id: number;
    name: string;
    locked?: boolean;
}

const people = (): Person[] => [
    { id: 1, name: 'Ada' },
    { id: 2, name: 'Grace' },
    { id: 3, name: 'Linus', locked: true },
    { id: 4, name: 'Margaret' }
];

// jsdom has no layout or `scrollIntoView`.
Element.prototype.scrollIntoView ??= () => undefined;

/** Announcements, captured without a live region. */
const announced: string[] = [];
const ANNOUNCER: Provider = {
    provide: LiveAnnouncer,
    useValue: {
        announce: (message: string) => {
            announced.push(message);
            return Promise.resolve();
        }
    }
};

beforeEach(() => {
    announced.length = 0;
    TestBed.configureTestingModule({ providers: [ANNOUNCER] });
});

afterEach(() => document.body.replaceChildren());

@Component({
    imports: [PicklistModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-picklist
            aria-label="Team access"
            [(source)]="source"
            [(target)]="target"
            [displayWith]="name"
            [trackBy]="id"
            [itemDisabled]="locked"
            [showFilter]="filter()"
            [dragDrop]="drag()"
            [reorder]="reorder()"
            [disabled]="disabled()"
            (transferred)="transfers.push($event)"
            (reordered)="reorders.push($event)"
            (selectionChange)="selections.push($event)"
        />
    `
})
class Host {
    readonly source = signal<readonly Person[]>(people());
    readonly target = signal<readonly Person[]>([]);
    readonly filter = signal<boolean | undefined>(undefined);
    readonly drag = signal<boolean | undefined>(undefined);
    readonly reorder = signal<boolean | Side | undefined>(undefined);
    readonly disabled = signal(false);
    readonly name = (person: Person) => person.name;
    readonly id = (person: Person) => person.id;
    readonly locked = (person: Person) => person.locked === true;
    readonly transfers: PicklistTransfer<Person>[] = [];
    readonly reorders: PicklistReorderEvent<Person>[] = [];
    readonly selections: PicklistSelection<Person>[] = [];
}

@Component({
    imports: [PicklistModule],
    template: `
        <durusu-picklist [(source)]="source" [(target)]="target">
            <ng-template
                picklistItem
                [picklistItemOf]="source()"
                let-item
                let-side="side"
                let-selected="selected"
            >
                <span class="custom">{{ item.toUpperCase() }}·{{ side }}·{{ selected }}</span>
            </ng-template>
        </durusu-picklist>
    `
})
class Templated {
    readonly source = signal<readonly string[]>(['One', 'Two']);
    readonly target = signal<readonly string[]>([]);
}

@Component({
    imports: [PicklistModule],
    template: `<durusu-picklist [(source)]="source" [(target)]="target" sourceLabel="Columns" />`
})
class Plain {
    readonly source = signal<readonly string[]>(['Name', 'Email']);
    readonly target = signal<readonly string[]>([]);
}

type Side = 'source' | 'target';

function render<T>(component: Type<T>, providers: Provider[] = []) {
    TestBed.configureTestingModule({ providers });
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const update = () => {
        fixture.detectChanges();
        fixture.detectChanges();
    };
    update();
    const pane = (side: Side) =>
        required(
            root.querySelectorAll<HTMLElement>('durusu-picklist-pane')[side === 'source' ? 0 : 1],
            `${side} list`
        );
    const box = (side: Side) =>
        required(pane(side).querySelector<HTMLElement>('durusu-listbox'), `${side} box`);
    const listbox = (side: Side) =>
        required(pane(side).querySelector<HTMLElement>('[role="listbox"]'), `${side} listbox`);
    const rows = (side: Side) => [...listbox(side).querySelectorAll<HTMLElement>('durusu-option')];
    const text = (row: Element) =>
        row.querySelector('.duc-option__label')?.textContent?.trim() ?? '';
    const names = (side: Side) => rows(side).map(text);
    const row = (side: Side, name: string) =>
        required(
            rows(side).find(each => text(each) === name),
            `row "${name}" in ${side}`
        );
    const selected = (side: Side) =>
        rows(side)
            .filter(each => each.getAttribute('aria-selected') === 'true')
            .map(text);
    const button = (label: string, within: Element = root) =>
        required(
            [...within.querySelectorAll<HTMLButtonElement>('button')].find(
                each => each.getAttribute('aria-label') === label
            ),
            `button "${label}"`
        );
    /** A reorder button of a list, as both lists' buttons share their names. */
    const step = (side: Side, label: string) =>
        button(
            label,
            required(
                root.querySelector(
                    `[aria-label="Reorder ${side === 'source' ? 'Available' : 'Selected'}"]`
                ),
                `${side} reorder buttons`
            )
        );
    const click = (target: HTMLElement, init: MouseEventInit = {}) => {
        target.dispatchEvent(
            new MouseEvent('mousedown', { bubbles: true, cancelable: true, ...init })
        );
        target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
        update();
    };
    const press = (target: Element, key: string, init: KeyboardEventInit = {}) => {
        const event = new KeyboardEvent('keydown', {
            key,
            bubbles: true,
            cancelable: true,
            ...init
        });
        target.dispatchEvent(event);
        update();
        return event;
    };
    const set = (change: (host: T) => void) => {
        change(fixture.componentInstance);
        update();
    };
    const picklist = () =>
        fixture.debugElement.query(node => node.componentInstance instanceof Picklist)
            .componentInstance as Picklist<Person>;
    return {
        fixture,
        host: fixture.componentInstance,
        root,
        update,
        pane,
        box,
        listbox,
        rows,
        names,
        row,
        selected,
        button,
        step,
        click,
        press,
        set,
        picklist
    };
}

describe('the picklist', () => {
    it('is a named group of two multiple listboxes', () => {
        const { root, listbox } = render(Host);
        const picklist = required(root.querySelector('durusu-picklist'));
        expect(picklist.getAttribute('role')).toBe('group');
        expect(picklist.getAttribute('aria-label')).toBe('Team access');
        for (const side of ['source', 'target'] as const) {
            expect(listbox(side).getAttribute('aria-multiselectable')).toBe('true');
        }
    });

    it('names each list by its heading, which holds the name alone', () => {
        const { pane, listbox } = render(Host);
        const heading = required(pane('source').querySelector('.duc-picklist__heading'));
        expect(heading.textContent?.trim()).toBe('Available');
        expect(listbox('source').getAttribute('aria-labelledby')).toContain(heading.id);
        const header = required(pane('source').querySelector('.duc-picklist__header'));
        expect(header.textContent?.trim()).toBe('Available');
        expect(pane('target').querySelector('.duc-picklist__heading')?.textContent?.trim()).toBe(
            'Selected'
        );
    });

    it('draws the heading and filter inside the list’s frame, outside the listbox role', () => {
        const { box, listbox, set } = render(Host);
        set(host => host.filter.set(true));
        for (const side of ['source', 'target'] as const) {
            for (const part of ['.duc-picklist__heading', '.duc-picklist__filter input']) {
                const element = required(box(side).querySelector(part), part);
                expect(listbox(side).contains(element)).toBe(false);
            }
        }
    });

    it('takes its own list names', () => {
        const { pane } = render(Plain);
        expect(pane('source').querySelector('.duc-picklist__heading')?.textContent?.trim()).toBe(
            'Columns'
        );
    });

    it('shows each item by displayWith, as an option with a box', () => {
        const { names, rows } = render(Host);
        expect(names('source')).toEqual(['Ada', 'Grace', 'Linus', 'Margaret']);
        expect(rows('source').every(each => each.querySelector('durusu-pseudo-checkbox'))).toBe(
            true
        );
    });

    it('makes one row the tab stop, the first enabled one', () => {
        const { rows } = render(Host);
        expect(rows('source').map(each => each.getAttribute('tabindex'))).toEqual([
            '0',
            '-1',
            '-1',
            '-1'
        ]);
    });

    it('says an empty list is empty, and lets it take focus to say so', () => {
        const { pane, listbox } = render(Host);
        const status = required(pane('target').querySelector('.duc-listbox__status'));
        expect(status.textContent?.trim()).toBe('No items');
        expect(listbox('target').getAttribute('tabindex')).toBe('0');
        expect(listbox('target').getAttribute('aria-describedby')).toContain(status.id);
    });

    it('draws an item with the template, given its side and whether it is selected', () => {
        const { root, click, row } = render(Templated);
        expect(root.querySelector('.custom')?.textContent).toBe('ONE·source·false');
        click(row('source', 'ONE·source·false'));
        expect(root.querySelector('.custom')?.textContent).toBe('ONE·source·true');
    });

    it('has outlined icon buttons: four moves, and four steps beside each list', () => {
        const { root } = render(Host);
        const groups = [...root.querySelectorAll('.duc-picklist__controls')];
        expect(groups.map(group => group.getAttribute('aria-label'))).toEqual([
            'Reorder Available',
            'Move items',
            'Reorder Selected'
        ]);
        expect(groups.map(group => group.querySelectorAll('button').length)).toEqual([4, 4, 4]);
        for (const each of root.querySelectorAll('.duc-picklist__controls button')) {
            expect(each.classList).toContain('duc-button--outlined');
        }
        const layout = required(root.querySelector('.duc-picklist__layout'));
        expect([...layout.children].map(child => child.className.split(' ')[0])).toEqual([
            'duc-picklist__controls',
            'duc-picklist__pane',
            'duc-picklist__controls',
            'duc-picklist__pane',
            'duc-picklist__controls'
        ]);
    });

    it('has no reorder buttons with reorder off', () => {
        const { root, set } = render(Host);
        set(host => host.reorder.set(false));
        expect(root.querySelector('.duc-picklist__controls--reorder')).toBe(null);
    });

    it('has reorder buttons beside the one list named, from the input or the config', () => {
        const { root, set } = render(Host, [providePicklistConfig({ reorder: 'target' })]);
        const groups = () =>
            [...root.querySelectorAll('.duc-picklist__controls--reorder')].map(group =>
                group.getAttribute('aria-label')
            );
        expect(groups()).toEqual(['Reorder Selected']);
        set(host => host.reorder.set('source'));
        expect(groups()).toEqual(['Reorder Available']);
        set(host => host.reorder.set(true));
        expect(groups()).toEqual(['Reorder Available', 'Reorder Selected']);
    });
});

describe('selecting', () => {
    it('toggles a row with a press, and says which list changed', () => {
        const { click, row, selected, host } = render(Host);
        click(row('source', 'Grace'));
        expect(selected('source')).toEqual(['Grace']);
        expect(host.selections.slice(-1)[0]).toEqual({ side: 'source', items: [people()[1]] });
        click(row('source', 'Grace'));
        expect(selected('source')).toEqual([]);
    });

    it('selects a range with Shift and a press, passing over a disabled row', () => {
        const { click, row, selected } = render(Host);
        click(row('source', 'Ada'));
        click(row('source', 'Margaret'), { shiftKey: true });
        expect(selected('source')).toEqual(['Ada', 'Grace', 'Margaret']);
    });

    it('never selects a disabled row', () => {
        const { click, row, selected } = render(Host);
        click(row('source', 'Linus'));
        expect(selected('source')).toEqual([]);
    });

    it('toggles with Space and moves with the arrows, past a disabled row', () => {
        const { press, row, selected } = render(Host);
        row('source', 'Grace').focus();
        press(row('source', 'Grace'), 'ArrowDown');
        expect(document.activeElement).toBe(row('source', 'Margaret'));
        press(row('source', 'Margaret'), ' ');
        expect(selected('source')).toEqual(['Margaret']);
    });

    it('selects every row shown with Ctrl+A, then none', () => {
        const { press, row, selected } = render(Host);
        row('source', 'Ada').focus();
        press(row('source', 'Ada'), 'a', { ctrlKey: true });
        expect(selected('source')).toEqual(['Ada', 'Grace', 'Margaret']);
        press(row('source', 'Ada'), 'a', { ctrlKey: true });
        expect(selected('source')).toEqual([]);
    });

    it('selects and clears from code', () => {
        const view = render(Host);
        view.picklist().selectAll('source');
        view.update();
        expect(view.selected('source')).toEqual(['Ada', 'Grace', 'Margaret']);
        view.picklist().clearSelection();
        view.update();
        expect(view.selected('source')).toEqual([]);
    });
});

describe('moving between the lists', () => {
    it('moves the selection, in list order, selected where it lands, and says so', () => {
        const { click, row, button, names, selected, host } = render(Host);
        click(row('source', 'Margaret'));
        click(row('source', 'Ada'));
        click(button('Move selected to Selected'));
        expect(names('source')).toEqual(['Grace', 'Linus']);
        expect(names('target')).toEqual(['Ada', 'Margaret']);
        expect(selected('target')).toEqual(['Ada', 'Margaret']);
        expect(selected('source')).toEqual([]);
        expect(host.transfers.slice(-1)[0]).toEqual({
            items: [people()[0], people()[3]],
            from: 'source',
            to: 'target'
        });
        expect(announced).toEqual(['2 items added to Selected']);
    });

    it('takes focus to the first moved item', async () => {
        const view = render(Host);
        view.click(view.row('source', 'Grace'));
        const move = view.button('Move selected to Selected');
        move.focus();
        view.click(move);
        await view.fixture.whenStable();
        view.update();
        expect(document.activeElement).toBe(view.row('target', 'Grace'));
    });

    it('moves everything back with move all, leaving the locked row', () => {
        const { click, button, names } = render(Host);
        click(button('Move all to Selected'));
        expect(names('source')).toEqual(['Linus']);
        expect(names('target')).toEqual(['Ada', 'Grace', 'Margaret']);
        click(button('Move all to Available'));
        expect(names('target')).toEqual([]);
        expect(announced.slice(-1)[0]).toBe('3 items added to Available');
    });

    it('disables each move button while it would do nothing', () => {
        const { click, row, button } = render(Host);
        expect(button('Move selected to Selected').disabled).toBe(true);
        expect(button('Move all to Selected').disabled).toBe(false);
        expect(button('Move selected to Available').disabled).toBe(true);
        expect(button('Move all to Available').disabled).toBe(true);
        click(row('source', 'Ada'));
        expect(button('Move selected to Selected').disabled).toBe(false);
    });

    it('moves the selection with Enter, rather than toggling a row', () => {
        const { click, press, row, names, selected } = render(Host);
        click(row('source', 'Grace'));
        row('source', 'Grace').focus();
        press(row('source', 'Grace'), 'Enter');
        expect(names('target')).toEqual(['Grace']);
        expect(selected('target')).toEqual(['Grace']);
    });

    it('moves the selection once for Enter held down', async () => {
        const view = render(Host);
        view.click(view.row('source', 'Ada'));
        view.row('source', 'Ada').focus();
        view.press(view.row('source', 'Ada'), 'Enter');
        await view.fixture.whenStable();
        view.press(document.activeElement ?? view.root, 'Enter', { repeat: true });
        expect(view.names('target')).toEqual(['Ada']);
    });

    it('moves one row with a double click', () => {
        const { row, names, update } = render(Host);
        row('source', 'Margaret').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        update();
        expect(names('target')).toEqual(['Margaret']);
    });

    it('moves with methods, too', () => {
        const view = render(Host);
        view.picklist().selectAll('source');
        view.picklist().moveSelected('source');
        view.update();
        expect(view.names('target')).toEqual(['Ada', 'Grace', 'Margaret']);
        view.picklist().moveAll('target');
        view.update();
        expect(view.names('target')).toEqual([]);
    });

    it('keys rows by trackBy, so a new copy of an item keeps its selection', () => {
        const { click, row, selected, set } = render(Host);
        click(row('source', 'Grace'));
        set(host => host.source.set(people()));
        expect(selected('source')).toEqual(['Grace']);
    });
});

describe('reordering', () => {
    it('moves a block a step, keeping its shape, with reorderItems', () => {
        const items = ['a', 'b', 'c', 'd', 'e'];
        expect(reorderItems(items, new Set(['b', 'c']), 'up')).toEqual(['b', 'c', 'a', 'd', 'e']);
        expect(reorderItems(items, new Set(['a', 'c']), 'up')).toEqual(['a', 'c', 'b', 'd', 'e']);
        expect(reorderItems(items, new Set(['d']), 'down')).toEqual(['a', 'b', 'c', 'e', 'd']);
        expect(reorderItems(items, new Set(['b', 'd']), 'top')).toEqual(['b', 'd', 'a', 'c', 'e']);
        expect(reorderItems(items, new Set(['a', 'c']), 'bottom')).toEqual([
            'b',
            'd',
            'e',
            'a',
            'c'
        ]);
    });

    function withTarget() {
        const view = render(Host);
        view.set(host => {
            host.target.set(host.source().filter(person => !person.locked));
            host.source.set(host.source().filter(person => person.locked));
        });
        return view;
    }

    it('moves the target selection with the buttons, and says so', () => {
        const { click, row, step, names, host } = withTarget();
        click(row('target', 'Margaret'));
        click(step('target', 'Move up'));
        expect(names('target')).toEqual(['Ada', 'Margaret', 'Grace']);
        expect(host.reorders.slice(-1)[0]?.items.map(person => person.name)).toEqual([
            'Ada',
            'Margaret',
            'Grace'
        ]);
        expect(host.reorders.slice(-1)[0]?.side).toBe('target');
        expect(announced.slice(-1)[0]).toBe('Selected reordered');
    });

    it('moves the source selection with its own buttons, and leaves the target alone', () => {
        const { click, row, step, names, host } = render(Host);
        expect(step('source', 'Move up').disabled).toBe(true);
        click(row('source', 'Grace'));
        expect(step('target', 'Move up').disabled).toBe(true);
        click(step('source', 'Move up'));
        expect(names('source')).toEqual(['Grace', 'Ada', 'Linus', 'Margaret']);
        expect(step('source', 'Move up').disabled).toBe(true);
        expect(step('source', 'Move down').disabled).toBe(false);
        expect(host.source().map(person => person.name)).toEqual([
            'Grace',
            'Ada',
            'Linus',
            'Margaret'
        ]);
        expect(host.target()).toEqual([]);
        expect(host.reorders.map(event => event.side)).toEqual(['source']);
        expect(announced).toEqual(['Available reordered']);
    });

    it('moves a list’s selection to its top and bottom, disabled once it is there', () => {
        const { click, row, step, names } = render(Host);
        expect(step('source', 'Move to top').disabled).toBe(true);
        click(row('source', 'Grace'));
        click(row('source', 'Margaret'));
        click(step('source', 'Move to top'));
        expect(names('source')).toEqual(['Grace', 'Margaret', 'Ada', 'Linus']);
        expect(step('source', 'Move to top').disabled).toBe(true);
        click(step('source', 'Move to bottom'));
        expect(names('source')).toEqual(['Ada', 'Linus', 'Grace', 'Margaret']);
        expect(step('source', 'Move to bottom').disabled).toBe(true);
        expect(step('source', 'Move to top').disabled).toBe(false);
    });

    it('steps the source with Alt and an arrow, and focus follows', async () => {
        const view = render(Host);
        view.click(view.row('source', 'Ada'));
        view.row('source', 'Ada').focus();
        view.press(view.row('source', 'Ada'), 'ArrowDown', { altKey: true });
        await view.fixture.whenStable();
        view.update();
        expect(view.names('source')).toEqual(['Grace', 'Ada', 'Linus', 'Margaret']);
        expect(document.activeElement).toBe(view.row('source', 'Ada'));
    });

    it('keeps the source in its order when only the target reorders', () => {
        const view = render(Host);
        view.set(host => host.reorder.set('target'));
        view.click(view.row('source', 'Grace'));
        view.row('source', 'Grace').focus();
        view.press(view.row('source', 'Grace'), 'ArrowUp', { altKey: true });
        view.picklist().reorderSelected('source', 'top');
        view.update();
        expect(view.names('source')).toEqual(['Ada', 'Grace', 'Linus', 'Margaret']);
    });

    it('steps with Alt and an arrow, keeps focus on the moved item, and disables what would do nothing', async () => {
        const view = withTarget();
        view.click(view.row('target', 'Ada'));
        view.row('target', 'Ada').focus();
        expect(view.step('target', 'Move up').disabled).toBe(true);
        view.press(view.row('target', 'Ada'), 'ArrowDown', { altKey: true });
        await view.fixture.whenStable();
        view.update();
        expect(view.names('target')).toEqual(['Grace', 'Ada', 'Margaret']);
        expect(document.activeElement).toBe(view.row('target', 'Ada'));
        expect(view.step('target', 'Move up').disabled).toBe(false);
    });

    it('reorders from code to an end', () => {
        const view = withTarget();
        view.click(view.row('target', 'Margaret'));
        view.picklist().reorderSelected('target', 'top');
        view.update();
        expect(view.names('target')).toEqual(['Margaret', 'Ada', 'Grace']);
    });

    it('does not reorder with reorder off', () => {
        const view = withTarget();
        view.set(host => host.reorder.set(false));
        view.click(view.row('target', 'Margaret'));
        view.row('target', 'Margaret').focus();
        view.press(view.row('target', 'Margaret'), 'ArrowUp', { altKey: true });
        expect(view.names('target')).toEqual(['Ada', 'Grace', 'Margaret']);
    });
});

describe('filtering', () => {
    const type = (view: ReturnType<typeof render<Host>>, side: Side, query: string) => {
        const input = required(view.pane(side).querySelector('input'));
        input.value = query;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        view.update();
        return input;
    };

    it('has no filter unless asked', () => {
        const { root } = render(Host);
        expect(root.querySelector('.duc-picklist__filter')).toBe(null);
    });

    it('keeps the rows whose text contains the query, in any case', () => {
        const view = render(Host);
        view.set(host => host.filter.set(true));
        const input = type(view, 'source', 'GR');
        expect(input.getAttribute('aria-label')).toBe('Filter Available');
        expect(view.names('source')).toEqual(['Grace']);
        type(view, 'source', 'zz');
        expect(view.pane('source').querySelector('.duc-listbox__status')?.textContent?.trim()).toBe(
            'No matches'
        );
    });

    it('ignores accents, as every list drawn from data does', () => {
        const view = render(Host);
        view.set(host => {
            host.filter.set(true);
            host.source.set([{ id: 9, name: 'Zoé' }]);
        });
        type(view, 'source', 'zoe');
        expect(view.names('source')).toEqual(['Zoé']);
    });

    it('steps past the rows shown, and leaves those filtered out in their places', () => {
        const view = render(Host);
        view.set(host => {
            host.filter.set(true);
            host.source.set([]);
            host.target.set(['Ada', 'Bob', 'Alan', 'Ben'].map((name, id) => ({ id, name })));
        });
        type(view, 'target', 'a');
        view.click(view.row('target', 'Alan'));
        view.click(view.step('target', 'Move up'));
        expect(view.names('target')).toEqual(['Alan', 'Ada']);
        expect(view.step('target', 'Move up').disabled).toBe(true);
        type(view, 'target', '');
        expect(view.names('target')).toEqual(['Alan', 'Bob', 'Ada', 'Ben']);
    });

    it('moves only the rows shown with move all', () => {
        const view = render(Host);
        view.set(host => host.filter.set(true));
        type(view, 'source', 'a');
        view.click(view.button('Move all to Selected'));
        type(view, 'source', '');
        expect(view.names('target')).toEqual(['Ada', 'Grace', 'Margaret']);
        expect(view.names('source')).toEqual(['Linus']);
    });

    it('keeps the selection in place for Enter and Alt with an arrow in the filter', () => {
        const view = render(Host);
        view.set(host => host.filter.set(true));
        view.click(view.row('source', 'Grace'));
        const input = type(view, 'source', '');
        input.focus();
        expect(view.press(input, 'Enter').defaultPrevented).toBe(false);
        view.press(input, 'ArrowUp', { altKey: true });
        expect(view.names('source')).toEqual(['Ada', 'Grace', 'Linus', 'Margaret']);
    });

    it('goes from the filter to the rows with the down arrow', () => {
        const view = render(Host);
        view.set(host => host.filter.set(true));
        const input = type(view, 'source', '');
        input.focus();
        view.press(input, 'ArrowDown');
        expect(document.activeElement).toBe(view.row('source', 'Ada'));
    });
});

describe('a disabled picklist', () => {
    it('moves nothing, selects nothing, and says so', () => {
        const { root, set, button, click, row, selected, listbox } = render(Host);
        set(host => host.disabled.set(true));
        expect(root.querySelector('durusu-picklist')?.getAttribute('aria-disabled')).toBe('true');
        expect(listbox('source').getAttribute('aria-disabled')).toBe('true');
        click(row('source', 'Ada'));
        expect(selected('source')).toEqual([]);
        expect(button('Move all to Selected').disabled).toBe(true);
    });
});

describe('dragging', () => {
    const ROW = 20;

    /** Fakes layout: the source box at x 0–200, the target at 300–500. */
    function layOut(view: ReturnType<typeof render<Host>>) {
        const shape = (element: HTMLElement, left: number, top: number, height: number) => {
            const rect = {
                x: left,
                y: top,
                left,
                top,
                width: 200,
                height,
                right: left + 200,
                bottom: top + height
            };
            element.getBoundingClientRect = () => ({ ...rect, toJSON: () => rect }) as DOMRect;
        };
        for (const [side, left] of [
            ['source', 0],
            ['target', 300]
        ] as const) {
            shape(view.box(side), left, 0, ROW * 6);
            view.rows(side).forEach((each, index) => shape(each, left, index * ROW, ROW));
        }
    }

    function start(view: ReturnType<typeof render<Host>>, side: Side, name: string) {
        const from = view.row(side, name);
        const rect = from.getBoundingClientRect();
        pressOn(from, { clientX: rect.left + 10, clientY: rect.top + 10 });
        movePointerTo({ clientX: rect.left + 10, clientY: rect.top + 20 });
    }

    function drag(
        view: ReturnType<typeof render<Host>>,
        name: string,
        clientX: number,
        clientY: number
    ) {
        start(view, 'source', name);
        movePointerTo({ clientX, clientY });
        releasePointer({ clientX, clientY });
        view.update();
    }

    it('drags nothing unless asked', () => {
        const view = render(Host);
        expect(view.row('source', 'Ada').classList.contains('dub-drag')).toBe(true);
        layOut(view);
        drag(view, 'Ada', 310, 10);
        expect(view.names('target')).toEqual([]);
    });

    it('drops a row into the other list', () => {
        const view = render(Host);
        view.set(host => host.drag.set(true));
        layOut(view);
        drag(view, 'Grace', 310, 10);
        expect(view.names('target')).toEqual(['Grace']);
        expect(view.host.transfers.slice(-1)[0]?.items.map(person => person.name)).toEqual([
            'Grace'
        ]);
    });

    it('brings the rest of the selection with a selected row', () => {
        const view = render(Host);
        view.set(host => host.drag.set(true));
        view.click(view.row('source', 'Ada'));
        view.click(view.row('source', 'Margaret'));
        layOut(view);
        drag(view, 'Ada', 310, 10);
        expect(view.names('target')).toEqual(['Ada', 'Margaret']);
    });

    it('drops a selection beside one of its own rows before the next row that stays', () => {
        const view = render(Host);
        view.set(host => {
            host.drag.set(true);
            host.source.set([]);
            host.target.set(['A', 'B', 'C', 'D'].map((name, id) => ({ id, name })));
        });
        view.click(view.row('target', 'A'));
        view.click(view.row('target', 'C'));
        layOut(view);
        // Into the lower half of B, before C, which moves too.
        start(view, 'target', 'A');
        movePointerTo({ clientX: 310, clientY: 35 });
        releasePointer({ clientX: 310, clientY: 35 });
        view.update();
        expect(view.names('target')).toEqual(['B', 'A', 'C', 'D']);
    });

    it('drops a source row at its new place, unless only the target reorders', () => {
        const view = render(Host);
        view.set(host => host.drag.set(true));
        layOut(view);
        // Into the lower half of Linus.
        drag(view, 'Ada', 10, 55);
        expect(view.names('source')).toEqual(['Grace', 'Linus', 'Ada', 'Margaret']);
        view.set(host => host.reorder.set('target'));
        layOut(view);
        drag(view, 'Grace', 10, 55);
        expect(view.names('source')).toEqual(['Grace', 'Linus', 'Ada', 'Margaret']);
    });

    it('moves the new copy of an item that was fetched again as it was dragged', () => {
        const view = render(Host);
        view.set(host => host.drag.set(true));
        layOut(view);
        start(view, 'source', 'Grace');
        view.set(host => host.source.set(people()));
        movePointerTo({ clientX: 310, clientY: 10 });
        releasePointer({ clientX: 310, clientY: 10 });
        view.update();
        expect(view.names('target')).toEqual(['Grace']);
        expect(view.names('source')).toEqual(['Ada', 'Linus', 'Margaret']);
    });

    it('drags no disabled row', () => {
        const view = render(Host);
        view.set(host => host.drag.set(true));
        layOut(view);
        drag(view, 'Linus', 310, 10);
        expect(view.names('target')).toEqual([]);
    });

    it('shows a line where the drop would land, and leaves the rows in place', () => {
        const view = render(Host);
        view.set(host => {
            host.drag.set(true);
            host.target.set([{ id: 9, name: 'Barbara' }]);
        });
        layOut(view);
        start(view, 'source', 'Ada');
        movePointerTo({ clientX: 310, clientY: 3 });
        expect(view.row('target', 'Barbara').classList).toContain('duc-picklist__drop--before');
        expect(view.row('target', 'Barbara').style.transform).toBe('');
        movePointerTo({ clientX: 310, clientY: 17 });
        expect(view.row('target', 'Barbara').classList).toContain('duc-picklist__drop--after');
        releasePointer({ clientX: 310, clientY: 17 });
        view.update();
        expect(view.root.querySelector('.duc-picklist__drop--after')).toBe(null);
        expect(view.names('target')).toEqual(['Barbara', 'Ada']);
    });

    it('lines the top of an empty list', () => {
        const view = render(Host);
        view.set(host => host.drag.set(true));
        layOut(view);
        start(view, 'source', 'Ada');
        movePointerTo({ clientX: 310, clientY: 10 });
        const empty = required(view.box('target').querySelector('.duc-listbox__status'));
        expect(empty.classList).toContain('duc-picklist__drop--empty');
        releasePointer({ clientX: 310, clientY: 10 });
        expect(empty.classList).not.toContain('duc-picklist__drop--empty');
    });

    it('shows the travelling row as a copy in the picklist’s classes', () => {
        const view = render(Host);
        view.set(host => host.drag.set(true));
        layOut(view);
        start(view, 'source', 'Ada');
        const preview = document.querySelector<HTMLElement>('.duc-picklist__preview');
        expect(preview?.classList.contains('duc-picklist')).toBe(true);
        expect(preview?.getAttribute('aria-hidden')).toBe('true');
        expect(preview?.querySelector('[id]')).toBe(null);
        releasePointer({ clientX: 10, clientY: 30 });
        expect(document.querySelector('.duc-picklist__preview')).toBe(null);
    });
});

describe('config and labels', () => {
    it('falls back to the config for an unset input', () => {
        const { root } = render(Host, [
            providePicklistConfig({ showFilter: true, reorder: false })
        ]);
        expect(root.querySelectorAll('.duc-picklist__filter').length).toBe(2);
        expect(root.querySelector('.duc-picklist__controls--reorder')).toBe(null);
    });

    it('says everything in the labels’ words', () => {
        const { pane, button, click } = render(Host, [
            providePicklistLabels({
                source: 'Disponibles',
                target: 'Choisis',
                moveAllTo: list => `Tout déplacer vers ${list}`,
                moved: (count, list) => `${String(count)} ajoutés à ${list}`
            })
        ]);
        expect(pane('source').querySelector('.duc-picklist__heading')?.textContent?.trim()).toBe(
            'Disponibles'
        );
        click(button('Tout déplacer vers Choisis'));
        expect(announced).toEqual(['3 ajoutés à Choisis']);
    });

    it('says one item in the singular', () => {
        const { click, row, button } = render(Host);
        click(row('source', 'Ada'));
        click(button('Move selected to Selected'));
        expect(announced).toEqual(['1 item added to Selected']);
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the picklist stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        const logger = { warn: (message: string) => warnings.push(message) };
        css = compile(here('./picklist.scss'), { ...options, logger }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('has the design system’s spacing and heading', () => {
        expect(css).toContain('var(--duc-picklist-gap, 12px)');
        expect(css).toContain('var(--duc-picklist-controls-gap, 8px)');
        expect(css).toContain('var(--duc-picklist-list-height, 12rem)');
        expect(css).toContain(
            'var(--duc-picklist-heading-font, var(--durusu-sys-font-weight-semibold) var(--durusu-sys-title-small-font-size)/var(--durusu-sys-title-small-line-height) var(--durusu-sys-font-family))'
        );
        expect(css).toContain(
            'var(--duc-picklist-heading-text-color, var(--durusu-sys-on-surface))'
        );
    });

    it('drags a row with the drag state layer and elevation-2, and lands it at a primary line', () => {
        expect(css).toContain('calc(var(--durusu-sys-opacity-drag) * 100%)');
        expect(css).toContain(
            'var(--duc-picklist-drag-elevation-shadow, var(--durusu-sys-elevation-2))'
        );
        expect(css).toContain('var(--duc-picklist-drop-line-color, var(--durusu-sys-primary))');
        expect(css).toContain('var(--duc-picklist-drop-line-width, 2px)');
    });

    it('leaves the box, rows and scrollbar to the listbox', () => {
        expect(css).not.toContain('scroll-area');
        expect(css).not.toContain('scrollbar');
        expect(css).not.toMatch(/\.duc-picklist__list\s*\{[^}]*border:/);
    });

    it('draws the buttons’ icons smaller than an icon button’s own', () => {
        expect(css).toContain(
            '--duc-button-medium-icon-only-size: var(--duc-picklist-controls-icon-size, 1rem)'
        );
    });

    it('keeps one height for the rows and for the line of an empty list', () => {
        expect(css).toMatch(
            /\.duc-picklist__list > \.duc-listbox__status \{[^}]*block-size: var\(--duc-picklist-list-height, 12rem\)/
        );
    });

    it('stacks by its own width, and turns the arrows when it does', () => {
        expect(css).toContain('container: duc-picklist/inline-size');
        expect(css).toMatch(
            /@container duc-picklist \(inline-size < 40rem\)[\s\S]*rotate\(90deg\)/
        );
    });

    it('mirrors the arrows on a right-to-left page', () => {
        expect(css).toMatch(/\[dir=rtl\] \.duc-picklist__arrow[\s\S]*scaleX\(-1\)/);
    });
});

describe('picklist overrides', () => {
    const themeOnly = (body: string) =>
        compileString(`@use 'picklist/picklist-theme' as picklist;\n${body}`, options).css;

    it('writes a known token as its hook', () => {
        expect(themeOnly(`.t { @include picklist.overrides((list-height: 16rem)); }`)).toContain(
            '--duc-picklist-list-height: 16rem'
        );
    });

    it('fails the build on a token it does not have', () => {
        for (const unknown of [
            'list-border-color',
            'list-background-color',
            'scrollbar-thumb-color',
            'receiving-border-color',
            'header-font-size'
        ]) {
            expect(() =>
                themeOnly(`.t { @include picklist.overrides((${unknown}: red)); }`)
            ).toThrow();
        }
    });

    it('is in the index, as picklist-overrides', () => {
        const themed = compileString(
            `@use 'index' as durusu;\n.t { @include durusu.picklist-overrides((gap: 4px)); }`,
            options
        ).css;
        expect(themed).toContain('--duc-picklist-gap: 4px');
    });
});
