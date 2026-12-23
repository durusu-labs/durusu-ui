/** Width in pixels of the surface's outline, which the arrow continues. */
const OUTLINE_WIDTH = 1;

/** How far in pixels the rounding of the tip runs down each side. */
const TIP_ROUNDING = 2;

/** An arrow's drawing, for an `<svg>` the size of its box. */
export interface ArrowPath {
    /** The `<svg>`'s `viewBox`. */
    viewBox: string;
    /** The arrow's body, down through the surface's outline across its base. */
    fill: string;
    /** The outline, along the surface, round the arrow, and along the surface again. */
    stroke: string;
}

/**
 * Draws an arrow pointing up out of a surface's top edge, in a box `width` by `height` whose bottom
 * is the inner edge of the surface's outline.
 */
export function arrowPath(width: number, height: number): ArrowPath {
    const center = width / 2;
    // The outline's centre line sits half its width inside the surface's edge.
    const line = height - OUTLINE_WIDTH / 2;
    // The tip's curve peaks half its rounding below its control point, 
    // and the stroke's outer edge, half its width above that, meets the top of the box.
    const control = OUTLINE_WIDTH / 2 - TIP_ROUNDING / 2;
    const reach = line - control;

    const stroke =
        `M0 ${round(line)}` +
        `L${round(center - reach)} ${round(line)}` +
        `L${round(center - TIP_ROUNDING)} ${round(control + TIP_ROUNDING)}` +
        `Q${round(center)} ${round(control)} ` +
        `${round(center + TIP_ROUNDING)} ${round(control + TIP_ROUNDING)}` +
        `L${round(center + reach)} ${round(line)}` +
        `L${round(width)} ${round(line)}`;

    return {
        viewBox: `0 0 ${round(width)} ${round(height)}`,
        fill: `${stroke}L${round(width)} ${round(height)}L0 ${round(height)}Z`,
        stroke
    };
}

/** Writes a coordinate to three decimals, to keep the path short. */
function round(value: number): string {
    return String(Math.round(value * 1000) / 1000);
}
