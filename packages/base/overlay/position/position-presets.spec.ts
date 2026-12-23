import { ConnectedPosition, validatePosition } from './connected-position';
import {
    CONNECTED_SIDE_POSITIONS,
    connectedDropdownPositions,
    connectedFlipChain,
    inferConnectedSide,
    OVERLAY_VIEWPORT_MARGIN
} from './position-presets';
import { required } from '@durusu/base/testing';

describe('validatePosition', () => {
    const valid: ConnectedPosition = {
        originX: 'start',
        originY: 'bottom',
        overlayX: 'start',
        overlayY: 'top'
    };

    it('accepts every legal combination', () => {
        for (const horizontal of ['start', 'center', 'end'] as const) {
            for (const vertical of ['top', 'center', 'bottom'] as const) {
                expect(() =>
                    validatePosition({
                        originX: horizontal,
                        originY: vertical,
                        overlayX: horizontal,
                        overlayY: vertical
                    })
                ).not.toThrow();
            }
        }
    });

    it('rejects a physical horizontal value', () => {
        expect(() => validatePosition({ ...valid, originX: 'left' as never })).toThrow(/originX/);
    });

    it('rejects a horizontal value on the vertical axis', () => {
        expect(() => validatePosition({ ...valid, overlayY: 'start' as never })).toThrow(
            /overlayY/
        );
    });

    it('says which values the axis takes', () => {
        expect(() => validatePosition({ ...valid, originY: 'start' as never })).toThrow(
            '[durusu-anchored-placement] A connected position has `originY` "start". Use `top`, ' +
                '`center` or `bottom`.'
        );
    });
});

describe('inferConnectedSide', () => {
    it('reads the side from the overlay edge at the origin', () => {
        expect(inferConnectedSide(CONNECTED_SIDE_POSITIONS.top, 'end')).toBe('top');
        expect(inferConnectedSide(CONNECTED_SIDE_POSITIONS.bottom, 'end')).toBe('bottom');
        expect(inferConnectedSide(CONNECTED_SIDE_POSITIONS.start, 'top')).toBe('start');
        expect(inferConnectedSide(CONNECTED_SIDE_POSITIONS.end, 'top')).toBe('end');
    });

    it('falls back for a fully centred position', () => {
        const centred: ConnectedPosition = {
            originX: 'center',
            originY: 'center',
            overlayX: 'center',
            overlayY: 'center'
        };

        expect(inferConnectedSide(centred, 'bottom')).toBe('bottom');
    });
});

describe('connectedDropdownPositions', () => {
    it('prefers below, flips above, then end-aligns', () => {
        const positions = connectedDropdownPositions();

        expect(positions.map(position => `${position.originX}/${position.overlayY}`)).toEqual([
            'start/top',
            'start/bottom',
            'end/top',
            'end/bottom'
        ]);
    });

    it('applies the gap away from the origin in both directions', () => {
        const [below, above] = connectedDropdownPositions({ gapBelow: 4, gapAbove: 10 });

        expect(required(below).offsetY).toBe(4);
        expect(required(above).offsetY).toBe(-10);
    });

    it('defaults the gap above to the gap below', () => {
        const [, above] = connectedDropdownPositions({ gapBelow: 7 });

        expect(required(above).offsetY).toBe(-7);
    });

    it('is the flip chain of the start-aligned position below', () => {
        expect(connectedDropdownPositions({ gapBelow: 6 })).toEqual(
            connectedFlipChain({
                originX: 'start',
                originY: 'bottom',
                overlayX: 'start',
                overlayY: 'top',
                offsetY: 6
            })
        );
    });

    it('omits the end-aligned fallbacks when asked', () => {
        expect(connectedDropdownPositions({ endAligned: false }).length).toBe(2);
    });
});

describe('connectedFlipChain', () => {
    const primary: ConnectedPosition = {
        originX: 'end',
        originY: 'bottom',
        overlayX: 'start',
        overlayY: 'top',
        offsetX: 4,
        offsetY: 2
    };
    const flipped = {
        originX: 'start',
        overlayX: 'end',
        originY: 'top',
        overlayY: 'bottom'
    } as const;

    it('expands to primary, vertical, horizontal, then both', () => {
        const chain = connectedFlipChain(primary, flipped);

        expect(chain.map(position => `${position.originX}/${position.originY}`)).toEqual([
            'end/bottom',
            'end/top',
            'start/bottom',
            'start/top'
        ]);
    });

    it('negates the offset on the axis that flipped', () => {
        const [, vertical, horizontal, both] = connectedFlipChain(primary, flipped);

        expect(vertical).toMatchObject({ offsetX: 4, offsetY: -2 });
        expect(horizontal).toMatchObject({ offsetX: -4, offsetY: 2 });
        expect(both).toMatchObject({ offsetX: -4, offsetY: -2 });
    });

    it('leaves an absent offset absent', () => {
        const bare: ConnectedPosition = {
            originX: primary.originX,
            originY: primary.originY,
            overlayX: primary.overlayX,
            overlayY: primary.overlayY
        };
        const chain = connectedFlipChain(bare, flipped);

        for (const position of chain) {
            expect(position).not.toHaveProperty('offsetX');
            expect(position).not.toHaveProperty('offsetY');
        }
    });

    it('returns fresh objects', () => {
        expect(connectedFlipChain(primary, flipped)[0]).not.toBe(primary);
    });
});

it('exports the default viewport margin', () => {
    expect(OVERLAY_VIEWPORT_MARGIN).toBe(8);
});

describe('connectedFlipChain, mirrored', () => {
    const below = {
        originX: 'end',
        originY: 'bottom',
        overlayX: 'end',
        overlayY: 'top',
        offsetY: 4
    } as const;

    it('follows the preferred position with its vertical, inline and double mirrors', () => {
        expect(connectedFlipChain(below)).toEqual([
            below,
            { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -4 },
            { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
            { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 }
        ]);
    });

    // A submenu: beside its item, the inline mirror moves it to the other side.
    it('mirrors a side-by-side position across the origin', () => {
        const [, , other] = connectedFlipChain({
            originX: 'end',
            originY: 'top',
            overlayX: 'start',
            overlayY: 'top',
            offsetX: 2
        });
        expect(other).toEqual({
            originX: 'start',
            originY: 'top',
            overlayX: 'end',
            overlayY: 'top',
            offsetX: -2
        });
    });

    it('leaves centred axes alone', () => {
        const [, flipped] = connectedFlipChain({
            originX: 'center',
            originY: 'bottom',
            overlayX: 'center',
            overlayY: 'top'
        });
        expect(flipped).toEqual({
            originX: 'center',
            originY: 'top',
            overlayX: 'center',
            overlayY: 'bottom'
        });
    });
});
