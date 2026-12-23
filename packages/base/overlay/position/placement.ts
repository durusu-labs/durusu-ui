import { Direction } from '@durusu/base/bidi';

/** A point in the viewport, in pixels, that a panel can anchor to. */
export interface OverlayPoint {
    /** Distance from the viewport's left edge. */
    x: number;
    /** Distance from the viewport's top edge. */
    y: number;
}

/** Possible anchors of a placed panel, an element, or a point in the viewport. */
export type AnchoredOrigin = Element | OverlayPoint;

/**
 * Object that can be used to configure the sizes of a panel. 
 * A number is in pixels, and a string any CSS length.
 */
export interface OverlaySizeConfig {
    /** Width of the panel. */
    width?: number | string;
    /** Height of the panel. */
    height?: number | string;
    /** Least width of the panel. */
    minWidth?: number | string;
    /** Least height of the panel. */
    minHeight?: number | string;
    /** Greatest width of the panel. */
    maxWidth?: number | string;
    /** Greatest height of the panel. */
    maxHeight?: number | string;
}

/** The panel a placement places, and what the placement needs to know of it. */
export interface PlacementHost {
    /** The panel element. */
    readonly element: HTMLElement;
    /** Whether content is attached. A placement does nothing to an empty panel. */
    hasAttached(): boolean;
    /** Gets the panel's direction. It is read at each apply, since it may change. */
    getDirection(): Direction;
    /** The configured sizes. */
    readonly size: OverlaySizeConfig;
}

/** Puts a panel where it belongs. */
export interface Placement {
    /** Starts placing a panel. */
    attach(host: PlacementHost): void;
    /** Places the panel. */
    apply(): void;
    /** Undoes what `apply` wrote, and leaves the placement ready to be attached again. */
    detach(): void;
    /** Undoes what `apply` wrote, and lets the panel go for good. */
    dispose(): void;
}

/** Converts a length to CSS, a number to pixels, a string as it is, and nothing to `''`. */
export function toCssLength(value: number | string | undefined): string {
    return typeof value === 'number' ? `${value}px` : (value ?? '');
}
