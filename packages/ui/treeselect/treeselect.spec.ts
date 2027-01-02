// @vitest-environment jsdom

import {
    ChangeDetectionStrategy,
    Component,
    EnvironmentProviders,
    Provider,
    signal,
    viewChild
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { provideMotionConfig } from '@durusu/base/motion';
import { FieldModule } from '@durusu/ui/field';
import { TreeNode } from '@durusu/ui/treeview';
import { Treeselect } from './treeselect';
import { provideTreeselectConfig, provideTreeselectLabels } from './treeselect-config';
import { TreeselectChange, TreeselectCloseReason } from './treeselect-types';
import { TreeselectModule } from './treeselect-module';

const here = (path: string) => resolve(dirname(fileURLToPath(import.meta.url)), path);

const ANIMATIONS_OFF: EnvironmentProviders = provideMotionConfig({ animationsDisabled: true });

// jsdom lays nothing out, and has no `scrollIntoView`.
Element.prototype.scrollIntoView ??= () => undefined;

const PLACES: readonly TreeNode[] = [
    {
        key: 'eu',
        label: 'Europe',
        children: [
            {
                key: 'fr',
                label: 'France',
                children: [
                    { key: 'paris', label: 'Paris' },
                    { key: 'lyon', label: 'Lyon' }
                ]
            },
            { key: 'de', label: 'Germany' },
            { key: 'mt', label: 'Malta', disabled: true }
        ]
    },
    {
        key: 'af',
        label: 'Africa',
        children: [
            { key: 'ke', label: 'Kenya' },
            { key: 'gh', label: 'Ghana' }
        ]
    },
    { key: 'aq', label: 'Antarctica', selectable: false }
];

@Component({
    selector: 'durusu-basic',
    imports: [FieldModule, TreeselectModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Place</label>
            <durusu-treeselect
                #select
                [nodes]="nodes()"
                [(value)]="value"
                [(expandedKeys)]="expanded"
                [multiple]="multiple()"
                [placeholder]="placeholder()"
                [showClear]="showClear()"
                [showPath]="showPath()"
                [groupChips]="groupChips()"
                [showFilter]="filter()"
                [loading]="loading()"
                [disabled]="disabled()"
                (selectionChange)="changes.push($event)"
                (nodeExpand)="expandedNodes.push($event.label)"
                (opened)="opens = opens + 1"
                (closed)="reasons.push($event)"
            >
                <ng-template treeviewIcon let-node>
                    <span class="test-icon">{{ node.children ? 'folder' : 'leaf' }}</span>
                </ng-template>
            </durusu-treeselect>
            <durusu-hint id="hint">Where it ships</durusu-hint>
        </durusu-field>
        <button id="outside">Outside</button>
    `
})
class Basic {
    readonly select = viewChild.required<Treeselect>('select');
    readonly nodes = signal<readonly TreeNode[]>(PLACES);
    readonly value = signal<unknown>(null);
    readonly expanded = signal<readonly unknown[]>([]);
    readonly multiple = signal(false);
    readonly placeholder = signal('');
    readonly showClear = signal<boolean | undefined>(undefined);
    readonly showPath = signal<boolean | undefined>(undefined);
    readonly groupChips = signal<boolean | undefined>(undefined);
    readonly filter = signal<boolean | undefined>(undefined);
    readonly loading = signal(false);
    readonly disabled = signal(false);
    readonly changes: TreeselectChange[] = [];
    readonly expandedNodes: string[] = [];
    readonly reasons: TreeselectCloseReason[] = [];
    opens = 0;
}

@Component({
    selector: 'durusu-reactive',
    imports: [FieldModule, TreeselectModule, ReactiveFormsModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Place</label>
            <durusu-treeselect [nodes]="nodes" [formControl]="control" multiple />
        </durusu-field>
        <button id="outside">Outside</button>
    `
})
class Reactive {
    readonly nodes = PLACES;
    readonly control = new FormControl<unknown[]>([], { validators: Validators.required });
}

@Component({
    selector: 'durusu-model',
    imports: [TreeselectModule, FormsModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<durusu-treeselect aria-label="Place" [nodes]="nodes" [(ngModel)]="place" />`
})
class Model {
    readonly nodes = PLACES;
    place: unknown = 'de';
}

@Component({
    selector: 'durusu-unnamed',
    imports: [TreeselectModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<durusu-treeselect [nodes]="nodes" />`
})
class Unnamed {
    readonly nodes = PLACES;
}

let fixture: ComponentFixture<unknown> | undefined;

function setup<T>(component: new () => T, providers: (Provider | EnvironmentProviders)[] = []): T {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
        imports: [component],
        providers: [ANIMATIONS_OFF, ...providers]
    });
    const created = TestBed.createComponent(component);
    fixture = created;
    document.body.appendChild(created.nativeElement as HTMLElement);
    render();
    return created.componentInstance;
}

afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    vi.restoreAllMocks();
    for (const element of Array.from(document.body.children)) element.remove();
});

