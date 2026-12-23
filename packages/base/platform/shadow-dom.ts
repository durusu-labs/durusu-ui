/** Value of `Node.DOCUMENT_FRAGMENT_NODE`, the node type of a shadow root. */
const DOCUMENT_FRAGMENT_NODE = 11;

/** Gets the element an event started on, inside any shadow roots it crossed. */
export function getEventTarget<T extends EventTarget>(event: Event): T | null {
    if (typeof event.composedPath === 'function') {
        try {
            const path = event.composedPath();

            if (path.length > 0) {
                return path[0] as T;
            }
        } catch {
            // Some event implementations throw rather than give their path.
        }
    }

    return event.target as T | null;
}

/** Whether a node is another node or inside it, across shadow roots and slots. */
export function containsPierceShadowDom(parent: Node, child: Node | null): boolean {
    let current = child;

    while (current) {
        if (current === parent) {
            return true;
        }

        if (current.nodeType === DOCUMENT_FRAGMENT_NODE) {
            const host = (current as ShadowRoot).host;

            if (host) {
                current = host;
                continue;
            }
        }

        // We follow a node's slot before its parent, since that is where the node is rendered.
        current = (current as Element).assignedSlot ?? current.parentNode;
    }

    return false;
}

/**
 * Gets the root of a node's tree, a document, a shadow root or a detached node, 
 * even where `getRootNode` is missing, as in server DOMs.
 */
export function rootNodeOf(node: Node): Node {
    if (typeof node.getRootNode === 'function') return node.getRootNode();
    let current = node;
    while (current.parentNode) current = current.parentNode;
    return current;
}
