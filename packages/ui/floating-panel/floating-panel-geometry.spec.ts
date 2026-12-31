import { describe, expect, it } from 'vitest';
import { centred, fitPosition, fitSize, PanelBounds, resizeBox } from './floating-panel-geometry';

const bounds: PanelBounds = {
    min: { width: 200, height: 120 },
    max: undefined,
    viewport: { width: 1000, height: 800 }
};
const start = { x: 100, y: 100, width: 400, height: 300 };

describe('floating panel geometry', () => {
    it('keeps a size between the smallest, the largest and the viewport', () => {
        expect(fitSize({ width: 50, height: 50 }, bounds)).toEqual({ width: 200, height: 120 });
        expect(fitSize({ width: 5000, height: 5000 }, bounds)).toEqual({
            width: 1000,
            height: 800
        });
        expect(
            fitSize({ width: 900, height: 900 }, { ...bounds, max: { width: 480, height: 400 } })
        ).toEqual({ width: 480, height: 400 });
    });

    it('lets a viewport smaller than the smallest size win', () => {
        const small = { ...bounds, viewport: { width: 150, height: 100 } };
        expect(fitSize({ width: 400, height: 300 }, small)).toEqual({ width: 150, height: 100 });
    });

    it('keeps a box whole inside the viewport, on whole pixels', () => {
        const size = { width: 400, height: 300 };
        expect(fitPosition({ x: -50, y: 900 }, size, bounds.viewport)).toEqual({ x: 0, y: 500 });
        expect(fitPosition({ x: 10.4, y: 20.6 }, size, bounds.viewport)).toEqual({ x: 10, y: 21 });
        expect(centred(size, bounds.viewport)).toEqual({ x: 300, y: 250 });
    });

    it('pulls the east and south edges, with the opposite edges still', () => {
        expect(resizeBox(start, 'se', 50, -40, bounds)).toEqual({
            x: 100,
            y: 100,
            width: 450,
            height: 260
        });
    });

    it('pulls the west and north edges, moving the box with them', () => {
        expect(resizeBox(start, 'nw', -50, 40, bounds)).toEqual({
            x: 50,
            y: 140,
            width: 450,
            height: 260
        });
    });

    it('stops at the smallest size without moving the opposite edge', () => {
        expect(resizeBox(start, 'w', 900, 0, bounds)).toEqual({ ...start, x: 300, width: 200 });
        expect(resizeBox(start, 'n', 0, 900, bounds)).toEqual({ ...start, y: 280, height: 120 });
    });

    it('stops at the viewport and at the largest size', () => {
        expect(resizeBox(start, 'e', 5000, 0, bounds).width).toBe(900);
        expect(resizeBox(start, 'nw', -5000, -5000, bounds)).toEqual({
            x: 0,
            y: 0,
            width: 500,
            height: 400
        });
        const capped = { ...bounds, max: { width: 480, height: 400 } };
        expect(resizeBox(start, 'se', 5000, 5000, capped)).toEqual({
            ...start,
            width: 480,
            height: 400
        });
    });

    it('changes one axis only from an edge', () => {
        expect(resizeBox(start, 's', 70, 30, bounds)).toEqual({ ...start, height: 330 });
        expect(resizeBox(start, 'e', 70, 30, bounds)).toEqual({ ...start, width: 470 });
    });
});