/** Flushes bindings, effects and render hooks. */
function render(): void {
    fixture?.detectChanges();
    TestBed.tick();
    fixture?.detectChanges();
}

function one(selector: string): HTMLElement {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element) throw Error(`No ${selector}`);
    return element;
}

const host = () => one('durusu-treeselect');
const combobox = () => one('[role="combobox"]');
const field = () => one('durusu-field');
const panel = () => document.querySelector<HTMLElement>('.duc-treeselect__panel');
const tree = () => one('.duc-treeselect__panel [role="tree"]');
const shown = () => one('.duc-treeselect__combobox').textContent?.trim() ?? '';
const chips = () =>
    Array.from(document.querySelectorAll('durusu-chip')).map(chip =>
        (chip.querySelector('.duc-chip__label') ?? chip).textContent?.trim()
    );

/** Returns the tree item whose own row says `label`. */
function item(label: string): HTMLElement {
    const found = Array.from(document.querySelectorAll<HTMLElement>('[role="treeitem"]')).find(
        each => each.querySelector(':scope > .duc-treeview__node')?.textContent?.includes(label)
    );
    if (!found) throw Error(`No row ${label}`);
    return found;
}

const row = (label: string) => one(`#${item(label).id} > .duc-treeview__node`);

function click(element: Element): void {
    (element as HTMLElement).click();
    render();
}

function key(target: Element, name: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
        ...init
    });
    target.dispatchEvent(event);
    render();
    return event;
}

function open(): void {
    click(combobox());
    expect(panel()).not.toBeNull();
}

describe('in a field', () => {
    it('is a combobox whose popup is a tree, named by the field’s label and described by its hint', () => {
        setup(Basic);
        const label = one('.duc-field-label');
        expect(combobox().getAttribute('aria-haspopup')).toBe('tree');
        expect(combobox().getAttribute('aria-expanded')).toBe('false');
        expect(combobox().getAttribute('aria-labelledby')).toBe(label.id);
        expect(combobox().getAttribute('aria-describedby')).toBe('hint');
        expect(combobox().tabIndex).toBe(0);
        // The treeselect draws its own box, so the field draws none.
        expect(host().classList).toContain('duc-treeselect--boxed');
        expect(field().classList).toContain('duc-field--own-box');
    });

    it('controls the panel’s tree, named by the same label, while it is open', () => {
        setup(Basic);
        open();
        const label = one('.duc-field-label');
        expect(combobox().getAttribute('aria-expanded')).toBe('true');
        expect(combobox().getAttribute('aria-controls')).toBe(tree().id);
        expect(tree().getAttribute('aria-labelledby')).toBe(label.id);
    });

    it('shows its placeholder, then the chosen node’s label', () => {
        const component = setup(Basic);
        component.placeholder.set('Choose a place');
        render();
        expect(shown()).toBe('Choose a place');
        component.value.set('paris');
        render();
        expect(shown()).toBe('Paris');
    });

    it('shows the chosen node’s path with showPath, joined by the labels’ words', () => {
        const component = setup(Basic, [
            provideTreeselectLabels({ path: labels => labels.join(' › ') })
        ]);
        component.value.set('paris');
        component.showPath.set(true);
        render();
        expect(shown()).toBe('Europe › France › Paris');
    });

    it('opens from a click in its box, and keeps its focused edge while open', () => {
        setup(Basic);
        click(host());
        expect(panel()).not.toBeNull();
        expect(host().classList).toContain('duc-treeselect--focused');
        expect(host().classList).toContain('duc-treeselect--open');
    });

    it('does not open while disabled, or with no nodes', () => {
        const component = setup(Basic);
        component.disabled.set(true);
        render();
        click(combobox());
        expect(panel()).toBeNull();
        expect(combobox().tabIndex).toBe(-1);
        expect(combobox().getAttribute('aria-disabled')).toBe('true');
        component.disabled.set(false);
        component.nodes.set([]);
        render();
        click(combobox());
        expect(panel()).toBeNull();
    });

    it('warns in development when it has no name', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        setup(Unnamed);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('[durusu-treeselect]'));
    });
});

