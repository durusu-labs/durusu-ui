import { getEventTarget } from '@durusu/base/platform';

/** Listens for the scrolls of the page and of any container in it, except those inside a panel. */
export function listenForOutsideScroll(
    document: Document,
    panel: HTMLElement,
    onScroll: () => void
): () => void {
    const listener = (event: Event) => {
        const target = getEventTarget<Node>(event);
        if (target && panel.contains(target)) return;
        onScroll();
    };
    document.addEventListener('scroll', listener, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', listener, { capture: true });
}
