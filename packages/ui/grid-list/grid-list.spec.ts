// @vitest-environment jsdom
//
// jsdom lays nothing out, so these tests check what the list writes; the examples check layout.
import { ChangeDetectionStrategy, Component, Provider, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { required } from '@durusu/base/testing';
import { GRID_LIST_GAP, GridList } from './grid-list';
import { provideGridListConfig } from './grid-list-config';
import { GridListMediaRatio, GridListRole, GridListSelectionChange } from './grid-list-types';
import { GridListModule } from './grid-list-module';
import { GridTile } from './grid-tile';

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

let fixture: ComponentFixture<unknown>;

function setup<T>(component: Type<T>, providers: Provider[] = []): T {
    TestBed.configureTestingModule({ providers });
    fixture = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    TestBed.tick();
    return fixture.componentInstance as T;
}

const render = () => {
    fixture.detectChanges();
    TestBed.tick();
};
const root = () => fixture.nativeElement as HTMLElement;
const one = <E extends Element = HTMLElement>(selector: string, from: ParentNode = root()) =>
    required(from.querySelector<E>(selector), selector);
const all = (selector: string) => Array.from(root().querySelectorAll<HTMLElement>(selector));
const list = () => one('durusu-grid-list');
const tracks = () => one('.duc-grid-list__tiles');
const styleOf = (element: HTMLElement, property: string) =>
    element.style.getPropertyValue(property);
const key = (target: HTMLElement, name: string, init: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
        ...init
    });
    target.dispatchEvent(event);
    render();
    return event;
};

/** The tracks the browser laid out in the probe, as `getComputedStyle` reports them. */
function laidOut(columns: string): void {
    const original = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
        element instanceof HTMLElement && element.classList.contains('duc-grid-list__probe')
            ? ({ gridTemplateColumns: columns } as CSSStyleDeclaration)
            : original(element, pseudo)
    );
}