describe('the panel', () => {
    it('is the treeview, with your icon template on each row', () => {
        setup(Basic);
        open();
        expect(one('.duc-treeselect__panel durusu-treeview')).toBeTruthy();
        expect(tree().getAttribute('aria-multiselectable')).toBeNull();
        expect(item('Europe').querySelector('.test-icon')?.textContent).toBe('folder');
    });

    it('moves focus to the first row as it opens, or to the chosen one, revealed', async () => {
        const component = setup(Basic);
        open();
        expect(document.activeElement).toBe(item('Europe'));
        key(document.activeElement ?? tree(), 'Escape');
        component.value.set('lyon');
        render();
        open();
        await fixture?.whenStable();
        render();
        expect(component.expanded()).toEqual(expect.arrayContaining(['eu', 'fr']));
        expect(document.activeElement).toBe(item('Lyon'));
    });

    /** Whether the tree was already drawn, each time the open parents change. */
    const drawnAtChange = (component: Basic) => {
        const drawn: boolean[] = [];
        component.select().expandedKeys.subscribe(() => {
            drawn.push(!!panel()?.querySelector('[role="tree"]'));
        });
        return drawn;
    };

    it('opens the chosen node’s parents before it is drawn, so nothing grows in it', async () => {
        const component = setup(Basic);
        component.value.set('lyon');
        render();
        const drawn = drawnAtChange(component);
        open();
        await fixture?.whenStable();
        render();
        expect(item('Lyon')).toBe(document.activeElement);
        expect(drawn).toEqual([false]);
    });

    it('opens them before nodes that load are drawn too, and leaves a later load alone', async () => {
        const component = setup(Basic);
        component.value.set('lyon');
        component.nodes.set([]);
        component.loading.set(true);
        render();
        const drawn = drawnAtChange(component);
        open();
        component.nodes.set(PLACES);
        component.loading.set(false);
        render();
        await fixture?.whenStable();
        render();
        expect(item('Lyon')).toBe(document.activeElement);
        expect(drawn).toEqual([false]);
        component.expanded.set([]);
        render();
        component.nodes.set([...PLACES]);
        render();
        expect(component.expanded()).toEqual([]);
    });

    it('shows the chosen row under a filter, which has the focus', async () => {
        const component = setup(Basic);
        component.filter.set(true);
        component.value.set('lyon');
        render();
        open();
        await fixture?.whenStable();
        render();
        expect(item('Lyon').tabIndex).toBe(0);
        expect(document.activeElement).toBe(one('.duc-treeview__filter input'));
    });

    it('keeps the open parents between openings, two-way', () => {
        const component = setup(Basic);
        open();
        click(one(`#${item('Africa').id} .duc-treeview__toggle`));
        expect(component.expanded()).toEqual(['af']);
        expect(component.expandedNodes).toEqual(['Africa']);
        key(item('Africa'), 'Escape');
        open();
        expect(item('Kenya')).toBeTruthy();
    });

    it('says it is loading while the first nodes come, with a spinner in the field', () => {
        const component = setup(Basic);
        component.nodes.set([]);
        component.loading.set(true);
        render();
        expect(combobox().getAttribute('aria-busy')).toBe('true');
        expect(one('.duc-treeselect__icon durusu-circular-progress')).toBeTruthy();
        open();
        expect(one('.duc-treeselect__status').textContent?.trim()).toBe('Loading…');
    });

    it('puts focus in the filter when there is one, and Tab goes on to the rows', () => {
        const component = setup(Basic);
        component.filter.set(true);
        render();
        open();
        const input = one('.duc-treeview__filter input');
        expect(document.activeElement).toBe(input);
        // Tab from the filter moves on to the rows.
        const event = key(input, 'Tab');
        expect(event.defaultPrevented).toBe(false);
        expect(panel()).not.toBeNull();
    });

    it('takes the panel class, from the config too', () => {
        setup(Basic, [provideTreeselectConfig({ panelClass: 'brand-pane' })]);
        open();
        expect(one('.dub-overlay__panel').classList).toContain('brand-pane');
    });
});

