import { describe, expect, it } from 'vitest';
import { isFakeMousedownFromScreenReader } from './fake-event-detection';

/** A mousedown with the fields the check reads set as given. */
function mousedown(fields: { buttons: number; detail: number; offsetX: number; offsetY: number }) {
    const event = new MouseEvent('mousedown', { buttons: fields.buttons, detail: fields.detail });
    Object.defineProperty(event, 'offsetX', { value: fields.offsetX });
    Object.defineProperty(event, 'offsetY', { value: fields.offsetY });
    return event;
}

describe('isFakeMousedownFromScreenReader', () => {
    it('takes a press with no button held as fake', () => {
        expect(
            isFakeMousedownFromScreenReader(
                mousedown({ buttons: 0, detail: 1, offsetX: 12, offsetY: 8 })
            )
        ).toBe(true);
    });

    it('takes a press with no click count at the corner of its target as fake', () => {
        expect(
            isFakeMousedownFromScreenReader(
                mousedown({ buttons: 1, detail: 0, offsetX: 0, offsetY: 0 })
            )
        ).toBe(true);
    });

    it('takes a press of the mouse as real', () => {
        for (const fields of [
            { buttons: 1, detail: 1, offsetX: 12, offsetY: 8 },
            { buttons: 1, detail: 1, offsetX: 0, offsetY: 0 },
            { buttons: 1, detail: 0, offsetX: 3, offsetY: 0 },
            { buttons: 1, detail: 0, offsetX: 0, offsetY: 3 },
            { buttons: 2, detail: 2, offsetX: 40, offsetY: 40 }
        ]) {
            expect(isFakeMousedownFromScreenReader(mousedown(fields)), JSON.stringify(fields)).toBe(
                false
            );
        }
    });
});
