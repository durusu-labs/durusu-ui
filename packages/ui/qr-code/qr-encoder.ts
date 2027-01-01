/** How much of a QR code can be damaged or covered and still be read. */
export type QrErrorCorrection = 'low' | 'medium' | 'quartile' | 'high';

/** The modules of a QR code: a square grid of dark and light cells. */
export interface QrMatrix {
    /** Number of modules along one side. */
    readonly size: number;
    /** Version of the code, from 1 to 40. */
    readonly version: number;
    /** Whether the module at a row and a column is dark. Outside the grid, none is. */
    isDark(row: number, column: number): boolean;
}

const MAX_VERSION = 40;

/** Index of each level in the tables below, and its two bits in the format information. */
const LEVELS: Record<QrErrorCorrection, { index: number; formatBits: number }> = {
    low: { index: 0, formatBits: 1 },
    medium: { index: 1, formatBits: 0 },
    quartile: { index: 2, formatBits: 3 },
    high: { index: 3, formatBits: 2 }
};

/** Error correction codewords in each block, by level then version. Version 0 doesn't exist. */
// prettier-ignore
const ECC_CODEWORDS_PER_BLOCK: readonly (readonly number[])[] = [
    [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
];

/** Number of error correction blocks, by level then version. */
// prettier-ignore
const ERROR_CORRECTION_BLOCKS: readonly (readonly number[])[] = [
    [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]
];

/** Gets a table's value, or 0 outside it. */
function lookup(table: readonly (readonly number[])[], level: number, version: number): number {
    return table[level]?.[version] ?? 0;
}

/** Number of modules that hold data and error correction, once the fixed patterns are drawn. */
function rawDataModules(version: number): number {
    let result = (16 * version + 128) * version + 64;
    if (version >= 2) {
        const alignments = Math.floor(version / 7) + 2;
        result -= (25 * alignments - 10) * alignments - 55;
        if (version >= 7) result -= 36;
    }
    return result;
}

/** Number of bytes of data a version holds at a level. */
function dataCodewords(version: number, level: number): number {
    return (
        Math.floor(rawDataModules(version) / 8) -
        lookup(ECC_CODEWORDS_PER_BLOCK, level, version) *
            lookup(ERROR_CORRECTION_BLOCKS, level, version)
    );
}

/** Multiplies two elements of the field GF(2^8) modulo 0x11D. */
function multiply(x: number, y: number): number {
    let z = 0;
    for (let bit = 7; bit >= 0; bit--) {
        z = (z << 1) ^ ((z >>> 7) * 0x11d);
        z ^= ((y >>> bit) & 1) * x;
    }
    return z & 0xff;
}

/** Gets the Reed-Solomon generator polynomial of a degree, without its leading term. */
function reedSolomonDivisor(degree: number): number[] {
    const result: number[] = new Array<number>(degree).fill(0);
    result[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
        for (let j = 0; j < degree; j++) {
            result[j] = multiply(result[j] ?? 0, root) ^ (result[j + 1] ?? 0);
        }
        root = multiply(root, 2);
    }
    return result;
}

/** Gets the error correction codewords of a block of data. */
function reedSolomonRemainder(data: readonly number[], divisor: readonly number[]): number[] {
    const result: number[] = new Array<number>(divisor.length).fill(0);
    for (const byte of data) {
        const factor = byte ^ (result.shift() ?? 0);
        result.push(0);
        for (let i = 0; i < divisor.length; i++) {
            result[i] = (result[i] ?? 0) ^ multiply(divisor[i] ?? 0, factor);
        }
    }
    return result;
}

/** Splits the data into blocks, adds each block's error correction and interleaves them. */
function addErrorCorrection(data: readonly number[], version: number, level: number): number[] {
    const blockCount = lookup(ERROR_CORRECTION_BLOCKS, level, version);
    const eccLength = lookup(ECC_CODEWORDS_PER_BLOCK, level, version);
    const rawCodewords = Math.floor(rawDataModules(version) / 8);
    const shortBlocks = blockCount - (rawCodewords % blockCount);
    const shortLength = Math.floor(rawCodewords / blockCount);
    const divisor = reedSolomonDivisor(eccLength);

    const blocks: number[][] = [];
    for (let index = 0, offset = 0; index < blockCount; index++) {
        const length = shortLength - eccLength + (index < shortBlocks ? 0 : 1);
        const block = data.slice(offset, offset + length);
        offset += length;
        const ecc = reedSolomonRemainder(block, divisor);
        // A short block is padded, so that every block is as long. The padding is skipped below.
        if (index < shortBlocks) block.push(0);
        blocks.push(block.concat(ecc));
    }

    const result: number[] = [];
    const blockLength = shortLength + 1;
    for (let i = 0; i < blockLength; i++) {
        for (let j = 0; j < blocks.length; j++) {
            if (i !== shortLength - eccLength || j >= shortBlocks) {
                result.push(blocks[j]?.[i] ?? 0);
            }
        }
    }
    return result;
}

/** Encodes text as UTF-8 bytes. */
function utf8(text: string): number[] {
    return [...new TextEncoder().encode(text)];
}

/** Builds the data codewords of a text in byte mode, or `null` if no version holds it. */
function buildData(
    bytes: readonly number[],
    level: number
): { version: number; data: number[] } | null {
    const fits = (candidate: number): boolean =>
        4 + (candidate < 10 ? 8 : 16) + bytes.length * 8 <= dataCodewords(candidate, level) * 8;
    let version = 1;
    while (!fits(version)) {
        if (++version > MAX_VERSION) return null;
    }
    const countBits = version < 10 ? 8 : 16;
    const capacityBits = dataCodewords(version, level) * 8;

    const bits: number[] = [];
    const append = (value: number, length: number): void => {
        for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
    };
    // Byte mode, the number of bytes, then the bytes.
    append(0b0100, 4);
    append(bytes.length, countBits);
    for (const byte of bytes) append(byte, 8);
    // The terminator, then zeros up to a whole byte, then the two padding bytes in turn.
    append(0, Math.min(4, capacityBits - bits.length));
    append(0, (8 - (bits.length % 8)) % 8);
    for (let pad = 0xec; bits.length < capacityBits; pad ^= 0xec ^ 0x11) append(pad, 8);

    const data: number[] = new Array<number>(bits.length / 8).fill(0);
    bits.forEach((bit, index) => {
        data[index >>> 3] = (data[index >>> 3] ?? 0) | (bit << (7 - (index & 7)));
    });
    return { version, data };
}

/** Grid under construction: the modules, and which of them belong to the fixed patterns. */
class Grid {
    readonly modules: Uint8Array;
    readonly reserved: Uint8Array;
    readonly size: number;

    constructor(size: number) {
        this.size = size;
        this.modules = new Uint8Array(size * size);
        this.reserved = new Uint8Array(size * size);
    }

    get(x: number, y: number): boolean {
        return this.modules[y * this.size + x] === 1;
    }

    /** Sets a module of a fixed pattern, which the data and the masks leave alone. */
    setFunction(x: number, y: number, dark: boolean): void {
        if (x < 0 || y < 0 || x >= this.size || y >= this.size) return;
        this.modules[y * this.size + x] = dark ? 1 : 0;
        this.reserved[y * this.size + x] = 1;
    }
}

/** Gets the centres of a version's alignment patterns along one axis. */
function alignmentPositions(version: number, size: number): number[] {
    if (version === 1) return [];
    const count = Math.floor(version / 7) + 2;
    const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
    const result = [6];
    for (let position = size - 7; result.length < count; position -= step) {
        result.splice(1, 0, position);
    }
    return result;
}

/** Draws both copies of the format information: the level and the mask. */
function drawFormat(grid: Grid, formatBits: number, mask: number): void {
    const data = (formatBits << 3) | mask;
    let remainder = data;
    for (let i = 0; i < 10; i++) remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537);
    const bits = ((data << 10) | remainder) ^ 0x5412;
    const bit = (index: number): boolean => ((bits >>> index) & 1) === 1;
    const size = grid.size;

    for (let i = 0; i <= 5; i++) grid.setFunction(8, i, bit(i));
    grid.setFunction(8, 7, bit(6));
    grid.setFunction(8, 8, bit(7));
    grid.setFunction(7, 8, bit(8));
    for (let i = 9; i < 15; i++) grid.setFunction(14 - i, 8, bit(i));

    for (let i = 0; i < 8; i++) grid.setFunction(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) grid.setFunction(8, size - 15 + i, bit(i));
    grid.setFunction(8, size - 8, true);
}

