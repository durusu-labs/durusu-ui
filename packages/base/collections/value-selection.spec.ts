import { signal } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { isNoneValue, sameValue, ValueSelection } from './value-selection';

describe('ValueSelection by identity', () => {
    function selection(multiple: boolean, initial: unknown) {
        const value = signal<unknown>(initial);
        return {
            value,
            selection: new ValueSelection({
                value,
                multiple: signal(multiple),
                compareWith: signal(sameValue),
                commit: next => value.set(next)
            })
        };
    }

    it('looks values up in a set, with the same answers', () => {
        const { selection: chosen } = selection(true, ['apple', 2, null]);
        expect(chosen.has('apple')).toBe(true);
        expect(chosen.has(2)).toBe(true);
        expect(chosen.has('2')).toBe(false);
        expect(chosen.values()).toEqual(['apple', 2]);
    });

    it('in a single choice, adds the first value and removes to none', () => {
        const { value, selection: chosen } = selection(false, null);
        expect(chosen.add([null, 'banana', 'cherry'])).toBe('added');
        expect(value()).toBe('banana');
        expect(chosen.add(['banana'])).toBe('unchanged');
        expect(chosen.remove(['banana'])).toBe(true);
        expect(value()).toBeNull();
    });
});

describe('isNoneValue', () => {
    it('is null and undefined, nothing else', () => {
        expect([null, undefined, 0, '', false].map(isNoneValue)).toEqual([
            true,
            true,
            false,
            false,
            false
        ]);
    });
});