describe('single', () => {
    it('chooses a row with a click, closes, and gives focus back', () => {
        const component = setup(Basic);
        open();
        click(row('Antarctica'));
        // Not selectable: nothing is chosen, and the panel stays.
        expect(component.value()).toBeNull();
        expect(panel()).not.toBeNull();
        click(row('Africa'));
        expect(component.value()).toBe('af');
        expect(component.changes.map(change => change.value)).toEqual(['af']);
        expect(component.changes[0]?.nodes.map(node => node.label)).toEqual(['Africa']);
        expect(component.reasons).toEqual(['select']);
        expect(document.activeElement).toBe(combobox());
        expect(shown()).toBe('Africa');
    });

    it('closes on a click on the row already chosen, without a change', () => {
        const component = setup(Basic);
        component.value.set('af');
        render();
        open();
        click(row('Africa'));
        expect(panel()).toBeNull();
        expect(component.changes).toEqual([]);
    });

    it('ends the chosen row in the option’s check, and no other', () => {
        const component = setup(Basic);
        component.value.set('af');
        render();
        open();
        expect(row('Africa').querySelector('.duc-treeview__checkmark')).not.toBeNull();
        expect(document.querySelectorAll('.duc-treeview__checkmark').length).toBe(1);
    });

    it('opens from the chevron of a row without choosing it', () => {
        const component = setup(Basic);
        open();
        click(one(`#${item('Europe').id} .duc-treeview__toggle`));
        expect(component.value()).toBeNull();
        expect(panel()).not.toBeNull();
        expect(item('France')).toBeTruthy();
    });

    it('chooses with Enter and with Space, and closes', () => {
        const component = setup(Basic);
        open();
        key(item('Europe'), 'ArrowDown');
        expect(document.activeElement).toBe(item('Africa'));
        key(item('Africa'), 'Enter');
        expect(component.value()).toBe('af');
        expect(panel()).toBeNull();
        open();
        key(item('Africa'), 'ArrowUp');
        key(item('Europe'), ' ');
        expect(component.value()).toBe('eu');
        expect(panel()).toBeNull();
    });

    it('closes with Escape, and with Alt+↑, without a change', () => {
        const component = setup(Basic);
        open();
        key(item('Europe'), 'Escape');
        expect(panel()).toBeNull();
        expect(component.reasons).toEqual(['escape']);
        expect(document.activeElement).toBe(combobox());
        open();
        key(item('Europe'), 'ArrowUp', { altKey: true });
        expect(panel()).toBeNull();
        expect(component.value()).toBeNull();
    });

    it('opens from Enter, Space, ↓, ↑ and Alt+↓ on the combobox', () => {
        setup(Basic);
        for (const [name, init] of [
            ['Enter', {}],
            [' ', {}],
            ['ArrowDown', {}],
            ['ArrowUp', {}],
            ['ArrowDown', { altKey: true }]
        ] as const) {
            const event = key(combobox(), name, init);
            expect(event.defaultPrevented, name).toBe(true);
            expect(panel(), name).not.toBeNull();
            key(document.activeElement ?? tree(), 'Escape');
        }
    });

    it('closes on Tab from a row, with focus back on the combobox for the browser to move on', () => {
        const component = setup(Basic);
        open();
        const event = key(item('Europe'), 'Tab');
        expect(event.defaultPrevented).toBe(false);
        expect(panel()).toBeNull();
        expect(component.reasons).toEqual(['tab']);
        expect(document.activeElement).toBe(combobox());
    });

    it('clears with the clear button, which does not open it', () => {
        const component = setup(Basic);
        component.value.set('de');
        component.showClear.set(true);
        render();
        click(one('.duc-treeselect__clear'));
        expect(component.value()).toBeNull();
        expect(panel()).toBeNull();
        expect(component.changes.map(change => change.value)).toEqual([null]);
        expect(document.querySelector('.duc-treeselect__clear')).toBeNull();
    });

    it('closes when a click lands outside', () => {
        const component = setup(Basic);
        open();
        one('#outside').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        one('#outside').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        render();
        expect(panel()).toBeNull();
        expect(component.reasons).toEqual(['click']);
    });
});

