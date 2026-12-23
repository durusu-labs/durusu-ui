import { isElement } from '@durusu/base/platform';
import { Direction } from '@durusu/base/bidi';
import { ConnectedPosition } from './connected-position';
import { AnchoredOrigin, OverlayPoint } from './placement';
import { inferConnectedSide, OverlaySide } from './position-presets';

/** Least distance in pixels between the centres below which a panel covers its anchor. */
const DEFAULT_MIN_SEPARATION = 1;

/**
 * Gets the centre of an anchor in viewport coordinates, 
 * or `null` for a detached element or a point that is not finite.
 */
export function anchorCenter(anchor: AnchoredOrigin): OverlayPoint | null {
    // We check the node type rather than `instanceof Element`, 
    // which fails across realms and on the server.
    if (isElement(anchor)) {
        const element = anchor as Element;
        // A detached element reports an empty rect at the viewport's origin.
        if (!element.isConnected) return null;
        const rect = element.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
    const { x, y } = anchor as OverlayPoint;
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

/** Object that can be used to configure `inferSideFromGeometry()`. */
export interface GeometricSideOptions {
    /** Side asked for. */
    preferred?: OverlaySide;
    /** Distance in pixels between the centres below which there is no answer. Defaults to `1`. */
    minSeparation?: number;
}

/** Gets the side of its anchor a panel occupies, measured rather than named. */
export function inferSideFromGeometry(
    anchor: AnchoredOrigin,
    panel: Element | null,
    direction: Direction,
    options: GeometricSideOptions = {}
): OverlaySide | null {
    if (!panel) return null;
    const rect = panel.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const center = anchorCenter(anchor);
    if (!center) return null;

    const deltaX = center.x - (rect.left + rect.width / 2);
    const deltaY = center.y - (rect.top + rect.height / 2);
    const minSeparation = options.minSeparation ?? DEFAULT_MIN_SEPARATION;
    if (Math.abs(deltaX) < minSeparation && Math.abs(deltaY) < minSeparation) return null;

    const horizontal =
        Math.abs(deltaX) === Math.abs(deltaY)
            ? options.preferred === 'start' || options.preferred === 'end'
            : Math.abs(deltaX) > Math.abs(deltaY);
    // A panel left of its anchor is at the anchor's start in a left to right layout.
    if (horizontal) return deltaX > 0 === (direction === 'ltr') ? 'start' : 'end';
    return deltaY > 0 ? 'top' : 'bottom';
}

/** Object that can be used to configure `resolveOverlaySide()`. */
export interface OverlaySideOptions {
    /** What the panel is anchored to. */
    anchor: AnchoredOrigin;
    /** The panel element, or `null` before it exists. */
    panel: Element | null;
    /** The side asked for. It breaks geometric ties, and is the last fallback. */
    preferred: OverlaySide;
    /** The layout's direction. */
    direction: Direction;
    /** The position the placement applied, from the panel's `positionChanges`. */
    appliedPosition?: ConnectedPosition;
}

/**
 * Gets the side of its anchor a panel is drawn from, measured when the geometry can say and read
 * from the applied position otherwise.
 */
export function resolveOverlaySide(options: OverlaySideOptions): OverlaySide {
    const { anchor, panel, preferred, direction, appliedPosition } = options;
    const measured = inferSideFromGeometry(anchor, panel, direction, { preferred });
    if (measured) return measured;
    return appliedPosition ? inferConnectedSide(appliedPosition, preferred) : preferred;
}
