// @vitest-environment jsdom

import {
    ChangeDetectionStrategy,
    Component,
    computed,
    forwardRef,
    signal,
    viewChildren
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ListOption } from './option';
import { OptionCursor } from './option-cursor';
import { DURUSU_OPTION_PARENT, OptionParent, AnyOption } from './option-parent';
import { fold, groupOptionRows, matches, segments, toOptionRows } from './option-filter';
import { ValueSelection } from '@durusu/base/collections';

/** A parent built on the engine, as the components are: a cursor and a selection. */
@Component({
    selector: 'durusu-engine-host',
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [{ provide: DURUSU_OPTION_PARENT, useExisting: forwardRef(() => EngineHost) }],
    template: `
        @for (fruit of fruits(); track fruit) {
            <durusu-option [id]="fruit" [value]="fruit" [disabled]="fruit === 'pear'">{{
                fruit
            }}</durusu-option>
        }
        <durusu-option id="none">None</durusu-option>
    `,
    imports: [ListOption]
})
class EngineHost implements OptionParent {
    static focus: 'rows' | 'input' = 'rows';

    readonly fruits = signal(['apple', 'banana', 'pear', 'cherry']);
    readonly value = signal<unknown>(null);
    readonly multiple = signal(false);
    readonly limit = signal<number | undefined>(undefined);
    readonly open = signal(true);
    /** Values a filter hides. */
    readonly hidden = signal<readonly unknown[]>([]);
    readonly useActiveDescendant = EngineHost.focus === 'input';
    readonly commits: unknown[] = [];

    readonly options = viewChildren(ListOption);
    /** As a select keeps its multiple value: in the rows' order. */
    readonly listed = signal(false);

    readonly selection = new ValueSelection({
        value: this.value,
        multiple: this.multiple,
        compareWith: signal((first: unknown, second: unknown) => first === second),
        limit: this.limit,
        listed: computed(() => (this.listed() ? this.options().map(option => option.value()) : [])),
        noneShowsChosen: true,
        commit: value => {
            this.value.set(value);
            this.commits.push(value);
        }
    });

    readonly cursor = new OptionCursor<AnyOption>({
        options: this.options,
        shown: this.open,
        focus: EngineHost.focus,
        wrap: true,
        homeAndEnd: true
    });

    readonly activeOption = this.cursor.active;

    _isSelected(option: AnyOption): boolean {
        return this.selection.has(option.value());
    }

    _optionPicked(option: AnyOption): void {
        this.selection.pick(option.value());
    }

    _isOptionHidden(option: AnyOption): boolean {
        return this.hidden().includes(option.value());
    }
}

let fixture: ComponentFixture<EngineHost>;
let host: EngineHost;

function setup(focus: 'rows' | 'input' = 'rows'): void {
    // jsdom lays nothing out, and has no scrolling to do it with.
    Element.prototype.scrollIntoView ??= () => undefined;
    EngineHost.focus = focus;
    TestBed.configureTestingModule({ imports: [EngineHost] });
    fixture = TestBed.createComponent(EngineHost);
    host = fixture.componentInstance;
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
}

const row = (id: string) => document.getElementById(id) as HTMLElement;
const activeRows = () =>
    [...document.querySelectorAll('.duc-option--active')].map(element => element.id);
const key = (name: string) => {
    const event = new KeyboardEvent('keydown', { key: name, cancelable: true });
    host.cursor.onKeydown(event);
    fixture.detectChanges();
    return event;
};

afterEach(() => {
    fixture?.destroy();
    document.body.replaceChildren();
});

describe('OptionCursor', () => {
    it('paints exactly the row the keys are on, with nothing to mark', () => {
        setup();
        host.cursor.moveToFirst();
        fixture.detectChanges();
        expect(activeRows()).toEqual(['apple']);

        key('ArrowDown');
        expect(activeRows()).toEqual(['banana']);
    });

    it('passes over disabled rows, and wraps when asked', () => {
        setup();
        host.cursor.mark(1);
        key('ArrowDown');
        expect(activeRows()).toEqual(['cherry']);

        key('End');
        key('ArrowDown');
        expect(activeRows()).toEqual(['apple']);
    });

    it('finds a row by typing its label', () => {
        setup();
        host.cursor.moveToFirst();
        key('c');
        expect(activeRows()).toEqual(['cherry']);
    });

    it('focuses the active row when focus is in the rows', () => {
        setup('rows');
        const scroll = vi.fn();
        for (const id of ['apple', 'banana']) row(id).scrollIntoView = scroll;
        host.cursor.moveTo(1);

        expect(document.activeElement).toBe(row('banana'));
        expect(scroll).toHaveBeenCalled();
    });

    it('leaves focus alone and names the row for aria-activedescendant otherwise', () => {
        setup('input');
        const input = document.body.appendChild(document.createElement('input'));
        input.focus();
        for (const id of ['apple', 'banana']) row(id).scrollIntoView = vi.fn();

        host.cursor.moveTo(1);

        expect(document.activeElement).toBe(input);
        expect(host.cursor.activeId()).toBe('banana');
    });

    it('has no active row while the rows are not on show, the keys still moving', () => {
        setup();
        host.cursor.moveToFirst();
        host.open.set(false);
        fixture.detectChanges();
        expect(activeRows()).toEqual([]);
        expect(host.cursor.activeId()).toBeNull();

        key('ArrowDown');
        expect(host.cursor.keys.activeIndex()).toBe(1);

        host.open.set(true);
        fixture.detectChanges();
        expect(activeRows()).toEqual(['banana']);
    });

    it('marks a row without revealing it', () => {
        setup('rows');
        const outside = document.body.appendChild(document.createElement('button'));
        outside.focus();

        host.cursor.mark(3);
        fixture.detectChanges();

        expect(activeRows()).toEqual(['cherry']);
        expect(document.activeElement).toBe(outside);
    });

    it('passes over rows a filter hides, by the keys and by typing', () => {
        setup();
        host.hidden.set(['banana']);
        fixture.detectChanges();
        host.cursor.moveToFirst();
        key('ArrowDown');
        expect(activeRows()).toEqual(['cherry']);

        key('b');
        expect(activeRows()).toEqual(['cherry']);
    });

    it('lets go of a row that leaves the list', () => {
        setup();
        host.cursor.mark(0);
        host.fruits.set(['banana', 'cherry']);
        fixture.detectChanges();

        expect(activeRows()).toEqual([]);
        expect(host.cursor.active()).toBeNull();
    });
});

