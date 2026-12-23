const ELEMENT_NODE = 1;
const XHTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

/**
 * Whether a value is an element, checked by node type so that it works with no DOM globals and
 * across frames.
 */
export function isElement(node: unknown): node is Element {
    return (node as Node | null | undefined)?.nodeType === ELEMENT_NODE;
}

/** Whether a value is an HTML element, checked the same way as `isElement`. */
export function isHtmlElement(node: unknown): node is HTMLElement {
    return isElement(node) && node.namespaceURI === XHTML_NAMESPACE;
}

/** Whether a value is a node of any kind, checked the same way as `isElement`. */
export function isNode(node: unknown): node is Node {
    return typeof (node as Node | null | undefined)?.nodeType === 'number';
}
