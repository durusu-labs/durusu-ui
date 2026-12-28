import { TreeNode } from '@durusu/ui/treeview';
import { Treeselect } from './treeselect';

/** Reason that the panel closed. `undefined` when `close()` was called. */
export type TreeselectCloseReason = 'click' | 'escape' | 'tab' | 'select' | undefined;

/** Change event emitted when the user changes the choice. */
export interface TreeselectChange<T = unknown> {
    /** Treeselect that changed. */
    readonly source: Treeselect<T>;

    /** Value of the treeselect. */
    readonly value: unknown;

    /** Chosen nodes, in reading order. */
    readonly nodes: readonly TreeNode<T>[];
}
