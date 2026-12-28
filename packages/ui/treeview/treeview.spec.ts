import { ChangeDetectionStrategy, Component, Provider, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Treeview } from './treeview';
import { provideTreeviewConfig, provideTreeviewLabels } from './treeview-config';
import {
    TreeNode,
    TreeviewFilterMode,
    TreeviewSelection,
    TreeviewSelectionMode
} from './treeview-types';
import { TreeviewModule } from './treeview-module';

const here = (path: string) => resolve(dirname(fileURLToPath(import.meta.url)), path);

// jsdom lays nothing out, and has no `scrollIntoView`.
Element.prototype.scrollIntoView ??= () => undefined;

afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
});

/** A project's files: two folders, one with a folder in it, and a file. */
const files = (): TreeNode[] => [
    {
        key: 'src',
        label: 'src',
        children: [
            {
                key: 'app',
                label: 'app',
                children: [
                    { key: 'app.ts', label: 'app.ts' },
                    { key: 'app.html', label: 'app.html' }
                ]
            },
            { key: 'main.ts', label: 'main.ts' },
            { key: 'styles.css', label: 'styles.css', disabled: true }
        ]
    },
    {
        key: 'docs',
        label: 'docs',
        children: [{ key: 'readme.md', label: 'Résumé.md' }]
    },
    { key: 'package.json', label: 'package.json' }
];