describe('value selection, one value', () => {
    it('chooses a row, and says nothing when it is already chosen', () => {
        setup();
        row('banana').click();
        row('banana').click();
        fixture.detectChanges();

        expect(host.value()).toBe('banana');
        expect(host.commits).toEqual(['banana']);
        expect(row('banana').getAttribute('aria-selected')).toBe('true');
    });

    it('clears with a row of no value, which shows chosen while nothing else is', () => {
        setup();
        expect(host.selection.has((host.options().slice(-1)[0] as AnyOption).value())).toBe(true);
        host.value.set('apple');
        row('none').click();

        expect(host.value()).toBeNull();
    });

    it('reads a value written from outside at once', () => {
        setup();
        host.value.set('cherry');
        fixture.detectChanges();

        expect(row('cherry').classList).toContain('duc-option--selected');
        expect(host.commits).toEqual([]);
    });
});

describe('value selection, several values', () => {
    function multiple(): void {
        setup();
        host.multiple.set(true);
        host.value.set([]);
    }

    it('toggles a row in and out', () => {
        multiple();
        row('apple').click();
        row('cherry').click();
        row('apple').click();

        expect(host.value()).toEqual(['cherry']);
    });

    it('keeps the order chosen, or the rows’ order when asked', () => {
        multiple();
        row('cherry').click();
        row('apple').click();
        expect(host.value()).toEqual(['cherry', 'apple']);

        host.listed.set(true);
        host.value.set([]);
        row('cherry').click();
        row('apple').click();
        expect(host.value()).toEqual(['apple', 'cherry']);
    });

    it('stops at its limit, and says when it reached it', () => {
        multiple();
        host.limit.set(2);

        expect(host.selection.add(['apple'])).toBe('added');
        expect(host.selection.add(['banana', 'cherry'])).toBe('limited');
        expect(host.value()).toEqual(['apple', 'banana']);
        expect(host.selection.atLimit()).toBe(true);
        expect(host.selection.add(['cherry'])).toBe('unchanged');
        expect(host.commits).toHaveLength(2);
    });

    it('takes no pick past its limit, and says the choice did not change', () => {
        multiple();
        host.limit.set(1);
        row('apple').click();
        row('cherry').click();
        expect(host.value()).toEqual(['apple']);
        expect(host.selection.pick('cherry')).toBe(false);
    });

    it('undoes a "Select all" that the limit cut short', () => {
        multiple();
        host.limit.set(2);
        const all = ['apple', 'banana', 'cherry'];

        expect(host.selection.toggleAll(all)).toBe('limited');
        expect(host.value()).toEqual(['apple', 'banana']);

        expect(host.selection.toggleAll(all)).toBe('removed');
        expect(host.value()).toEqual([]);
    });

    it('chooses every one of some rows, then none, keeping others', () => {
        multiple();
        host.value.set(['kiwi']);

        expect(host.selection.toggleAll(['apple', 'banana'])).toBe('added');
        expect(host.value()).toEqual(['kiwi', 'apple', 'banana']);

        expect(host.selection.toggleAll(['apple', 'banana'])).toBe('removed');
        expect(host.value()).toEqual(['kiwi']);
        expect(host.selection.toggleAll([])).toBe('unchanged');
    });

    it('tells all, some and none chosen', () => {
        multiple();
        const rows = host
            .options()
            .slice(0, 2)
            .map(option => option.value());
        expect(host.selection.someSelected(rows)).toBe(false);

        host.value.set(['apple']);
        expect(host.selection.someSelected(rows)).toBe(true);

        host.value.set(['apple', 'banana']);
        expect(host.selection.allSelected(rows)).toBe(true);
        expect(host.selection.allSelected([])).toBe(false);
    });

    it('clears to an empty array, once', () => {
        multiple();
        host.value.set(['apple']);

        expect(host.selection.clear()).toBe(true);
        expect(host.selection.clear()).toBe(false);
        expect(host.value()).toEqual([]);
    });

    it('reads a value that is not an array as none', () => {
        multiple();
        host.value.set('apple');

        expect(host.selection.values()).toEqual([]);
    });
});