/** Draws the patterns every code of a version has: timing, finders, alignment and version. */
function drawFunctionPatterns(grid: Grid, version: number, formatBits: number): void {
    const size = grid.size;
    for (let i = 0; i < size; i++) {
        grid.setFunction(6, i, i % 2 === 0);
        grid.setFunction(i, 6, i % 2 === 0);
    }

    // The three finders, each with its light border.
    for (const [cx, cy] of [
        [3, 3],
        [size - 4, 3],
        [3, size - 4]
    ] as const) {
        for (let dy = -4; dy <= 4; dy++) {
            for (let dx = -4; dx <= 4; dx++) {
                const distance = Math.max(Math.abs(dx), Math.abs(dy));
                grid.setFunction(cx + dx, cy + dy, distance !== 2 && distance !== 4);
            }
        }
    }

    const positions = alignmentPositions(version, size);
    const last = positions.length - 1;
    positions.forEach((cx, i) => {
        positions.forEach((cy, j) => {
            // The finders take three of the corners.
            if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
            for (let dy = -2; dy <= 2; dy++) {
                for (let dx = -2; dx <= 2; dx++) {
                    grid.setFunction(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
                }
            }
        });
    });

    // Reserves the format information, which each mask writes again.
    drawFormat(grid, formatBits, 0);

    if (version >= 7) {
        let remainder = version;
        for (let i = 0; i < 12; i++) remainder = (remainder << 1) ^ ((remainder >>> 11) * 0x1f25);
        const bits = (version << 12) | remainder;
        for (let i = 0; i < 18; i++) {
            const dark = ((bits >>> i) & 1) === 1;
            const a = size - 11 + (i % 3);
            const b = Math.floor(i / 3);
            grid.setFunction(a, b, dark);
            grid.setFunction(b, a, dark);
        }
    }
}

/** Lays the codewords in the free modules, in the zigzag that starts at the bottom right. */
function drawCodewords(grid: Grid, codewords: readonly number[]): void {
    const size = grid.size;
    let index = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (let vertical = 0; vertical < size; vertical++) {
            for (let j = 0; j < 2; j++) {
                const x = right - j;
                const upward = ((right + 1) & 2) === 0;
                const y = upward ? size - 1 - vertical : vertical;
                const cell = y * size + x;
                if (grid.reserved[cell] === 0 && index < codewords.length * 8) {
                    const byte = codewords[index >>> 3] ?? 0;
                    grid.modules[cell] = (byte >>> (7 - (index & 7))) & 1;
                    index++;
                }
            }
        }
    }
}

