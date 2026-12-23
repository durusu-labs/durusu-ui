import { describe, expect, it } from 'vitest';
import { dataContext } from './template-context';

describe('dataContext', () => {
    it('gives the data whole as $implicit, and its own keys by name', () => {
        const row = { name: 'Ama', age: 30 };
        const context = dataContext(row);
        expect(context['$implicit']).toBe(row);
        expect(context['name']).toBe('Ama');
        expect(context['age']).toBe(30);
    });

    it('gives a value that is no object as $implicit alone', () => {
        for (const value of ['text', 7, true, null, undefined, 0, '']) {
            expect(dataContext(value), String(value)).toEqual({ $implicit: value });
        }
    });

    it('keeps the data whole even when it has a key called $implicit', () => {
        const data = { $implicit: 'inner', other: 1 };
        expect(dataContext(data)).toEqual({ $implicit: data, other: 1 });
    });

    it('leaves the data untouched, and builds a new context each time', () => {
        const data = Object.freeze({ name: 'Ama' });
        const first = dataContext(data);
        first['name'] = 'changed';
        expect(data.name).toBe('Ama');
        expect(dataContext(data)).not.toBe(first);
    });

    it('copies own keys only, not inherited ones', () => {
        const data = Object.create({ inherited: true }) as Record<string, unknown>;
        data['own'] = true;
        const context = dataContext(data);
        expect(context['own']).toBe(true);
        expect('inherited' in context).toBe(false);
    });
});
