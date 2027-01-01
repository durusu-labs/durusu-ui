import { describe, expect, it } from 'vitest';
import { encodeQrCode, qrCodePath, QrErrorCorrection, QrMatrix } from './qr-encoder';

/** Draws a code as rows of `#` and `.`. */
function draw(matrix: QrMatrix): string[] {
    const rows: string[] = [];
    for (let row = 0; row < matrix.size; row++) {
        let line = '';
        for (let column = 0; column < matrix.size; column++) {
            line += matrix.isDark(row, column) ? '#' : '.';
        }
        rows.push(line);
    }
    return rows;
}

function encode(text: string, level?: QrErrorCorrection): QrMatrix {
    const matrix = encodeQrCode(text, level);
    if (!matrix) throw new Error('No code');
    return matrix;
}

const FINDER = ['#######', '#.....#', '#.###.#', '#.###.#', '#.###.#', '#.....#', '#######'];

describe('encodeQrCode', () => {
    it('picks the smallest version that holds the text', () => {
        expect(encode('A').version).toBe(1);
        expect(encode('A').size).toBe(21);
        // 14 bytes fit version 1 at medium, 15 need version 2.
        expect(encode('x'.repeat(14)).version).toBe(1);
        expect(encode('x'.repeat(15)).version).toBe(2);
        expect(encode('x'.repeat(15)).size).toBe(25);
    });

    it('needs a larger version for a higher level', () => {
        const text = 'https://durusu-ng.dev/components/share';
        const versions = (['low', 'medium', 'quartile', 'high'] as const).map(
            level => encode(text, level).version
        );
        expect(versions).toEqual([...versions].sort((a, b) => a - b));
        expect(versions[0]).toBeLessThan(versions[3] ?? 0);
    });

    it('holds the standard capacities at version 40', () => {
        expect(encode('x'.repeat(2953), 'low').version).toBe(40);
        expect(encodeQrCode('x'.repeat(2954), 'low')).toBeNull();
        expect(encode('x'.repeat(1273), 'high').version).toBe(40);
        expect(encodeQrCode('x'.repeat(1274), 'high')).toBeNull();
    });

    it('counts bytes, not characters', () => {
        // Seven three-byte characters are 21 bytes, which no longer fit version 1.
        expect(encode('日本語日本語日').version).toBe(2);
    });

    it('draws the three finders, the timing lines and the dark module', () => {
        for (const text of ['A', 'https://durusu-ng.dev', 'x'.repeat(400)]) {
            const matrix = encode(text);
            const rows = draw(matrix);
            const size = matrix.size;
            const corner = (top: number, left: number) =>
                rows.slice(top, top + 7).map(row => row.slice(left, left + 7));
            expect(corner(0, 0)).toEqual(FINDER);
            expect(corner(0, size - 7)).toEqual(FINDER);
            expect(corner(size - 7, 0)).toEqual(FINDER);
            for (let i = 8; i < size - 8; i++) {
                expect(matrix.isDark(6, i)).toBe(i % 2 === 0);
                expect(matrix.isDark(i, 6)).toBe(i % 2 === 0);
            }
            expect(matrix.isDark(size - 8, 8)).toBe(true);
        }
    });

    it('writes format information that names the level, in both copies', () => {
        // The 15 bits, unmasked, start with the level's two bits.
        const levelBits: Record<QrErrorCorrection, number> = {
            low: 1,
            medium: 0,
            quartile: 3,
            high: 2
        };
        for (const level of ['low', 'medium', 'quartile', 'high'] as const) {
            const matrix = encode('https://durusu-ng.dev', level);
            const size = matrix.size;
            let first = 0;
            let second = 0;
            for (let i = 0; i < 15; i++) {
                // Along column 8 then row 8 by the corner finder, from the low bit.
                const a =
                    i <= 5
                        ? [i, 8]
                        : i === 6
                          ? [7, 8]
                          : i === 7
                            ? [8, 8]
                            : i === 8
                              ? [8, 7]
                              : [8, 14 - i];
                if (matrix.isDark(a[0] ?? 0, a[1] ?? 0)) first |= 1 << i;
                const b = i < 8 ? [8, size - 1 - i] : [size - 15 + i, 8];
                if (matrix.isDark(b[0] ?? 0, b[1] ?? 0)) second |= 1 << i;
            }
            expect(first).toBe(second);
            expect(((first ^ 0x5412) >>> 13) & 3).toBe(levelBits[level]);
        }
    });

    it('is the same for the same text, and differs for another', () => {
        expect(draw(encode('habari'))).toEqual(draw(encode('habari')));
        expect(draw(encode('habari'))).not.toEqual(draw(encode('habarj')));
    });

    it('reports light outside the grid', () => {
        const matrix = encode('A');
        expect(matrix.isDark(-1, 0)).toBe(false);
        expect(matrix.isDark(0, 21)).toBe(false);
    });
});

describe('qrCodePath', () => {
    it('fills each run of dark modules with one rectangle', () => {
        const path = qrCodePath(encode('A'));
        // The top of the first finder: seven dark modules from the corner.
        expect(path.startsWith('M0 0h7v1h-7z')).toBe(true);
        const matrix = encode('A');
        let dark = 0;
        for (let row = 0; row < matrix.size; row++) {
            for (let column = 0; column < matrix.size; column++) {
                if (matrix.isDark(row, column)) dark++;
            }
        }
        const filled = [...path.matchAll(/h(\d+)v1/g)].reduce(
            (sum, run) => sum + Number(run[1]),
            0
        );
        expect(filled).toBe(dark);
    });

    it('moves the code by the offset', () => {
        expect(qrCodePath(encode('A'), 4).startsWith('M4 4h7v1h-7z')).toBe(true);
    });
});
