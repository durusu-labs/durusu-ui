/** Node type of a comment, read as a number so that no DOM global is needed. */
const COMMENT_NODE = 8;

/** Whether every node in a list is a comment. */
function onlyComments(nodes: NodeList): boolean {
    for (let i = 0; i < nodes.length; i++) {
        if (nodes[i]?.nodeType !== COMMENT_NODE) return false;
    }
    return true;
}

/** Whether a mutation touches only comments, as Angular's control flow anchors do. */
function changesOnlyComments(record: MutationRecord): boolean {
    if (record.type === 'characterData') return record.target.nodeType === COMMENT_NODE;
    if (record.type === 'childList') {
        return onlyComments(record.addedNodes) && onlyComments(record.removedNodes);
    }
    return false;
}

/**
 * Calls a function whenever the text or the child elements inside a node change.
 * Changes to comments alone are ignored, since Angular adds and edits them as it renders.
 * Returns a function that stops watching. Outside the browser it does nothing.
 */
export function observeContent(target: Node, callback: () => void): () => void {
    if (typeof MutationObserver === 'undefined') return () => undefined;
    const observer = new MutationObserver(records => {
        if (records.some(record => !changesOnlyComments(record))) callback();
    });
    observer.observe(target, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
}
