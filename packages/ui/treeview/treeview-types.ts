/** A node of a treeview. */
export interface TreeNode<T = unknown> {
    /** Identity of the node across data copies. Defaults to the node object. */
    key?: unknown;

    /** Text of the node, used by typeahead and the filter. */
    label: string;

    /** Child nodes. */
    children?: readonly TreeNode<T>[];

    /** Whether the node is a leaf. `false` makes a lazy parent that loads on `nodeExpand`. */
    leaf?: boolean;

    /** Whether the node's children are loading. */
    loading?: boolean;

    /** Whether the node is disabled. */
    disabled?: boolean;

    /** Whether the node can be selected. */
    selectable?: boolean;

    /** Custom data for the icon and label templates. */
    data?: T;
}

/** Selection mode of a treeview. */
export type TreeviewSelectionMode = 'none' | 'single' | 'multiple';

/** Filter mode of a treeview: keep a match's subtree or only its path. */
export type TreeviewFilterMode = 'lenient' | 'strict';

/** Event emitted when the treeview selection changes. */
export interface TreeviewSelection<T = unknown> {
    /** Selected nodes, in reading order. */
    readonly nodes: readonly TreeNode<T>[];

    /** Keys of the selected nodes. */
    readonly keys: readonly unknown[];
}

/** Context of the `treeviewIcon` and `treeviewLabel` templates. */
export interface TreeviewNodeContext {
    /** Node of the row. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    $implicit: TreeNode<any>;

    /** Depth of the row, from 1. */
    level: number;

    /** Whether the row is an expanded parent. */
    expanded: boolean;

    /** Whether the row is selected or checked. */
    selected: boolean;
}