describe('multiple', () => {
    it('checks with boxes, stays open, and keeps the value in the tree’s order', () => {
        const component = setup(Basic);
        component.multiple.set(true);
        component.expanded.set(['eu']);
        render();
        open();
        expect(tree().getAttribute('aria-multiselectable')).toBe('true');
        click(row('Africa'));
        click(row('Germany'));
        expect(panel()).not.toBeNull();
        expect(component.value()).toEqual(['de', 'ke', 'gh']);
    });

    it('shows boxes and no check', () => {
        const component = setup(Basic);
        component.multiple.set(true);
        render();
        open();
        click(row('Africa'));
        expect(document.querySelector('.duc-treeview__checkmark')).toBeNull();
    });

    it('checks every enabled node under a parent', () => {
        const component = setup(Basic);
        component.multiple.set(true);
        component.expanded.set(['eu']);
        render();
        open();
        click(row('Europe'));
        // Malta is disabled, so Europe stays partly checked.
        expect(component.value()).toEqual(['paris', 'lyon', 'de']);
        expect(item('Europe').getAttribute('aria-checked')).toBe('mixed');
        expect(item('France').getAttribute('aria-checked')).toBe('true');
    });

    it('shows a chip for a fully checked parent, or each node with groupChips off', () => {
        const component = setup(Basic);
        component.multiple.set(true);
        component.value.set(['paris', 'lyon', 'ke']);
        render();
        expect(chips()).toEqual(['France', 'Kenya']);
        component.groupChips.set(false);
        render();
        expect(chips()).toEqual(['Paris', 'Lyon', 'Kenya']);
    });

    it('says how many are chosen on the combobox, which the chips show on screen', () => {
        const component = setup(Basic);
        component.multiple.set(true);
        component.value.set(['paris', 'ke']);
        render();
        expect(one('.duc-treeselect__summary').textContent?.trim()).toBe('2 selected');
        expect(one('[role="grid"]').getAttribute('aria-label')).toBe('Chosen');
    });

    it('unchecks every node a chip stands for when it is removed', () => {
        const component = setup(Basic);
        component.multiple.set(true);
        component.value.set(['paris', 'lyon', 'ke']);
        render();
        click(one('durusu-chip .duc-chip__remove'));
        expect(component.value()).toEqual(['ke']);
        expect(component.changes.slice(-1)[0]?.value).toEqual(['ke']);
        expect(panel()).toBeNull();
    });

    it('moves from the combobox to the chips with Backspace, and back with →', () => {
        const component = setup(Basic);
        component.multiple.set(true);
        component.value.set(['de', 'ke']);
        render();
        combobox().focus();
        key(combobox(), 'Backspace');
        const last = document.querySelectorAll<HTMLElement>('durusu-chip')[1];
        expect(last?.contains(document.activeElement)).toBe(true);
        key(document.activeElement ?? combobox(), 'ArrowLeft');
        const first = document.querySelectorAll<HTMLElement>('durusu-chip')[0];
        expect(first?.contains(document.activeElement)).toBe(true);
        key(document.activeElement ?? combobox(), 'End');
        expect(document.activeElement).toBe(combobox());
    });

    it('keeps disabled nodes checked, and their chips fixed', () => {
        const component = setup(Basic);
        component.multiple.set(true);
        component.value.set(['mt', 'de']);
        render();
        const malta = Array.from(document.querySelectorAll('durusu-chip')).find(chip =>
            chip.textContent?.includes('Malta')
        );
        expect(malta?.querySelector('.duc-chip__remove')).toBeNull();
    });

    it('keeps a key with no node yet, and shows nothing for it', () => {
        const component = setup(Basic);
        component.multiple.set(true);
        component.value.set(['later', 'de']);
        render();
        expect(chips()).toEqual(['Germany']);
        open();
        click(row('Africa'));
        expect(component.value()).toEqual(['de', 'ke', 'gh', 'later']);
    });
});

