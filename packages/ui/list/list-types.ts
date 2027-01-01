/** Possible markers of a list's items. `auto` is the element's own, or none for rows. */
export type ListMarker =
    | 'auto'
    | 'none'
    | 'check'
    | 'disc'
    | 'circle'
    | 'square'
    | 'decimal'
    | 'decimal-leading-zero'
    | 'lower-alpha'
    | 'upper-alpha'
    | 'lower-roman'
    | 'upper-roman';

/** Possible dividers between a list's items. `inset` starts at the row's content. */
export type ListDividers = 'none' | 'full' | 'inset';

/** Possible layouts of a description list: values under their terms, or beside them. */
export type ListLayout = 'stacked' | 'inline';

/** Possible layouts of a row's end: stacked, or in a line. */
export type ListItemEndLayout = 'stacked' | 'inline';
