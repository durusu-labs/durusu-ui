import { NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    isDevMode,
    model,
    output,
    signal,
    untracked,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { hasModifierKey, IdGenerator, isComposingEvent, KeyManager } from '@durusu/base/a11y';
import { getDirection } from '@durusu/base/bidi';
import { Disclosure } from '@durusu/base/disclosure';
import { optionalBooleanAttribute, devWarning, fold, valueOr } from '@durusu/base/utils';
import { PseudoCheckbox, PseudoCheckboxState } from '@durusu/ui/checkbox';
import { CircularProgress } from '@durusu/ui/circular-progress';
import { classMap } from '@durusu/ui/common';
import { TextInput } from '@durusu/ui/input';
import { InputGroup, InputGroupAddon } from '@durusu/ui/input-group';
import { injectRippleMode } from '@durusu/ui/ripple';
import { injectTreeviewConfig, injectTreeviewLabels } from './treeview-config';
import { deepTreeviewWarning, unnamedTreeviewWarning } from './treeview-errors';
import { checkedLeafKeys, childrenOf } from './treeview-nodes';
import { TreeviewIcon, TreeviewLabel } from './treeview-slots';
import {
    TreeNode,
    TreeviewFilterMode,
    TreeviewNodeContext,
    TreeviewSelection,
    TreeviewSelectionMode
} from './treeview-types';

/** A node shown by the filter, with its position and its children's rows. */
interface TreeRow<T> {
    readonly node: TreeNode<T>;
    readonly key: unknown;
    /** Id of the tree item; its label's id adds `-label`. */
    readonly id: string;
    /** Depth of the row, from 1. */
    readonly level: number;
    readonly expandable: boolean;
    readonly expanded: boolean;
    readonly setSize: number;
    readonly posInSet: number;
    readonly children: readonly TreeRow<T>[];
}

/** Result of a filter: the nodes shown and the parents opened to show them. */
interface FilterResult {
    readonly visible: ReadonlySet<unknown>;
    readonly opened: ReadonlySet<unknown>;
}

/** Maximum depth before a development warning. */
const MAX_LEVELS = 4;

/** Component that shows a hierarchy of nodes that can be expanded and selected. */
@Component({
    selector: 'durusu-treeview',
    exportAs: 'durusuTreeview',
    templateUrl: './treeview.html',
    styleUrl: './treeview.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        Disclosure,
        InputGroup,
        InputGroupAddon,
        NgTemplateOutlet,
        CircularProgress,
        PseudoCheckbox,
        TextInput
    ],
    host: {
        '[class]': '_hostClasses()',
        // The tree inside carries the name.
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null'
    }
})
export class Treeview<T = unknown> {
    /** Ripple of the rows. */
    protected readonly _rippleMode = injectRippleMode();

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-treeview',
            modifiers: [
                ['disabled', this.disabled()],
                ['static', this._filtering()]
            ]
        })
    );

    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _injector = inject(Injector);
    private readonly _config = injectTreeviewConfig();
    /** @docs-private */
    protected readonly _labels = injectTreeviewLabels();
    private readonly _ids = inject(IdGenerator);
    /** @docs-private */
    protected readonly _emptyId = this._ids.nextId('duc-treeview-empty');
    private readonly _rowIdPrefix = this._ids.nextId('duc-treeview-row');
    /** Tree item ids by node key, kept while the node is in the data. */
    private readonly _rowIds = new Map<unknown, string>();
    private _nextRowId = 0;

    /** Top-level nodes of the tree. */
    readonly nodes = input([], { transform: valueOr<readonly TreeNode<T>[]>([]) });

    /** Function that returns a node's key. Defaults to its `key`, then the node. */
    readonly trackBy = input<(node: TreeNode<T>) => unknown>();

    /** Selection mode of the tree. Defaults to the config's. */
    readonly selectionMode = input<TreeviewSelectionMode | undefined>(undefined);

    /** Keys of the expanded parents. */
    readonly expandedKeys = model<readonly unknown[]>([]);

    /** Keys of the selected nodes; in `multiple`, the checked leaves. */
    readonly selectedKeys = model<readonly unknown[]>([]);

    /** Accessible name of the tree. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** Ids of the elements that label the tree. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Whether selection is disabled. Parents still expand. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Whether the tree shows a filter field. Defaults to the config's. */
    readonly showFilter = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Whether a selected row shows a check in `single` mode. Defaults to the config's. */
    readonly showCheckmark = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Function that matches a node to the filter. Defaults to a case-insensitive search. */
    readonly filterWith = input<(node: TreeNode<T>, query: string) => boolean>();

    /** Filter mode of the tree. Defaults to the config's. */
    readonly filterMode = input<TreeviewFilterMode | undefined>(undefined);

    /** Emits when a parent expands, so lazy children can load. */
    readonly nodeExpand = output<TreeNode<T>>();

    /** Emits when a parent collapses. */
    readonly nodeCollapse = output<TreeNode<T>>();

    /** Emits when a row is activated by Enter or a double click. */
    readonly nodeActivate = output<TreeNode<T>>();

    /** Emits when the user changes the selection. */
    readonly selectionChange = output<TreeviewSelection<T>>();

    /** @docs-private */
    protected readonly _icon = contentChild(TreeviewIcon);
    /** @docs-private */
    protected readonly _label = contentChild(TreeviewLabel);
    private readonly _treeElement = viewChild.required<ElementRef<HTMLElement>>('tree');

    /** Text typed in the filter. */
    readonly query = signal('');

    /** @docs-private */
    protected readonly _mode = computed(() => this.selectionMode() ?? this._config.selectionMode);
    /** @docs-private */
    protected readonly _filterOn = computed(() => this.showFilter() ?? this._config.showFilter);
    private readonly _checkmarkOn = computed(
        () => this._mode() === 'single' && (this.showCheckmark() ?? this._config.showCheckmark)
    );
    private readonly _filterMode = computed(() => this.filterMode() ?? this._config.filterMode);

    private readonly _expandedSet = computed(() => new Set(this.expandedKeys()));
    private readonly _selectedSet = computed(() => new Set(this.selectedKeys()));

    /** Nodes by key, each node's parent, and the tree's depth. */
    private readonly _index = computed(() => {
        const byKey = new Map<unknown, TreeNode<T>>();
        const parentOf = new Map<unknown, TreeNode<T> | null>();
        let depth = 0;
        const walk = (nodes: readonly TreeNode<T>[], parent: TreeNode<T> | null, level: number) => {
            if (nodes.length) depth = Math.max(depth, level);
            for (const node of nodes) {
                const key = this._key(node);
                byKey.set(key, node);
                parentOf.set(key, parent);
                walk(childrenOf(node), node, level + 1);
            }
        };
        walk(this.nodes(), null, 1);
        return { byKey, parentOf, depth };
    });

    /**
     * Whether a filter is applied.
     * @docs-private
     */
    protected readonly _filtering = computed(
        () => this._filterOn() && this.query().trim().length > 0
    );

    private readonly _filterResult = computed<FilterResult | null>(() => {
        if (!this._filtering()) return null;
        const query = this.query().trim();
        const folded = fold(query);
        const matches = this.filterWith();
        const lenient = this._filterMode() === 'lenient';
        const visible = new Set<unknown>();
        const opened = new Set<unknown>();

        const visit = (node: TreeNode<T>, underMatch: boolean): boolean => {
            const self = matches ? matches(node, query) : fold(node.label).includes(folded);
            // Lenient keeps a match's whole subtree.
            const keepAll = lenient && (underMatch || self);
            let matchBelow = false;
            let childShown = false;
            for (const child of childrenOf(node)) {
                const childMatched = visit(child, keepAll);
                matchBelow ||= childMatched;
                childShown ||= visible.has(this._key(child));
            }
            if (underMatch || self || childShown) visible.add(this._key(node));
            if (matchBelow) opened.add(this._key(node));
            return self || matchBelow;
        };
        for (const node of this.nodes()) visit(node, false);
        return { visible, opened };
    });

    /**
     * Rows shown by the filter, nested like the nodes.
     * @docs-private
     */
    protected readonly _tree = computed<readonly TreeRow<T>[]>(() => {
        const expanded = this._expandedSet();
        const filter = this._filterResult();
        const seen = new Set<unknown>();
        const build = (nodes: readonly TreeNode<T>[], level: number): TreeRow<T>[] => {
            const shown = filter
                ? nodes.filter(node => filter.visible.has(this._key(node)))
                : nodes;
            return shown.map((node, index) => {
                const key = this._key(node);
                seen.add(key);
                const expandable = this._expandable(node);
                return {
                    node,
                    key,
                    id: this._rowId(key),
                    level,
                    expandable,
                    expanded:
                        expandable && (expanded.has(key) || (filter?.opened.has(key) ?? false)),
                    setSize: shown.length,
                    posInSet: index + 1,
                    children: build(childrenOf(node), level + 1)
                };
            });
        };
        const rows = build(this.nodes(), 1);
        // Drop the ids of nodes that left the data, unless the filter only hides them.
        if (!filter) {
            for (const key of this._rowIds.keys()) if (!seen.has(key)) this._rowIds.delete(key);
        }
        return rows;
    });

    /**
     * Visible rows in reading order.
     * @docs-private
     */
    protected readonly _rows = computed<readonly TreeRow<T>[]>(() => {
        const rows: TreeRow<T>[] = [];
        const walk = (level: readonly TreeRow<T>[]) => {
            for (const row of level) {
                rows.push(row);
                if (row.expanded) walk(row.children);
            }
        };
        walk(this._tree());
        return rows;
    });

    private readonly _rowNodes = computed(() => this._rows().map(row => row.node));

    /** Checked leaves, and checked keys with no node. */
    private readonly _checkedKeys = computed(() => {
        const { byKey } = this._index();
        return checkedLeafKeys(
            this.selectedKeys(),
            key => byKey.get(key),
            node => this._key(node)
        );
    });

    /** Checkbox state of every node, computed upwards from the checked leaves. */
    private readonly _checkStates = computed(() => {
        const checked = this._checkedKeys();
        const states = new Map<unknown, PseudoCheckboxState>();
        const visit = (node: TreeNode<T>): PseudoCheckboxState => {
            const key = this._key(node);
            const children = childrenOf(node);
            let state: PseudoCheckboxState;
            if (!children.length) {
                state = checked.has(key) ? 'checked' : 'unchecked';
            } else {
                const below = children.map(visit);
                state = below.every(each => each === 'checked')
                    ? 'checked'
                    : below.every(each => each === 'unchecked')
                      ? 'unchecked'
                      : 'indeterminate';
            }
            states.set(key, state);
            return state;
        };
        this.nodes().forEach(visit);
        return states;
    });

    private readonly _keys = new KeyManager<TreeNode<T>>({
        items: this._rowNodes,
        onActivate: (_node, index) => {
            this._activeKey = this._rows()[index]?.key;
            const row = this._rowElement(index);
            row?.focus();
            row?.scrollIntoView({ block: 'nearest' });
        },
        skip: () => false,
        orientation: 'vertical',
        homeAndEnd: true,
        label: node => node.label
    });

    /** Key of the active row, so it survives a new copy of the data. */
    private _activeKey: unknown = undefined;

    /**
     * Row that Tab reaches: the active, first selected or first row.
     * @docs-private
     */
    protected readonly _tabStop = computed(() => {
        const active = this._keys.activeItem();
        if (active) return active;
        const rows = this._rows();
        const chosen =
            this._mode() === 'single' ? rows.find(row => this._selectedSet().has(row.key)) : null;
        return (chosen ?? rows[0])?.node ?? null;
    });

    constructor() {
        // Keep the active row on the same node when the data or expansion changes.
        effect(() => {
            const rows = this._rows();
            untracked(() => {
                if (this._activeKey === undefined) return;
                const index = rows.findIndex(row => row.key === this._activeKey);
                if (index >= 0 && this._keys.activeIndex() !== index) {
                    this._keys.updateActiveItem(index);
                }
            });
        });

        if (isDevMode()) {
            let warnedDepth = false;
            effect(() => {
                const depth = this._index().depth;
                if (warnedDepth || depth <= MAX_LEVELS) return;
                warnedDepth = true;
                devWarning(deepTreeviewWarning(depth));
            });
            afterNextRender(() => {
                if (!this.ariaLabel() && !this.ariaLabelledby()) {
                    devWarning(unnamedTreeviewWarning());
                }
            });
        }

        inject(DestroyRef).onDestroy(() => this._keys.destroy());
    }

    /** Expands a parent; with `recursive`, every parent under it too. */
    expand(node: TreeNode<T>, options?: { recursive?: boolean }): void {
        if (!this._expandable(node)) return;
        const keys = new Set(this._expandedSet());
        const open = (each: TreeNode<T>) => {
            if (!this._expandable(each)) return;
            keys.add(this._key(each));
            if (options?.recursive) {
                for (const child of childrenOf(each)) open(child);
            }
        };
        const wasOpen = keys.has(this._key(node));
        open(node);
        this.expandedKeys.set([...keys]);
        if (!wasOpen) this.nodeExpand.emit(node);
    }

    /** Collapses a parent; with `recursive`, every parent under it too. */
    collapse(node: TreeNode<T>, options?: { recursive?: boolean }): void {
        if (!this._expandable(node)) return;
        const keys = new Set(this._expandedSet());
        const key = this._key(node);
        if (!keys.has(key) && !options?.recursive) return;
        const close = (each: TreeNode<T>) => {
            keys.delete(this._key(each));
            if (options?.recursive) {
                for (const child of childrenOf(each)) close(child);
            }
        };
        const focusInside = this._focusBelow(key);
        const wasOpen = keys.has(key);
        close(node);
        this.expandedKeys.set([...keys]);
        if (wasOpen) this.nodeCollapse.emit(node);
        if (focusInside) this._focusRow(key);
    }

    /** Toggles a parent. */
    toggle(node: TreeNode<T>, options?: { recursive?: boolean }): void {
        if (this._expandedSet().has(this._key(node))) this.collapse(node, options);
        else this.expand(node, options);
    }

    /** Expands every parent without emitting `nodeExpand`. */
    expandAll(): void {
        const keys: unknown[] = [];
        const walk = (nodes: readonly TreeNode<T>[]) => {
            for (const node of nodes) {
                if (!this._expandable(node)) continue;
                keys.push(this._key(node));
                walk(childrenOf(node));
            }
        };
        walk(this.nodes());
        this.expandedKeys.set(keys);
    }

    /** Collapses every parent. */
    collapseAll(): void {
        const active = this._activeKey;
        const hadFocus = this._host.contains(this._host.ownerDocument.activeElement);
        this.expandedKeys.set([]);
        if (!hadFocus || active === undefined) return;
        const { byKey, parentOf } = this._index();
        let top = byKey.get(active);
        for (let parent = top && parentOf.get(this._key(top)); parent;) {
            top = parent;
            parent = parentOf.get(this._key(parent));
        }
        if (top) this._focusRow(this._key(top));
    }

    /** Expands the ancestors of a node and makes it active; with `focus`, focuses it. */
    reveal(key: unknown, options?: { focus?: boolean }): void {
        const { byKey, parentOf } = this._index();
        if (!byKey.has(key)) return;
        const keys = new Set(this._expandedSet());
        const before = keys.size;
        for (let parent = parentOf.get(key); parent; parent = parentOf.get(this._key(parent))) {
            keys.add(this._key(parent));
        }
        if (keys.size > before) this.expandedKeys.set([...keys]);
        this._activeKey = key;
        afterNextRender(
            () => {
                const index = this._rows().findIndex(row => row.key === key);
                if (index < 0) return;
                if (options?.focus) this._keys.setActiveItem(index);
                else {
                    this._keys.updateActiveItem(index);
                    this._rowElement(index)?.scrollIntoView({ block: 'nearest' });
                }
            },
            { injector: this._injector }
        );
    }

    /** Focuses the tree's active or first row. */
    focus(): void {
        const stop = this._tabStop();
        const index = stop ? this._rowNodes().indexOf(stop) : -1;
        if (index >= 0) this._keys.setActiveItem(index);
        else this._treeElement().nativeElement.focus();
    }

    /** Clears the selection. */
    clearSelection(): void {
        if (!this.selectedKeys().length) return;
        this.selectedKeys.set([]);
        this._emitSelection();
    }

    /** Checks every enabled visible node in `multiple` mode, or none if all are checked. */
    selectAll(): void {
        if (this._mode() !== 'multiple' || this.disabled()) return;
        const keys = this._tree().flatMap(row => this._checkable(row.node));
        const chosen = new Set(this._checkedKeys());
        const all = keys.every(key => chosen.has(key));
        for (const key of keys) {
            if (all) chosen.delete(key);
            else chosen.add(key);
        }
        this.selectedKeys.set([...chosen]);
        this._emitSelection();
    }

    /**
     * Whether a row is selected or checked.
     * @docs-private
     */
    protected _isSelected(row: TreeRow<T>): boolean {
        switch (this._mode()) {
            case 'single':
                return this._selectedSet().has(row.key);
            case 'multiple':
                return this._checkState(row.node) === 'checked';
            default:
                return false;
        }
    }

    /**
     * Whether a row shows the check.
     * @docs-private
     */
    protected _showCheckmarkOn(row: TreeRow<T>): boolean {
        return this._checkmarkOn() && this._isSelected(row);
    }

    /** @docs-private */
    protected _checkState(node: TreeNode<T>): PseudoCheckboxState {
        return this._checkStates().get(this._key(node)) ?? 'unchecked';
    }

    /** @docs-private */
    protected _ariaSelected(row: TreeRow<T>): boolean | null {
        if (this._mode() !== 'single') return null;
        return this._choosable(row.node) ? this._selectedSet().has(row.key) : null;
    }

    /** @docs-private */
    protected _ariaChecked(row: TreeRow<T>): string | null {
        if (this._mode() !== 'multiple') return null;
        const state = this._checkState(row.node);
        return state === 'indeterminate' ? 'mixed' : String(state === 'checked');
    }

    /** @docs-private */
    protected _isDisabled(node: TreeNode<T>): boolean {
        return this.disabled() || node.disabled === true;
    }

    /** @docs-private */
    protected _context(row: TreeRow<T>): TreeviewNodeContext {
        return {
            $implicit: row.node,
            level: row.level,
            expanded: row.expanded,
            selected: this._isSelected(row)
        };
    }

    /** @docs-private */
    protected _treeName(): string {
        return this.ariaLabel() ?? '';
    }

    /**
     * Expands a group whose text find-in-page revealed.
     * @docs-private
     */
    protected _onFound(row: TreeRow<T>, expanded: boolean): void {
        if (expanded && !row.expanded) this.expand(row.node);
    }

    /** @docs-private */
    protected _onFilterInput(event: Event): void {
        this.query.set((event.target as HTMLInputElement).value);
    }

    /**
     * ArrowDown in the filter moves into the rows.
     * @docs-private
     */
    protected _onFilterKeydown(event: KeyboardEvent): void {
        // Leave composition keys to the input method editor.
        if (isComposingEvent(event)) return;
        if (event.key !== 'ArrowDown' || hasModifierKey(event)) return;
        event.preventDefault();
        this.focus();
    }

    /** @docs-private */
    protected _onFocusin(event: FocusEvent): void {
        const index = this._indexOf(event.target);
        if (index < 0) return;
        this._activeKey = this._rows()[index]?.key;
        this._keys.updateActiveItem(index);
    }

    /** @docs-private */
    protected _onClick(event: MouseEvent): void {
        const index = this._indexOf(event.target);
        const row = this._rows()[index];
        if (!row) return;
        // The chevron only toggles.
        if ((event.target as Element).closest('.duc-treeview__toggle') && row.expandable) {
            this.toggle(row.node);
            return;
        }
        this._choose(index);
    }

    /** @docs-private */
    protected _onDblclick(event: MouseEvent): void {
        const row = this._rows()[this._indexOf(event.target)];
        if (!row || (event.target as Element).closest('.duc-treeview__toggle')) return;
        if (row.expandable) this.toggle(row.node);
        this.nodeActivate.emit(row.node);
    }

    /** @docs-private */
    protected _onKeydown(event: KeyboardEvent): void {
        const rows = this._rows();
        // Keys on a control in a label template are the control's.
        if (!rows.length || !(event.target as Element).matches('[role="treeitem"]')) return;
        const key = event.key;
        // Held down, Enter and Space press once.
        if (event.repeat && (key === 'Enter' || (key === ' ' && !this._keys.isTyping()))) {
            event.preventDefault();
            return;
        }
        const command = event.ctrlKey || event.metaKey;
        const active = this._keys.activeIndex();
        const row = rows[active];

        if (!hasModifierKey(event) && (key === 'ArrowRight' || key === 'ArrowLeft')) {
            event.preventDefault();
            // The inline-end key expands, in either direction.
            const inward = (key === 'ArrowRight') === (getDirection(this._host) !== 'rtl');
            if (row) {
                if (inward) this._inward(row, active);
                else this._outward(row, active);
            }
            return;
        }
        if (key === '*' && !command && !event.altKey) {
            event.preventDefault();
            if (row) this._expandSiblings(row);
            return;
        }
        if (key === ' ' && !this._keys.isTyping() && !hasModifierKey(event)) {
            event.preventDefault();
            if (active >= 0) this._choose(active);
            return;
        }
        if (key === 'Enter' && !hasModifierKey(event)) {
            event.preventDefault();
            if (!row) return;
            if (this._mode() === 'single') this._choose(active);
            this.nodeActivate.emit(row.node);
            return;
        }
        if (command && !event.altKey && !event.shiftKey && key.toLowerCase() === 'a') {
            if (this._mode() !== 'multiple') return;
            event.preventDefault();
            this.selectAll();
            return;
        }
        this._keys.onKeydown(event);
    }

    private _key(node: TreeNode<T>): unknown {
        const trackBy = this.trackBy();
        if (trackBy) return trackBy(node);
        return node.key !== undefined ? node.key : node;
    }

    private _rowId(key: unknown): string {
        let id = this._rowIds.get(key);
        if (id === undefined) {
            id = `${this._rowIdPrefix}-${String(this._nextRowId++)}`;
            this._rowIds.set(key, id);
        }
        return id;
    }

    private _expandable(node: TreeNode<T>): boolean {
        if (node.leaf === true) return false;
        return node.leaf === false || (node.children?.length ?? 0) > 0;
    }

    /** Whether a node can be selected. */
    private _choosable(node: TreeNode<T>): boolean {
        return !this.disabled() && node.disabled !== true && node.selectable !== false;
    }

    /** Handles the inline-end arrow: expands a parent or moves to its first child. */
    private _inward(row: TreeRow<T>, index: number): void {
        if (!row.expandable) return;
        if (!row.expanded) this.expand(row.node);
        else if (this._rows()[index + 1]?.level === row.level + 1) {
            this._keys.setActiveItem(index + 1);
        }
    }

    /** Handles the inline-start arrow: collapses a parent or moves to its parent. */
    private _outward(row: TreeRow<T>, index: number): void {
        if (row.expandable && row.expanded && !this._filterResult()?.opened.has(row.key)) {
            this.collapse(row.node);
            return;
        }
        const rows = this._rows();
        for (let above = index - 1; above >= 0; above--) {
            if ((rows[above]?.level ?? 0) < row.level) {
                this._keys.setActiveItem(above);
                return;
            }
        }
    }

    /** Handles `*`: expands every sibling parent. */
    private _expandSiblings(row: TreeRow<T>): void {
        const parent = this._index().parentOf.get(row.key);
        const siblings = parent ? childrenOf(parent) : this.nodes();
        const keys = new Set(this._expandedSet());
        const opened: TreeNode<T>[] = [];
        for (const sibling of siblings) {
            const key = this._key(sibling);
            if (this._expandable(sibling) && !keys.has(key)) {
                keys.add(key);
                opened.push(sibling);
            }
        }
        if (!opened.length) return;
        this.expandedKeys.set([...keys]);
        for (const node of opened) this.nodeExpand.emit(node);
    }

    /** Handles a press or Space on a row. */
    private _choose(index: number): void {
        const row = this._rows()[index];
        if (!row || !this._choosable(row.node)) return;
        const mode = this._mode();
        if (mode === 'multiple') {
            this._toggleCheck(row.node);
        } else if (mode === 'single') {
            if (this.selectedKeys().length === 1 && this._selectedSet().has(row.key)) return;
            this.selectedKeys.set([row.key]);
            this._emitSelection();
        }
    }

    /** Checks or clears a node and its enabled descendants shown by the filter. */
    private _toggleCheck(node: TreeNode<T>): void {
        const keys = this._checkable(node);
        if (!keys.length) return;
        // Clear a node that is as checked as it can be; otherwise check it.
        const chosen = new Set(this._checkedKeys());
        const check = !keys.every(key => chosen.has(key));
        for (const key of keys) {
            if (check) chosen.add(key);
            else chosen.delete(key);
        }
        this.selectedKeys.set([...chosen]);
        this._emitSelection();
    }

    /** Enabled leaves at or under a node, limited to the filter's. */
    private _checkable(node: TreeNode<T>): unknown[] {
        const filter = this._filterResult();
        const keys: unknown[] = [];
        const visit = (each: TreeNode<T>) => {
            const key = this._key(each);
            if (filter && !filter.visible.has(key)) return;
            if (!this._choosable(each)) return;
            const children = childrenOf(each);
            if (children.length) children.forEach(visit);
            else keys.push(key);
        };
        visit(node);
        return keys;
    }

    private _emitSelection(): void {
        const multiple = this._mode() === 'multiple';
        const states = this._checkStates();
        const chosen = this._selectedSet();
        const nodes: TreeNode<T>[] = [];
        const keys: unknown[] = [];
        const walk = (list: readonly TreeNode<T>[]) => {
            for (const node of list) {
                const key = this._key(node);
                if (multiple ? states.get(key) === 'checked' : chosen.has(key)) {
                    nodes.push(node);
                    keys.push(key);
                }
                walk(childrenOf(node));
            }
        };
        walk(this.nodes());
        this.selectionChange.emit({ nodes, keys });
    }

    /** Whether focus is in a row under this node, which collapsing would lose. */
    private _focusBelow(key: unknown): boolean {
        const id = this._rowIds.get(key);
        const active = this._host.ownerDocument.activeElement;
        if (id === undefined || !active) return false;
        const item = this._treeElement().nativeElement.querySelector(`[id="${id}"]`);
        return !!item && item !== active && item.contains(active);
    }

    /** Focuses the row with this key after the next render. */
    private _focusRow(key: unknown): void {
        afterNextRender(
            () => {
                const index = this._rows().findIndex(row => row.key === key);
                if (index >= 0) this._keys.setActiveItem(index);
            },
            { injector: this._injector }
        );
    }

    /** Tree item of a visible row. */
    private _rowElement(index: number): HTMLElement | null {
        const row = this._rows()[index];
        if (!row) return null;
        return this._treeElement().nativeElement.querySelector<HTMLElement>(`[id="${row.id}"]`);
    }

    /** Innermost visible row around an event's target. */
    private _indexOf(target: EventTarget | null): number {
        const item = (target as Element | null)?.closest<HTMLElement>('[role="treeitem"]');
        if (!item || !this._treeElement().nativeElement.contains(item)) return -1;
        return this._rows().findIndex(row => row.id === item.id);
    }
}
