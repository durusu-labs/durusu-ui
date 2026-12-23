import {
    ConnectedPosition,
    HorizontalConnectionPosition,
    VerticalConnectionPosition
} from './connected-position';

/** Possible sides of an anchor or of the viewport. */
export type OverlaySide = 'top' | 'bottom' | 'start' | 'end';

/** The position that centres a panel on each side of its anchor, sides in the order tried. */
export const CONNECTED_SIDE_POSITIONS: Readonly<Record<OverlaySide, ConnectedPosition>> = {
    top: { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom' },
    bottom: { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top' },
    start: { originX: 'start', originY: 'center', overlayX: 'end', overlayY: 'center' },
    end: { originX: 'end', originY: 'center', overlayX: 'start', overlayY: 'center' }
};

/** Possible points of the viewport a panel pins to, as `<block>-<inline>` or `center`. */
export type GlobalAnchor =
    'center' | `${'top' | 'bottom'}-${'start' | 'center' | 'end'}` | `center-${'start' | 'end'}`;

/** Gets the side of its anchor a panel landed on, from the position applied. */
export function inferConnectedSide(pair: ConnectedPosition, fallback: OverlaySide): OverlaySide {
    if (pair.overlayY === 'bottom') return 'top';
    if (pair.overlayY === 'top') return 'bottom';
    if (pair.overlayX === 'end') return 'start';
    if (pair.overlayX === 'start') return 'end';
    return fallback;
}

/** Default distance in pixels between a dropdown panel and the viewport's edges. */
export const OVERLAY_VIEWPORT_MARGIN = 8;

/** Object that can be used to configure `connectedDropdownPositions`. */
export interface DropdownPositionOptions {
    /** Gap in pixels when the panel is below its anchor. Defaults to `4`. */
    gapBelow?: number;
    /** Gap in pixels when the panel flips above its anchor. Defaults to `gapBelow`. */
    gapAbove?: number;
    /** Whether the end aligned positions follow the start aligned ones. Defaults to `true`. */
    endAligned?: boolean;
}

/**
 * Gets the positions of a dropdown, below its anchor, flipping above, 
 * aligned to its start and then to its end.
 */
export function connectedDropdownPositions(
    options: DropdownPositionOptions = {}
): ConnectedPosition[] {
    const below = options.gapBelow ?? 4;
    const above = options.gapAbove ?? below;
    // The chain is below, above, and the same two aligned to the end.
    const chain = connectedFlipChain({
        originX: 'start',
        originY: 'bottom',
        overlayX: 'start',
        overlayY: 'top',
        offsetY: below
    }).map(position =>
        position.overlayY === 'bottom' ? { ...position, offsetY: -above } : position
    );
    return options.endAligned === false ? chain.slice(0, 2) : chain;
}

/** The horizontal point opposite each one. */
const OPPOSITE_X: Readonly<Record<HorizontalConnectionPosition, HorizontalConnectionPosition>> = {
    start: 'end',
    center: 'center',
    end: 'start'
};

/** The vertical point opposite each one. */
const OPPOSITE_Y: Readonly<Record<VerticalConnectionPosition, VerticalConnectionPosition>> = {
    top: 'bottom',
    center: 'center',
    bottom: 'top'
};

/** The points a position flips to, on each axis. */
export type ConnectedFlip = Pick<
    ConnectedPosition,
    'originX' | 'originY' | 'overlayX' | 'overlayY'
>;

/**
 * Gets the four positions a preferred position falls back through, itself, 
 * flipped vertically, flipped horizontally, and flipped both ways.
 */
export function connectedFlipChain(
    primary: ConnectedPosition,
    flipped: ConnectedFlip = {
        originX: OPPOSITE_X[primary.originX],
        overlayX: OPPOSITE_X[primary.overlayX],
        originY: OPPOSITE_Y[primary.originY],
        overlayY: OPPOSITE_Y[primary.overlayY]
    }
): ConnectedPosition[] {
    const horizontal = {
        originX: flipped.originX,
        overlayX: flipped.overlayX,
        ...(primary.offsetX === undefined ? {} : { offsetX: -primary.offsetX })
    };
    const vertical = {
        originY: flipped.originY,
        overlayY: flipped.overlayY,
        ...(primary.offsetY === undefined ? {} : { offsetY: -primary.offsetY })
    };
    return [
        { ...primary },
        { ...primary, ...vertical },
        { ...primary, ...horizontal },
        { ...primary, ...horizontal, ...vertical }
    ];
}
