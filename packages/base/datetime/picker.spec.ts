import { afterEach, describe, expect, it, vi } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
    onPickerKeydown,
    pickerNoInputWarning,
    pickerPositions,
    pickerTimes,
    pickerTwoInputsError,
    registerWithPicker
} from './picker';
import { DateLocale } from './date-locale';

describe('pickerPositions', () => {
    it('opens below its input, lined up at the start, before anything else', () => {
        expect(pickerPositions('bottom', 'start')[0]).toEqual({
            originX: 'start',
            overlayX: 'start',
            originY: 'bottom',
            overlayY: 'top'
        });
    });

    it('opens above its input when asked to', () => {
        expect(pickerPositions('top', 'end')[0]).toEqual({
            originX: 'end',
            overlayX: 'end',
            originY: 'top',
            overlayY: 'bottom'
        });
    });

    it('tries the other side second, on the same edge', () => {
        for (const position of ['bottom', 'top'] as const) {
            for (const align of ['start', 'end'] as const) {
                const [first, second] = pickerPositions(position, align);
                expect(second?.originX).toBe(align);
                expect(second?.overlayX).toBe(align);
                expect(second?.originY).toBe(first?.overlayY);
                expect(second?.overlayY).toBe(first?.originY);
            }
        }
    });

    it('never tries the same position twice', () => {
        for (const position of ['bottom', 'top'] as const) {
            for (const align of ['start', 'end'] as const) {
                const tried = pickerPositions(position, align).map(item => JSON.stringify(item));
                expect(new Set(tried).size).toBe(tried.length);
                expect(tried.length).toBe(4);
            }
        }
    });
});

describe('registerWithPicker', () => {
    const picker = (name: string, log: string[]) => ({
        _register: (input: string) => log.push(`${name} + ${input}`),
        _unregister: (input: string) => log.push(`${name} - ${input}`)
    });

    it('follows the picker the input finds, and lets go of it at the end', () => {
        const log: string[] = [];
        const [first, second] = [picker('first', log), picker('second', log)];
        const found = signal<typeof first | null>(null);
        TestBed.runInInjectionContext(() => registerWithPicker('input', found));
        TestBed.tick();
        found.set(first);
        TestBed.tick();
        found.set(second);
        TestBed.tick();
        expect(log).toEqual(['first + input', 'first - input', 'second + input']);
        TestBed.resetTestingModule();
        expect(log[3]).toBe('second - input');
    });
});

describe('onPickerKeydown', () => {
    const press = (key: string, open: boolean, init: KeyboardEventInit = {}) => {
        const calls: string[] = [];
        const event = new KeyboardEvent('keydown', { key, cancelable: true, ...init });
        onPickerKeydown(event, {
            panelOpen: signal(open),
            open: () => calls.push('open'),
            close: () => calls.push('close')
        });
        return [calls.join(), event.defaultPrevented];
    };

    it.each([
        ['ArrowDown', false, { altKey: true }, 'open'],
        ['ArrowDown', true, { altKey: true }, ''],
        ['ArrowDown', false, {}, ''],
        ['ArrowUp', true, { altKey: true }, 'close'],
        ['ArrowUp', false, { altKey: true }, ''],
        ['Escape', true, {}, 'close'],
        ['Escape', true, { isComposing: true }, ''],
        ['Escape', false, {}, '']
    ] as const)('%s, open: %s, %o does "%s"', (key, open, init, done) => {
        expect(press(key, open, init)).toEqual([done, done !== '']);
    });
});

describe('pickerTimes', () => {
    afterEach(() => vi.restoreAllMocks());

    it('gives way to the config’s interval, then to half an hour, with a warning', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const count = (interval: string, fallback: string) =>
            pickerTimes(
                'durusu-timepicker',
                { interval, format: {}, seconds: false, locale: TestBed.inject(DateLocale) },
                fallback
            ).length;
        expect(count('2h', '1h')).toBe(12);
        expect(warn).not.toHaveBeenCalled();
        expect(count('soon', '1h')).toBe(24);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(count('soon', 'later')).toBe(48);
    });
});

describe('picker messages', () => {
    it('name the picker they are about', () => {
        expect(pickerNoInputWarning('durusu-datepicker')).toContain('durusu-datepicker');
        expect(pickerTwoInputsError('durusu-timepicker').message).toContain('durusu-timepicker');
    });
});
