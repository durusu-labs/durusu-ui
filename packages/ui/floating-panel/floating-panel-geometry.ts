import { clamp } from '@durusu/base/utils';
import {
    FloatingPanelEdge,
    FloatingPanelPosition,
    FloatingPanelSize
} from './floating-panel-types';

/** A panel's box in the viewport, in pixels. */
export interface PanelBox extends FloatingPanelPosition, FloatingPanelSize {}

/** The sizes a box is kept between, and the viewport it is kept in. */
export interface PanelBounds {
    /** The smallest size. */
    readonly min: FloatingPanelSize;
    /** The largest size, or `undefined` for the viewport's. */
    readonly max: FloatingPanelSize | undefined;
    /** The viewport's size. */
    readonly viewport: FloatingPanelSize;
}

/** Gets a size between the smallest and the largest allowed, and no larger than the viewport. */
export function fitSize(size: FloatingPanelSize, bounds: PanelBounds): FloatingPanelSize {
    const { min, max, viewport } = bounds;
    const fit = (value: number, least: number, most: number | undefined, room: number) => {
        // The viewport wins over the smallest size, on a screen smaller than it.
        const upper = Math.max(1, Math.min(most ?? Infinity, room));
        return Math.round(clamp(value, Math.min(least, upper), upper));
    };
    return {
        width: fit(size.width, min.width, max?.width, viewport.width),
        height: fit(size.height, min.height, max?.height, viewport.height)
    };
}

/** Gets the place that keeps a box of a size whole inside the viewport, where it fits. */
export function fitPosition(
    position: FloatingPanelPosition,
    size: FloatingPanelSize,
    viewport: FloatingPanelSize
): FloatingPanelPosition {
    return {
        x: Math.round(clamp(position.x, 0, Math.max(0, viewport.width - size.width))),
        y: Math.round(clamp(position.y, 0, Math.max(0, viewport.height - size.height)))
    };
}

/** Gets the place that puts a box of a size in the middle of the viewport. */
export function centred(
    size: FloatingPanelSize,
    viewport: FloatingPanelSize
): FloatingPanelPosition {
    return fitPosition(
        { x: (viewport.width - size.width) / 2, y: (viewport.height - size.height) / 2 },
        size,
        viewport
    );
}

/**
 * Gets a box after one of its edges or corners has been pulled by a distance. The opposite edge
 * stays where it is, and the box stays inside the viewport and between its sizes.
 */
export function resizeBox(
    start: PanelBox,
    edge: FloatingPanelEdge,
    deltaX: number,
    deltaY: number,
    bounds: PanelBounds
): PanelBox {
    const { min, max, viewport } = bounds;
    const box = { ...start };
    const most = (limit: number | undefined, room: number) => Math.min(limit ?? Infinity, room);
    const within = (value: number, least: number, upper: number) =>
        Math.round(clamp(value, Math.min(least, upper), upper));

    if (edge.includes('e')) {
        box.width = within(
            start.width + deltaX,
            min.width,
            most(max?.width, viewport.width - start.x)
        );
    } else if (edge.includes('w')) {
        const right = start.x + start.width;
        box.width = within(start.width - deltaX, min.width, most(max?.width, right));
        box.x = right - box.width;
    }
    if (edge.includes('s')) {
        box.height = within(
            start.height + deltaY,
            min.height,
            most(max?.height, viewport.height - start.y)
        );
    } else if (edge.includes('n')) {
        const bottom = start.y + start.height;
        box.height = within(start.height - deltaY, min.height, most(max?.height, bottom));
        box.y = bottom - box.height;
    }
    return box;
}
