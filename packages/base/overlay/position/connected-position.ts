/** Possible horizontal connection points. */
export type HorizontalConnectionPosition = 'start' | 'center' | 'end';

/** Possible vertical connection points. */
export type VerticalConnectionPosition = 'top' | 'center' | 'bottom';

/** A pairing of a point on the anchor with a point on the panel, in order of preference. */
export interface ConnectedPosition {
    /** Horizontal point on the anchor. */
    originX: HorizontalConnectionPosition;
    /** Vertical point on the anchor. */
    originY: VerticalConnectionPosition;
    /** Horizontal point on the panel that meets the anchor's. */
    overlayX: HorizontalConnectionPosition;
    /** Vertical point on the panel that meets the anchor's. */
    overlayY: VerticalConnectionPosition;
    /** Horizontal offset in pixels. It is logical, so it turns with the layout's direction. */
    offsetX?: number;
    /** Vertical offset in pixels. */
    offsetY?: number;
    /** Classes on the panel while this position is the one applied. */
    panelClass?: string | string[];
}

/** Distance in pixels kept between the panel and the viewport's edges, on every side or by side. */
export type ViewportMargin =
    number | { top?: number; bottom?: number; start?: number; end?: number };

/** Returns the error for a connected position whose point is not one of its axis's values. */
export function getInvalidConnectionError(key: keyof ConnectedPosition, value: unknown): Error {
    const values = key.endsWith('X') ? '`start`, `center` or `end`' : '`top`, `center` or `bottom`';
    return Error(
        `[durusu-anchored-placement] A connected position has \`${key}\` "${String(value)}". ` +
            `Use ${values}.`
    );
}

/** Throws when a connected position has a point that is not one of its axis's values. */
export function validatePosition(position: ConnectedPosition): void {
    for (const key of ['originX', 'overlayX'] as const) {
        const value = position[key];
        if (value !== 'start' && value !== 'end' && value !== 'center') {
            throw getInvalidConnectionError(key, value);
        }
    }
    for (const key of ['originY', 'overlayY'] as const) {
        const value = position[key];
        if (value !== 'top' && value !== 'bottom' && value !== 'center') {
            throw getInvalidConnectionError(key, value);
        }
    }
}
