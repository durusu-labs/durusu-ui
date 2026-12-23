import { describe, expect, it } from 'vitest';
import { pickerNoInputWarning, pickerPositions, pickerTwoInputsError } from './picker';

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

describe('picker messages', () => {
    it('name the picker they are about', () => {
        expect(pickerNoInputWarning('durusu-datepicker')).toContain('durusu-datepicker');
        expect(pickerTwoInputsError('durusu-timepicker').message).toContain('durusu-timepicker');
    });
});