@Component({
    selector: 'durusu-host',
    imports: [GridListModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-grid-list
            aria-label="Photos"
            [cols]="cols()"
            [minColumnWidth]="minColumnWidth()"
            [mediaRatio]="mediaRatio()"
            [gap]="gap()"
            [dense]="dense()"
            [role]="role()"
        >
            <durusu-grid-tile id="wide" [colspan]="colspan()" rowspan="2">Wide</durusu-grid-tile>
            <durusu-grid-tile id="cell">Cell</durusu-grid-tile>
        </durusu-grid-list>
    `
})
class Host {
    readonly cols = signal<number | undefined>(3);
    readonly minColumnWidth = signal<string | number | undefined>(undefined);
    readonly mediaRatio = signal<GridListMediaRatio | undefined>(undefined);
    readonly gap = signal<string | number | undefined>(undefined);
    readonly dense = signal<boolean | undefined>(undefined);
    readonly role = signal<GridListRole | undefined>(undefined);
    readonly colspan = signal(2);
}

/** The first list's instance. */
function grid(): GridList {
    return fixture.debugElement.query(node => node.name === 'durusu-grid-list')
        .componentInstance as GridList;
}

describe('the list', () => {
    it('writes its columns, and two at most for a narrow list', () => {
        setup(Host);
        expect(styleOf(list(), '--_cols')).toBe('3');
        expect(styleOf(list(), '--_cols-narrow')).toBe('2');
        expect(grid().columns()).toBe(3);
    });

    it('has the spec’s four columns when given none', () => {
        const host = setup(Host);
        host.cols.set(undefined);
        render();
        expect(styleOf(list(), '--_cols')).toBe('4');
        expect(grid().columns()).toBe(4);
    });

    it('counts the columns the browser laid out, as a narrow list collapses them', () => {
        laidOut('200px 200px');
        setup(Host);
        expect(grid().columns()).toBe(2);
        expect(styleOf(list(), '--_columns')).toBe('2');
        expect(one('#wide').style.gridColumn).toBe('span 2');
    });

    it('writes a media ratio only when given one, so that the token applies otherwise', () => {
        const host = setup(Host);
        expect(styleOf(list(), '--_media-ratio')).toBe('');
        host.mediaRatio.set('16:9');
        render();
        expect(styleOf(list(), '--_media-ratio')).toBe('16 / 9');
    });

    it('warns of a ratio it cannot read, and leaves the token', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const host = setup(Host);
        host.mediaRatio.set('4:0');
        render();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('mediaRatio ignored "4:0"'));
        expect(styleOf(list(), '--_media-ratio')).toBe('');
    });

    it('writes its gap only when given one', () => {
        const host = setup(Host);
        expect(styleOf(list(), '--duc-grid-list-gap')).toBe('');
        host.gap.set(4);
        render();
        expect(styleOf(list(), '--duc-grid-list-gap')).toBe('4px');
        host.gap.set('1rem');
        render();
        expect(styleOf(list(), '--duc-grid-list-gap')).toBe('1rem');
    });

    it('packs densely when asked', () => {
        const host = setup(Host);
        expect(list().classList).not.toContain('duc-grid-list--dense');
        host.dense.set(true);
        render();
        expect(list().classList).toContain('duc-grid-list--dense');
    });

    it('puts its role and name on the list inside, its tiles the items', () => {
        setup(Host);
        expect(tracks().getAttribute('role')).toBe('list');
        expect(tracks().getAttribute('aria-label')).toBe('Photos');
        expect(list().hasAttribute('role')).toBe(false);
        expect(list().hasAttribute('aria-label')).toBe(false);
        expect(all('durusu-grid-tile').map(tile => tile.getAttribute('role'))).toEqual([
            'listitem',
            'listitem'
        ]);
        expect(all('durusu-grid-tile').every(tile => !tile.hasAttribute('tabindex'))).toBe(true);
    });

    it('is a layout only with role none: no list, no items', () => {
        const host = setup(Host);
        host.role.set('none');
        render();
        expect(tracks().hasAttribute('role')).toBe(false);
        expect(all('durusu-grid-tile').every(tile => !tile.hasAttribute('role'))).toBe(true);
    });

    it('lists its tiles, in order', () => {
        setup(Host);
        expect(
            grid()
                .tiles()
                .map(tile => tile._element.id)
        ).toEqual(['wide', 'cell']);
    });
});

describe('a tile', () => {
    it('spans its columns and rows, and writes its rows for its media', () => {
        setup(Host);
        const wide = one('#wide');
        expect(wide.style.gridColumn).toBe('span 2');
        expect(wide.style.gridRow).toBe('span 2');
        expect(styleOf(wide, '--_rowspan')).toBe('2');
        expect(wide.classList).toContain('duc-grid-tile--tall');
        expect(one('#cell').style.gridColumn).toBe('span 1');
    });

    it('spans no more columns than the list has, and says so', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const host = setup(Host);
        host.colspan.set(5);
        render();
        expect(one('#wide').style.gridColumn).toBe('span 3');
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('spans 5 columns of a list with 3')
        );
    });

    it('narrows to a collapsed list without a warning', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        laidOut('300px');
        const host = setup(Host);
        host.colspan.set(3);
        render();
        expect(one('#wide').style.gridColumn).toBe('span 1');
        expect(warn).not.toHaveBeenCalled();
    });

    it('rounds a span, and takes at least one cell', () => {
        const host = setup(Host);
        host.colspan.set(0);
        render();
        expect(one('#wide').style.gridColumn).toBe('span 1');
    });
});

describe('as many columns as fit', () => {
    it('fills the width with columns at least the width given', () => {
        laidOut('180px 180px 180px 180px');
        const host = setup(Host);
        host.cols.set(undefined);
        host.minColumnWidth.set('10rem');
        render();
        expect(list().classList).toContain('duc-grid-list--auto-fill');
        expect(styleOf(list(), '--_track-min')).toBe('10rem');
        expect(styleOf(list(), '--_cols')).toBe('');
        expect(grid().columns()).toBe(4);
        expect(styleOf(list(), '--_columns')).toBe('4');
    });

    it('caps them at cols, by widening the narrowest a column may be', () => {
        const host = setup(Host);
        host.minColumnWidth.set(120);
        render();
        expect(styleOf(list(), '--_track-min')).toBe(
            'max(120px, (100% - 2 * var(--duc-grid-list-gap, 16px)) / 3)'
        );
    });

    it('counts the probe’s tracks, which no tile is in', () => {
        laidOut('200px 200px');
        const host = setup(Host);
        host.minColumnWidth.set('10rem');
        render();
        expect(one('.duc-grid-list__probe').getAttribute('aria-hidden')).toBe('true');
        expect(tracks().querySelector('.duc-grid-list__probe')).toBeNull();
        expect(grid().columns()).toBe(2);
    });

    it('narrows a wide tile to the columns there are, without a warning', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        laidOut('300px');
        const host = setup(Host);
        host.minColumnWidth.set('12rem');
        render();
        expect(grid().columns()).toBe(1);
        expect(one('#wide').style.gridColumn).toBe('span 1');
        expect(warn).not.toHaveBeenCalled();
    });
});

@Component({
    selector: 'durusu-bare-host',
    imports: [GridListModule],
    template: `
        <durusu-grid-list>
            <durusu-grid-tile>Only</durusu-grid-tile>
        </durusu-grid-list>
    `
})
class BareHost {}

describe('configuration', () => {
    it('takes its defaults from the config', () => {
        setup(BareHost, [
            provideGridListConfig({ minColumnWidth: '14rem', mediaRatio: '16:9', dense: true })
        ]);
        expect(list().classList).toContain('duc-grid-list--auto-fill');
        expect(list().classList).toContain('duc-grid-list--dense');
        expect(styleOf(list(), '--_track-min')).toBe('14rem');
        expect(styleOf(list(), '--_media-ratio')).toBe('16 / 9');
    });

    it('takes a role, and selection, from the config', () => {
        setup(BareHost, [provideGridListConfig({ role: 'none' })]);
        expect(tracks().hasAttribute('role')).toBe(false);
        TestBed.resetTestingModule();
        setup(BareHost, [provideGridListConfig({ selectable: true })]);
        expect(tracks().getAttribute('role')).toBe('listbox');
    });
});

@Component({
    selector: 'durusu-nested-host',
    imports: [GridListModule],
    template: `
        <durusu-grid-list cols="2" aria-label="Outer">
            <durusu-grid-tile id="outer">
                <durusu-grid-list cols="2" aria-label="Inner">
                    <durusu-grid-tile id="inner-1">1</durusu-grid-tile>
                    <durusu-grid-tile id="inner-2">2</durusu-grid-tile>
                </durusu-grid-list>
            </durusu-grid-tile>
        </durusu-grid-list>
    `
})
class NestedHost {}

@Component({
    selector: 'durusu-lone-host',
    imports: [GridListModule],
    template: '<durusu-grid-tile colspan="3">Alone</durusu-grid-tile>'
})
class LoneHost {}

describe('a list in a tile', () => {
    it('keeps its own tiles; the outer list has only its own', () => {
        setup(NestedHost);
        const lists = fixture.debugElement
            .queryAll(node => node.name === 'durusu-grid-list')
            .map(node => node.componentInstance as GridList);
        expect(lists[0]?.tiles().length).toBe(1);
        expect(lists[1]?.tiles().length).toBe(2);
    });

    it('joins none when a tile stands outside any list', () => {
        setup(LoneHost);
        const tile = fixture.debugElement.query(node => node.name === 'durusu-grid-tile')
            .componentInstance as GridTile;
        expect(tile._gridList).toBeNull();
        expect(one('durusu-grid-tile').hasAttribute('role')).toBe(false);
        expect(one('durusu-grid-tile').style.gridColumn).toBe('span 3');
    });
});

@Component({
    selector: 'durusu-parts-host',
    imports: [GridListModule],
    template: `
        <durusu-grid-list cols="2" aria-label="Lakes">
            <durusu-grid-tile id="photo">
                <durusu-grid-tile-caption>
                    <button type="button" id="action">Save</button>
                    <span gridTileSubtitle>Kenya</span>
                    <a gridTileTitle gridTileLink href="#nakuru">Lake Nakuru</a>
                </durusu-grid-tile-caption>
                <img gridTileMedia src="data:," alt="" />
            </durusu-grid-tile>
            <durusu-grid-tile id="text">
                <durusu-grid-tile-caption
                    ><span id="only">Only the end</span></durusu-grid-tile-caption
                >
            </durusu-grid-tile>
        </durusu-grid-list>
    `
})
class PartsHost {}

describe('a tile’s parts', () => {
    it('puts the media first and the caption under it', () => {
        setup(PartsHost);
        const children = Array.from(one('#photo').children).map(child => child.className);
        expect(children).toEqual(['duc-grid-tile__media', 'duc-grid-tile__caption']);
        expect(one('.duc-grid-tile__media > img').classList).toContain(
            'duc-grid-tile__media-content'
        );
        expect(one('#photo').classList).toContain('duc-grid-tile--media');
        expect(one('#text').classList).not.toContain('duc-grid-tile--media');
    });

    it('puts the title over the subtitle, and the rest at the end', () => {
        setup(PartsHost);
        const caption = one('#photo durusu-grid-tile-caption');
        expect(Array.from(caption.children).map(child => child.className || child.id)).toEqual([
            'duc-grid-tile__text',
            'action'
        ]);
        expect(
            Array.from(one('.duc-grid-tile__text', caption).children).map(child => child.className)
        ).toEqual(['duc-grid-tile__title duc-grid-tile__link', 'duc-grid-tile__subtitle']);
    });

    it('leaves the text empty when a caption has none, for the stylesheet to hide', () => {
        setup(PartsHost);
        expect(one('#text .duc-grid-tile__text').childNodes.length).toBe(0);
    });

    it('makes a tile with a link a link tile, and no other', () => {
        setup(PartsHost);
        expect(one('#photo').classList).toContain('duc-grid-tile--link');
        expect(one('#text').classList).not.toContain('duc-grid-tile--link');
    });
});

@Component({
    selector: 'durusu-select-host',
    imports: [GridListModule],
    template: `
        <durusu-grid-list
            cols="3"
            selectable
            aria-label="Photos to share"
            (selectionChange)="changes.push($event)"
        >
            @for (name of names; track name) {
                <durusu-grid-tile
                    [id]="name"
                    [value]="name"
                    [disabled]="name === 'c'"
                    [(selected)]="chosen[name]"
                >
                    <img gridTileMedia src="data:," alt="" />
                    <durusu-grid-tile-caption>
                        <span gridTileTitle>{{ name }}</span>
                        <input [id]="name + '-note'" aria-label="Note" />
                    </durusu-grid-tile-caption>
                </durusu-grid-tile>
            }
        </durusu-grid-list>
    `
})
class SelectHost {
    readonly names = ['a', 'b', 'c', 'd', 'e'];
    readonly chosen: Record<string, boolean> = { b: true };
    readonly changes: GridListSelectionChange[] = [];
}

describe('a selectable list', () => {
    const tile = (id: string) => one(`#${id}`);

    it('is a multi-select listbox of options, each with a checkbox', () => {
        setup(SelectHost);
        expect(tracks().getAttribute('role')).toBe('listbox');
        expect(tracks().getAttribute('aria-multiselectable')).toBe('true');
        expect(all('durusu-grid-tile').map(each => each.getAttribute('role'))).toEqual(
            Array(5).fill('option')
        );
        expect(tile('b').getAttribute('aria-selected')).toBe('true');
        expect(tile('a').getAttribute('aria-selected')).toBe('false');
        expect(tile('c').getAttribute('aria-disabled')).toBe('true');
        expect(all('durusu-pseudo-checkbox').length).toBe(5);
        expect(one('durusu-pseudo-checkbox', tile('b')).classList).toContain(
            'duc-checkbox--checked'
        );
    });

    it('gives Tab to the first selected tile, and no other', () => {
        setup(SelectHost);
        expect(all('durusu-grid-tile').map(each => each.getAttribute('tabindex'))).toEqual([
            '-1',
            '0',
            '-1',
            '-1',
            '-1'
        ]);
    });

    it('selects on a click, both ways, and says so', () => {
        const host = setup(SelectHost);
        tile('a').click();
        render();
        expect(host.chosen['a']).toBe(true);
        expect(tile('a').classList).toContain('duc-grid-tile--selected');
        tile('b').click();
        render();
        expect(host.chosen['b']).toBe(false);
        expect(host.changes).toEqual([
            { value: 'a', selected: true },
            { value: 'b', selected: false }
        ]);
        expect(
            grid()
                .selectedTiles()
                .map(each => each.value())
        ).toEqual(['a']);
    });

    it('never selects a disabled tile', () => {
        const host = setup(SelectHost);
        tile('c').click();
        render();
        expect(host.chosen['c']).toBeUndefined();
        expect(host.changes).toEqual([]);
    });

    it('moves by a tile across and a row down, and selects with Space and Enter', () => {
        const host = setup(SelectHost);
        tile('b').focus();
        key(tile('b'), 'ArrowRight');
        expect(document.activeElement).toBe(tile('c'));
        key(tile('c'), 'ArrowLeft');
        expect(document.activeElement).toBe(tile('b'));
        key(tile('b'), 'ArrowDown');
        expect(document.activeElement).toBe(tile('e'));
        expect(tile('e').getAttribute('tabindex')).toBe('0');
        key(tile('e'), ' ');
        expect(host.chosen['e']).toBe(true);
        key(tile('e'), 'ArrowUp');
        expect(document.activeElement).toBe(tile('b'));
        key(tile('b'), 'Enter');
        expect(host.chosen['b']).toBe(false);
    });

    it('goes to the ends with Home and End, and stops at them', () => {
        setup(SelectHost);
        tile('b').focus();
        key(tile('b'), 'End');
        expect(document.activeElement).toBe(tile('e'));
        key(tile('e'), 'ArrowRight');
        expect(document.activeElement).toBe(tile('e'));
        key(tile('e'), 'Home');
        expect(document.activeElement).toBe(tile('a'));
    });

    it('swaps left and right in a right-to-left page', () => {
        setup(SelectHost);
        for (const each of all('durusu-grid-tile')) each.setAttribute('dir', 'rtl');
        tile('b').focus();
        key(tile('b'), 'ArrowLeft');
        expect(document.activeElement).toBe(tile('c'));
    });

    it('selects every enabled tile with Ctrl+A, and none with it again', () => {
        const host = setup(SelectHost);
        tile('b').focus();
        key(tile('b'), 'a', { ctrlKey: true });
        expect(['a', 'b', 'd', 'e'].every(name => host.chosen[name])).toBe(true);
        expect(host.chosen['c']).toBeUndefined();
        key(tile('b'), 'a', { ctrlKey: true });
        expect(Object.values(host.chosen).some(Boolean)).toBe(false);
    });

    it('leaves keys in a field inside a tile alone', () => {
        setup(SelectHost);
        const note = one<HTMLInputElement>('#a-note');
        note.focus();
        const event = key(note, ' ');
        expect(event.defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(note);
    });

    it('selects once for a key held down, and leaves keys with a modifier to the browser', () => {
        const host = setup(SelectHost);
        tile('a').focus();
        key(tile('a'), ' ');
        key(tile('a'), ' ', { repeat: true });
        expect(host.chosen['a']).toBe(true);
        const back = key(tile('a'), 'ArrowRight', { altKey: true });
        expect(back.defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(tile('a'));
    });

    it('stays in its column at the first and last rows', () => {
        setup(SelectHost);
        tile('b').focus();
        key(tile('b'), 'ArrowUp');
        expect(document.activeElement).toBe(tile('b'));
        // The row below is shorter, so its last tile.
        key(tile('b'), 'ArrowRight');
        key(tile('c'), 'ArrowDown');
        expect(document.activeElement).toBe(tile('e'));
        key(tile('e'), 'ArrowLeft');
        key(tile('d'), 'ArrowDown');
        expect(document.activeElement).toBe(tile('d'));
    });

    it('leaves a press on a control inside a tile to the control', () => {
        const host = setup(SelectHost);
        one('#a-note').click();
        expect(host.changes).toEqual([]);
        one('[gridTileTitle]', tile('a')).click();
        expect(host.changes).toEqual([{ value: 'a', selected: true }]);
    });

    it('passes focus to the tile in its place when its own goes', () => {
        const names = signal(['a', 'b', 'c', 'd', 'e']);
        @Component({
            selector: 'durusu-removing-host',
            imports: [GridListModule],
            template: `<durusu-grid-list selectable aria-label="Photos">
                @for (name of names(); track name) {
                    <durusu-grid-tile [id]="name">{{ name }}</durusu-grid-tile>
                }
            </durusu-grid-list>`
        })
        class RemovingHost {
            readonly names = names;
        }
        setup(RemovingHost);
        tile('d').focus();
        fixture.detectChanges();
        names.set(['a', 'b', 'c', 'e']);
        fixture.detectChanges();
        expect(document.activeElement).toBe(tile('e'));
        names.set(['a', 'b']);
        fixture.detectChanges();
        expect(document.activeElement).toBe(tile('b'));
    });

    it('warns of a link in one of its tiles', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            selector: 'durusu-select-link-host',
            imports: [GridListModule],
            template: `
                <durusu-grid-list selectable aria-label="Both">
                    <durusu-grid-tile><a gridTileLink href="#x">Both</a></durusu-grid-tile>
                </durusu-grid-list>
            `
        })
        class SelectLinkHost {}
        setup(SelectLinkHost);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('holds a gridTileLink'));
        expect(one('durusu-grid-tile').classList).not.toContain('duc-grid-tile--link');
    });
});

