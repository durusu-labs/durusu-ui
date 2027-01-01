import { NgTemplateOutlet } from '@angular/common';
import {
    afterEveryRender,
    afterNextRender,
    afterRenderEffect,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    DestroyRef,
    DOCUMENT,
    effect,
    ElementRef,
    forwardRef,
    inject,
    Injector,
    input,
    isDevMode,
    model,
    output,
    signal,
    TemplateRef,
    untracked,
    viewChild,
    viewChildren,
    ViewContainerRef,
    ViewEncapsulation
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import {
    hasModifierKey,
    IdGenerator,
    isComposingEvent,
    isFocusStranded,
    isHeldPress
} from '@durusu/base/a11y';
import { getDirection } from '@durusu/base/bidi';
import { textOr, valueOr } from '@durusu/base/utils';
import { bindOpen } from '@durusu/base/overlay';
import { FormBinding, ShowErrors } from '@durusu/base/forms';
import { ConnectedPanel, connectedFlipChain, PanelConfig, PanelRef } from '@durusu/base/overlay';
import { devWarning, normalizeClasses, optionalBooleanAttribute } from '@durusu/base/utils';
import { Chip, ChipContainer, DURUSU_CHIP_CONTAINER } from '@durusu/ui/chips';
import { classMap, Size } from '@durusu/ui/common';
import { BoxedFieldControl, connectToField, FieldContext } from '@durusu/ui/field';
import { connectToInputGroup, InputGroupContext } from '@durusu/ui/input-group';
import { CircularProgress } from '@durusu/ui/circular-progress';
import {
    checkedLeafKeys,
    childrenOf,
    TreeNode,
    Treeview,
    TreeviewFilterMode,
    TreeviewIcon,
    TreeviewLabel
} from '@durusu/ui/treeview';
import { injectTreeselectConfig, injectTreeselectLabels } from './treeselect-config';
import { unnamedTreeselectWarning } from './treeselect-errors';
import { TreeselectChange, TreeselectCloseReason } from './treeselect-types';

/** Keys that open a closed treeselect. */
const OPENING_KEYS = new Set(['Enter', ' ', 'ArrowDown', 'ArrowUp']);

/** Chips take their default appearance and colour. */
const NO_CHIP_STYLE = signal(undefined).asReadonly();

/** Nodes by key, their parents, and the keys in reading order. */
interface NodeIndex<T> {
    readonly byKey: ReadonlyMap<unknown, TreeNode<T>>;
    readonly parentOf: ReadonlyMap<unknown, TreeNode<T> | null>;
    readonly order: ReadonlyMap<unknown, number>;
}

/** Chip in the field: a checked node, or a parent standing for every node under it. */
interface ChosenChip {
    readonly key: unknown;
    readonly label: string;
    /** Checked keys that the chip stands for. */
    readonly keys: readonly unknown[];
    readonly removable: boolean;
}

/** Select whose list is a tree, choosing one node or, with `multiple`, several. */
@Component({
    selector: 'durusu-treeselect',
    exportAs: 'durusuTreeselect',
    templateUrl: './treeselect.html',
    styleUrl: './treeselect.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [NgTemplateOutlet, Chip, CircularProgress, Treeview, TreeviewIcon, TreeviewLabel],
    providers: [
        // Its chips are a grid, reached by the arrows from the field.
        {
            provide: DURUSU_CHIP_CONTAINER,
            useFactory: () => inject(Treeselect)._chipContainer
        },
        {
            provide: NG_VALUE_ACCESSOR,
            useExisting: forwardRef(() => Treeselect),
            multi: true
        }
    ],
    host: {
        '[class]': '_hostClasses()',
        // The combobox inside carries the ID, name and description.
        '[attr.id]': 'null',
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null',
        '[attr.aria-describedby]': 'null',
        '(click)': '_onClick($event)',
        '(focusin)': '_focused.set(true)',
        '(focusout)': '_onFocusout($event)'
    }
})
export class Treeselect<T = unknown> implements BoxedFieldControl, ControlValueAccessor {
    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _injector = inject(Injector);
    private readonly _document = inject(DOCUMENT);
    private readonly _field: FieldContext | null;
    private readonly _group: InputGroupContext | null;
    private readonly _ids = inject(IdGenerator);
    private readonly _config = injectTreeselectConfig();

    /** Labels of the treeselect. */
    protected readonly _labels = injectTreeselectLabels();

    private readonly _generatedId = this._ids.nextId('duc-treeselect');

    /** Id of the combobox. Generated when not given. */
    readonly id = input(this._generatedId, { transform: textOr(this._generatedId) });

    /** Top-level nodes. Never changed by the treeselect. */
    readonly nodes = input([], { transform: valueOr<readonly TreeNode<T>[]>([]) });

    /** Function that returns a node's key. Defaults to its `key`, then the node. */
    readonly trackBy = input<(node: TreeNode<T>) => unknown>();

    /** Value of the treeselect: a node's key, or an array of keys with `multiple`. */
    readonly value = model<unknown>(null);

    /** Whether several nodes can be chosen. Set it once. */
    readonly multiple = input(false, { transform: booleanAttribute });

    /** Keys of the open parents. */
    readonly expandedKeys = model<readonly unknown[]>([]);

    /** Text shown while nothing is chosen. */
    readonly placeholder = input('', { transform: valueOr('') });

    /** Whether a filter shows at the top of the panel. Defaults to the treeview config's. */
    readonly showFilter = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Function that decides whether a node matches the filter. Defaults to the treeview's. */
    readonly filterWith = input<(node: TreeNode<T>, query: string) => boolean>();

    /** Nodes kept around a match. Defaults to the treeview config's. */
    readonly filterMode = input<TreeviewFilterMode | undefined>(undefined);

    /** Whether a single treeselect shows the chosen node's path. Defaults to the config's. */
    readonly showPath = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Whether a fully checked parent shows as one chip. Defaults to the config's. */
    readonly groupChips = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Classes added to the overlay pane. Defaults to the config's. */
    readonly panelClass = input<string | readonly string[] | undefined>(undefined);

    /** Whether a clear button shows once there is a choice. Defaults to the config's. */
    readonly showClear = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Whether nodes are loading. */
    readonly loading = input(false, { transform: booleanAttribute });

    /** Whether the treeselect is disabled. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly disabledInput = input(false, { alias: 'disabled', transform: booleanAttribute });

    /** Whether the treeselect is required. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly requiredInput = input(false, { alias: 'required', transform: booleanAttribute });

    /** When an invalid treeselect shows its errors. Defaults to the config's. */
    readonly showErrors = input<ShowErrors>();

    /** Accessible name outside a field. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** Ids of the elements that label the treeselect. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Ids of the elements that describe the treeselect. */
    readonly ariaDescribedby = input<string | undefined>(undefined, {
        alias: 'aria-describedby'
    });

    /** Emits when the user changes the choice. */
    readonly selectionChange = output<TreeselectChange<T>>();

    /** Emits when a parent opens, to load its children. */
    readonly nodeExpand = output<TreeNode<T>>();

    /** Emits when a parent closes. */
    readonly nodeCollapse = output<TreeNode<T>>();

    /** Whether the panel is open. Two-way. An open it refuses, as while disabled, sets this back to `false`. */
    readonly openState = model(false, { alias: 'open' });

    /** Emits when the panel has opened. */
    readonly opened = output<void>();

    /** Emits when the panel has closed, with the reason. */
    readonly closed = output<TreeselectCloseReason>();

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly boxed = true;

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly boxElement = this._host;

    /**
     * Size of the treeselect's own box: its field's, or else the config's.
     * @docs-private
     */
    readonly size = computed<Size>(() => this._field?.size() ?? this._config.size);

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly controlType = 'treeselect';

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly labelable = false;

    /**
     * Row icon template, handed to the panel's tree.
     * @docs-private
     */
    protected readonly _icon = contentChild(TreeviewIcon);

    /**
     * Row label template, handed to the panel's tree.
     * @docs-private
     */
    protected readonly _label = contentChild(TreeviewLabel);

    /** Template of the panel. */
    private readonly _panelTemplate = viewChild.required<TemplateRef<unknown>>('panel');

    /** Combobox in the field. */
    private readonly _combobox = viewChild.required<ElementRef<HTMLElement>>('combobox');

    /** Tree in the panel, while open. */
    private readonly _tree = viewChild(Treeview);

    /** Chips, in order. */
    private readonly _chipViews = viewChildren(Chip);

    /** Form bound to the treeselect. */
    private readonly _form = new FormBinding(
        this._host,
        () => this.showErrors() ?? this._config.showErrors
    );

    /** Id of the panel's tree. */
    protected readonly _treeId: string = this._ids.nextId('duc-treeselect-tree');

    private readonly _panelOpen = signal(false);

    /** Whether the panel is open. */
    readonly panelOpen = this._panelOpen.asReadonly();

    /**
     * Whether focus is in the treeselect.
     * @docs-private
     */
    readonly _focused = signal(false);

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly focused = computed(() => this._focused() || this._panelOpen());

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly disabled = computed(() => this._form.disabled() ?? this.disabledInput());

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly required = computed(() => this.requiredInput() || this._form.required());

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly errorState = this._form.errorState;

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly errors = this._form.errors;

    /** Nodes by key, their parents, and their reading order. */
    private readonly _index = computed<NodeIndex<T>>(() => {
        const byKey = new Map<unknown, TreeNode<T>>();
        const parentOf = new Map<unknown, TreeNode<T> | null>();
        const order = new Map<unknown, number>();
        const walk = (nodes: readonly TreeNode<T>[], parent: TreeNode<T> | null) => {
            for (const node of nodes) {
                const key = this._key(node);
                byKey.set(key, node);
                parentOf.set(key, parent);
                order.set(key, order.size);
                walk(childrenOf(node), node);
            }
        };
        walk(this.nodes(), null);
        return { byKey, parentOf, order };
    });

    /** Chosen keys, as the tree holds them: with `multiple`, those of the checked leaves. */
    protected readonly _keys = computed<readonly unknown[]>(() => {
        const value = this.value();
        if (this.multiple()) {
            if (!Array.isArray(value)) return [];
            const { byKey } = this._index();
            return [
                ...checkedLeafKeys(
                    value as readonly unknown[],
                    key => byKey.get(key),
                    node => this._key(node)
                )
            ];
        }
        return value === null || value === undefined ? [] : [value];
    });

    /** Chosen nodes in reading order, leaving out keys with no node yet. */
    readonly selected = computed<readonly TreeNode<T>[]>(() => {
        const { byKey, order } = this._index();
        return this._keys()
            .filter(key => byKey.has(key))
            .sort((first, second) => (order.get(first) ?? 0) - (order.get(second) ?? 0))
            .map(key => byKey.get(key))
            .filter((node): node is TreeNode<T> => node !== undefined);
    });

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly empty = computed(() => this.selected().length === 0);

    /** Text shown by a single treeselect: the label or the path. */
    protected readonly _text = computed(() => {
        const node = this.selected()[0];
        if (!node || this.multiple()) return '';
        if (!(this.showPath() ?? this._config.showPath)) return node.label;
        const { parentOf } = this._index();
        const labels = [node.label];
        for (let parent = parentOf.get(this._key(node)); parent;) {
            labels.unshift(parent.label);
            parent = parentOf.get(this._key(parent));
        }
        return this._labels.path(labels);
    });

    /** Chips of a multiple treeselect, in reading order. */
    protected readonly _chips = computed<readonly ChosenChip[]>(() => {
        if (!this.multiple()) return [];
        const checked = new Set(this._keys());
        const group = this.groupChips() ?? this._config.groupChips;
        const locked = this.disabled();
        const chips: ChosenChip[] = [];
        // Checked keys at or under a node, and whether all are checked.
        const leaves = (node: TreeNode<T>): { keys: unknown[]; all: boolean } => {
            const children = childrenOf(node);
            if (!children.length) {
                const key = this._key(node);
                return checked.has(key) ? { keys: [key], all: true } : { keys: [], all: false };
            }
            const below = children.map(leaves);
            return {
                keys: below.flatMap(each => each.keys),
                all: below.every(each => each.all)
            };
        };
        const visit = (node: TreeNode<T>) => {
            const children = childrenOf(node);
            if (children.length) {
                const under = leaves(node);
                if (group && under.all && under.keys.length) {
                    chips.push(this._chip(node, under.keys, locked));
                } else {
                    children.forEach(visit);
                }
            } else if (checked.has(this._key(node))) {
                chips.push(this._chip(node, [this._key(node)], locked));
            }
        };
        this.nodes().forEach(visit);
        return chips;
    });

    /** Text of a multiple treeselect's combobox. */
    protected readonly _summary = computed(() => {
        const count = this.selected().length;
        return this.multiple() && count ? this._labels.selectedCount(count) : '';
    });

    /** Whether the clear button shows. */
    protected readonly _showClear = computed(
        () =>
            (this.showClear() ?? this._config.showClear) &&
            !this.empty() &&
            !this.disabled() &&
            !this.loading()
    );

    /** Ids of the descriptions, then the field's. */
    protected readonly _describedBy = computed(
        () =>
            [this.ariaDescribedby(), this._field?.describedBy(), this._group?.describedBy()]
                .filter(Boolean)
                .join(' ') || null
    );

    /** Ids of the labels, then the field's. */
    protected readonly _labelledBy = computed(
        () =>
            [this.ariaLabelledby(), this._field?.labelId(), this._group?.labelId()]
                .filter(Boolean)
                .join(' ') || null
    );

    /** Accessible name of the tree. */
    protected readonly _treeLabelledBy = computed(() =>
        this.ariaLabel() ? undefined : (this._labelledBy() ?? undefined)
    );

    /** Classes of the host. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-treeselect',
            modifiers: [
                this._group ? 'bare' : 'boxed',
                !this._group && this.size(),
                this.focused() && 'focused',
                this.disabled() && 'disabled',
                this.errorState() && 'invalid',
                this.empty() && 'empty',
                this.multiple() && 'multiple',
                this.loading() && 'loading',
                this._panelOpen() && 'open'
            ]
        })
    );

    /**
     * Container of the chips, a grid reached by the arrows.
     * @docs-private
     */
    readonly _chipContainer: ChipContainer = {
        type: 'grid',
        disabled: this.disabled,
        appearance: NO_CHIP_STYLE,
        color: NO_CHIP_STYLE,
        _chipRole: () => 'row',
        _tabIndex: () => null,
        _isSelected: () => false,
        _isChipDisabled: () => false,
        _showsCheckmark: () => false,
        _chipClicked: () => undefined,
        _chipFocused: () => undefined,
        _chipKeydown: (chip, event) => {
            this._onChipKeydown(event, chip);
        },
        _chipRemoving: (chip, key) => {
            this._chipRemoving(chip, key);
        }
    };

    /** Side of the field that the panel opened on. */
    protected readonly _placement = signal<'below' | 'above'>('below');

    /** Reason the panel is closing, held until `closed` emits. */
    private _closeReason: TreeselectCloseReason = undefined;

    /** Whether the panel took focus since it opened. */
    private _entered = false;

    /** Whether the tree changed the choice during the current event. */
    private _justChose = false;

    private _onChange: (value: unknown) => void = () => undefined;
    private _onTouched: () => void = () => undefined;

    private readonly _panel = new ConnectedPanel({
        injector: this._injector,
        // Reduced motion drops the rise.
        panelSelector: '.duc-treeselect__panel',
        content: {
            template: () => this._panelTemplate(),
            viewContainer: inject(ViewContainerRef)
        },
        buildConfig: () => this._buildPanelConfig(),
        isStale: () => this._panelClasses() !== this._builtClasses,
        lightDismiss: {
            outsidePointer: true,
            // Presses on the field toggle the panel instead.
            exclude: () => [this._origin()],
            onDismiss: () => this._close('click')
        },
        onCreate: (panelRef, onStop) => this._onPanelCreated(panelRef, onStop),
        onOpened: () => this.opened.emit(),
        onClosed: () => this._onPanelClosed()
    });

    /** Animation phase of the panel. */
    protected readonly _phase = this._panel.animationState;

    /** Panel classes that the cached pane was built with. */
    private _builtClasses = '';

    constructor() {
        this._group = connectToInputGroup(this);
        this._field = this._group ? null : connectToField(this);
        afterEveryRender({ read: () => this._form.sync() });

        // Nodes that load in an open panel bring a new tree. Focus waits for it on the combobox.
        afterRenderEffect({
            write: () => {
                const tree = this._tree();
                untracked(() => {
                    if (!this._panelOpen() || !this._entered) return;
                    const stranded = isFocusStranded(this._document);
                    if (!tree) {
                        if (stranded) this.focus();
                        return;
                    }
                    this._tagTree();
                    const { activeElement } = this._document;
                    if (stranded || activeElement === this._combobox().nativeElement) {
                        this._enterPanel();
                    }
                });
            }
        });

        // The first nodes to load in an open panel are drawn with the chosen one's parents open.
        effect(() => {
            if (!this._panelOpen() || !this.nodes().length) return;
            untracked(() => {
                if (!this._tree()) this._expandToChosen();
            });
        });

        // Closes when disabled while open.
        effect(() => {
            if (this.disabled()) untracked(() => this._close(undefined));
        });

        if (isDevMode()) {
            afterNextRender(() => {
                if (
                    !this._field?.labelId() &&
                    !this._group?.labelId() &&
                    !this.ariaLabel() &&
                    !this.ariaLabelledby()
                ) {
                    devWarning(unnamedTreeselectWarning());
                }
            });
        }

        inject(DestroyRef).onDestroy(() => this._panel.dispose());
        bindOpen({
            open: this.openState,
            shown: this._panelOpen,
            show: () => this.open(),
            hide: () => this.close()
        });
    }

    /** Opens the panel. */
    open(): void {
        untracked(() => {
            if (this._panelOpen() || this.disabled()) return;
            // No panel when there's nothing to show, unless nodes are loading.
            if (!this.nodes().length && !this.loading()) return;

            // Before the panel is drawn, so it is placed at its full size and nothing grows in it.
            this._expandToChosen();
            this._panelOpen.set(true);
            this._panel.open({
                // Measured at each open, as the field may have resized.
                width: this._origin().getBoundingClientRect().width,
                afterRender: () => this._enterPanel()
            });
        });
    }

    /** Closes the panel. */
    close(): void {
        this._close(undefined);
    }

    /** Toggles the panel. */
    toggle(): void {
        if (this._panelOpen()) this._close('click');
        else this.open();
    }

    /**
     * Focuses the combobox.
     * @param options Options for focusing.
     */
    focus(options?: FocusOptions): void {
        this._combobox().nativeElement.focus(options);
    }

    /** Clears the choice. */
    clear(): void {
        if (this._keys().length) this._commit([]);
    }

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    writeValue(value: unknown): void {
        this.value.set(value);
    }

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    registerOnChange(callback: (value: unknown) => void): void {
        this._onChange = callback;
    }

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    registerOnTouched(callback: () => void): void {
        this._onTouched = callback;
    }

    /**
     * Handles a change of the chosen keys in the tree.
     * @docs-private
     */
    protected _onTreeKeys(keys: readonly unknown[]): void {
        this._justChose = true;
        this._commit(keys);
    }

    /**
     * Handles a click in the tree.
     * @docs-private
     */
    protected _onTreeClick(event: MouseEvent): void {
        const chose = this._takeChoice();
        if (this.multiple() || !(event.target instanceof Element)) return;
        if (event.target.closest('.duc-treeview__toggle')) return;
        const item = event.target.closest('[role="treeitem"]');
        // Re-choosing the chosen row still counts as a choice.
        if (chose || item?.getAttribute('aria-selected') === 'true') this._chosen();
    }

    /** Key of a node. */
    private _key(node: TreeNode<T>): unknown {
        const trackBy = this.trackBy();
        if (trackBy) return trackBy(node);
        return node.key !== undefined ? node.key : node;
    }

    private _chip(node: TreeNode<T>, keys: readonly unknown[], locked: boolean): ChosenChip {
        const { byKey } = this._index();
        const removable =
            !locked &&
            keys.some(key => byKey.get(key)?.disabled !== true) &&
            node.disabled !== true;
        return { key: this._key(node), label: node.label, keys, removable };
    }

    /** Returns whether the tree just changed the choice, and resets it. */
    private _takeChoice(): boolean {
        const chose = this._justChose;
        this._justChose = false;
        return chose;
    }

    /** Closes the panel after a single choice, returning focus. */
    private _chosen(): void {
        this._close('select');
        this.focus();
    }

    /** Writes the user's change to the value, the form and `selectionChange`. */
    private _commit(keys: readonly unknown[]): void {
        let value: unknown;
        if (this.multiple()) {
            const { order } = this._index();
            const unknownKeys = keys.filter(key => !order.has(key));
            value = [
                ...keys
                    .filter(key => order.has(key))
                    .sort((first, second) => (order.get(first) ?? 0) - (order.get(second) ?? 0)),
                ...unknownKeys
            ];
        } else {
            value = keys[0] ?? null;
        }
        this.value.set(value);
        this._onChange(value);
        this.selectionChange.emit({ source: this, value, nodes: this.selected() });
    }

    /** Opens the parents of the one node chosen, so that its row shows. */
    private _expandToChosen(): void {
        const chosen = this.multiple() ? undefined : this.selected()[0];
        if (!chosen) return;
        const { parentOf } = this._index();
        const open = new Set(this.expandedKeys());
        const before = open.size;
        for (let parent = parentOf.get(this._key(chosen)); parent;) {
            const key = this._key(parent);
            open.add(key);
            parent = parentOf.get(key);
        }
        if (open.size > before) this.expandedKeys.set([...open]);
    }

    /** Moves focus into the panel once rendered. */
    private _enterPanel(): void {
        this._entered = true;
        const tree = this._tree();
        if (!tree) return;
        this._tagTree();
        const pane = this._panel.panelRef?.panelElement;
        const filter = pane?.querySelector<HTMLInputElement>('.duc-treeview__filter input');
        filter?.focus();
        const chosen = this.multiple() ? undefined : this.selected()[0];
        if (chosen) tree.reveal(this._key(chosen), { focus: !filter });
        else if (!filter) tree.focus();
    }

    /** Gives the tree the ID that the combobox controls. */
    private _tagTree(): void {
        const pane = this._panel.panelRef?.panelElement;
        pane?.querySelector('[role="tree"]')?.setAttribute('id', this._treeId);
    }

    private _close(reason: TreeselectCloseReason): void {
        if (!this._panelOpen()) return;
        this._panelOpen.set(false);
        this._entered = false;
        this._closeReason = reason;
        this._panel.close();
        // The treeselect was visited.
        this._onTouched();
    }

    /** Handles the end of the panel's exit, including closes by the overlay. */
    private _onPanelClosed(): void {
        const reason = this._closeReason;
        this._closeReason = undefined;
        if (this._panelOpen()) {
            this._panelOpen.set(false);
            this._onTouched();
        }
        this.closed.emit(reason);
    }

    /** Element that the panel lines up with. */
    private _origin(): HTMLElement {
        return this._group?.box ?? this._host;
    }

    private _panelClasses(): string {
        return normalizeClasses(this.panelClass() ?? this._config.panelClass).join(' ');
    }

    private _buildPanelConfig(): PanelConfig {
        this._builtClasses = this._panelClasses();
        return {
            positioning: {
                connectedTo: this._origin(),
                positions: connectedFlipChain({
                    originX: 'start',
                    overlayX: 'start',
                    originY: 'bottom',
                    overlayY: 'top'
                }),
                // Too tall for either side, the panel shrinks and scrolls.
                shrinkToFit: true
            },
            scroll: 'reposition',
            closeWhenAnchorHidden: true,
            panelClass: this._builtClasses ? this._builtClasses.split(' ') : []
        };
    }

    /** Wires a newly created pane. */
    private _onPanelCreated(panelRef: PanelRef, onStop: (stop: () => void) => void): void {
        onStop(
            panelRef.positionChanges.listen(position =>
                this._placement.set(position.overlayY === 'bottom' ? 'above' : 'below')
            )
        );
        onStop(panelRef.keydowns.listen(event => this._onPanelKeydown(event)));

        // Focus leaving the panel, except to the field, ends the visit.
        const pane = panelRef.panelElement;
        const onFocusOut = (event: FocusEvent): void => {
            const next = event.relatedTarget as Node | null;
            // Clicks and blurs are handled by light dismiss.
            if (!next) return;
            if (
                !pane.contains(next) &&
                !this._host.contains(next) &&
                !this._origin().contains(next)
            ) {
                this._close('tab');
            }
        };
        pane.addEventListener('focusout', onFocusOut);
        onStop(() => pane.removeEventListener('focusout', onFocusOut));
    }

    /**
     * Toggles the panel on a press in the box.
     * @docs-private
     */
    protected _onClick(event: MouseEvent): void {
        if (this.disabled()) return;
        const target = event.target;
        if (target instanceof Element && target.closest('.duc-chip, .duc-treeselect__clear'))
            return;
        this.focus();
        this.toggle();
    }

    /**
     * Handles the clear button's click event.
     * @docs-private
     */
    protected _onClear(event: Event): void {
        // The field's own click would open it.
        event.stopPropagation();
        this.clear();
        this.focus();
    }

    /**
     * Handles the focusout event.
     * @docs-private
     */
    protected _onFocusout(event: FocusEvent): void {
        const next = event.relatedTarget as Node | null;
        if (next && this._host.contains(next)) return;
        this._focused.set(false);
        if (!this._panelOpen()) this._onTouched();
    }

    /**
     * Unchecks a removed chip's nodes.
     * @docs-private
     */
    protected _removeChip(chip: ChosenChip): void {
        if (this.disabled() || !chip.removable) return;
        const { byKey } = this._index();
        // Disabled nodes stay checked.
        const gone = new Set(chip.keys.filter(key => byKey.get(key)?.disabled !== true));
        this._commit(this._keys().filter(key => !gone.has(key)));
    }

    /**
     * Handles the combobox's keys.
     * @docs-private
     */
    protected _onKeydown(event: KeyboardEvent): void {
        if (this.disabled()) return;
        const { key } = event;
        const alt = event.altKey && !event.ctrlKey && !event.metaKey;

        if (isHeldPress(event)) {
            event.preventDefault();
            return;
        }

        if (this._panelOpen()) {
            if (key === 'Escape' || (alt && (key === 'ArrowUp' || key === 'ArrowDown'))) {
                event.preventDefault();
                this._close('escape');
            } else if (OPENING_KEYS.has(key) && !hasModifierKey(event)) {
                // Focus is still, or again, on the combobox: into the rows.
                event.preventDefault();
                this._enterPanel();
            }
            return;
        }

        if (key === 'Delete' && this._showClear() && !hasModifierKey(event)) {
            event.preventDefault();
            this.clear();
            return;
        }

        if (OPENING_KEYS.has(key) && (!hasModifierKey(event) || alt)) {
            event.preventDefault();
            this.open();
            return;
        }

        // Backspace and the back arrow go to the last chip.
        const back = key === 'Backspace' || key === (this._isRtl() ? 'ArrowRight' : 'ArrowLeft');
        if (back && !hasModifierKey(event) && this._chipViews().length) {
            event.preventDefault();
            this._focusChip(this._chipViews().length - 1);
        }
    }

    /**
     * Handles keys passed on by the overlay.
     * @docs-private
     */
    private _onPanelKeydown(event: KeyboardEvent): void {
        // Leaves keys to an input method editor while it composes.
        if (isComposingEvent(event)) return;
        const target = event.target;
        if (!(target instanceof Element) || !this._panel.panelRef?.contains(target)) return;
        const { key } = event;
        const chose = this._takeChoice();
        const onRow = target.getAttribute('role') === 'treeitem';

        if (
            (key === 'Escape' && !hasModifierKey(event)) ||
            ((key === 'ArrowUp' || key === 'ArrowDown') && event.altKey)
        ) {
            event.preventDefault();
            event.stopPropagation();
            this._close('escape');
            this.focus();
            return;
        }

        // A single treeselect closes as a row is chosen.
        if (
            !this.multiple() &&
            onRow &&
            !event.repeat &&
            (key === 'Enter' || key === ' ') &&
            !hasModifierKey(event) &&
            (chose || target.getAttribute('aria-selected') === 'true')
        ) {
            this._chosen();
            return;
        }

        if (key === 'Tab' && !hasModifierKey(event, 'shiftKey')) this._onPanelTab(event, target);
    }

    /**
     * Moves Tab out of the panel, via the filter when there is one.
     * @docs-private
     */
    private _onPanelTab(event: KeyboardEvent, target: Element): void {
        const inFilter = !!target.closest('.duc-treeview__filter');
        const hasFilter =
            !!this._panel.panelRef?.panelElement.querySelector('.duc-treeview__filter');
        if (hasFilter && inFilter !== event.shiftKey) return;
        this._close('tab');
        // The browser moves on from the element focused when the default runs.
        this.focus({ preventScroll: true });
    }

    /**
     * Handles a chip's keys that it leaves to its container.
     * @docs-private
     */
    private _onChipKeydown(event: KeyboardEvent, chip: Chip): void {
        if (hasModifierKey(event)) return;
        const index = this._chipViews().indexOf(chip);
        const count = this._chipViews().length;
        const forward = this._isRtl() ? 'ArrowLeft' : 'ArrowRight';
        const backward = this._isRtl() ? 'ArrowRight' : 'ArrowLeft';
        let handled = true;
        switch (event.key) {
            case backward:
                this._focusChip(Math.max(index - 1, 0));
                break;
            case forward:
                if (index + 1 < count) this._focusChip(index + 1);
                else this.focus();
                break;
            case 'Home':
                this._focusChip(0);
                break;
            case 'End':
            case 'Escape':
                this.focus();
                break;
            default:
                handled = false;
        }
        if (handled) event.preventDefault();
    }

    /**
     * Moves focus on as a chip is removed.
     * @docs-private
     */
    private _chipRemoving(chip: Chip, key: 'Delete' | 'Backspace' | null): void {
        const index = this._chipViews().indexOf(chip);
        if (index < 0 || !chip._host.contains(this._document.activeElement)) return;
        const next = key === 'Backspace' ? index - 1 : index;
        afterNextRender(
            () => {
                if (next >= 0 && next < this._chipViews().length) this._focusChip(next);
                else this.focus();
            },
            { injector: this._injector }
        );
    }

    private _focusChip(index: number): void {
        this._chipViews()[index]?.focus();
    }

    /**
     * Checks if the component is in right-to-left mode.
     * @docs-private
     */
    private _isRtl(): boolean {
        return getDirection(this._host) === 'rtl';
    }
}
