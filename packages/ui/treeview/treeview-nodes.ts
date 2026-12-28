import { TreeNode } from './treeview-types';

/** 
 * Children of a node, or none for a leaf. 
 * @docs-private 
 */
export function childrenOf<T>(node: TreeNode<T>): readonly TreeNode<T>[] {
    return node.leaf === true ? [] : (node.children ?? []);
}

/**
 * Checked keys with each parent's key replaced by those of the leaves under it that can be checked.
 * A parent is checked by its own key while its children are still to load. 
 * @docs-private
 */
export function checkedLeafKeys<T>(
    keys: readonly unknown[],
    nodeOf: (key: unknown) => TreeNode<T> | undefined,
    keyOf: (node: TreeNode<T>) => unknown
): ReadonlySet<unknown> {
    const checked = new Set<unknown>();
    const addLeaves = (node: TreeNode<T>): void => {
        const children = childrenOf(node);
        if (!children.length) checked.add(keyOf(node));
        for (const child of children) {
            if (child.disabled !== true && child.selectable !== false) addLeaves(child);
        }
    };
    for (const key of keys) {
        const node = nodeOf(key);
        if (node) addLeaves(node);
        else checked.add(key);
    }
    return checked;
}