describe('the stylesheet', () => {
    const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
    const options = { loadPaths: [here('../../../node_modules'), here('..')] };
    const css = compile(here('./grid-list.scss'), options).css;

    it('lays the tiles out on the browser’s grid, from what the list writes', () => {
        expect(css).toMatch(
            /\.duc-grid-list > :is\(\.duc-grid-list__tiles, \.duc-grid-list__probe\) \{\s*grid-template-columns: repeat\(var\(--_cols, 1\), minmax\(0, 1fr\)\)/
        );
        // The narrowest track the script writes reads the gap as the stylesheet does.
        expect(css).toContain(`gap: ${GRID_LIST_GAP}`);
        expect(css).not.toContain('--_gap');
        expect(css).toContain(
            'aspect-ratio: var(--_media-ratio, var(--duc-grid-list-media-ratio, 4 / 3))'
        );
    });

    it('collapses fixed columns to two below 48rem and one below 24rem', () => {
        expect(css).toMatch(
            /@container \(inline-size < 48rem\)[^@]*grid-template-columns: repeat\(var\(--_cols-narrow, 1\), minmax\(0, 1fr\)\)/
        );
        expect(css).toMatch(
            /@container \(inline-size < 24rem\)[^@]*grid-template-columns: repeat\(1, minmax\(0, 1fr\)\)/
        );
    });

    it('fills the width with as many tracks as fit, never wider than the list', () => {
        expect(css).toContain(
            'grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--_track-min)), 1fr))'
        );
    });

    it('sizes the media from the column, the ratio and the rows', () => {
        expect(css).toMatch(/\.duc-grid-list \{[^}]*container-type: inline-size/);
        expect(css).toContain(
            'block-size: calc((100cqi - (var(--_cols, 1) - 1) * var(--duc-grid-list-gap, 16px)) / var(--_cols, 1) / (var(--_media-ratio, var(--duc-grid-list-media-ratio, 4 / 3))) * var(--_rowspan, 1) + (var(--_rowspan, 1) - 1) * var(--duc-grid-list-gap, 16px))'
        );
        expect(css).toMatch(
            /\.duc-grid-tile__media \{[^}]*border-radius: var\(--duc-grid-list-tile-border-radius, var\(--durusu-sys-radius-xl\)\)/
        );
        expect(css).toMatch(/\.duc-grid-tile__media \{[^}]*var\(--durusu-sys-surface-strong\)/);
    });

    it('types the caption in title-small over body-small', () => {
        expect(css).toContain('var(--durusu-sys-title-small-font-size)');
        expect(css).toContain('var(--durusu-sys-on-surface-muted)');
    });

    it('rings a link tile, or an option, that has the keyboard', () => {
        expect(css).toMatch(
            /\.duc-grid-tile--link:has\(\.duc-grid-tile__link:focus-visible\),\s*\.duc-grid-tile--option:focus-visible \{[^}]*outline:/
        );
    });

    it('draws the selected edge in Highlight in forced colours', () => {
        expect(css).toMatch(/@media \(forced-colors: active\)[\s\S]*border-color: Highlight/);
    });

    it('validates token overrides by name', () => {
        const themed = (body: string) =>
            compileString(`@use 'index' as durusu;\n${body}`, options).css;
        expect(themed('.a { @include durusu.grid-list-overrides((gap: 2px)); }')).toContain(
            '--duc-grid-list-gap: 2px'
        );
        expect(() => themed('.a { @include durusu.grid-list-overrides((gutter: 2px)); }')).toThrow(
            /gutter\W+ is not one of the component's tokens/
        );
    });
});
