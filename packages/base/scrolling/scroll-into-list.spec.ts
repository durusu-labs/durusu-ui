import { describe, expect, it } from 'vitest';
import { scrollIntoList } from './scroll-into-list';

/** A list 100px tall that scrolls rows 20px tall, measured as a browser would lay them out. */
function setUp(rowIndex: number, scrollTop: number) {
    const list = document.createElement('div');
    const row = document.createElement('div');
    list.append(row);
    Object.defineProperty(list, 'clientHeight', { value: 100 });
    Object.defineProperty(row, 'offsetHeight', { value: 20 });
    list.scrollTop = scrollTop;
    list.getBoundingClientRect = () => new DOMRect(0, 50, 100, 100);
    row.getBoundingClientRect = () => new DOMRect(0, 50 + rowIndex * 20 - list.scrollTop, 100, 20);
    return { list, row };
}

describe('scrollIntoList', () => {
    it('leaves a row in view where it is', () => {
        const { list, row } = setUp(2, 0);
        scrollIntoList(row, list);
        expect(list.scrollTop).toBe(0);
    });

    it('scrolls no further than needed, up or down', () => {
        const below = setUp(10, 0);
        scrollIntoList(below.row, below.list);
        expect(below.list.scrollTop).toBe(120);

        const above = setUp(1, 100);
        scrollIntoList(above.row, above.list);
        expect(above.list.scrollTop).toBe(20);
    });

    it('centres the row when asked', () => {
        const { list, row } = setUp(10, 0);
        scrollIntoList(row, list, { center: true });
        expect(list.scrollTop).toBe(160);
    });

    it('keeps an inset clear at the edges', () => {
        const below = setUp(10, 0);
        scrollIntoList(below.row, below.list, { inset: 8 });
        expect(below.list.scrollTop).toBe(128);

        const above = setUp(1, 100);
        scrollIntoList(above.row, above.list, { inset: 8 });
        expect(above.list.scrollTop).toBe(12);
    });
});