/** Whether a mask inverts the module at a point. */
function masks(mask: number, x: number, y: number): boolean {
    switch (mask) {
        case 0:
            return (x + y) % 2 === 0;
        case 1:
            return y % 2 === 0;
        case 2:
            return x % 3 === 0;
        case 3:
            return (x + y) % 3 === 0;
        case 4:
            return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
        case 5:
            return ((x * y) % 2) + ((x * y) % 3) === 0;
        case 6:
            return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
        default:
            return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    }
}

/** Inverts the data modules a mask covers. Applying a mask twice undoes it. */
function applyMask(grid: Grid, mask: number): void {
    const size = grid.size;
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const cell = y * size + x;
            if (grid.reserved[cell] === 0 && masks(mask, x, y)) {
                grid.modules[cell] = (grid.modules[cell] ?? 0) ^ 1;
            }
        }
    }
}

/** Scores how hard a masked grid is to scan, by the standard's four rules. Lower is better. */
function penalty(grid: Grid): number {
    const size = grid.size;
    let result = 0;
    let dark = 0;

    // Looks like a finder: dark-light-dark-dark-dark-light-dark with four light on one side.
    const finderLike = (line: string): number =>
        (line.match(/(?=10111010000)/g)?.length ?? 0) +
        (line.match(/(?=00001011101)/g)?.length ?? 0);

    for (let axis = 0; axis < 2; axis++) {
        for (let a = 0; a < size; a++) {
            let line = '';
            let run = 0;
            let previous = false;
            for (let b = 0; b < size; b++) {
                const value = axis === 0 ? grid.get(b, a) : grid.get(a, b);
                line += value ? '1' : '0';
                if (axis === 0 && value) dark++;
                // Rule 1: five or more of one colour in a row.
                if (b > 0 && value === previous) {
                    run++;
                    if (run === 5) result += 3;
                    else if (run > 5) result++;
                } else {
                    run = 1;
                    previous = value;
                }
            }
            // Rule 3.
            result += finderLike(line) * 40;
        }
    }

    // Rule 2: blocks of two by two in one colour.
    for (let y = 0; y < size - 1; y++) {
        for (let x = 0; x < size - 1; x++) {
            const value = grid.get(x, y);
            if (
                value === grid.get(x + 1, y) &&
                value === grid.get(x, y + 1) &&
                value === grid.get(x + 1, y + 1)
            ) {
                result += 3;
            }
        }
    }

    // Rule 4: how far the share of dark modules is from a half, in steps of 5%.
    const total = size * size;
    result += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
    return result;
}

