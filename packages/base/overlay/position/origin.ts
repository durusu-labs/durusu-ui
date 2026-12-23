import { AnchoredOrigin } from './placement';

/** Gets the element an anchor is, or `null` when it is a point. */
export function originElement(origin: AnchoredOrigin): Element | null {
    return (origin as Partial<Node>).nodeType === 1 ? (origin as Element) : null;
}
