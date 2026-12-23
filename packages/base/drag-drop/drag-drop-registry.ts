import { Service } from '@angular/core';
import { DragPoint } from './drag-gesture';
import { DragRef } from './drag-ref';
import { DropContainerRef } from './drop-container-ref';

/**
 * Service that knows every container on the page, 
 * and moves a dragged item into the container under the pointer.
 */
@Service()
export class DragDropRegistry {
    private readonly _containers = new Set<DropContainerRef>();
    private readonly _items = new Set<DragRef>();

    /** Registers a container, so that items can be routed into it. */
    registerContainer(container: DropContainerRef): void {
        this._containers.add(container);
    }

    /** Removes a container, so that items are no longer routed into it. */
    removeContainer(container: DropContainerRef): void {
        this._containers.delete(container);
    }

    /** Registers an item. */
    registerItem(item: DragRef): void {
        this._items.add(item);
    }

    /** Removes an item. */
    removeItem(item: DragRef): void {
        this._items.delete(item);
    }

    /** Every registered container, in the order they were registered. */
    get containers(): readonly DropContainerRef[] {
        return [...this._containers];
    }

    /** Every registered item, in the order they were registered. */
    get items(): readonly DragRef[] {
        return [...this._items];
    }

    /**
     * Moves an item into the container under the pointer, if it can go there, 
     * and returns the item's container.
     */
    route(item: DragRef, point: DragPoint): DropContainerRef | null {
        const current = item.container;
        const candidates = this._reachable(current);
        // Nested containers overlap, and the one being aimed at is the innermost.
        const found = candidates
            .filter(container => container.contains(point) && container.accepts(item))
            .sort((first, second) => depth(second.element) - depth(first.element))[0];

        if (!found) return current;
        if (found !== current) found.enter(item, point);
        return found;
    }

    /** Gets the registered containers an item in `from` can move into, `from` included. */
    private _reachable(from: DropContainerRef | null): DropContainerRef[] {
        if (!from) return [];
        const reachable = [from, ...from.connectedTo];
        return reachable.filter(container => this._containers.has(container));
    }
}

/** Counts an element's ancestors, so that containers can be ordered innermost first. */
function depth(element: HTMLElement): number {
    let count = 0;
    let current: HTMLElement | null = element.parentElement;
    while (current) {
        count++;
        current = current.parentElement;
    }
    return count;
}
