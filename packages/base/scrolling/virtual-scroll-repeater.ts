import { Listeners } from '@durusu/base/utils';
import { ListRange } from './virtual-scroll-strategy';

/** A repeater whose items a virtual scroll viewport renders, such as `VirtualFor`. */
export interface VirtualScrollRepeater<T> {
    /** Emits when the repeated data is replaced. */
    readonly dataChanges: Listeners<readonly T[]>;

    /** The repeated data. The viewport reads it when the repeater attaches. */
    readonly data: readonly T[];

    /** Measures the size, in pixels, of the rendered items in a range, along an orientation. */
    measureRangeSize(range: ListRange, orientation: 'horizontal' | 'vertical'): number;
}
