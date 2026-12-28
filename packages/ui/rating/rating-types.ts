/** Possible input precisions. `exact` is for read-only ratings, which show any fraction. */
export type RatingPrecision = 'full' | 'half' | 'exact';

/** Function that words a radio's score: `(3, 5)` reads "3 of 5". */
export type RatingStarLabel = (score: number, max: number) => string;

/** Function that words a value: `(4.2, 5)` reads "4.2 out of 5". */
export type RatingValueText = (value: number, max: number) => string;

/** Context of a custom star template, as `let-star`. */
export interface RatingStarContext {
    /** The context itself, so `let-star` reads `star.fill` and `star.index`. */
    $implicit: RatingStarContext;
    /** Filled share of the star, from 0 to 100. */
    fill: number;
    /** Index of the star, from 0. */
    index: number;
    /** Whether the star is in the previewed score. */
    previewed: boolean;
}