describe('matching typed text', () => {
    it('folds an accent written as a mark of its own, in the label or the query', () => {
        const decomposed = 'Sa\u0303o Paulo';
        expect(fold(decomposed)).toBe('sao paulo');
        expect(matches('contains', null, 'sao', decomposed)).toBe(true);
        expect(matches('contains', null, 'sa\u0303o', 'São Paulo')).toBe(true);
        expect(segments(decomposed, 'sao', 'contains')).toEqual([
            { text: 'São', match: true },
            { text: ' Paulo', match: false }
        ]);
    });

    it('keeps a Hangul syllable whole, so it matches no other', () => {
        expect(fold('한국')).toBe('한국');
        expect(matches('contains', null, '학', '한국')).toBe(false);
        expect(matches('contains', null, '한', '한국')).toBe(true);
    });

    it('folds case alike in every locale', () => {
        const turkish = vi.spyOn(String.prototype, 'toLocaleLowerCase').mockReturnValue('ı');
        expect(fold('IĞDIR')).toBe('igdir');
        turkish.mockRestore();
    });

    it('folds case and accents, one unit for one', () => {
        expect(fold('São Paulo')).toBe('sao paulo');
        expect(fold('Zürich')).toBe('zurich');
        expect(fold('PLAIN text')).toBe('plain text');
        expect(fold('Ærø').length).toBe(3);
    });

    it('matches anywhere for contains, at a word for startsWith', () => {
        expect(matches('contains', null, 'ulo', 'São Paulo')).toBe(true);
        expect(matches('startsWith', null, 'ulo', 'São Paulo')).toBe(false);
        expect(matches('startsWith', null, 'pau', 'São Paulo')).toBe(true);
        expect(matches('none', null, 'x', 'São Paulo')).toBe(true);
        expect(matches('contains', null, '  ', 'anything')).toBe(true);
    });

    it('matches a query with a space at any word, as segments marks it', () => {
        const label = 'New York City';
        expect(matches('startsWith', null, 'york c', label)).toBe(true);
        expect(segments(label, 'york c', 'startsWith')).toEqual([
            { text: 'New ', match: false },
            { text: 'York C', match: true },
            { text: 'ity', match: false }
        ]);
    });

    it('marks the match in the label as written, accents and all', () => {
        expect(segments('São Paulo', 'sao', 'contains')).toEqual([
            { text: 'São', match: true },
            { text: ' Paulo', match: false }
        ]);
        expect(segments('Lagos', 'x', 'contains')).toEqual([{ text: 'Lagos', match: false }]);
    });

    it('asks a filter of your own, and marks nothing for it', () => {
        const short = (_item: unknown, _query: string, label: string) => label.length < 6;
        expect(matches(short, null, 'q', 'Lagos')).toBe(true);
        expect(matches(short, null, 'q', 'Nairobi')).toBe(false);
        expect(segments('Lagos', 'la', short)).toEqual([{ text: 'Lagos', match: false }]);
    });

    it('reads punctuation in the query as written', () => {
        expect(matches('startsWith', null, 'c++', 'C++ basics')).toBe(true);
        expect(matches('startsWith', null, '(', 'Lagos')).toBe(false);
    });
});

describe('rows from data', () => {
    const cities = [
        { name: 'Nairobi', code: 'NBO', country: 'Kenya' },
        { name: 'Mombasa', code: 'MBA', country: 'Kenya', closed: true },
        { name: 'Lagos', code: 'LOS', country: 'Nigeria' }
    ];

    it('reads each item’s label, value and disabled by key or function', () => {
        const rows = toOptionRows(cities, 'name', (city: { code: string }) => city.code, 'closed');

        expect(rows.map(row => [row.key, row.label, row.value, row.disabled])).toEqual([
            [0, 'Nairobi', 'NBO', false],
            [1, 'Mombasa', 'MBA', true],
            [2, 'Lagos', 'LOS', false]
        ]);
    });

    it('takes the item itself, as text, with no accessors', () => {
        expect(toOptionRows(['a', 2], null, null, null).map(row => [row.label, row.value])).toEqual(
            [
                ['a', 'a'],
                ['2', 2]
            ]
        );
    });

    it('puts rows under their headings in the order the headings first come', () => {
        const rows = toOptionRows(cities, 'name', 'code', null);
        const groups = groupOptionRows(rows, 'country');

        expect(groups.map(group => [group.label, group.rows.map(row => row.label)])).toEqual([
            ['Kenya', ['Nairobi', 'Mombasa']],
            ['Nigeria', ['Lagos']]
        ]);
        expect(groupOptionRows(rows, null)).toEqual([{ key: '', label: null, rows }]);
    });
});