@Component({
    imports: [TreeselectModule],
    template: `<durusu-treeselect id="place" aria-label="Place" [nodes]="nodes" />`
})
class Named {
    readonly nodes = PLACES;
}

describe('focus, held keys and nodes that load', () => {
    it('gives its ID and name to the combobox alone', () => {
        setup(Named);
        expect(document.querySelectorAll('#place')).toHaveLength(1);
        expect(combobox().id).toBe('place');
        expect(combobox().getAttribute('aria-label')).toBe('Place');
        expect(host().hasAttribute('aria-label')).toBe(false);
    });

    it('waits on the combobox for nodes that load, then goes into them', () => {
        const page = setup(Basic);
        page.nodes.set([]);
        page.loading.set(true);
        render();
        combobox().focus();
        key(combobox(), 'ArrowDown');
        expect(document.activeElement).toBe(combobox());
        page.nodes.set(PLACES);
        page.loading.set(false);
        render();
        expect(combobox().getAttribute('aria-controls')).toBe(tree().id);
        expect(tree().contains(document.activeElement)).toBe(true);
        // A reload hands focus back, and takes it in again.
        page.nodes.set([]);
        page.loading.set(true);
        render();
        expect(document.activeElement).toBe(combobox());
        page.nodes.set(PLACES);
        render();
        expect(combobox().getAttribute('aria-controls')).toBe(tree().id);
        expect(tree().contains(document.activeElement)).toBe(true);
    });

    it('goes back into the rows from the combobox', () => {
        setup(Basic);
        open();
        combobox().focus();
        key(combobox(), 'ArrowDown');
        expect(tree().contains(document.activeElement)).toBe(true);
    });

    it('opens once while Enter is held, and chooses nothing', () => {
        const page = setup(Basic);
        combobox().focus();
        key(combobox(), 'Enter');
        expect(panel()).not.toBeNull();
        key(document.activeElement as Element, 'Enter', { repeat: true });
        expect(panel()).not.toBeNull();
        expect(page.changes).toHaveLength(0);
    });

    it('clears with Delete while its clear button shows', () => {
        const page = setup(Basic);
        page.value.set('de');
        render();
        key(combobox(), 'Delete');
        expect(page.value()).toBe('de');
        page.showClear.set(true);
        render();
        key(combobox(), 'Delete');
        expect(page.value()).toBeNull();
    });

    it('shows a parent’s key as the leaves under it', () => {
        const page = setup(Basic);
        page.multiple.set(true);
        page.groupChips.set(false);
        page.value.set(['af']);
        render();
        expect(chips()).toEqual(['Kenya', 'Ghana']);
        expect(page.value()).toEqual(['af']);
    });
});

