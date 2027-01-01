/** Possible times the scrollbars show: on `hover`, only while they `scroll`, or `always`. */
export type ScrollAreaVisibility = 'hover' | 'scroll' | 'always';

/** Edges a scroll area has reached. */
export interface ScrollAreaPosition {
    /** Whether it is at the top. */
    readonly atTop: boolean;

    /** Whether it is at the bottom. */
    readonly atBottom: boolean;

    /** Whether it is at the inline start. */
    readonly atStart: boolean;

    /** Whether it is at the inline end. */
    readonly atEnd: boolean;
}

/** Possible step buttons at each end of a scrollbar: `none`, `always`, or on `hover` of the bar. */
export type ScrollAreaButtons = 'none' | 'hover' | 'always';

/** Possible actions of a track press: `jump` the thumb to the pointer, or `page` towards it. */
export type ScrollAreaTrackPress = 'jump' | 'page';