/**
 * Encodes text as a QR code, in the smallest version that holds it at the level asked for.
 * Returns `null` when the text is too long for any QR code at that level.
 */
export function encodeQrCode(
    text: string,
    errorCorrection: QrErrorCorrection = 'medium'
): QrMatrix | null {
    const level = LEVELS[errorCorrection] ?? LEVELS.medium;
    const built = buildData(utf8(text), level.index);
    if (!built) return null;

    const { version, data } = built;
    const size = version * 4 + 17;
    const grid = new Grid(size);
    drawFunctionPatterns(grid, version, level.formatBits);
    drawCodewords(grid, addErrorCorrection(data, version, level.index));

    let best = 0;
    let lowest = Infinity;
    for (let mask = 0; mask < 8; mask++) {
        applyMask(grid, mask);
        drawFormat(grid, level.formatBits, mask);
        const score = penalty(grid);
        if (score < lowest) {
            lowest = score;
            best = mask;
        }
        applyMask(grid, mask);
    }
    applyMask(grid, best);
    drawFormat(grid, level.formatBits, best);

    const modules = grid.modules;
    return {
        size,
        version,
        isDark: (row, column) =>
            row >= 0 &&
            column >= 0 &&
            row < size &&
            column < size &&
            modules[row * size + column] === 1
    };
}

/** Gets the SVG path that fills a code's dark modules, one unit a module, from the top left. */
export function qrCodePath(matrix: QrMatrix, offset = 0): string {
    let path = '';
    for (let row = 0; row < matrix.size; row++) {
        for (let column = 0; column < matrix.size; column++) {
            if (!matrix.isDark(row, column)) continue;
            let length = 1;
            while (matrix.isDark(row, column + length)) length++;
            path += `M${column + offset} ${row + offset}h${length}v1h${-length}z`;
            column += length;
        }
    }
    return path;
}