@Component({
    imports: [TreeviewModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-treeview
            aria-label="Files"
            [nodes]="nodes()"
            [selectionMode]="mode()"
            [showFilter]="filter()"
            [showCheckmark]="checkmark()"
            [filterMode]="filterMode()"
            [disabled]="disabled()"
            [(expandedKeys)]="expanded"
            [(selectedKeys)]="selected"
            (nodeExpand)="expands.push($any($event).key)"
            (nodeCollapse)="collapses.push($any($event).key)"
            (nodeActivate)="activations.push($any($event).key)"
            (selectionChange)="selections.push($event)"
        />
    `
})
class Files {
    readonly nodes = signal<readonly TreeNode[]>(files());
    readonly mode = signal<TreeviewSelectionMode | undefined>(undefined);
    readonly filter = signal<boolean | undefined>(undefined);
    readonly checkmark = signal<boolean | undefined>(undefined);
    readonly filterMode = signal<TreeviewFilterMode | undefined>(undefined);
    readonly disabled = signal(false);
    readonly expanded = signal<readonly unknown[]>([]);
    readonly selected = signal<readonly unknown[]>([]);
    readonly expands: unknown[] = [];
    readonly collapses: unknown[] = [];
    readonly activations: unknown[] = [];
    readonly selections: TreeviewSelection[] = [];
}

@Component({
    imports: [TreeviewModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-treeview aria-label="Team" [nodes]="nodes" [trackBy]="byId">
            <ng-template treeviewIcon let-expanded="expanded">
                <svg class="icon" [attr.data-open]="expanded"></svg>
            </ng-template>
            <ng-template treeviewLabel let-node let-level="level" let-expanded="expanded">
                <span class="custom">{{ node.label }}·{{ level }}·{{ expanded }}</span>
            </ng-template>
        </durusu-treeview>
    `
})
class Templated {
    readonly nodes: TreeNode<{ id: number }>[] = [
        { label: 'Leads', data: { id: 1 }, children: [{ label: 'Ada', data: { id: 2 } }] }
    ];
    readonly byId = (node: TreeNode<{ id: number }>) => node.data?.id;
}

@Component({
    imports: [TreeviewModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<durusu-treeview [nodes]="nodes" />`
})
class Unnamed {
    readonly nodes: TreeNode[] = [
        {
            label: '1',
            children: [
                {
                    label: '2',
                    children: [
                        { label: '3', children: [{ label: '4', children: [{ label: '5' }] }] }
                    ]
                }
            ]
        }
    ];
}

function render<T>(component: Type<T>, providers: Provider[] = []) {
    TestBed.configureTestingModule({ providers });
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const update = () => {
        fixture.detectChanges();
        fixture.detectChanges();
        fixture.detectChanges();
    };
    update();
    const tree = () => {
        const found = root.querySelector<HTMLElement>('[role="tree"]');
        if (!found) throw new Error('No tree.');
        return found;
    };
    /** The rows that show: a closed group is inert at once. */
    const rows = () =>
        [...root.querySelectorAll<HTMLElement>('[role="treeitem"]')].filter(
            each => !each.closest('[inert]')
        );
    const label = (row: HTMLElement) =>
        row.querySelector('.duc-treeview__label')?.textContent?.trim() ?? '';
    const labels = () => rows().map(label);
    const row = (name: string) => {
        const found = rows().find(each => label(each) === name);
        if (!found) throw new Error(`No row "${name}".`);
        return found;
    };
    const nodeOf = (name: string) => {
        const found = row(name).querySelector<HTMLElement>(':scope > .duc-treeview__node');
        if (!found) throw new Error(`No node row for "${name}".`);
        return found;
    };
    const press = (key: string, init: KeyboardEventInit = {}) => {
        const target =
            document.activeElement instanceof HTMLElement ? document.activeElement : tree();
        target.dispatchEvent(
            new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
        );
        update();
    };
    const click = (target: HTMLElement, init: MouseEventInit = {}) => {
        target.closest<HTMLElement>('[role="treeitem"]')?.focus();
        target.dispatchEvent(new MouseEvent('click', { bubbles: true, ...init }));
        update();
    };
    const dblclick = (target: HTMLElement) => {
        target.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        update();
    };
    const toggleOf = (name: string) => {
        const found = row(name).querySelector<HTMLElement>('.duc-treeview__toggle');
        if (!found) throw new Error(`No chevron on "${name}".`);
        return found;
    };
    const focused = () =>
        document.activeElement ? label(document.activeElement as HTMLElement) : '';
    const treeview = () =>
        fixture.debugElement.query(node => node.name === 'durusu-treeview')
            .componentInstance as Treeview;
    return {
        fixture,
        host: fixture.componentInstance,
        root,
        update,
        tree,
        rows,
        labels,
        row,
        nodeOf,
        press,
        click,
        dblclick,
        toggleOf,
        focused,
        treeview
    };
}

describe('the tree', () => {
    it('is a named tree of rows, each with its level and place', () => {
        const { tree, rows, row } = render(Files);
        expect(tree().getAttribute('aria-label')).toBe('Files');
        expect(rows().length).toBe(3);
        const src = row('src');
        expect(src.getAttribute('aria-level')).toBe('1');
        expect(src.getAttribute('aria-setsize')).toBe('3');
        expect(src.getAttribute('aria-posinset')).toBe('1');
        expect(src.getAttribute('aria-expanded')).toBe('false');
        expect(row('package.json').hasAttribute('aria-expanded')).toBe(false);
    });

    it('scrolls in the tree itself, with no scroll area', () => {
        const { root } = render(Files);
        expect(root.querySelector('durusu-scroll-area')).toBe(null);
    });

    it('puts a parent’s children in a group inside its tree item', () => {
        const { row, click, toggleOf } = render(Files);
        click(toggleOf('src'));
        const group = row('src').querySelector(':scope > [role="group"]');
        expect(group?.classList).toContain('dub-disclosure--open');
        expect(group?.querySelectorAll('[role="treeitem"]').length).toBe(3);
        expect(row('app').parentElement?.closest('[role="treeitem"]')).toBe(row('src'));
    });

    it('names each item by its own label, not its children’s', () => {
        const { row, click, toggleOf } = render(Files);
        click(toggleOf('src'));
        const src = row('src');
        const labelId = src.getAttribute('aria-labelledby') ?? '';
        expect(document.getElementById(labelId)?.textContent?.trim()).toBe('src');
    });

    it('makes one row the tab stop', () => {
        const { rows } = render(Files);
        const stops = rows().filter(each => each.getAttribute('tabindex') === '0');
        expect(stops.length).toBe(1);
        expect(stops[0]?.getAttribute('aria-labelledby')).toBe(
            rows()[0]?.getAttribute('aria-labelledby')
        );
    });

    it('makes the chosen row the tab stop, when it shows', () => {
        const { rows, host, update, row } = render(Files);
        host.selected.set(['docs']);
        update();
        const stops = rows().filter(each => each.getAttribute('tabindex') === '0');
        expect(stops).toEqual([row('docs')]);
    });

    it('opens and closes from the chevron, reporting both', () => {
        const { toggleOf, labels, row, host, click } = render(Files);
        click(toggleOf('src'));
        expect(labels()).toEqual(['src', 'app', 'main.ts', 'styles.css', 'docs', 'package.json']);
        expect(row('app').getAttribute('aria-level')).toBe('2');
        expect(row('main.ts').getAttribute('aria-posinset')).toBe('2');
        expect(host.expanded()).toEqual(['src']);
        expect(host.selected()).toEqual([]);
        click(toggleOf('src'));
        expect(labels()).toEqual(['src', 'docs', 'package.json']);
        expect(host.expands).toEqual(['src']);
        expect(host.collapses).toEqual(['src']);
    });

    it('builds a group’s rows only from its first opening on', () => {
        const { row, root, click, toggleOf } = render(Files);
        expect(root.querySelectorAll('[role="treeitem"]').length).toBe(3);
        click(toggleOf('docs'));
        click(toggleOf('docs'));
        // Kept, inert, so that find in page can reach it and open it again.
        expect(root.querySelectorAll('[role="treeitem"]').length).toBe(4);
        expect(row('docs').querySelector('[role="group"]')?.hasAttribute('inert')).toBe(true);
    });

    it('opens a group when find in page reaches its text', () => {
        const { row, click, toggleOf, host, update, labels } = render(Files);
        click(toggleOf('docs'));
        click(toggleOf('docs'));
        const body = row('docs').querySelector('.duc-treeview__group-body');
        body?.dispatchEvent(new Event('beforematch'));
        update();
        expect(host.expanded()).toEqual(['docs']);
        expect(labels()).toContain('Résumé.md');
    });

    it('opens a parent on a double click, and activates it', () => {
        const { dblclick, nodeOf, labels, host } = render(Files);
        dblclick(nodeOf('docs'));
        expect(labels()).toContain('Résumé.md');
        expect(host.activations).toEqual(['docs']);
    });

    it('keeps what is open and chosen across a new copy of the data', () => {
        const { host, update, labels, row, click, nodeOf } = render(Files);
        click(nodeOf('docs'));
        host.expanded.set(['docs']);
        update();
        host.nodes.set(files());
        update();
        expect(labels()).toContain('Résumé.md');
        expect(row('docs').getAttribute('aria-selected')).toBe('true');
    });

    it('draws icons and labels from templates, keyed by trackBy', () => {
        const { rows, treeview, update, root } = render(Templated);
        expect(rows()[0]?.querySelector('.custom')?.textContent).toBe('Leads·1·false');
        expect(root.querySelector('.duc-treeview__icon')?.getAttribute('aria-hidden')).toBe('true');
        treeview().expandAll();
        update();
        expect(treeview().expandedKeys()).toEqual([1]);
        expect(rows()[0]?.querySelector('.icon')?.getAttribute('data-open')).toBe('true');
        expect(rows()[1]?.querySelector('.custom')?.textContent).toBe('Ada·2·false');
    });
});

describe('the keys', () => {
    it('move down and up, to the ends, and by the first letter', () => {
        const { rows, press, focused } = render(Files);
        rows()[0]?.focus();
        press('ArrowDown');
        expect(focused()).toBe('docs');
        press('End');
        expect(focused()).toBe('package.json');
        press('Home');
        expect(focused()).toBe('src');
        press('p');
        expect(focused()).toBe('package.json');
    });

    it('go in with Right, opening then entering; out with Left, closing then leaving', () => {
        const { rows, press, focused, labels } = render(Files);
        rows()[0]?.focus();
        press('ArrowRight');
        expect(labels()).toContain('app');
        expect(focused()).toBe('src');
        press('ArrowRight');
        expect(focused()).toBe('app');
        press('ArrowRight');
        press('ArrowRight');
        expect(focused()).toBe('app.ts');
        press('ArrowLeft');
        expect(focused()).toBe('app');
        press('ArrowLeft');
        expect(labels()).not.toContain('app.ts');
        press('ArrowLeft');
        expect(focused()).toBe('src');
    });

    it('swap Right and Left on a right-to-left page', () => {
        const { rows, press, labels, root } = render(Files);
        root.setAttribute('dir', 'rtl');
        rows()[0]?.focus();
        press('ArrowRight');
        expect(labels()).not.toContain('app');
        press('ArrowLeft');
        expect(labels()).toContain('app');
    });

    it('opens every parent beside the row with *', () => {
        const { rows, press, labels, host } = render(Files);
        rows()[0]?.focus();
        press('*');
        expect(labels()).toContain('app');
        expect(labels()).toContain('Résumé.md');
        expect(host.expands).toEqual(['src', 'docs']);
    });

    it('chooses with Space and Enter, and activates with Enter', () => {
        const { rows, press, host, row } = render(Files);
        rows()[0]?.focus();
        press('ArrowDown');
        press(' ');
        expect(row('docs').getAttribute('aria-selected')).toBe('true');
        press('ArrowDown');
        press('Enter');
        expect(host.selected()).toEqual(['package.json']);
        expect(host.activations).toEqual(['package.json']);
    });

    it('reach a disabled row, and read it', () => {
        const { rows, press, focused, host, update } = render(Files);
        host.expanded.set(['src']);
        update();
        rows()[0]?.focus();
        press('ArrowDown');
        press('ArrowDown');
        press('ArrowDown');
        expect(focused()).toBe('styles.css');
    });

    it('move focus to the parent when it closes over the focused row', () => {
        const { rows, press, focused, click, toggleOf } = render(Files);
        rows()[0]?.focus();
        press('ArrowRight');
        press('ArrowDown');
        expect(focused()).toBe('app');
        click(toggleOf('src'));
        expect(focused()).toBe('src');
    });
});

describe('choosing', () => {
    it('chooses one row in single mode, the default, with the primary tint', () => {
        const { click, nodeOf, row, host } = render(Files);
        click(nodeOf('docs'));
        click(nodeOf('package.json'));
        expect(host.selected()).toEqual(['package.json']);
        expect(row('docs').getAttribute('aria-selected')).toBe('false');
        expect(nodeOf('package.json').classList).toContain('duc-treeview__node--selected');
        expect(nodeOf('package.json').classList).not.toContain('duc-treeview__node--checkbox');
        expect(host.selections.slice(-1)[0]?.keys).toEqual(['package.json']);
    });

    it('ends the chosen row in a check with showCheckmark, in single mode only', () => {
        const { click, nodeOf, root, host, update } = render(Files);
        const checks = () => root.querySelectorAll('.duc-treeview__checkmark');
        click(nodeOf('package.json'));
        expect(checks().length).toBe(0);
        host.checkmark.set(true);
        update();
        expect(checks().length).toBe(1);
        expect(nodeOf('package.json').querySelector('.duc-treeview__checkmark')).not.toBeNull();
        expect(checks()[0]?.getAttribute('aria-hidden')).toBe('true');
        host.mode.set('multiple');
        update();
        expect(checks().length).toBe(0);
    });

    it('takes showCheckmark from the config', () => {
        const { click, nodeOf } = render(Files, [provideTreeviewConfig({ showCheckmark: true })]);
        click(nodeOf('package.json'));
        expect(nodeOf('package.json').querySelector('.duc-treeview__checkmark')).not.toBeNull();
    });

    it('chooses nothing in none mode, and says nothing of it', () => {
        const { click, nodeOf, row, host, update } = render(Files);
        host.mode.set('none');
        update();
        click(nodeOf('docs'));
        expect(host.selected()).toEqual([]);
        expect(row('docs').hasAttribute('aria-selected')).toBe(false);
    });

    it('does not choose a disabled row', () => {
        const { click, nodeOf, row, host, update } = render(Files);
        host.expanded.set(['src']);
        update();
        click(nodeOf('styles.css'));
        expect(host.selected()).toEqual([]);
        expect(row('styles.css').getAttribute('aria-disabled')).toBe('true');
        expect(nodeOf('styles.css').classList).toContain('duc-treeview__node--disabled');
    });

    it('chooses nothing in a disabled tree, but still opens', () => {
        const { click, nodeOf, host, update, toggleOf, labels } = render(Files);
        host.disabled.set(true);
        update();
        click(nodeOf('docs'));
        expect(host.selected()).toEqual([]);
        click(toggleOf('docs'));
        expect(labels()).toContain('Résumé.md');
    });

    it('does not choose a node that is not selectable, but opens it', () => {
        const { click, nodeOf, host, update, row } = render(Files);
        host.nodes.set([
            { key: 'h', label: 'Heading', selectable: false, children: [{ label: 'x' }] }
        ]);
        update();
        click(nodeOf('Heading'));
        expect(host.selected()).toEqual([]);
        expect(row('Heading').hasAttribute('aria-selected')).toBe(false);
    });
});

describe('multiple', () => {
    function multiple() {
        const view = render(Files);
        view.host.mode.set('multiple');
        view.host.expanded.set(['src', 'app']);
        view.update();
        return view;
    }

    it('puts a box at the start of every row, and says the tree is multiselectable', () => {
        const { root, tree, nodeOf } = multiple();
        expect(tree().getAttribute('aria-multiselectable')).toBe('true');
        expect(root.querySelectorAll('durusu-pseudo-checkbox').length).toBe(8);
        expect(nodeOf('src').classList).toContain('duc-treeview__node--checkbox');
    });

    it('checks every enabled node under a parent, and the parents follow', () => {
        const { click, nodeOf, row, host } = multiple();
        click(nodeOf('app'));
        expect(host.selected()).toEqual(['app.ts', 'app.html']);
        expect(row('app').getAttribute('aria-checked')).toBe('true');
        expect(row('src').getAttribute('aria-checked')).toBe('mixed');
        expect(row('src').hasAttribute('aria-selected')).toBe(false);
        expect(host.selections.slice(-1)[0]?.keys).toEqual(['app', 'app.ts', 'app.html']);
        expect(nodeOf('app').classList).toContain('duc-treeview__node--selected');
    });

    it('leaves a disabled node, so its parent stays mixed, and a press clears the parent', () => {
        const { click, nodeOf, row, host } = multiple();
        click(nodeOf('src'));
        expect(host.selected()).toEqual(['app.ts', 'app.html', 'main.ts']);
        expect(row('src').getAttribute('aria-checked')).toBe('mixed');
        expect(nodeOf('styles.css').querySelector('durusu-pseudo-checkbox')?.classList).toContain(
            'duc-checkbox--disabled'
        );
        click(nodeOf('src'));
        expect(host.selected()).toEqual([]);
    });

    it('checks every node with Ctrl+A, and none the second time', () => {
        const { rows, press, host } = multiple();
        rows()[0]?.focus();
        press('a', { ctrlKey: true });
        expect(host.selected()).toEqual([
            'app.ts',
            'app.html',
            'main.ts',
            'readme.md',
            'package.json'
        ]);
        press('a', { ctrlKey: true });
        expect(host.selected()).toEqual([]);
    });

    it('checks only the nodes a filter shows', () => {
        const { click, nodeOf, host, update, root } = multiple();
        host.filter.set(true);
        update();
        const input = root.querySelector<HTMLInputElement>('input');
        if (!input) throw new Error('No filter.');
        input.value = 'app.t';
        input.dispatchEvent(new Event('input'));
        update();
        click(nodeOf('src'));
        expect(host.selected()).toEqual(['app.ts']);
    });
});

describe('the filter', () => {
    function filtered(query: string, mode?: TreeviewFilterMode) {
        const view = render(Files);
        view.host.filter.set(true);
        view.host.filterMode.set(mode);
        view.update();
        const input = view.root.querySelector<HTMLInputElement>('input');
        if (!input) throw new Error('No filter.');
        input.value = query;
        input.dispatchEvent(new Event('input'));
        view.update();
        return { ...view, input };
    }

    it('is a field, named by the tree', () => {
        const { input, root } = filtered('');
        expect(input.getAttribute('aria-label')).toBe('Filter Files');
        expect(input.closest('durusu-input-group')).not.toBe(null);
        expect(root.querySelector('durusu-treeview')?.classList).not.toContain(
            'duc-treeview--static'
        );
    });

    it('opens the path to a match, in any case or accent, and holds the motion', () => {
        const { labels, host, root } = filtered('resume');
        expect(labels()).toEqual(['docs', 'Résumé.md']);
        expect(host.expanded()).toEqual([]);
        expect(root.querySelector('durusu-treeview')?.classList).toContain('duc-treeview--static');
    });

    it('opens the way down to every match, past a matching parent too', () => {
        const { labels } = filtered('app');
        expect(labels()).toEqual(['src', 'app', 'app.ts', 'app.html']);
    });

    it('keeps everything under a match when lenient, the default, as it was left', () => {
        const { labels, host, update } = filtered('docs');
        expect(labels()).toEqual(['docs']);
        host.expanded.set(['docs']);
        update();
        expect(labels()).toEqual(['docs', 'Résumé.md']);
    });

    it('keeps only matches and their path when strict', () => {
        const { labels, host, update } = filtered('docs', 'strict');
        host.expanded.set(['docs']);
        update();
        expect(labels()).toEqual(['docs']);
    });

    it('says so when nothing matches, and the tree takes focus', () => {
        const { root, tree } = filtered('zzz');
        expect(root.querySelector('.duc-treeview__empty')?.textContent?.trim()).toBe('No matches');
        expect(tree().getAttribute('tabindex')).toBe('0');
    });

    it('goes into the rows with ↓', () => {
        const { input, focused, update } = filtered('app');
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        update();
        expect(focused()).toBe('src');
    });
});

describe('lazy children', () => {
    it('opens a node that has children to load, with a small spinner while it is busy', () => {
        const { host, update, row, click, toggleOf } = render(Files);
        host.nodes.set([{ key: 'remote', label: 'Remote', leaf: false }]);
        update();
        expect(row('Remote').getAttribute('aria-expanded')).toBe('false');
        click(toggleOf('Remote'));
        expect(host.expands).toEqual(['remote']);
        host.nodes.set([{ key: 'remote', label: 'Remote', leaf: false, loading: true }]);
        update();
        expect(row('Remote').getAttribute('aria-busy')).toBe('true');
        const spinner = toggleOf('Remote').querySelector('durusu-circular-progress');
        expect(spinner?.classList.toString()).toMatch(/small/);
        expect(toggleOf('Remote').querySelector('svg:not(durusu-circular-progress svg)')).toBe(
            null
        );
        host.nodes.set([
            { key: 'remote', label: 'Remote', children: [{ key: 'one', label: 'One' }] }
        ]);
        update();
        expect(row('One').getAttribute('aria-level')).toBe('2');
    });
});

@Component({
    imports: [TreeviewModule],
    template: `
        <durusu-treeview aria-label="Files" [nodes]="nodes" selectionMode="single">
            <ng-template treeviewLabel let-node>
                {{ node.label }} <button class="more" type="button">More</button>
            </ng-template>
        </durusu-treeview>
    `
})
class WithButtons {
    readonly nodes = files();
}

describe('checked parents, held keys and controls in a label', () => {
    it('checks the children that load under a checked parent', () => {
        const { host, row, update } = render(Files);
        host.mode.set('multiple');
        host.nodes.set([{ key: 'src', label: 'src', leaf: false }]);
        host.selected.set(['src']);
        host.expanded.set(['src']);
        update();
        expect(row('src').getAttribute('aria-checked')).toBe('true');
        host.nodes.set([
            {
                key: 'src',
                label: 'src',
                children: [
                    { key: 'a', label: 'a' },
                    { key: 'b', label: 'b' },
                    { key: 'c', label: 'c', disabled: true }
                ]
            }
        ]);
        update();
        expect(row('a').getAttribute('aria-checked')).toBe('true');
        expect(row('b').getAttribute('aria-checked')).toBe('true');
        expect(row('c').getAttribute('aria-checked')).toBe('false');
        expect(host.selected()).toEqual(['src']);
    });

    it('unchecks one leaf of a parent checked by its key, and keeps unknown keys', () => {
        const { host, click, nodeOf, update } = render(Files);
        host.mode.set('multiple');
        host.selected.set(['docs', 'app', 'elsewhere']);
        host.expanded.set(['src', 'app', 'docs']);
        update();
        click(nodeOf('app.ts'));
        expect(new Set(host.selected())).toEqual(new Set(['readme.md', 'app.html', 'elsewhere']));
    });

    it('presses once while Enter or Space is held', () => {
        const { host, row, press, update } = render(Files);
        host.mode.set('multiple');
        update();
        row('package.json').focus();
        press(' ');
        press(' ', { repeat: true });
        press(' ', { repeat: true });
        expect(host.selected()).toEqual(['package.json']);
        press('Enter', { repeat: true });
        expect(host.selected()).toEqual(['package.json']);
    });

    it.each(['Enter', ' ', 'ArrowDown', 'm'])('leaves %j on a button in a label to it', name => {
        const { root } = render(WithButtons);
        const button = root.querySelector<HTMLElement>('.more');
        button?.focus();
        const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
        button?.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(button);
    });

    it('is named on its tree, not on its host', () => {
        const { root, tree } = render(Files);
        expect(tree().getAttribute('aria-label')).toBe('Files');
        expect(root.querySelector('durusu-treeview')?.hasAttribute('aria-label')).toBe(false);
    });
});

describe('methods', () => {
    it('expand and collapse everything', () => {
        const { treeview, update, labels } = render(Files);
        treeview().expandAll();
        update();
        expect(labels().length).toBe(9);
        treeview().collapseAll();
        update();
        expect(labels().length).toBe(3);
    });

    it('open what is above a node to reveal it', async () => {
        const { treeview, update, labels, fixture, focused } = render(Files);
        treeview().reveal('app.html', { focus: true });
        update();
        await fixture.whenStable();
        expect(labels()).toContain('app.html');
        expect(focused()).toBe('app.html');
    });
});

describe('warnings', () => {
    it('warns of a tree with no name, and of one deeper than four levels', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { fixture } = render(Unnamed);
        await fixture.whenStable();
        const said = warn.mock.calls.map(call => String(call[0]));
        expect(said.some(each => each.includes('needs a name'))).toBe(true);
        expect(said.some(each => each.includes('5 levels deep'))).toBe(true);
    });

    it('says nothing of a named, shallow tree', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { fixture } = render(Files);
        await fixture.whenStable();
        expect(warn.mock.calls.filter(call => String(call[0]).includes('treeview'))).toEqual([]);
    });
});

describe('configuration', () => {
    it('takes its mode and words from the providers', () => {
        const { root, nodeOf, click, host, update } = render(Files, [
            provideTreeviewConfig({ selectionMode: 'multiple', showFilter: true }),
            provideTreeviewLabels({ filter: tree => `Filtrer ${tree}`, empty: 'Vide' })
        ]);
        expect(root.querySelector('input')?.getAttribute('aria-label')).toBe('Filtrer Files');
        click(nodeOf('docs'));
        click(nodeOf('package.json'));
        expect(host.selected()).toEqual(['readme.md', 'package.json']);
        host.nodes.set([]);
        update();
        expect(root.querySelector('.duc-treeview__empty')?.textContent?.trim()).toBe('Vide');
    });
});

const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the treeview stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        const logger = { warn: (message: string) => warnings.push(message) };
        css = compile(here('./treeview.scss'), { ...options, logger }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('uses only system tokens that exist', () => {
        for (const missing of [
            'sys-text)',
            'sys-text-muted',
            'fill-primary',
            'sys-border',
            'overlay-hover-opacity',
            'disabled-text-opacity'
        ]) {
            expect(css).not.toContain(missing);
        }
        expect(css).toContain('--durusu-sys-on-surface');
        expect(css).toContain('--durusu-sys-opacity-hover');
    });

    it('draws 2.25rem rows padded as an option’s, the panel’s inner corner, a 24px indent and a 24px chevron', () => {
        expect(css).toContain('var(--duc-treeview-row-height, 2.25rem)');
        expect(css).toContain('var(--duc-treeview-row-padding-block, 6px)');
        expect(css).toContain(
            'var(--duc-treeview-row-border-radius, var(--duc-panel-inner-radius, var(--durusu-sys-radius-md)))'
        );
        expect(css).toContain('var(--duc-treeview-indent, 24px');
        expect(css).toContain('var(--duc-treeview-toggle-size, 24px');
        expect(css).toContain('var(--duc-treeview-toggle-icon-size, 20px');
        expect(css).toContain('var(--duc-treeview-expand-duration, var(--durusu-sys-duration-250)');
    });

    it('makes the filter field the tree’s full width', () => {
        expect(css).toMatch(/\.duc-treeview__filter \{[^}]*--duc-field-width: 100%/);
    });

    it('scrolls under a styled native scrollbar', () => {
        expect(css).toMatch(/\.duc-treeview__tree \{[^}]*overflow-y: auto/);
        expect(css).toMatch(/\.duc-treeview__tree \{[^}]*scrollbar-color/);
        expect(css).toContain('.duc-treeview__tree::-webkit-scrollbar-thumb');
        expect(css).not.toContain('scroll-area');
    });

    it('opens groups through the disclosure engine, and holds them still while filtering', () => {
        expect(css).toMatch(/\.duc-treeview__group \{[^}]*grid-template-rows: 0fr/);
        expect(css).toMatch(/\.duc-treeview--static \.duc-treeview__group \{[^}]*transition: none/);
    });

    it('shows the keyboard’s row with a ring inside it, and no tint unless one is set', () => {
        expect(css).toMatch(
            /__item:focus-visible > \.duc-treeview__node \{[^}]*outline: var\(--duc-focus-ring-width/
        );
        expect(css).toContain('var(--duc-treeview-focus-overlay-opacity, 0)');
        expect(css).toMatch(
            /:where\(\.duc-treeview__item:focus-visible\) > \.duc-treeview__node \{/
        );
    });

    it('draws the check in primary, and takes it away when disabled', () => {
        expect(css).toMatch(
            /\.duc-treeview__checkmark \{[^}]*color: var\(--duc-treeview-checkmark-color, var\(--durusu-sys-primary\)\)/
        );
        expect(css).toMatch(
            /\.duc-treeview__node--disabled \.duc-treeview__checkmark \{\s*color: inherit/
        );
    });

    it('turns the chevron on a right-to-left page', () => {
        expect(css).toMatch(/\[dir=rtl\] \.duc-treeview__toggle > svg[\s\S]*scale: -1 1/);
        expect(css).toMatch(/\[dir=rtl\] \.duc-treeview__toggle--open > svg[\s\S]*rotate: -90deg/);
    });

    it('draws no guides', () => {
        expect(css).not.toContain('guide');
    });
});

describe('treeview overrides', () => {
    const themeOnly = (body: string) =>
        compileString(`@use 'treeview/treeview-theme' as treeview;\n${body}`, options).css;

    it('writes a known token as its hook', () => {
        expect(themeOnly(`.t { @include treeview.overrides((indent: 2rem)); }`)).toContain(
            '--duc-treeview-indent: 2rem'
        );
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of ['guide-color', 'list-gap', 'row-min-block-size', 'nope']) {
            expect(() =>
                themeOnly(`.t { @include treeview.overrides((${unknown}: red)); }`)
            ).toThrow();
        }
    });

    it('is in the index, as treeview-overrides', () => {
        const themed = compileString(
            `@use 'index' as durusu;\n.t { @include durusu.treeview-overrides((gap: 4px)); }`,
            options
        ).css;
        expect(themed).toContain('--duc-treeview-gap: 4px');
    });
});