describe('forms', () => {
    it('is a reactive form’s control: value, required, touched and disabled', () => {
        setup(Reactive);
        const form = (fixture?.componentInstance as Reactive).control;
        open();
        click(row('Africa'));
        expect(form.value).toEqual(['ke', 'gh']);
        expect(form.touched).toBe(false);
        key(item('Africa'), 'Escape');
        expect(form.touched).toBe(true);
        form.setValue(['de']);
        render();
        expect(chips()).toEqual(['Germany']);
        form.disable();
        render();
        expect(combobox().getAttribute('aria-disabled')).toBe('true');
        expect(document.querySelector('durusu-chip .duc-chip__remove')).toBeNull();
    });

    it('shows its errors once touched', () => {
        setup(Reactive);
        combobox().focus();
        render();
        one('#outside').focus();
        render();
        expect(combobox().getAttribute('aria-invalid')).toBe('true');
        expect(field().classList).toContain('duc-field--invalid');
    });

    it('works with ngModel', async () => {
        setup(Model);
        await fixture?.whenStable();
        render();
        expect(shown()).toBe('Germany');
        open();
        click(row('Africa'));
        expect((fixture?.componentInstance as Model).place).toBe('af');
    });
});

const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the treeselect stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./treeselect.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    // An unknown token has no fallback, so the property silently drops.
    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-treeselect-[a-z0-9-]+\)/);
    });

    it('draws the panel from the select’s values', () => {
        for (const reference of [
            'var(--duc-treeselect-chevron-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-treeselect-chevron-open-rotation, 180deg)',
            'var(--duc-treeselect-placeholder-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-treeselect-panel-background-color, var(--duc-panel-background-color, var(--durusu-sys-surface-overlay)))',
            'var(--duc-treeselect-panel-border-color, var(--duc-panel-border-color, var(--durusu-sys-outline-subtle)))',
            'var(--duc-treeselect-panel-elevation-shadow, var(--duc-panel-elevation-shadow, var(--durusu-sys-elevation-2)))',
            'var(--duc-treeselect-panel-border-radius, var(--duc-panel-border-radius, var(--durusu-sys-radius-lg)))',
            'var(--duc-treeselect-panel-padding, 4px)',
            'var(--duc-treeselect-panel-max-height, 18rem)',
            'var(--duc-treeselect-panel-offset, var(--duc-panel-offset, 2px))',
            'var(--duc-treeselect-enter-duration, var(--durusu-sys-duration-150))',
            'var(--duc-treeselect-exit-duration, var(--durusu-sys-duration-80))',
            'var(--duc-treeselect-chip-set-gap, 8px)'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('uses only the system’s current names', () => {
        expect(css).not.toMatch(/--durusu-sys-(text|border|fill-primary|disabled-text-opacity)\b/);
    });

    it('scrolls the tree’s rows under its filter', () => {
        expect(css).toMatch(
            /\.duc-treeselect__list \.duc-treeview__tree \{[^}]*min-block-size: 0;[^}]*max-block-size: none/
        );
    });

    it('draws the tree’s rows as the select’s options: the focus layer, no ring', () => {
        expect(css).toMatch(
            /\.duc-treeselect__list\.duc-treeview \{[^}]*--duc-treeview-focus-overlay-opacity: var\(--durusu-sys-opacity-hover\);[^}]*--duc-focus-ring-width: 0px/
        );
        expect(css).toMatch(
            /forced-colors: active[\s\S]*\.duc-treeselect__list\.duc-treeview \{\s*--duc-focus-ring-width: 2px/
        );
    });

    it('hides its placeholder under a resting label', () => {
        expect(css).toMatch(
            /\.duc-input-group--resting \.duc-treeselect__placeholder \{\s*opacity: 0/
        );
    });
});

describe('treeselect overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;

    it('writes a known token as its property, on the selector it is in', () => {
        const css = themed(
            `.brand-pane { @include durusu.treeselect-overrides((panel-border-radius: 0)); }`
        );
        expect(css).toMatch(/\.brand-pane \{\s*--duc-treeselect-panel-border-radius: 0/);
    });

    it('fails the build on an unknown token', () => {
        expect(() =>
            themed(`.t { @include durusu.treeselect-overrides((row-height: 0)); }`)
        ).toThrow();
    }, 30_000);
});
