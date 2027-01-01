import { ListRange } from '@durusu/base/scrolling';

/** Role of a virtual list: `list`, `feed` or `none`. */
export type VirtualListRole = 'list' | 'feed' | 'none';

/** Range of rendered rows: `start` inclusive, `end` exclusive. */
export type VirtualListRange = Readonly<ListRange>;
